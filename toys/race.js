// HIIPS360's fallback, on a clock. firstAnswer() follows the same rules as the function of
// that name in the app's server; the models here are stand-ins that wait and then answer or fail.

const MODELS = ["gemma-4-26b-a4b-it", "gemini-3.1-flash-lite", "gemini-3.5-flash-lite"];
const HEDGE_AFTER = 2500, GIVE_UP = 8000;

const SCENES = {
  "Slow model": [{ answers: 6800 }, { answers: 1500 }, { answers: 1700 }],
  "Out of quota": [{ fails: 420, why: "out of quota" }, { answers: 1500 }, { answers: 1700 }],
  "Two down": [{ fails: 420, why: "out of quota" }, { fails: 900, why: "server error" }, { answers: 1700 }],
  "None answer": [{ answers: 60000 }, { answers: 60000 }, { answers: 60000 }],
  "All fine": [{ answers: 1300 }, { answers: 1500 }, { answers: 1700 }],
};

function firstAnswer(ask) {
  return new Promise((resolve, reject) => {
    const controllers = [];
    let next = 0, pending = 0, done = false, hedge;
    const finish = (settle, value) => {
      if (done) return;
      done = true;
      clearTimeout(hedge);
      clearTimeout(deadline);
      controllers.forEach((c) => c.abort());
      settle(value);
    };
    const deadline = setTimeout(() => finish(reject), GIVE_UP);
    const start = () => {
      clearTimeout(hedge);
      if (done || next >= MODELS.length) return;
      const model = next++, controller = new AbortController();
      controllers.push(controller);
      pending++;
      if (next < MODELS.length) hedge = setTimeout(start, HEDGE_AFTER);
      ask(model, controller.signal).then(
        () => finish(resolve, model),
        () => {
          pending--;
          if (done) return;
          if (next < MODELS.length) start();
          else if (!pending) finish(reject);
        });
    };
    start();
  });
}

const seconds = (ms) => (ms / 1000).toFixed(1) + " s";
const percent = (ms) => Math.min(100, ms / GIVE_UP * 100) + "%";

// A glossy peg token, and the officer waiting at the end of the track
const TOKEN = `<svg viewBox="0 0 28 34" aria-hidden="true"><rect x="2" y="26" width="24" height="8" rx="4"/><path d="M7 28Q8 17 11 15H17Q20 17 21 28Z"/><circle cx="14" cy="10" r="9.5"/><rect class="shine" x="9" y="4.5" width="4" height="5.5" rx="1.5"/></svg>`;
const OFFICER = `<svg class="officer" viewBox="0 0 44 92" aria-hidden="true">
  <rect class="dark" x="12" y="66" width="8" height="26" rx="3"/><rect class="dark" x="24" y="66" width="8" height="26" rx="3"/>
  <rect class="dark" x="4" y="34" width="36" height="36" rx="12"/>
  <rect class="vest" x="9" y="34" width="26" height="36" rx="7"/><rect class="tape" x="9" y="53" width="26" height="6"/><rect class="dark" x="21" y="36" width="2" height="34"/>
  <circle class="skin" cx="22" cy="23" r="13"/><circle class="dark" cx="17" cy="24" r="1.8"/><circle class="dark" cx="27" cy="24" r="1.8"/>
  <path class="hat" d="M8 18Q9 3 22 3T36 18Z"/><rect class="hat" x="5" y="16" width="34" height="5" rx="2.5"/></svg>`;

export default function race(root) {
  const track = root.querySelector("[data-race-track]");
  // With less motion asked for, the tokens move only when something happens
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches && document.documentElement.dataset.motion !== "on";
  track.innerHTML = `
    <div class="choices" role="group" aria-label="What goes wrong">
      ${Object.keys(SCENES).map((name) => `<button type="button" aria-pressed="false">${name}</button>`).join("")}
    </div>
    <div class="course">
      <ol class="lanes">
        ${MODELS.map((name) => `<li><span class="lane-name">${name}</span><b></b><span class="lane"><s style="left:31.25%"></s><s style="left:62.5%"></s><i></i><em>${TOKEN}</em></span></li>`).join("")}
      </ol>
      ${OFFICER}
    </div>
    <p class="lane-scale" aria-hidden="true"><span style="left:0">0</span><span style="left:31.25%">2.5 s</span><span style="left:62.5%">5 s</span><span style="left:100%">8 s</span></p>
    <p class="race-says" role="status"></p>`;
  const buttons = [...track.querySelectorAll("button")];
  const lanes = [...track.querySelectorAll(".lanes li")].map((li) => ({ li, bar: li.querySelector("i"), token: li.querySelector("em"), note: li.querySelector("b") }));
  const says = track.querySelector(".race-says");
  let run = 0;

  // The stripe shows when a model was asked and for how long; its token rides the end of it
  const draw = (lane, now) => {
    const from = lane.from ?? 0, to = lane.from === null ? 0 : lane.to ?? now;
    lane.bar.style.left = percent(from);
    lane.bar.style.width = percent(to - from);
    lane.token.style.left = lane.li.dataset.state === "answered" ? "calc(100% + 1.3rem)" : percent(Math.max(from, to));
  };
  const show = (lane, state, note) => { lane.li.dataset.state = state; lane.note.textContent = note; draw(lane, lane.from); };

  async function play(name) {
    const mine = ++run, began = performance.now(), clock = () => performance.now() - began;
    const current = () => mine === run;
    buttons.forEach((b) => b.setAttribute("aria-pressed", b.textContent === name));
    says.textContent = "";
    for (const lane of lanes) { lane.from = lane.to = null; show(lane, "waiting", ""); }

    const tick = () => {
      if (!current()) return;
      for (const lane of lanes) if (lane.from !== null) draw(lane, clock());
      if (lanes.some((l) => l.from !== null && l.to === null)) requestAnimationFrame(tick);
    };

    const ask = (i, signal) => new Promise((resolve, reject) => {
      const lane = lanes[i], plan = SCENES[name][i];
      lane.from = clock();
      if (current()) show(lane, "asking", "asking");
      if (!calm) requestAnimationFrame(tick);
      const timer = setTimeout(() => {
        lane.to = clock();
        if (current()) show(lane, plan.fails ? "failed" : "answered", plan.fails ? plan.why : "answered");
        plan.fails ? reject() : resolve();
      }, plan.fails ?? plan.answers);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        if (lane.to !== null || !current()) return;
        lane.to = clock();
        show(lane, "cancelled", "cancelled");
      });
    });

    try {
      const model = await firstAnswer(ask);
      if (!current()) return;
      says.textContent = `${MODELS[model]} answers after ${seconds(clock())}.` + (model ? " The officer only sees the answer." : " The backups never start.");
    } catch {
      if (current()) says.textContent = "After 8 s the app stops waiting: “The AI suggestion service isn’t available right now. Try again in a moment.”";
    }
  }

  buttons.forEach((b) => b.addEventListener("click", () => play(b.textContent)));
  new IntersectionObserver(([seen], watch) => {
    if (!seen.isIntersecting) return;
    watch.disconnect();
    play(buttons[0].textContent);
  }, { threshold: 0.6 }).observe(track);
}
