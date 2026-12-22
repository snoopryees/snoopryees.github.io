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

// The yellow car from the coaster, drawn sitting on the point (0, 0)
const CAR = `<rect x="-15" y="-33" width="9" height="16" rx="4"/><rect x="-22" y="-25" width="44" height="18" rx="8"/>
  <rect class="stripe" x="-17" y="-17" width="34" height="4" rx="2"/><circle cx="-12" cy="-6" r="6"/><circle cx="12" cy="-6" r="6"/>`;

export default function waits(root) {
  const line = day.map((d, i) => (i ? `H${x(d.t).toFixed(1)}V${y(d.wait)}` : `M0 ${y(d.wait)}`)).join("");
  const usual = day.filter((_, i) => i % 15 === 0).map((d, i) => `${i ? "L" : "M"}${x(d.t).toFixed(1)} ${y(d.usual).toFixed(1)}`).join("");
  // A post under the track at every hour
  const posts = day.filter((_, i) => i % 30 === 0).map((d) => `M${x(d.t).toFixed(1)} ${y(d.wait)}V${H}`).join("");
  root.removeAttribute("aria-hidden");
  root.innerHTML = `
    <label class="wait-ask" for="wait-limit">Tell me at <output></output> or less</label>
    <svg viewBox="-20 -4 ${W + 40} ${H + 8}" role="img" aria-label="A ride's wait over one made-up day, with the moments an alert is sent">
      <path class="wait-posts" d="${posts}M0 ${H}H${W}"/>
      <path class="wait-usual" d="${usual}"/>
      <path class="wait-track" d="${line}"/>
      <path class="wait-rail" d="${line}"/>
      <path class="wait-max" d="M0 0H${W}"/>
      <g class="wait-alerts"></g>
      <g class="wait-car">${CAR}</g>
    </svg>
    <p class="wait-hours" aria-hidden="true"><span>9 am</span><span>noon</span><span>3 pm</span><span>6 pm</span><span>9 pm</span></p>
    <input id="wait-limit" type="range" min="10" max="60" step="5" value="30">
    <p class="wait-says" role="status"></p>
    <p class="fine">Solid is a made-up day at one ride, dashed is its usual wait.</p>`;
  const input = root.querySelector("input"), max = root.querySelector(".wait-max");
  const dots = root.querySelector(".wait-alerts"), says = root.querySelector(".wait-says"), out = root.querySelector("output");
  const car = root.querySelector(".wait-car");

  const update = () => {
    const limit = +input.value, sent = alerts(limit);
    out.innerHTML = `<b>${limit}</b> min`;
    max.style.transform = `translateY(${y(limit)}px)`;
    // The car waits where it first buzzes; a yellow marker for each time after
    const [first, ...later] = sent;
    car.style.display = first ? "" : "none";
    if (first) car.style.transform = `translate(${x(first.t).toFixed(1)}px, ${y(first.wait)}px)`;
    dots.innerHTML = later.map((s) => `<circle class="wait-pin" cx="${x(s.t).toFixed(1)}" cy="${y(s.wait)}" r="9"/>`).join("");
    says.textContent = sent.length
      ? `${sent.length} ${sent.length === 1 ? "buzz" : "buzzes"}: ` + sent.map((s) => `${clock(s.t)}, ${s.wait} min`).join("; ")
      : "No buzz all day.";
  };
  input.addEventListener("input", update);
  update();
}
