// The page's side of the room. mount() hands back two switches: live() swaps the still at
// the top of the page for the real thing, and play() gives somebody the whole window and a
// hero to run around with.

import { MathUtils, Vector3 } from "./vendor/three.js";
import { Room } from "./build.js";
import { Boom, Ground, Walker } from "./walk.js";
import { DESK, EDGE, ROOM, START } from "./bedroom.js";
import { HANDHELDS, SITES, STATION } from "./places.js";
import { Input } from "./input.js";
import { Pace } from "./pace.js";
import { Hud } from "./hud.js";
import { Sound } from "./sound.js";
import { Confetti } from "./party.js";

export const MOMENT = 14;
// The clock runs from dusk, with the lamps on, to the galaxy lamp once every sign is lit
export const DUSK = 0.84;
const HERE = new URL("..", import.meta.url).pathname;
const TOTAL = Object.keys(SITES).length;

// The stills are this same room, photographed by room/render/stills.mjs with these cameras, at
// this moment and hour, with every sign on. So the live picture can take over unnoticed.
// `hang` is the still's object-position.
export const TITLES = {
  wide: { at: [-2, 24, 62], to: [-1.4, 13, -40], fov: 49, aspect: 16 / 9, hang: 0.42 },
  tall: { at: [-4, 25, 61.6], to: [-3.6, 12.6, -40], fov: 58, aspect: 1080 / 1240, hang: 0.5 },
};

// Where each card opens (a circle on the map, between two heights, because the floor, the
// bed and the desk lie over one another), and where you land when you jump there from the
// list: stand at `land`, facing `face`, with the camera up (or, below 0, down) by `tilt`.
const STOPS = {
  dirk: { at: [40, -30], r: 15, y: [-1, 14], land: [42, 0, -17], face: [35, -34], tilt: 0.1 },
  hiips: { at: [32, 7], r: 18, y: [-1, 24], land: [27, 0, 23], face: [37, 0], tilt: -0.03 },
  pantry: { at: [28, 29], r: 19, y: [-1, 30], land: [12, 0, 23], face: [46, 20], tilt: -0.1 },
  hotpot: { at: [-34, 10], r: 17, y: [-1, 30], land: [-27, 0, 23], face: [-41, -3], tilt: 0.02 },
  abalone: { at: [-24, -19], r: 16, y: [11, 24], land: [-10, 13, -17], face: [-30, -18], tilt: 0.1 },
  arcade: { at: [-28, 35], r: 18, y: [-1, 20], land: [-12, 0, 37.5], face: [-48, 35], tilt: -0.09 },
  shortline: { at: [40, -40], r: 14, y: [18, 32], land: [28, 19, -34], face: [42, -47], tilt: -0.12 },
};

// A point in one of the places' own coordinates, as a point in the room
const spot = (id, [x, z]) => {
  const { x: sx, z: sz, yaw } = SITES[id];
  return { x: sx + x * Math.cos(yaw) + z * Math.sin(yaw), z: sz - x * Math.sin(yaw) + z * Math.cos(yaw) };
};
const inside = (zone, p, more = 0) => p.y > zone.y[0] && p.y < zone.y[1] && Math.hypot(p.x - zone.x, p.z - zone.z) < zone.r + more;
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const half = (fov) => Math.tan((fov * Math.PI) / 360);

// A bulb coming on: two false starts, then up
const stutter = (t) => (t < 0.07 ? 0.8 : t < 0.2 ? 0.05 : t < 0.27 ? 1 : t < 0.46 ? 0.12 : Math.min(1, 0.5 + (t - 0.46) * 1.2));

// weak: there is no graphics card behind this. help() loads slow.js, for when it's slow anyway.
export async function mount(stage, { calm = false, weak = false, help = null } = {}) {
  const face = new FontFace("Minoru", `url(${HERE}type/minoru.woff2)`);
  document.fonts.add(face);
  const sheet = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `${HERE}room/room.css` });
  const styled = new Promise((done) => (sheet.onload = sheet.onerror = done));
  document.head.append(sheet);
  const [letters] = await Promise.all([fetch(`${HERE}type/name.json`).then((r) => r.json()), face.load(), styled]);
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const small = weak || Math.min(screen.width, screen.height) < 700;
  const rest = () => new Promise((done) => setTimeout(done));
  const room = await Room.build(canvas, letters, { base: HERE, rest, shadow: small ? 2048 : 4096, looks: weak ? 32 : small ? 64 : 96 });
  return new Show(stage, canvas, room, { calm, weak, help });
}

class Show {
  constructor(stage, canvas, room, options) {
    Object.assign(this, { stage, canvas, room }, options);
    this.mode = "title";
    this.time = MOMENT;
    this.hour = DUSK;
    this.house = 1; // the signs are all on in the title picture, and go out when you come in
    this.lit = {}; // seconds since each sign was switched on
    this.awake = false; // whether the title picture should move
    this.seen = true;
    this.sway = { x: 0, y: 0, toX: 0, toY: 0 };
    this.shift = { x: 0, y: 0 }; // how far the picture moves over to make room for the card
    this.pose = null;

    const { kit, life, screens } = room;
    this.ground = new Ground([kit, life.kit, screens.kit], EDGE);
    this.ground.movers = life.movers;
    this.hero = new Walker(this.ground, START.x, START.y, START.z, START.yaw);
    // The steam off the back of the pot holds you up
    this.hero.lifts.push({ ...spot("hotpot", [0, -5.6]), r: 3.5, from: 7, top: 30 });
    this.boom = new Boom(this.ground);
    this.boom.reset(this.hero);
    room.hero.settle(this.hero);
    this.party = new Confetti();
    room.scene.add(this.party.mesh);

    this.sound = new Sound();
    this.seat = new Vector3();
    this.zones = Object.entries(STOPS).map(([id, { at: [x, z], r, y }]) => ({ id, x, z, r, y }));
    this.uses = this.things();
    room.setClock(DUSK);
    for (const id in room.lit) room.light(id, 1);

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

  // Everything E works on
  things() {
    const open = (path) => () => window.open(`${HERE}${path}`, "_blank", "noopener");
    const games = {
      recoil: { label: "Play Recoil Ascent", act: open("play/recoil-ascent/") },
      dungeon: { label: "Play Dungeon Crawler", act: open("play/dungeon-crawler/") },
      dodge: { label: "Play Dodge the lasers", act: () => this.leave("#arcade") },
    };
    const handhelds = HANDHELDS.map(({ id, x, z }) => ({ ...spot("arcade", [x, z + 2.8]), r: 3, y: [-1, 5], ...games[id] }));
    const head = this.room.piper.head.getWorldPosition(new Vector3());
    const { coaster } = this.room.life;
    return [
      ...handhelds,
      { x: STATION.x, z: STATION.z, r: 6.8, y: [19.5, 24], label: "Ride the coaster", off: () => coaster.away, act: () => this.board() },
      { x: head.x, z: head.z, r: 5.5, y: [11, 20], label: "Pet Piper", act: () => this.pet() },
    ];
  }

  // The live title picture ---------------------------------------------------------------

  // Draw behind the still until the sky's light is in, then fade over it.
  live() {
    this.awake = !this.calm;
    this.stage.parentElement.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const box = this.stage.getBoundingClientRect();
      this.sway.toX = MathUtils.clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1, 1);
      this.sway.toY = MathUtils.clamp(((e.clientY - box.top) / box.height) * 2 - 1, -1, 1);
    });
    // Play may have been pressed first; leave() puts the picture back then
    if (this.mode !== "title") return;
    this.stage.append(this.canvas);
    this.fit();
    this.still = true;
    this.run();
  }

  // The whole window ---------------------------------------------------------------------

  play() {
    if (this.broken) throw new Error("The graphics card was lost");
    if (this.mode !== "title") return;
    this.mode = "walk";
    this.still = false;
    const root = document.documentElement;
    const box = this.stage.getBoundingClientRect();
    this.blend = { from: this.title(box, innerWidth, innerHeight), t: 0, long: this.calm ? 0 : 1.9 };

    if (!this.hud) this.makeHud();
    const { hud } = this;

    // Keep the page from jumping sideways when its scroll bar goes
    document.body.style.paddingRight = `${innerWidth - root.clientWidth}px`;
    root.style.overflow = "hidden";
    if (location.hash !== "#room") {
      history.pushState(null, "", "#room");
      this.pushed = true;
    }
    this.canvas.classList.add("on");
    hud.open(this.canvas);
    this.input = new Input(window, hud.view, { onUsed: (what) => hud.used(what), onHold: (held) => (this.boom.patience = held ? 3.5 : 1.1) });
    this.input.hold();
    // As sharp as it ended up last time, if they've been in before
    const most = Math.min(devicePixelRatio, 2);
    this.pace = new Pace(most, this.pace?.sharp ?? (this.weak ? 0.45 : most));
    this.sharp = this.pace.sharp;
    this.stuck = 0;
    this.safe = [{ x: START.x, y: START.y, z: START.z }];
    this.anchor = { x: this.hero.x, z: this.hero.z };
    this.fit();
    if (!this.calm) {
      const cut = `inset(${box.top}px ${innerWidth - box.right}px ${innerHeight - box.bottom}px ${box.left}px)`;
      hud.dialog.animate({ clipPath: [cut, "inset(0px)"] }, { duration: 760, easing: "cubic-bezier(0.65, 0, 0.35, 1)" });
    }
    setTimeout(() => this.mode !== "title" && hud.show(true), this.calm ? 0 : 900);
    this.room.screens.play();
    if (this.sound.loud) this.sound.on();
    this.run();
  }

  makeHud() {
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
    this.hud.dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      // The Escape that lets go of the mouse doesn't leave as well
      if (this.input?.holding || performance.now() - (this.input?.freed ?? -1e4) < 250) return this.input?.free();
      this.leave();
    });
    // A browser may shut a dialog by itself on a second Escape
    this.hud.dialog.addEventListener("close", () => this.mode !== "title" && this.leave());
    addEventListener("popstate", () => this.mode !== "title" && this.leave(null, true));
    // No hum from a tab nobody is looking at
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.sound.quiet();
      else if (this.sound.loud && this.mode !== "title") this.sound.on();
    });
  }

  // Back to the page: to the top, where the room shrinks into its picture, or to a section.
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
    this.room.screens.pause();
    this.party.clear();
    document.documentElement.style.overflow = "";
    document.body.style.paddingRight = "";

    if (hash) {
      history.replaceState(null, "", hash);
      document.querySelector(hash).scrollIntoView({ behavior: "instant" });
      await hud.dialog.animate({ opacity: [1, 0] }, { duration: this.calm ? 1 : 260, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" }).finished;
    } else {
      if (this.pushed && !back) history.back();
      else if (location.hash === "#room") history.replaceState(null, "", location.pathname + location.search);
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
    this.shift.x = this.shift.y = 0;
    stage.append(canvas);
    // Cancelled while the dialog is still on the page, or they would still hold next time
    for (const a of hud.dialog.getAnimations()) a.cancel();
    hud.close();
    this.sharp = 0;
    this.leaving = false;
    this.lights(1);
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
    this.room.resize(box.width, box.height, this.mode === "title" ? Math.min(devicePixelRatio, 1.5) : this.sharp);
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

  // Give up some sharpness rather than smoothness. Working out the sky slows anybody down for
  // a moment, so that doesn't count, and nobody is told anything during the opening.
  steady(gap) {
    const { pace, room } = this;
    if (room.bake) return pace.fresh();
    if (pace.frame(gap)) room.resize(this.wide, this.high, (this.sharp = pace.sharp));
    if (this.blend) pace.late = 0;
    if (pace.late > 4 && this.help) this.nudge();
  }

  // As blurry as it goes and still slow: say, once, that there's usually something to be done
  async nudge() {
    const { help, hud } = this;
    let held;
    this.help = null;
    const slow = await help().catch(() => null);
    if (!slow || this.mode === "title" || this.leaving) return;
    slow.nudge(hud.over, {
      stop: () => {
        held = this.input?.holding;
        this.input?.free();
        cancelAnimationFrame(this.frame);
        this.frame = 0;
      },
      go: () => {
        if (this.mode === "title") return;
        hud.grab();
        if (held) this.input?.hold();
        this.run();
      },
    });
  }

  draw(dt) {
    const { room, hero } = this;
    // Hold the clock at the still's moment until the live picture has replaced it
    if (this.still) {
      dt = 0;
      if (!room.bake && !this.canvas.classList.contains("on")) {
        this.canvas.classList.add("on");
        setTimeout(() => (this.still = false), 700);
      }
    }
    this.time += dt;
    if (this.mode === "walk" && this.input && dt) this.walk(dt);
    if (dt) {
      this.glow(dt);
      this.party.update(dt);
      const k = 1 - Math.exp(-dt * 2.4);
      const s = this.sway;
      s.x += (s.toX - s.x) * k;
      s.y += (s.toY - s.y) * k;
    }
    room.hero.wear(this.near);
    room.hero.update(this.ride ? this.riding() : this.mode === "title" ? this.standing() : hero, dt || 1e-4);
    this.pose = this.shoot(dt);
    this.point(this.pose);
    this.fade(dt);
    room.render(this.time, dt, this.mode === "title" ? 4 : 8);
  }

  // With no room left behind you the camera ends up in the hood, so the hero makes way for it
  fade(dt) {
    const { uSeen } = this.room.uniforms;
    if (!uSeen) return;
    const [x, y, z] = this.pose.at;
    const { position } = this.room.hero.group;
    const far = Math.hypot(x - position.x, y - position.y - 1.25, z - position.z);
    if (far < 0.8) this.hidden = true;
    else if (far > 1.1) this.hidden = false;
    uSeen.value = MathUtils.clamp(uSeen.value + (this.hidden ? -dt : dt) * 9, 0, 1);
  }

  standing() {
    const { x, y, z, yaw } = this.hero;
    return { x, y, z, yaw, speed: 0, vy: 0, grounded: true, lean: 0, look: -this.sway.x * 0.75 };
  }

  walk(dt) {
    const { hero, boom, hud } = this;
    const it = this.input.read();
    if (it.leave) return this.leave();
    const story = it.read && hud.shown?.querySelector(".walk-story");
    if (story) return story.click();
    if (it.lookX || it.lookY || it.tilt) boom.turn(it.lookX, it.lookY + it.tilt * dt * 1.8);
    boom.reach = MathUtils.clamp(boom.reach + it.zoom * 0.7, 4, 16);
    hud.thumb(this.input?.stick);

    if (this.ride) {
      if (it.jump && !this.wasJump) this.hop();
      else if (!this.room.life.coaster.away && this.ride.gone) this.alight();
      else this.ride.gone ||= this.room.life.coaster.away;
    } else {
      const sin = Math.sin(boom.yaw);
      const cos = Math.cos(boom.yaw);
      const want = { x: it.x * cos - it.y * sin, z: -it.x * sin - it.y * cos };
      hero.step(dt, want, it.jump);
      if (hero.jumped) this.sound.jump();
      if (hero.landed > 3) this.sound.land(hero.landed);
      const foot = Math.floor(this.room.hero.phase / Math.PI);
      // Cloth everywhere but up on the desk and the shelves
      if (foot !== this.foot && hero.grounded && hero.speed > 1.5) this.sound.step(hero.y < 17);
      this.foot = foot;
      this.rescue(dt, Math.hypot(want.x, want.z) > 0.5);
    }
    // His keyboard goes down under your feet, and plays
    for (const column of this.room.life.feel(this.ride ? this.riding() : hero)) this.sound.key(column);
    this.wasJump = it.jump;
    const { coaster } = this.room.life;
    this.sound.hear(this.ride ? 0.5 : hero.gliding ? 1 : 0, this.ride ? coaster.speed : 0);
    boom.follow(this.ride ? this.riding() : hero, dt, it.turn, this.ride ? 3 : 1);

    // Which place is this? Stay with it a little past its edge so the card doesn't flicker.
    const at = this.ride ? this.riding() : hero;
    let near = this.zones.find((zone) => zone.id === this.near && inside(zone, at, 2.5))?.id ?? null;
    near ??= this.zones.find((zone) => inside(zone, at))?.id ?? null;
    if (near !== this.near) {
      this.near = near;
      hud.card(near);
      if (near && !(near in this.lit)) this.visit(near);
    }

    this.can = this.ride ? null : this.uses.find((u) => !u.off?.() && inside(u, hero));
    hud.offer(this.ride ? (hud.touch ? "Jump to hop off" : "Space to hop off") : this.can?.label ?? "");
    if (it.use) this.use();
  }

  // Nobody stays stuck: if you have left the room, or have been pushing for three seconds
  // without getting anywhere, you go back to the last good bit of ground.
  rescue(dt, pushing) {
    const { hero, safe } = this;
    const last = safe[safe.length - 1];
    const out = !(hero.y > -1 && hero.y < ROOM.high);
    if (hero.grounded && hero.y > -1 && Math.hypot(hero.x - last.x, hero.z - last.z) > 4) {
      safe.push({ x: hero.x, y: hero.y, z: hero.z });
      if (safe.length > 4) safe.shift();
    }
    if (!pushing || Math.hypot(hero.x - this.anchor.x, hero.z - this.anchor.z) > 0.6) {
      this.anchor = { x: hero.x, z: hero.z };
      this.stuck = 0;
    } else this.stuck += dt;
    if (!out && this.stuck < 3) return;
    const back = [...safe].reverse().find((p) => Math.hypot(hero.x - p.x, hero.z - p.z) > 3) ?? safe[0];
    this.place(back.x, back.y, back.z, hero.yaw);
    this.stuck = 0;
  }

  place(x, y, z, yaw) {
    this.hero.put(x, y, z, yaw);
    this.room.hero.settle(this.hero);
    this.boom.reset(this.hero);
  }

  use() {
    this.can?.act();
  }

  pet() {
    this.room.piper.pet();
    this.sound.pet();
    this.hud.say("You pet Piper.");
  }

  visit(id) {
    this.lit[id] = 0;
    const count = Object.keys(this.lit).length;
    this.hud.light(id, count, TOTAL);
    this.sound.light(count);
    if (count === TOTAL) this.ending = 1.4; // once the last sign has finished stuttering on
  }

  // The signs nobody has switched on yet, all together
  lights(on) {
    if (on === this.house) return;
    this.house = on;
    for (const id in this.room.lit) if (!(id in this.lit)) this.room.light(id, on);
  }

  // Signs stutter on, and the night moves along with them
  glow(dt) {
    const { room, lit } = this;
    if (this.ending > 0 && this.mode === "walk" && (this.ending -= dt) <= 0) {
      if (!this.calm) this.party.drop(this.hero, this.ground);
      this.sound.tune();
      this.hud.finale();
    }
    this.lights(MathUtils.clamp(this.house + (this.mode === "title" || this.home ? dt : -dt) * 1.6, 0, 1));
    for (const id in lit) {
      if (lit[id] > 2) continue;
      lit[id] += dt;
      room.light(id, stutter(lit[id]));
    }
    const goal = DUSK + ((1 - DUSK) * Object.keys(lit).length) / TOTAL;
    if (Math.abs(goal - this.hour) < 0.0004) return;
    this.hour += (goal - this.hour) * (1 - Math.exp(-dt * 0.8));
    room.setClock(this.hour);
  }

  // Jump to a place from the list
  go(id) {
    const { land: [x, high, z], face: [toX, toZ], tilt } = STOPS[id];
    this.ride = null;
    const from = this.pose;
    this.place(x, this.ground.floor(x, z, high + 2), z, Math.atan2(toX - x, toZ - z));
    this.boom.pitch = tilt;
    this.boom.place(1);
    this.safe = [{ x, y: this.hero.y, z }];
    this.blend = { from, t: 0, long: this.calm ? 0 : 1.1 };
    this.near = id;
    this.hud.card(id);
    if (!(id in this.lit)) this.visit(id);
    this.input?.hold();
  }

  // The coaster --------------------------------------------------------------------------

  board() {
    const { coaster } = this.room.life;
    if (coaster.away) return;
    coaster.board();
    this.ride = { gone: false };
    this.hud.say("On the coaster. Jump to hop off.");
  }

  riding() {
    const { coaster } = this.room.life;
    coaster.seat(this.seat);
    const { x, y, z } = this.seat;
    const d = coaster.heading;
    Object.assign(this.hero, { x, y, z });
    return { x, y, z, yaw: Math.atan2(d.x, d.z), pitch: -Math.asin(MathUtils.clamp(d.y, -1, 1)), speed: 0, vy: 0, grounded: true, sitting: true, lean: 0 };
  }

  hop() {
    const { coaster } = this.room.life;
    const { x, y, z, yaw } = this.riding();
    const d = coaster.heading;
    const v = coaster.away ? coaster.speed : 0;
    this.hero.put(x, y + 0.5, z, yaw);
    Object.assign(this.hero, { vx: d.x * v, vz: d.z * v, vy: 9 + Math.max(0, d.y * v), grounded: false, holding: true });
    this.ride = null;
    this.sound.jump();
  }

  // Back onto the platform
  alight() {
    this.ride = null;
    const { x, z } = STATION;
    this.hero.put(x, this.ground.floor(x, z, DESK.top + 2), z, 0);
    this.room.hero.settle(this.hero);
  }

  // The camera ---------------------------------------------------------------------------

  // Where to stand, what to look at, and how much the lens takes in: left, right, top and
  // bottom edges of the picture one unit away.
  shoot(dt) {
    let pose;
    if (this.mode === "title") pose = this.title({ left: 0, top: 0, width: this.wide, height: this.high }, this.wide, this.high);
    else if (this.home) pose = this.title(this.home, this.wide, this.high);
    else {
      const { boom, shift } = this;
      const aspect = this.wide / this.high;
      const t = Math.max(half(50), half(42) / aspect);
      // Slide the lens so the hero stays in the middle of whatever the card leaves free
      const card = this.hud.covers();
      const k = 1 - Math.exp(-dt * 5);
      shift.x += (card.side / this.wide - shift.x) * k;
      shift.y += (card.sheet / this.high - shift.y) * k;
      const sx = shift.x * t * aspect;
      const sy = shift.y * t;
      // The lens looks a little high, so the hero stands low in the picture and the signs fit
      pose = { at: [boom.x, boom.y, boom.z], to: Object.values(boom.to ?? boom.at), lens: [-t * aspect + sx, t * aspect + sx, t * 1.24 - sy, -t * 0.76 - sy] };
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
      at: [t.at[0] + sx * 0.9, t.at[1] - sy * 0.45, t.at[2]],
      to: t.to,
      lens: [-x * unit, (width - x) * unit, y * unit, (y - height) * unit],
    };
  }

  point({ at, to, lens: [l, r, t, b] }) {
    const { camera } = this.room;
    // From the far side of the room, a glass and the phone behind it are only told apart if
    // nothing is measured from right up against the lens
    const near = this.mode === "title" ? 4 : camera.near;
    const { far } = camera;
    camera.position.set(...at);
    camera.lookAt(...to);
    camera.projectionMatrix.makePerspective(l * near, r * near, t * near, b * near, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  }
}
