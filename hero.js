/* Hero: the first screen is the arena. A terminal field drifts across all of it, and
   "Dodge the lasers", a small bullet-hell game in the same characters on the same grid,
   runs over the whole screen. At rest the demo keeps clear of the name and the text;
   once someone presses Play the text dims and the lasers cross where it stood.
   Everything here is built by script, so without JS the hero is plain ink.
   Colours and the mono face come from tokens.css. */
(function () {
  "use strict";

  var hero = document.querySelector(".hero");
  if (!hero || !document.createElement("canvas").getContext) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var tokens = getComputedStyle(document.documentElement);
  function tok(name) { return tokens.getPropertyValue(name).trim(); }
  var COLOR = {
    glyph: tok("--color-on-band"),
    muted: tok("--color-on-band-muted"),
    accent: tok("--color-accent")
  };
  var MONO = tok("--font-mono");

  // One terminal grid for the field and the game, so their characters line up.
  var CW = 10, CH = 17, FONT = "13px ";

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function ramp(x, a, b) { return clamp((x - a) / (b - a), 0, 1); }

  // One switch for everything that moves on its own (the field and the game's demo),
  // so a single visible pause covers both. Off from the start under reduced motion.
  var ambientOn = !reduceMotion;
  var heroVisible = false;
  var ambientListeners = [];
  function setAmbient(on) {
    ambientOn = on;
    ambientListeners.forEach(function (fn) { fn(); });
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      heroVisible = entries[0].isIntersecting;
      ambientListeners.forEach(function (fn) { fn(); });
    }).observe(hero);
  } else {
    heroVisible = true;
  }

  // The calm areas: the name, the statement and the buttons, in hero pixels.
  // The field fades out around them and the demo never draws inside them.
  var calm = [];
  function measureCalm() {
    var hr = hero.getBoundingClientRect();
    calm = [];
    document.querySelectorAll(".site-nav a, .hero-copy h1 .word, .hero-statement, .hero-copy .actions, .dodge-hud, .dodge-overlay:not([hidden])").forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (!r.width) return;
      calm.push({ l: r.left - hr.left - 12, r: r.right - hr.left + 12, t: r.top - hr.top - 8, b: r.bottom - hr.top + 8 });
    });
  }
  function calmDistance(x, y) {
    var d = Infinity;
    for (var n = 0; n < calm.length; n++) {
      var c = calm[n];
      var dx = Math.max(c.l - x, 0, x - c.r), dy = Math.max(c.t - y, 0, y - c.b);
      d = Math.min(d, Math.hypot(dx, dy));
    }
    return d;
  }

  /* ---------- The field: drifting characters across the whole screen ---------- */

  var field = { refresh: function () {} };

  (function () {
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d");
    var RAMP = " .,:-=+*#";
    var w = 0, h = 0, dpr = 1, cols = 0, rows = 0, weight = [];
    var raf = 0, last = 0, t0 = performance.now(), elapsed = 0, wasRunning = false;

    canvas.className = "hero-field";
    canvas.setAttribute("aria-hidden", "true");
    hero.prepend(canvas);

    function size() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = hero.clientWidth;
      h = hero.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      cols = Math.ceil(w / CW);
      rows = Math.ceil(h / CH);
      measureCalm();
      // Per-cell strength: quiet near the text and under the nav, fullest far from them,
      // softer toward the foot.
      var navFoot = 0;
      var nav = document.querySelector(".site-header");
      if (nav) navFoot = nav.getBoundingClientRect().bottom - hero.getBoundingClientRect().top;
      var reach = clamp(w * 0.16, 60, 220); // how far from the text the field takes to reach full strength
      weight = new Float32Array(cols * rows);
      for (var r = 0; r < rows; r++) {
        for (var q = 0; q < cols; q++) {
          var x = q * CW + CW / 2, y = r * CH + CH / 2;
          weight[r * cols + q] = ramp(calmDistance(x, y), 16, reach) * ramp(y, navFoot, navFoot + 64) * (1 - 0.5 * ramp(y / h, 0.6, 1));
        }
      }
    }

    function draw(t) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.font = FONT + MONO;
      ctx.textBaseline = "top";
      ctx.fillStyle = COLOR.glyph;
      for (var r = 0; r < rows; r++) {
        for (var q = 0; q < cols; q++) {
          var m = weight[r * cols + q];
          if (m <= 0) continue;
          var n = Math.sin(q * 0.21 + t * 0.32) + Math.sin(r * 0.29 - t * 0.23) + Math.sin((q + r) * 0.11 + t * 0.17);
          var val = (n + 3) / 6 * m;
          var i = Math.min(RAMP.length - 1, Math.floor(val * RAMP.length));
          if (i <= 0) continue;
          ctx.globalAlpha = 0.09 + val * 0.3;
          ctx.fillText(RAMP[i], q * CW, r * CH);
        }
      }
      ctx.globalAlpha = 1;
    }

    function running() { return ambientOn && heroVisible; }
    function now() { return running() ? (performance.now() - t0) / 1000 : elapsed; }

    function frame(time) {
      raf = 0;
      if (!running()) return;
      if (time - last >= 66) { last = time; draw((time - t0) / 1000); }
      raf = requestAnimationFrame(frame);
    }

    function sync() {
      var run = running();
      if (run && !wasRunning) t0 = performance.now() - elapsed * 1000;
      if (!run && wasRunning) elapsed = (performance.now() - t0) / 1000;
      wasRunning = run;
      if (run && !raf) raf = requestAnimationFrame(frame);
    }

    size();
    draw(reduceMotion ? 6 : 0);
    field.refresh = function () { size(); draw(now()); };
    ambientListeners.push(sync);
  })();

  /* ---------- Dodge the lasers ---------- */

  var box = document.createElement("div");
  box.className = "dodge";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Dodge the lasers, a small game");
  box.innerHTML =
    '<div class="dodge-stage" tabindex="-1">' +
      '<canvas aria-hidden="true"></canvas>' +
    "</div>" +
    '<div class="container dodge-ui">' +
      '<div class="dodge-hud">' +
        '<span class="dodge-time">time 0.0s</span>' +
        '<span class="dodge-best"></span>' +
        '<button class="dodge-pause" type="button"></button>' +
      "</div>" +
      '<div class="dodge-overlay">' +
        '<p class="dodge-hint"></p>' +
        '<button class="button dodge-start" type="button"></button>' +
      "</div>" +
    "</div>" +
    '<p class="visually-hidden" role="status" aria-live="polite"></p>';
  hero.appendChild(box);

  var stage = box.querySelector(".dodge-stage");
  var cv = stage.querySelector("canvas");
  var g = cv.getContext("2d");
  var overlay = box.querySelector(".dodge-overlay");
  var hintEl = box.querySelector(".dodge-hint");
  var startBtn = box.querySelector(".dodge-start");
  var timeEl = box.querySelector(".dodge-time");
  var bestEl = box.querySelector(".dodge-best");
  var pauseBtn = box.querySelector(".dodge-pause");
  var statusEl = box.querySelector("[role=status]");

  var BASE_SPEED = 230;
  var W = 0, H = 0, dpr = 1, cols = 0, rows = 0;
  var scale = 1, speed = BASE_SPEED; // a bigger arena gets more hazards and a quicker player
  var mode = "attract"; // attract | play | paused | dead
  var P, hazards, clock, nextLaser, nextBullet, nextBurst, deadFor;
  var keys = {}, pointer = null, aiPick = 0, aiDir = [0, 0], hudTick = 0;
  var raf = 0, lastT = 0;
  var best = readBest();

  function readBest() {
    try { return parseFloat(localStorage.getItem("dodge-best")) || 0; } catch (e) { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem("dodge-best", String(v)); } catch (e) { /* private mode */ }
  }

  function cellX(x) { return clamp(Math.floor(x / CW), 0, cols - 1); }
  function cellY(y) { return clamp(Math.floor(y / CH), 0, rows - 1); }

  // Where a new player starts: a round starts in the middle; the demo starts
  // on the cell farthest from the text, off the walls.
  function home() {
    if (mode !== "attract") return { x: Math.floor(cols / 2) * CW + CW / 2, y: Math.floor(rows / 2) * CH + CH / 2 };
    // Under 60rem the text sits on top and the arena opens below the buttons,
    // so the demo starts in that strip, not in a margin beside the name.
    var top = 3;
    var actions = hero.querySelector(".hero-copy .actions");
    if (actions && W < 960) {
      top = Math.ceil((actions.getBoundingClientRect().bottom - hero.getBoundingClientRect().top) / CH) + 2;
      if (top > rows - 6) top = 3;
    }
    var spot = null, far = -1;
    for (var r = top; r < rows - 3; r += 2) {
      for (var q = 3; q < cols - 3; q += 2) {
        var x = q * CW + CW / 2, y = r * CH + CH / 2, d = calmDistance(x, y);
        if (d > far) { far = d; spot = { x: x, y: y }; }
      }
    }
    return spot || { x: W / 2, y: H / 2 };
  }

  function reset() {
    P = home();
    hazards = [];
    clock = 0;
    nextLaser = 1.4;
    nextBullet = 1.1;
    nextBurst = 9;
    deadFor = 0;
  }

  function difficulty() {
    return mode === "play" ? 1 + clock / 18 : 1.15;
  }

  function spawn(dt) {
    var d = difficulty(), s = Math.sqrt(scale);
    nextLaser -= dt;
    nextBullet -= dt;
    nextBurst -= dt;

    if (nextLaser <= 0) {
      var horiz = Math.random() < 0.5;
      var idx = horiz ? Math.floor(Math.random() * rows) : Math.floor(Math.random() * cols);
      if (Math.random() < 0.45) idx = horiz ? cellY(P.y) : cellX(P.x); // some lasers hunt you
      hazards.push({ k: "laser", h: horiz, i: idx, t: 0, warn: Math.max(0.5, 0.95 - clock * 0.006), fire: 0.28 });
      nextLaser = Math.max(0.3, 1.5 / d) * (0.7 + Math.random() * 0.6) / s;
    }

    if (nextBullet <= 0) {
      var edge = Math.floor(Math.random() * 4), x, y;
      if (edge === 0) { x = -CW; y = Math.random() * H; }
      else if (edge === 1) { x = W + CW; y = Math.random() * H; }
      else if (edge === 2) { x = Math.random() * W; y = -CH; }
      else { x = Math.random() * W; y = H + CH; }
      var ax = P.x + (Math.random() - 0.5) * 90 - x, ay = P.y + (Math.random() - 0.5) * 70 - y;
      var len = Math.hypot(ax, ay) || 1, sp = (75 + 28 * d) * Math.min(1.6, s);
      hazards.push({ k: "bullet", x: x, y: y, vx: ax / len * sp, vy: ay / len * sp, ch: "*" });
      nextBullet = Math.max(0.07, 0.55 / d) * (0.6 + Math.random() * 0.8) / scale;
    }

    if (nextBurst <= 0) {
      var bx, by, tries = 0;
      do {
        bx = (2 + Math.random() * (cols - 4)) * CW;
        by = (2 + Math.random() * (rows - 4)) * CH;
        tries++;
      } while (Math.hypot(bx - P.x, by - P.y) < 90 && tries < 12);
      hazards.push({ k: "burst", x: bx, y: by, t: 0, warn: 0.7, n: 10 + Math.floor(d * 2) });
      nextBurst = Math.max(1.8, 5.5 / d) * (0.8 + Math.random() * 0.4) / s;
    }
  }

  function hits(h) {
    var px = cellX(P.x), py = cellY(P.y);
    if (h.k === "laser") return h.t >= h.warn && (h.h ? py === h.i : px === h.i);
    if (h.k === "bullet") return Math.floor(h.x / CW) === px && Math.floor(h.y / CH) === py;
    return false;
  }

  function stepHazards(dt) {
    var keep = [];
    for (var n = 0; n < hazards.length; n++) {
      var h = hazards[n];
      if (h.k === "laser") {
        h.t += dt;
        if (h.t < h.warn + h.fire) keep.push(h);
      } else if (h.k === "burst") {
        h.t += dt;
        if (h.t >= h.warn) {
          var sp = (55 + 20 * difficulty()) * Math.min(1.6, Math.sqrt(scale)), off = Math.random() * Math.PI;
          for (var b = 0; b < h.n; b++) {
            var a = off + (b / h.n) * Math.PI * 2;
            keep.push({ k: "bullet", x: h.x, y: h.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.75, ch: "o" });
          }
        } else {
          keep.push(h);
        }
      } else {
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        if (h.x > -3 * CW && h.x < W + 3 * CW && h.y > -3 * CH && h.y < H + 3 * CH) keep.push(h);
      }
    }
    hazards = keep;
  }

  function moveBy(dx, dy, dt) {
    var len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    P.x = clamp(P.x + dx * speed * dt, CW / 2, W - CW / 2);
    P.y = clamp(P.y + dy * speed * dt, CH / 2, H - CH / 2);
  }

  function playerInput() {
    if (pointer) {
      var dx = pointer.x - P.x, dy = pointer.y - P.y, d = Math.hypot(dx, dy);
      return d < 4 ? [0, 0] : [dx / Math.max(d, 24), dy / Math.max(d, 24)];
    }
    var x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    var y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    return [x, y];
  }

  // The demo player: looks a quarter second ahead and steps away from danger,
  // and keeps out from behind the text.
  function danger(x, y) {
    var cx = Math.floor(x / CW), cy = Math.floor(y / CH), score = 0;
    for (var n = 0; n < hazards.length; n++) {
      var h = hazards[n];
      if (h.k === "laser") {
        if (h.h ? cy === h.i : cx === h.i) score += 12 / (Math.max(0, h.warn - h.t) + 0.25);
      } else if (h.k === "bullet") {
        var fx = h.x + h.vx * 0.25, fy = h.y + h.vy * 0.25;
        var dist = Math.hypot((fx - x) / CW, (fy - y) / CH);
        if (dist < 3) score += 8 / (dist + 0.4);
      } else if (h.k === "burst") {
        var bd = Math.hypot((h.x - x) / CW, (h.y - y) / CH);
        if (bd < 5) score += 3 / (bd + 1);
      }
    }
    // Stay off the walls, where it gets cornered, and out of the text.
    score += Math.pow(Math.abs(x / W - 0.5) * 2, 4) * 3 + Math.pow(Math.abs(y / H - 0.5) * 2, 4) * 3;
    var cd = calmDistance(x, y);
    if (cd < 48) score += (48 - cd) * 0.6;
    return score;
  }

  function aiInput(dt) {
    aiPick -= dt;
    if (aiPick <= 0) {
      aiPick = 0.1;
      var bestDir = [0, 0], bestScore = Infinity;
      for (var dx = -1; dx <= 1; dx++) {
        for (var dy = -1; dy <= 1; dy++) {
          var s = danger(P.x + dx * speed * 0.25, P.y + dy * speed * 0.25) + Math.random() * 0.4;
          if (s < bestScore) { bestScore = s; bestDir = [dx, dy]; }
        }
      }
      aiDir = bestDir;
    }
    return aiDir;
  }

  function step(dt) {
    if (mode === "dead") return;
    if (mode === "play") clock += dt;
    else clock += dt * 0.5;
    spawn(dt);
    stepHazards(dt);
    var dir = mode === "play" ? playerInput() : aiInput(dt);
    moveBy(dir[0], dir[1], dt);

    for (var n = 0; n < hazards.length; n++) {
      if (hits(hazards[n])) {
        if (mode === "play") return die();
        deadFor = 1.2; // the demo player dies quietly and starts over
        break;
      }
    }
  }

  function render() {
    var demo = mode === "attract";
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.font = FONT + MONO;
    g.textBaseline = "top";

    // While the demo runs, nothing is drawn behind the text.
    g.save();
    if (demo && calm.length) {
      g.beginPath();
      g.rect(0, 0, W, H);
      calm.forEach(function (c) { g.rect(c.l, c.t, c.r - c.l, c.b - c.t); });
      g.clip("evenodd");
    }

    var dim = demo ? 0.6 : 1;
    g.fillStyle = COLOR.glyph;
    for (var n = 0; n < hazards.length; n++) {
      var h = hazards[n];
      if (h.k === "laser") {
        var firing = h.t >= h.warn;
        g.globalAlpha = dim * (firing ? 1 : (Math.floor(h.t * 12) % 2 ? 0.55 : 0.22));
        var ch = firing ? (h.h ? "=" : "|") : (h.h ? "-" : ":");
        if (h.h) { for (var q = 0; q < cols; q++) g.fillText(ch, q * CW, h.i * CH); }
        else { for (var s = 0; s < rows; s++) g.fillText(ch, h.i * CW, s * CH); }
      } else if (h.k === "burst") {
        g.globalAlpha = dim * (Math.floor(h.t * 12) % 2 ? 0.9 : 0.35);
        g.fillText("+", Math.floor(h.x / CW) * CW, Math.floor(h.y / CH) * CH);
      } else {
        g.globalAlpha = dim * 0.95;
        g.fillText(h.ch, Math.floor(h.x / CW) * CW, Math.floor(h.y / CH) * CH);
      }
    }
    g.restore();

    g.globalAlpha = 1;
    g.fillStyle = COLOR.accent;
    g.fillText(mode === "dead" || deadFor > 0 ? "X" : "@", cellX(P.x) * CW, cellY(P.y) * CH);
  }

  function hud(force) {
    hudTick -= 1;
    if (!force && hudTick > 0) return;
    hudTick = 6;
    timeEl.textContent = "time " + (mode === "play" || mode === "paused" || mode === "dead" ? clock : 0).toFixed(1) + "s";
    bestEl.textContent = best > 0 ? "best " + best.toFixed(1) + "s" : "";
  }

  function showOverlay(title, hint, action) {
    hintEl.textContent = title + ". " + hint;
    startBtn.innerHTML = '<svg class="icon" width="17" height="17" aria-hidden="true"><use href="#i-play"/></svg>' + action;
    overlay.hidden = false;
  }

  function syncPause() {
    if (mode === "play") pauseBtn.textContent = "Pause";
    else pauseBtn.textContent = ambientOn ? "Pause" : "Animate";
    pauseBtn.setAttribute("aria-label", mode === "play" ? "Pause the game" : (ambientOn ? "Pause the background animation" : "Resume the background animation"));
  }

  // The text steps back while a round is on, and comes back for the overlay.
  function setPlaying(on) {
    box.classList.toggle("is-playing", on);
    hero.classList.toggle("is-playing", on);
  }

  function running() {
    if (!heroVisible) return false;
    if (mode === "play") return true;
    return mode === "attract" && ambientOn;
  }

  function loop(now) {
    raf = 0;
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (mode === "attract" && deadFor > 0) {
      deadFor -= dt;
      if (deadFor <= 0) reset();
    } else {
      step(dt);
    }
    render();
    hud(false);
    if (running()) raf = requestAnimationFrame(loop);
  }

  function kick() {
    if (!raf && running()) {
      lastT = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }

  function start() {
    mode = "play";
    reset();
    keys = {};
    pointer = null;
    overlay.hidden = true;
    setPlaying(true);
    statusEl.textContent = "Game started. Use the arrow keys or WASD.";
    stage.focus({ preventScroll: true });
    syncPause();
    hud(true);
    kick();
  }

  function pause() {
    if (mode !== "play") return;
    mode = "paused";
    keys = {};
    pointer = null;
    setPlaying(false);
    showOverlay("Paused", "At " + clock.toFixed(1) + "s so far", "Continue");
    syncPause();
  }

  function resume() {
    mode = "play";
    overlay.hidden = true;
    setPlaying(true);
    stage.focus({ preventScroll: true });
    syncPause();
    kick();
  }

  function die() {
    mode = "dead";
    keys = {};
    pointer = null;
    setPlaying(false);
    var record = clock > best;
    if (record) { best = clock; saveBest(best); }
    render();
    hud(true);
    showOverlay(
      "Hit at " + clock.toFixed(1) + "s",
      record ? "New best" : "Best " + best.toFixed(1) + "s",
      "Again"
    );
    statusEl.textContent = "Hit at " + clock.toFixed(1) + " seconds." + (record ? " New best." : " Best " + best.toFixed(1) + " seconds.");
    syncPause();
  }

  // With the motion paused (or reduced) the demo still shows a moment of play:
  // run it a few seconds ahead, to a frame with a laser firing and shots in the air.
  function holdFrame() {
    var dt = 1 / 30;
    for (var t = 0; t < 8; t += dt) {
      if (deadFor > 0) { deadFor -= dt; if (deadFor <= 0) reset(); continue; }
      step(dt);
      if (t < 2.5) continue;
      // Count only what the frame will show: on the canvas and outside the text.
      var firing = 0, shots = 0;
      hazards.forEach(function (h) {
        if (h.k === "laser" && h.t >= h.warn) firing++;
        if (h.k === "bullet" && h.x >= 0 && h.x < W && h.y >= 0 && h.y < H && calmDistance(h.x, h.y) > 0) shots++;
      });
      if (firing && shots >= 5 && !deadFor) return;
    }
  }

  // The hint speaks to the device in hand.
  var HINT = window.matchMedia("(pointer: coarse)").matches ? "Drag to move" : "Arrows or WASD to move";

  function toAttract() {
    mode = "attract";
    reset();
    if (!ambientOn) holdFrame();
    showOverlay("Dodge the lasers", HINT, "Play");
    syncPause();
    render();
    hud(true);
    kick();
  }

  startBtn.addEventListener("click", function () {
    if (mode === "paused") resume();
    else start();
  });

  // Keep focus in the arena when the pause button is clicked mid-game.
  pauseBtn.addEventListener("mousedown", function (e) { if (mode === "play") e.preventDefault(); });
  pauseBtn.addEventListener("click", function () {
    if (mode === "play") pause();
    else setAmbient(!ambientOn);
  });

  var KEYMAP = {
    ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right"
  };

  stage.addEventListener("keydown", function (e) {
    if (mode === "play") {
      if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
      else if (e.code === "Escape" || e.code === "KeyP") { pause(); e.preventDefault(); }
    } else if ((e.code === "Space" || e.code === "Enter") && e.target === stage) {
      e.preventDefault();
      if (mode === "paused") resume(); else start();
    }
  });
  stage.addEventListener("keyup", function (e) {
    if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
  });
  // Keys only reach the game while it has focus, so losing focus pauses it.
  stage.addEventListener("focusout", function (e) {
    if (mode === "play" && !box.contains(e.relatedTarget)) pause();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause();
  });

  function local(e) {
    var r = cv.getBoundingClientRect();
    return { x: clamp(e.clientX - r.left, 0, W), y: clamp(e.clientY - r.top, 0, H) };
  }
  stage.addEventListener("pointerdown", function (e) {
    if (mode !== "play" || e.target !== cv) return;
    stage.setPointerCapture(e.pointerId);
    pointer = local(e);
    e.preventDefault();
  });
  stage.addEventListener("pointermove", function (e) {
    if (pointer && mode === "play") pointer = local(e);
  });
  ["pointerup", "pointercancel"].forEach(function (type) {
    stage.addEventListener(type, function () { pointer = null; });
  });

  ambientListeners.push(function () {
    if (!heroVisible) pause();
    syncPause();
    kick();
  });

  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.clientWidth;
    H = cv.clientHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cols = Math.max(8, Math.floor(W / CW));
    rows = Math.max(6, Math.floor(H / CH));
    // The original box was about 100,000 square pixels; the whole screen gets
    // proportionally more traffic, on a square-root curve so it stays playable.
    scale = clamp(Math.sqrt((W * H) / 100000), 1, 3.2);
    speed = BASE_SPEED * Math.min(1.6, Math.sqrt(scale));
    if (P) {
      P.x = clamp(P.x, CW / 2, W - CW / 2);
      P.y = clamp(P.y, CH / 2, H - CH / 2);
    }
    field.refresh();
  }

  size();
  toAttract();
  if ("ResizeObserver" in window) {
    var ro = new ResizeObserver(function () {
      size();
      if (mode !== "play") render();
    });
    ro.observe(hero);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { size(); render(); });
  // The hero's text settles in over 0.8s; measure the calm areas again once it has landed.
  setTimeout(function () { size(); if (mode !== "play") render(); }, 900);
})();
