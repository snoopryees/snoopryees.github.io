// The page's side of the town. mount() hands back two switches: live() swaps the still at
// the top of the page for the real thing, and play() gives somebody the whole window and a
// hero to run around with.

import { MathUtils, Vector3 } from "./vendor/three.js";
import { Town } from "./town.js";
import { Boom, Ground, Walker } from "./walk.js";
import { EDGE, START } from "./map.js";
import { SITES } from "./places.js";
import { Input } from "./input.js";
import { Hud } from "./hud.js";
import { Sound } from "./sound.js";

const HERE = new URL("..", import.meta.url).pathname;
const TOTAL = Object.keys(SITES).length;

// The cameras the two stills were rendered with, so the live picture can lie exactly on top.
// `hang` is the still's object-position.
const TITLES = {
  wide: { at: [-4, 9.5, 72], to: [0.5, 8.2, 0], fov: 32, aspect: 2400 / 1100, hang: 0.85 },
  tall: { at: [-4, 10, 76], to: [-1.4, 8.6, 0], fov: 45, aspect: 1080 / 1300, hang: 0.85 },
};

// Where each card opens (a circle, in the place's own coordinates), and where you land when
// you jump there from the list (town coordinates: stand at x, z and face x, z).
const STOPS = {
  dirk: { at: [0, 6], r: 14, land: [4.5, -14.6, 4.7, -28] },
  hiips: { at: [0, 4], r: 14, land: [29.2, -10.8, 36, -17] },
  pantry: { at: [1, 8], r: 13, land: [-28.2, -12.2, -32.4, -20] },
  hotpot: { at: [0, 5], r: 12.5, land: [-24.6, 12.6, -31.5, 5.6] },
  abalone: { at: [0, 0], r: 13, land: [-38.8, 37.6, -40, 20] },
  arcade: { at: [0, 5], r: 12.5, land: [30.4, 9.8, 37.4, 3] },
  shortline: { at: [0, 4], r: 13, land: [38.2, 40.2, 36.4, 33] },
};

const spot = (id, [x, z]) => {
  const { x: sx, z: sz, yaw } = SITES[id];
  return { x: sx + x * Math.cos(yaw) + z * Math.sin(yaw), z: sz - x * Math.sin(yaw) + z * Math.cos(yaw) };
};
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const half = (fov) => Math.tan((fov * Math.PI) / 360);

// A tube light coming on: two false starts, then up
const stutter = (t) => (t < 0.07 ? 0.8 : t < 0.2 ? 0.05 : t < 0.27 ? 1 : t < 0.46 ? 0.12 : Math.min(1, 0.5 + (t - 0.46) * 1.2));

export async function mount(stage, { calm = false } = {}) {
  const face = new FontFace("No3 Road", `url(${HERE}type/no3road.woff2)`, { stretch: "50% 400%" });
  document.fonts.add(face);
  const sheet = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `${HERE}town/town.css` });
  const styled = new Promise((done) => (sheet.onload = sheet.onerror = done));
  document.head.append(sheet);
  const [font] = await Promise.all([fetch(`${HERE}type/letters.json`).then((r) => r.json()), face.load(), styled]);
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const small = Math.min(screen.width, screen.height) < 700;
  const rest = () => new Promise((done) => setTimeout(done));
  const town = await Town.build(canvas, font, { base: HERE, rest, shadow: small ? 2048 : 4096, looks: small ? 64 : 96 });
  return new Show(stage, canvas, town, calm);
}

class Show {
  constructor(stage, canvas, town, calm) {
    Object.assign(this, { stage, canvas, town, calm });
    this.mode = "title";
    this.time = 14; // the moment the stills were taken
    this.hour = 0;
    this.lit = {}; // seconds since each sign was switched on
    this.awake = false; // whether the title picture should move
    this.seen = true;
    this.sway = { x: 0, y: 0, toX: 0, toY: 0 };
    this.pose = null;

    const { kit, life } = town;
    this.ground = new Ground([...kit.solids, ...life.kit.solids], kit.posts, EDGE);
    this.hero = new Walker(this.ground, START.x, START.y, START.z, START.yaw);
    this.hero.lifts.push({ ...spot("hotpot", [0, -1.9]), r: 4, from: 7, top: 30 });
    this.boom = new Boom(this.ground);
    this.boom.reset(this.hero);
    town.hero.settle(this.hero);

    this.sound = new Sound();
    this.seat = new Vector3();
    this.zones = Object.entries(STOPS).map(([id, { at, r }]) => ({ id, ...spot(id, at), r }));
    const { coaster } = life;
    const visit = (path) => () => window.open(`${HERE}${path}`, "_blank", "noopener");
    this.uses = [
      { ...spot("arcade", [-4.6, 9.8]), r: 1.9, label: () => "Play Recoil Ascent", keys: true, act: visit("play/recoil-ascent/") },
      { ...spot("arcade", [0, 9.8]), r: 1.9, label: () => "Play Dungeon Crawler", act: visit("play/dungeon-crawler/") },
      { ...spot("arcade", [4.6, 9.8]), r: 1.9, label: () => "Play Dodge the lasers", act: () => this.leave("#arcade") },
      { ...spot("shortline", [-1, 8.6]), r: 4.6, label: () => (coaster.away ? "" : "Ride the coaster"), act: () => this.board() },
    ];

    this.tick = this.tick.bind(this);
    new ResizeObserver(() => this.fit()).observe(canvas);
    new IntersectionObserver(([e]) => {
      this.seen = e.isIntersecting;
      this.run();
    }).observe(stage);
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.broken = true;
      if (this.mode !== "title") this.leave();
      canvas.classList.remove("on");
    });
  }

  // The live title picture ---------------------------------------------------------------

  // Draw behind the still until the sky's light is in, then fade over it.
  live() {
    this.stage.append(this.canvas);
    this.fit();
    this.still = true;
    this.awake = true;
    this.stage.parentElement.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const box = this.stage.getBoundingClientRect();
      this.sway.toX = MathUtils.clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1, 1);
      this.sway.toY = MathUtils.clamp(((e.clientY - box.top) / box.height) * 2 - 1, -1, 1);
    });
    this.run();
  }

  // The whole window ---------------------------------------------------------------------

  play() {
    if (this.mode !== "title" || this.broken) return;
    this.mode = "walk";
    this.still = false;
    const root = document.documentElement;
    const box = this.stage.getBoundingClientRect();
    this.blend = { from: this.title(box, innerWidth, innerHeight), t: 0, long: this.calm ? 0 : 1.9 };

    if (!this.hud) {
      this.hud = new Hud({
        go: (id) => this.go(id),
        leave: (hash) => this.leave(hash),
        sound: (on) => (on ? this.sound.on() : this.sound.off()),
        jump: (down) => {
          if (this.input) this.input.thumbs.jump = down;
          if (down) this.hud.used("jump");
        },
        use: () => this.use(),
      });
      this.hud.progress(Object.keys(this.lit).length, TOTAL);
      this.hud.dialog.addEventListener("cancel", (e) => {
        e.preventDefault();
        this.leave();
      });
      // A browser may shut a dialog by itself on a second Escape
      this.hud.dialog.addEventListener("close", () => this.mode !== "title" && this.leave());
      addEventListener("popstate", () => this.mode !== "title" && this.leave(null, true));
    }
    const { hud } = this;

    // Keep the page from jumping sideways when its scroll bar goes
    document.body.style.paddingRight = `${innerWidth - root.clientWidth}px`;
    root.style.overflow = "hidden";
    if (location.hash !== "#town") {
      history.pushState(null, "", "#town");
      this.pushed = true;
    }
    this.canvas.classList.add("on");
    hud.open(this.canvas);
    this.input = new Input(hud.dialog, hud.view, { onUsed: (what) => hud.used(what) });
    this.input.walks = true;
    this.sharp = Math.min(devicePixelRatio, 2);
    this.slow = { sum: 0, n: 0 };
    this.fit();
    if (!this.calm) {
      const cut = `inset(${box.top}px ${innerWidth - box.right}px ${innerHeight - box.bottom}px ${box.left}px)`;
      hud.dialog.animate({ clipPath: [cut, "inset(0px)"] }, { duration: 760, easing: "cubic-bezier(0.65, 0, 0.35, 1)" });
    }
    setTimeout(() => this.mode !== "title" && hud.show(true), this.calm ? 0 : 900);
    this.town.life.start();
    this.town.life.cabinets.play();
    this.run();
  }

  // Back to the page: to the top, where the town shrinks into its picture, or to a section.
  async leave(hash, back = false) {
    if (this.mode === "title" || this.leaving) return;
    this.leaving = true;
    const { hud, canvas, stage } = this;
    hud.show(false);
    hud.card(null);
    this.near = null;
    this.input.end();
    this.input = null;
    if (this.ride) this.alight();
    this.sound.quiet();
    this.town.life.cabinets.pause();
    document.documentElement.style.overflow = "";
    document.body.style.paddingRight = "";

    if (hash) {
      history.replaceState(null, "", hash);
      document.querySelector(hash).scrollIntoView({ behavior: "instant" });
      await hud.dialog.animate({ opacity: [1, 0] }, { duration: this.calm ? 1 : 260, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" }).finished;
    } else {
      if (this.pushed && !back) history.back();
      else if (location.hash === "#town") history.replaceState(null, "", location.pathname);
      const box = stage.getBoundingClientRect();
      if (!this.calm && box.bottom > 0) {
        this.home = box;
        this.blend = { from: this.pose, t: 0, long: 0.7 };
        const cut = `inset(${box.top}px ${innerWidth - box.right}px ${innerHeight - box.bottom}px ${box.left}px)`;
        await hud.dialog.animate({ clipPath: ["inset(0px)", cut] }, { duration: 700, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" }).finished;
      }
    }
    this.pushed = false;
    this.home = null;
    this.mode = "title";
    this.blend = null;
    stage.append(canvas);
    hud.close();
    for (const a of hud.dialog.getAnimations()) a.cancel();
    this.sharp = 0;
    this.leaving = false;
    this.fit();
    this.run();
    if (hash) {
      const to = document.querySelector(hash);
      to.tabIndex = -1;
      to.focus({ preventScroll: true });
    }
  }

  // Each frame ---------------------------------------------------------------------------

  fit() {
    const box = this.canvas.parentElement?.getBoundingClientRect();
    if (!box?.width) return;
    this.wide = box.width;
    this.high = box.height;
    this.town.resize(box.width, box.height, this.mode === "title" ? Math.min(devicePixelRatio, 1.5) : this.sharp);
    this.draw(0);
  }

  run() {
    if (this.frame || this.broken) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  tick(now) {
    this.frame = 0;
    if (this.mode === "title" && (!this.seen || !this.awake)) return;
    const gap = this.last ? (now - this.last) / 1000 : 1 / 60;
    this.last = now;
    if (this.mode !== "title") this.steady(gap);
    this.draw(Math.min(0.05, gap));
    this.frame = requestAnimationFrame(this.tick);
  }

  // Give up some sharpness rather than smoothness
  steady(gap) {
    const { slow } = this;
    if (gap > 0.2) return;
    slow.sum += gap;
    if (++slow.n < 45) return;
    if (slow.sum / slow.n > 1 / 48 && this.sharp > 0.6 && !this.town.bake) {
      this.sharp = Math.max(0.6, this.sharp * 0.82);
      this.town.resize(this.wide, this.high, this.sharp);
    }
    slow.sum = slow.n = 0;
  }

  draw(dt) {
    const { town, hero } = this;
    // Hold the clock at the still's moment until the live picture has replaced it
    if (this.still) {
      dt = 0;
      if (!town.bake && !this.canvas.classList.contains("on")) {
        this.canvas.classList.add("on");
        setTimeout(() => (this.still = false), 700);
      }
    }
    this.time += dt;
    if (this.mode === "walk" && this.input && dt) this.walk(dt);
    if (dt) {
      this.glow(dt);
      const s = this.sway;
      const k = 1 - Math.exp(-dt * 2.4);
      s.x += (s.toX - s.x) * k;
      s.y += (s.toY - s.y) * k;
    }
    town.hero.update(this.ride ? this.riding() : this.mode === "title" ? this.standing() : hero, dt || 1e-4);
    this.pose = this.shoot(dt);
    this.point(this.pose);
    town.render(this.time, dt, this.mode === "title" ? 4 : 8);
  }

  standing() {
    const { x, y, z, yaw } = this.hero;
    return { x, y, z, yaw, speed: 0, vy: 0, grounded: true, lean: 0, look: -this.sway.x * 0.75 };
  }

  walk(dt) {
    const { hero, boom, hud } = this;
    const it = this.input.read();
    if (it.leave) return this.leave();
    boom.turn(it.lookX, it.lookY + it.tilt * dt * 1.8);
    if (!it.lookX && !it.lookY && !it.tilt) boom.idle += dt;
    boom.reach = MathUtils.clamp(boom.reach + it.zoom * 0.7, 4, 16);
    hud.thumb(this.input?.stick);

    if (this.ride) {
      if (it.jump && !this.wasJump) this.hop();
      else if (!this.town.life.coaster.away && this.ride.gone) this.alight();
      else this.ride.gone ||= this.town.life.coaster.away;
    } else {
      const sin = Math.sin(boom.yaw);
      const cos = Math.cos(boom.yaw);
      hero.step(dt, { x: it.x * cos - it.y * sin, z: -it.x * sin - it.y * cos }, it.jump);
      if (hero.jumped) this.sound.jump();
      if (hero.landed > 3) this.sound.land(hero.landed);
      const foot = Math.floor(this.town.hero.phase / Math.PI);
      if (foot !== this.foot && hero.grounded && hero.speed > 1.5) this.sound.step(hero.y < 0.1);
      this.foot = foot;
    }
    this.wasJump = it.jump;
    this.sound.hear(this.ride ? 0.5 : hero.gliding ? 1 : 0, this.ride ? this.town.life.coaster.speed || 0 : 0);
    boom.follow(this.ride ? this.riding() : hero, dt, it.turn, this.ride ? 3 : 1);

    // Which place is this? Stay with it a little past its edge so the card doesn't flicker.
    let near = null;
    for (const zone of this.zones) {
      if (Math.hypot(hero.x - zone.x, hero.z - zone.z) < zone.r + (zone.id === this.near ? 2.5 : 0)) near = zone.id;
    }
    if (near !== this.near) {
      this.near = near;
      hud.card(near);
      if (near && !(near in this.lit)) this.visit(near);
    }

    this.can = this.ride ? null : this.uses.find((u) => !(u.keys && hud.touch) && Math.hypot(hero.x - u.x, hero.z - u.z) < u.r && u.label());
    hud.offer(this.ride ? (hud.touch ? "Jump to hop off" : "") : this.can?.label() ?? "");
    if (it.use) this.use();
  }

  use() {
    this.can?.act();
  }

  visit(id) {
    this.lit[id] = 0;
    const count = Object.keys(this.lit).length;
    this.hud.light(id, count, TOTAL);
    this.sound.light(count);
  }

  // Signs stutter on, and the day moves along with them
  glow(dt) {
    const { town, lit } = this;
    for (const id in lit) {
      if (lit[id] > 2) continue;
      lit[id] += dt;
      town.light(id, stutter(lit[id]));
    }
    const goal = Object.keys(lit).length / TOTAL;
    if (Math.abs(goal - this.hour) < 0.0004) return;
    this.hour += (goal - this.hour) * (1 - Math.exp(-dt * 0.8));
    town.setClock(this.hour);
  }

  // Jump to a place from the list
  go(id) {
    const [x, z, toX, toZ] = STOPS[id].land;
    if (this.ride) this.ride = null;
    const y = this.ground.floor(x, z, 1);
    this.hero.put(x, y, z, Math.atan2(toX - x, toZ - z));
    this.town.hero.settle(this.hero);
    this.boom.reset(this.hero);
    this.blend = { from: this.pose, t: 0, long: this.calm ? 0 : 1.1 };
    this.near = id;
    this.hud.card(id);
    if (!(id in this.lit)) this.visit(id);
  }

  // The coaster --------------------------------------------------------------------------

  board() {
    const { coaster } = this.town.life;
    if (coaster.away) return;
    coaster.board();
    this.ride = { gone: false };
    this.hud.offer("");
    this.hud.say("On the coaster. Jump to hop off.");
  }

  riding() {
    const { coaster } = this.town.life;
    coaster.seat(this.seat);
    const { x, y, z } = this.seat;
    const d = coaster.heading;
    Object.assign(this.hero, { x, y, z });
    return { x, y, z, yaw: Math.atan2(d.x, d.z), pitch: -Math.asin(MathUtils.clamp(d.y, -1, 1)), speed: 0, vy: 0, grounded: true, sitting: true, lean: 0 };
  }

  hop() {
    const { coaster } = this.town.life;
    const { x, y, z, yaw } = this.riding();
    const d = coaster.heading;
    const v = coaster.away ? coaster.speed : 0;
    this.hero.put(x, y + 0.5, z, yaw);
    Object.assign(this.hero, { vx: d.x * v, vz: d.z * v, vy: 9 + Math.max(0, d.y * v), grounded: false, holding: true });
    this.ride = null;
    this.sound.jump();
  }

  alight() {
    this.ride = null;
    const { x, z } = spot("shortline", [-0.4, 8.7]);
    this.hero.put(x, this.ground.floor(x, z, 2), z, SITES.shortline.yaw);
    this.town.hero.settle(this.hero);
  }

  // The camera ---------------------------------------------------------------------------

  // Where to stand, what to look at, and how much the lens takes in: left, right, top and
  // bottom edges of the picture one unit away.
  shoot(dt) {
    let pose;
    if (this.mode === "title") pose = this.title({ left: 0, top: 0, width: this.wide, height: this.high }, this.wide, this.high);
    else if (this.home) pose = this.title(this.home, this.wide, this.high);
    else {
      const { boom } = this;
      const aspect = this.wide / this.high;
      const t = Math.max(half(50), half(42) / aspect);
      // The lens looks a little high, so the hero stands low in the picture and the signs fit
      pose = { at: [boom.x, boom.y, boom.z], to: [boom.at.x, boom.at.y, boom.at.z], lens: [-t * aspect, t * aspect, t * 1.24, -t * 0.76] };
    }
    const { blend } = this;
    if (!blend) return pose;
    blend.t += dt;
    if (blend.t >= blend.long) {
      this.blend = null;
      return pose;
    }
    const k = ease(blend.t / blend.long);
    const mix = (a, b) => a.map((v, i) => v + (b[i] - v) * k);
    return { at: mix(blend.from.at, pose.at), to: mix(blend.from.to, pose.to), lens: mix(blend.from.lens, pose.lens) };
  }

  // The title picture, cropped into `box` the way the page crops the still, on a canvas of
  // the given size. When the canvas is bigger than the box the picture simply carries on.
  title(box, width, height) {
    const t = TITLES[innerWidth > innerHeight ? "wide" : "tall"];
    const tall = Math.max(box.width / t.aspect, box.height);
    const x = box.left + box.width / 2;
    const y = box.top + (box.height - tall) * t.hang + tall / 2;
    const unit = (2 * half(t.fov)) / tall;
    const { x: sx, y: sy } = this.sway;
    return {
      at: [t.at[0] + sx * 1.6, t.at[1] - sy * 0.8, t.at[2]],
      to: t.to,
      lens: [-x * unit, (width - x) * unit, y * unit, (y - height) * unit],
    };
  }

  point({ at, to, lens: [l, r, t, b] }) {
    const { camera } = this.town;
    const { near, far } = camera;
    camera.position.set(...at);
    camera.lookAt(...to);
    camera.projectionMatrix.makePerspective(l * near, r * near, t * near, b * near, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  }
}
