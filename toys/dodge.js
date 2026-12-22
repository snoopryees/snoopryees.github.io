// Dodge the lasers: a small bullet-hell game drawn in text characters on a 10 by 17 grid.
// A demo player runs until someone presses Play. Keys only reach the game while the arena
// has focus, and losing focus, hiding the tab or scrolling away pauses it.

const CW = 10, CH = 17, BASE_SPEED = 230, RAMP = " .,:-=+*#";
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const KEYS = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };

export default function dodge(root) {
  const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
  let ambient = !matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "on";
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Dodge the lasers, a small game");
  root.innerHTML = `
    <div class="arena-stage" tabindex="-1"><canvas aria-hidden="true"></canvas></div>
    <p class="arena-hud"><span data-time>0.0 s</span><span data-best></span><button type="button" data-pause></button></p>
    <div class="arena-card">
      <h3 class="sign" style="--s:108%;--w:11.04"><span class="sign-in"><span class="line" style="--ls:100%;--lw:3.61">Dodge</span> <span class="line" style="--ls:99.5%;--lw:6.42">the lasers</span></span></h3>
      <p data-hint></p>
      <button class="button" type="button" data-start></button>
    </div>
    <p class="unseen" role="status"></p>`;
  const $ = (s) => root.querySelector(s);
  const stage = $(".arena-stage"), cv = $("canvas"), g = cv.getContext("2d"), card = $(".arena-card");
  const hint = $("[data-hint]"), startButton = $("[data-start]"), pauseButton = $("[data-pause]"), status = $("[role=status]");
  const style = getComputedStyle(root), INK = style.color, MONO = style.getPropertyValue("--mono"), YOU = "#f2c230";

  let W = 0, H = 0, cols = 0, rows = 0, dpr = 1, scale = 1, speed = BASE_SPEED;
  let mode = "demo"; // demo | play | paused | dead
  let you, hazards, clock, nextLaser, nextBullet, nextBurst, deadFor, seen = false, frame = 0, last = 0, drift = 0;
  let keys = {}, pointer = null, pick = 0, dir = [0, 0];
  let best = 0;
  try { best = parseFloat(localStorage.getItem("dodge-best")) || 0; } catch { /* private mode */ }

  const cellX = (x) => clamp(Math.floor(x / CW), 0, cols - 1), cellY = (y) => clamp(Math.floor(y / CH), 0, rows - 1);

  function reset() {
    you = { x: (mode === "demo" ? 0.16 : 0.5) * W, y: 0.5 * H };
    hazards = [];
    clock = deadFor = 0;
    nextLaser = 1.4; nextBullet = 1.1; nextBurst = 9;
  }

  const difficulty = () => (mode === "play" ? 1 + clock / 18 : 1.15);

  function spawn(dt) {
    const d = difficulty(), s = Math.sqrt(scale);
    if ((nextLaser -= dt) <= 0) {
      const flat = Math.random() < 0.5;
      let i = Math.floor(Math.random() * (flat ? rows : cols));
      if (Math.random() < 0.45) i = flat ? cellY(you.y) : cellX(you.x); // some lasers hunt you
      hazards.push({ k: "laser", flat, i, t: 0, warn: Math.max(0.5, 0.95 - clock * 0.006), fire: 0.28 });
      nextLaser = Math.max(0.3, 1.5 / d) * (0.7 + Math.random() * 0.6) / s;
    }
    if ((nextBullet -= dt) <= 0) {
      const edge = Math.floor(Math.random() * 4), r = Math.random();
      const x = edge === 0 ? -CW : edge === 1 ? W + CW : r * W, y = edge === 2 ? -CH : edge === 3 ? H + CH : r * H;
      const ax = you.x + (Math.random() - 0.5) * 90 - x, ay = you.y + (Math.random() - 0.5) * 70 - y;
      const v = (75 + 28 * d) * Math.min(1.6, s) / (Math.hypot(ax, ay) || 1);
      hazards.push({ k: "bullet", x, y, vx: ax * v, vy: ay * v, ch: "*" });
      nextBullet = Math.max(0.07, 0.55 / d) * (0.6 + Math.random() * 0.8) / scale;
    }
    if ((nextBurst -= dt) <= 0) {
      let x, y, tries = 0;
      do { x = (2 + Math.random() * (cols - 4)) * CW; y = (2 + Math.random() * (rows - 4)) * CH; }
      while (Math.hypot(x - you.x, y - you.y) < 90 && ++tries < 12);
      hazards.push({ k: "burst", x, y, t: 0, warn: 0.7, n: 10 + Math.floor(d * 2) });
      nextBurst = Math.max(1.8, 5.5 / d) * (0.8 + Math.random() * 0.4) / s;
    }
  }

  function fly(dt) {
    const keep = [];
    for (const h of hazards) {
      if (h.k === "bullet") {
        h.x += h.vx * dt; h.y += h.vy * dt;
        if (h.x > -30 && h.x < W + 30 && h.y > -51 && h.y < H + 51) keep.push(h);
        continue;
      }
      h.t += dt;
      if (h.k === "laser") { if (h.t < h.warn + h.fire) keep.push(h); continue; }
      if (h.t < h.warn) { keep.push(h); continue; }
      const v = (55 + 20 * difficulty()) * Math.min(1.6, Math.sqrt(scale)), turn = Math.random() * Math.PI;
      for (let b = 0; b < h.n; b++) {
        const a = turn + b / h.n * Math.PI * 2;
        keep.push({ k: "bullet", x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.75, ch: "o" });
      }
    }
    hazards = keep;
  }

  const hits = (h) => (h.k === "laser" ? h.t >= h.warn && (h.flat ? cellY(you.y) === h.i : cellX(you.x) === h.i)
    : h.k === "bullet" && Math.floor(h.x / CW) === cellX(you.x) && Math.floor(h.y / CH) === cellY(you.y));

  function steer() {
    if (pointer) {
      const dx = pointer.x - you.x, dy = pointer.y - you.y, d = Math.hypot(dx, dy);
      return d < 4 ? [0, 0] : [dx / Math.max(d, 24), dy / Math.max(d, 24)];
    }
    return [(keys.right ? 1 : 0) - (keys.left ? 1 : 0), (keys.down ? 1 : 0) - (keys.up ? 1 : 0)];
  }

  // The demo player looks a quarter second ahead, steps away from danger and stays off the walls
  function danger(x, y) {
    const cx = Math.floor(x / CW), cy = Math.floor(y / CH);
    let score = (Math.abs(x / W - 0.5) * 2) ** 4 * 3 + (Math.abs(y / H - 0.5) * 2) ** 4 * 3;
    for (const h of hazards) {
      if (h.k === "laser") { if (h.flat ? cy === h.i : cx === h.i) score += 12 / (Math.max(0, h.warn - h.t) + 0.25); }
      else {
        const ahead = h.k === "bullet" ? 0.25 : 0;
        const d = Math.hypot((h.x + (h.vx ?? 0) * ahead - x) / CW, (h.y + (h.vy ?? 0) * ahead - y) / CH);
        if (h.k === "bullet" ? d < 3 : d < 5) score += (h.k === "bullet" ? 8 : 3) / (d + 0.5);
      }
    }
    return score;
  }

  function demo(dt) {
    if ((pick -= dt) > 0) return dir;
    pick = 0.1;
    let low = Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const s = danger(you.x + dx * speed * 0.25, you.y + dy * speed * 0.25) + Math.random() * 0.4;
      if (s < low) { low = s; dir = [dx, dy]; }
    }
    return dir;
  }

  function step(dt) {
    clock += mode === "play" ? dt : dt * 0.5;
    spawn(dt);
    fly(dt);
    let [dx, dy] = mode === "play" ? steer() : demo(dt);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    you.x = clamp(you.x + dx * speed * dt, CW / 2, W - CW / 2);
    you.y = clamp(you.y + dy * speed * dt, CH / 2, H - CH / 2);
    if (hazards.some(hits)) { if (mode === "play") die(); else deadFor = 1.2; }
  }

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.font = `13px ${MONO}`;
    g.textBaseline = "top";
    g.fillStyle = INK;
    if (mode !== "play") {
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const n = (Math.sin(q * 0.21 + drift * 0.32) + Math.sin(r * 0.29 - drift * 0.23) + Math.sin((q + r) * 0.11 + drift * 0.17) + 3) / 6;
        const i = Math.min(RAMP.length - 1, Math.floor(n * RAMP.length));
        if (i > 1) { g.globalAlpha = 0.05 + n * 0.17; g.fillText(RAMP[i], q * CW, r * CH); }
      }
    }
    const dim = mode === "play" ? 1 : 0.75, blink = (h) => Math.floor(h.t * 12) % 2;
    for (const h of hazards) {
      if (h.k === "laser") {
        const on = h.t >= h.warn, ch = on ? (h.flat ? "=" : "|") : (h.flat ? "-" : ":");
        g.globalAlpha = dim * (on ? 1 : blink(h) ? 0.55 : 0.22);
        if (h.flat) for (let q = 0; q < cols; q++) g.fillText(ch, q * CW, h.i * CH);
        else for (let r = 0; r < rows; r++) g.fillText(ch, h.i * CW, r * CH);
      } else {
        g.globalAlpha = dim * (h.k === "burst" ? (blink(h) ? 0.9 : 0.35) : 0.95);
        g.fillText(h.ch ?? "+", Math.floor(h.x / CW) * CW, Math.floor(h.y / CH) * CH);
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = YOU;
    g.font = `700 15px ${MONO}`;
    g.fillText(mode === "dead" || deadFor > 0 ? "X" : "@", cellX(you.x) * CW, cellY(you.y) * CH - 1);
  }

  function hud() {
    $("[data-time]").textContent = (mode === "demo" ? 0 : clock).toFixed(1) + " s";
    $("[data-best]").textContent = best ? `best ${best.toFixed(1)} s` : "";
    pauseButton.textContent = mode === "play" || ambient ? "Pause" : "Animate";
    pauseButton.setAttribute("aria-label", mode === "play" ? "Pause the game" : ambient ? "Pause the demo" : "Run the demo");
  }

  function offer(text, action) {
    hint.textContent = text;
    startButton.textContent = action;
    card.hidden = false;
    root.classList.remove("playing");
    hud();
  }

  const running = () => seen && !document.hidden && (mode === "play" || (mode === "demo" && ambient));
  function loop(now) {
    frame = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    drift += dt;
    if (deadFor > 0 && mode === "demo") { if ((deadFor -= dt) <= 0) reset(); } else step(dt);
    draw();
    if (mode === "play") hud();
    kick();
  }
  function kick() {
    if (frame || !running()) return;
    if (performance.now() - last > 100) last = performance.now();
    frame = requestAnimationFrame(loop);
  }

  function play(fresh) {
    mode = "play";
    if (fresh) reset();
    keys = {}; pointer = null;
    card.hidden = true;
    root.classList.add("playing");
    stage.focus({ preventScroll: true });
    status.textContent = touch ? "Playing. Drag to move." : "Playing. Move with the arrow keys or WASD.";
    hud();
    kick();
  }
  function pause() {
    if (mode !== "play") return;
    mode = "paused";
    offer(`Paused at ${clock.toFixed(1)} seconds.`, "Carry on");
  }
  function die() {
    mode = "dead";
    const record = clock > best;
    if (record) { best = clock; try { localStorage.setItem("dodge-best", best); } catch { /* private mode */ } }
    const text = `Hit at ${clock.toFixed(1)} seconds.${record ? " That’s your best." : ""}`;
    offer(text, "Again");
    status.textContent = text;
  }

  startButton.addEventListener("click", () => play(mode !== "paused"));
  pauseButton.addEventListener("mousedown", (e) => mode === "play" && e.preventDefault()); // keep focus in the arena
  pauseButton.addEventListener("click", () => {
    if (mode === "play") return pause();
    ambient = !ambient;
    hud();
    kick();
  });
  stage.addEventListener("keydown", (e) => {
    if (mode !== "play") return;
    if (KEYS[e.code]) { keys[KEYS[e.code]] = true; e.preventDefault(); }
    else if (e.code === "Escape" || e.code === "KeyP") { pause(); startButton.focus(); e.preventDefault(); }
  });
  stage.addEventListener("keyup", (e) => { if (KEYS[e.code]) keys[KEYS[e.code]] = false; });
  stage.addEventListener("focusout", (e) => { if (!root.contains(e.relatedTarget)) pause(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); kick(); });

  const at = (e) => { const r = cv.getBoundingClientRect(); return { x: clamp(e.clientX - r.left, 0, W), y: clamp(e.clientY - r.top, 0, H) }; };
  stage.addEventListener("pointerdown", (e) => { if (mode === "play") { stage.setPointerCapture(e.pointerId); pointer = at(e); } });
  stage.addEventListener("pointermove", (e) => { if (pointer) pointer = at(e); });
  for (const type of ["pointerup", "pointercancel"]) stage.addEventListener(type, () => { pointer = null; });

  function size() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = root.clientWidth; H = root.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cols = Math.max(8, Math.floor(W / CW)); rows = Math.max(6, Math.floor(H / CH));
    // A bigger arena gets more hazards and a quicker player, on a curve that stays playable
    scale = clamp(Math.sqrt(W * H / 100000), 1, 3.2);
    speed = BASE_SPEED * Math.min(1.6, Math.sqrt(scale));
    if (you) { you.x = clamp(you.x, CW / 2, W - CW / 2); you.y = clamp(you.y, CH / 2, H - CH / 2); draw(); }
  }

  size();
  reset();
  for (let t = 0; t < 5; t += 1 / 30) if (deadFor > 0) { deadFor = 0; reset(); } else step(1 / 30); // open mid-game, not on an empty box
  draw();
  offer(touch ? "Lasers blink before they fire. Drag to move." : "Lasers blink before they fire. Move with the arrow keys or WASD.", "Play");
  new ResizeObserver(size).observe(root);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) pause(); kick(); }).observe(root);
}
