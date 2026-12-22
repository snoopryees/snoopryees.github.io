// Shortline's alert rule on a made-up day at one ride. alerts() is the rule the app uses:
// at or under your maximum, or well under the ride's usual, for two checks running; then
// quiet for 45 minutes unless the wait drops by ten more.

const EVERY = 2, QUIET = 45, OPEN = 9 * 60, CLOSE = 21 * 60;

// Usual wait by the hour, and a day that wanders around it with a few sudden drops
const USUAL = [[9, 25], [10, 50], [11, 70], [12, 75], [13, 70], [14, 75], [15, 80], [16, 75], [17, 65], [18, 55], [19, 60], [20, 45], [21, 30]];
const DROPS = [[10.35, 24, 0.05], [13.2, 34, 0.55], [16.6, 22, 0.05], [18.1, 26, 0.7]]; // hour, minutes off, hours it lasts

function usualAt(minute) {
  const h = minute / 60, i = Math.min(Math.floor(h) - USUAL[0][0], USUAL.length - 2);
  const [a, x] = USUAL[i], [, y] = USUAL[i + 1];
  return x + (y - x) * (h - a);
}

const day = [];
for (let t = OPEN, seed = 7; t <= CLOSE; t += EVERY) {
  seed = (seed * 16807) % 2147483647;
  const h = t / 60, drop = DROPS.find(([at, , lasts]) => h >= at && h < at + lasts);
  const drift = 7 * Math.sin(h * 2.1) + 4 * Math.sin(h * 5.3) + (seed / 2147483647 - 0.5) * 4;
  day.push({ t, usual: usualAt(t), wait: Math.max(5, Math.round((usualAt(t) + drift - (drop ? drop[1] : 0)) / 5) * 5) });
}

function alerts(max) {
  const sent = [];
  let run = 0;
  for (const now of day) {
    const short = now.wait <= max || (now.wait <= now.usual * 0.6 && now.usual - now.wait >= 15);
    run = short ? run + 1 : 0;
    const last = sent.at(-1);
    if (run >= 2 && (!last || now.t - last.t >= QUIET || last.wait - now.wait >= 10)) sent.push(now);
  }
  return sent;
}

const W = 640, H = 270, TOP = 100;
const x = (t) => (t - OPEN) / (CLOSE - OPEN) * W, y = (wait) => H - wait / TOP * H;
const clock = (t) => `${(Math.floor(t / 60) + 11) % 12 + 1}:${String(t % 60).padStart(2, "0")}`;

export default function waits(root) {
  const line = day.map((d, i) => (i ? `H${x(d.t).toFixed(1)}V${y(d.wait)}` : `M0 ${y(d.wait)}`)).join("");
  const usual = day.filter((_, i) => i % 15 === 0).map((d, i) => `${i ? "L" : "M"}${x(d.t).toFixed(1)} ${y(d.usual).toFixed(1)}`).join("");
  root.removeAttribute("aria-hidden");
  root.innerHTML = `
    <svg viewBox="0 -4 ${W} ${H + 8}" role="img" aria-label="A ride's wait over one made-up day, with the moments an alert is sent">
      <path class="wait-usual" d="${usual}"/>
      <path class="wait-now" d="${line}"/>
      <path class="wait-max" d="M0 0H${W}"/>
      <g class="wait-alerts"></g>
    </svg>
    <p class="wait-hours" aria-hidden="true"><span>9 am</span><span>noon</span><span>3 pm</span><span>6 pm</span><span>9 pm</span></p>
    <label class="wait-ask"><span>Tell me at <output></output> or less</span><input type="range" min="10" max="60" step="5" value="30"></label>
    <p class="wait-says" role="status"></p>
    <p class="fine">Solid is a made-up day at one ride, dashed is its usual wait.</p>`;
  const input = root.querySelector("input"), max = root.querySelector(".wait-max");
  const dots = root.querySelector(".wait-alerts"), says = root.querySelector(".wait-says"), out = root.querySelector("output");

  const update = () => {
    const limit = +input.value, sent = alerts(limit);
    out.textContent = `${limit} min`;
    max.style.transform = `translateY(${y(limit)}px)`;
    dots.innerHTML = sent.map((s) => `<circle cx="${x(s.t).toFixed(1)}" cy="${y(s.wait)}" r="8"/>`).join("");
    says.textContent = sent.length
      ? `${sent.length} ${sent.length === 1 ? "buzz" : "buzzes"}: ` + sent.map((s) => `${clock(s.t)}, ${s.wait} min`).join("; ")
      : "No buzz all day.";
  };
  input.addEventListener("input", update);
  update();
}
