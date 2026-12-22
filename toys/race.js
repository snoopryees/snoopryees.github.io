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

export default function race(root) {
  const track = root.querySelector("[data-race-track]");
  track.innerHTML = `
    <div class="choices" role="group" aria-label="What goes wrong">
      ${Object.keys(SCENES).map((name) => `<button type="button" aria-pressed="false">${name}</button>`).join("")}
    </div>
    <ol class="lanes">
      ${MODELS.map((name) => `<li><span class="lane-name">${name}</span><span class="lane"><i></i><b></b></span></li>`).join("")}
    </ol>
    <p class="lane-scale" aria-hidden="true"><span style="left:0">0</span><span style="left:31.25%">2.5 s</span><span style="left:62.5%">5 s</span><span style="left:100%">8 s</span></p>
    <p class="race-says" role="status"></p>`;
  const buttons = [...track.querySelectorAll("button")];
  const lanes = [...track.querySelectorAll(".lanes li")].map((li) => ({ li, bar: li.querySelector("i"), note: li.querySelector("b") }));
  const says = track.querySelector(".race-says");
  let run = 0;

  const show = (lane, state, note) => { lane.li.dataset.state = state; lane.note.textContent = note; };

  async function play(name) {
    const mine = ++run, began = performance.now(), clock = () => performance.now() - began;
    const still = () => mine === run;
    buttons.forEach((b) => b.setAttribute("aria-pressed", b.textContent === name));
    says.textContent = "";
    for (const lane of lanes) { show(lane, "waiting", ""); lane.bar.style.width = "0"; lane.from = lane.to = null; }

    const tick = () => {
      if (!still()) return;
      for (const lane of lanes) {
        if (lane.from === null) continue;
        lane.bar.style.width = Math.min(100, ((lane.to ?? clock()) - lane.from) / GIVE_UP * 100) + "%";
      }
      if (lanes.some((l) => l.from !== null && l.to === null)) requestAnimationFrame(tick);
    };

    const ask = (i, signal) => new Promise((resolve, reject) => {
      const lane = lanes[i], plan = SCENES[name][i];
      lane.from = clock();
      lane.bar.style.left = lane.from / GIVE_UP * 100 + "%";
      if (still()) show(lane, "asking", "asking");
      requestAnimationFrame(tick);
      const timer = setTimeout(() => {
        lane.to = clock();
        if (still()) show(lane, plan.fails ? "failed" : "answered", plan.fails ? plan.why : "answered");
        plan.fails ? reject() : resolve();
      }, plan.fails ?? plan.answers);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        if (lane.to !== null || !still()) return;
        lane.to = clock();
        show(lane, "cancelled", "cancelled");
      });
    });

    try {
      const model = await firstAnswer(ask);
      if (!still()) return;
      says.textContent = `${MODELS[model]} answers after ${seconds(clock())}.` + (model ? " The officer only sees the answer." : " The backups never start.");
    } catch {
      if (still()) says.textContent = "After 8 s the app stops waiting: “The AI suggestion service isn’t available right now. Try again in a moment.”";
    }
  }

  buttons.forEach((b) => b.addEventListener("click", () => play(b.textContent)));
  new IntersectionObserver(([seen], watch) => {
    if (!seen.isIntersecting) return;
    watch.disconnect();
    play(buttons[0].textContent);
  }, { threshold: 0.6 }).observe(track);
}
