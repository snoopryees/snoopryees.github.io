// Everything in his bedroom that moves by itself. The screens are in screens.js.

import { CanvasTexture, CatmullRomCurve3, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, Quaternion, Vector3 } from "./vendor/three.js";
import { Kit, dice, paint } from "./kit.js";
import { toGeometry } from "./mesh.js";
import { CIRCUIT, pictureMaterial, worldMaterial } from "./light.js";
import { RUG, duvetAt } from "./bedroom.js";
import { KEYS } from "./desk.js";
import { BOARD, FANS, POT, SITES, STATION, WAIT, cups, phone } from "./places.js";
import { TAU, black, ring, steel } from "./props.js";

// Scratch space, so nothing is made afresh every frame
const M = new Matrix4();
const Q = new Quaternion();
const P = new Vector3();
const F = new Vector3();
const G = new Vector3();
const R = new Vector3();
const U = new Vector3();
const S = new Vector3();

function shape(build) {
  const kit = new Kit(null);
  build(kit);
  return toGeometry(kit);
}

function model(material, build) {
  const mesh = new Mesh(shape(build), material);
  mesh.frustumCulled = false;
  return mesh;
}

function copies(material, count, build) {
  const mesh = new InstancedMesh(shape(build), material, count);
  mesh.frustumCulled = false;
  return mesh;
}

// Something standing at one of the places, in that place's own coordinates.
function at(id) {
  const group = new Group();
  group.position.set(SITES[id].x, 0, SITES[id].z);
  group.rotation.y = SITES[id].yaw;
  return group;
}

// A colour wheel, worked out once
const RAINBOW = Array.from({ length: 48 }, (_, i) =>
  [0, 8, 4].map((n) => {
    const k = (n + i / 4) % 12;
    return Math.round(255 * (0.62 - 0.38 * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  }),
);

// Shortline's coaster -------------------------------------------------------------------

// The phone runs the app's rule: the wait has to come in at or under your maximum twice in
// a row before it tells you to go. Only then does the train leave.
const WAITS = [55, 45, 40, 30, 35, 25, 20];
const MOST = 30;

const APART = 3.05; // from one car's middle to the next
const LIFT = 4; // the chain's speed
const OVER = 7; // speed over the top
const FASTEST = 28;
const BRAKE = 11;

const navy = paint("#14225e", "plastic", 3);
const blue = paint("#2f74ff", "plastic", 3);
const yellow = paint("#ffcd36", "plastic", 3);
const red = paint("#fb4a3c", "plastic", 3);
const chalk = paint("#f4f6ff", "plastic", 3);

// Chassis and four wheels, sitting on rails 1.2 apart
function running(k) {
  k.slab(0, 0.45, 0, 1.45, 0.2, 2.4, 0.08, navy);
  for (const x of [-0.6, 0.6]) for (const z of [-0.78, 0.78]) {
    k.tip(x, 0.43, z, { roll: Math.PI / 2 }, (w) => w.drum(0, -0.11, 0, 0.26, 0.26, 0.22, 16, chalk, { bottom: true }));
    k.ball(x + Math.sign(x) * 0.13, 0.43, z, 0.07, 0.11, 0.11, blue, { rows: 5, cols: 8 });
  }
}

// The one with the face: a rounded nose, two headlamp eyes, a smile and a bubble of a windscreen
function frontCar(k) {
  running(k);
  k.sculpt([-1.15, 0.5, -1.5], [1.15, 1.55, 1.5], 0.09, (x, y, z) => {
    const box = Math.hypot(Math.max(0, Math.abs(x) - 0.7), Math.max(0, Math.abs(y - 0.96) - 0.13), Math.max(0, Math.abs(z + 0.3) - 0.8)) - 0.25;
    const nose = (Math.hypot(x / 0.95, (y - 0.94) / 0.46, (z - 0.45) / 0.9) - 1) * 0.46;
    const join = Math.max(0, 0.2 - Math.abs(box - nose)) / 0.2;
    return Math.max(Math.min(box, nose) - join * join * 0.05, 0.6 - y);
  }, yellow);
  k.ball(0, 1.32, -0.08, 0.68, 0.56, 0.62, paint("#2c5fb0", "glass", 3), { rows: 12, cols: 20 });
  k.tube(Array.from({ length: 28 }, (_, i) => [Math.sin((i / 28) * TAU) * 0.69, 1.37, Math.cos((i / 28) * TAU) * 0.63 - 0.08]), 0.07, 6, blue, { closed: true });
  for (const x of [-0.42, 0.42]) {
    k.ball(x, 1.04, 1.19, 0.2, 0.2, 0.12, paint("#fff3c4", "plain", 1, { glow: CIRCUIT.eyes }), { rows: 8, cols: 12 });
    k.tube(Array.from({ length: 16 }, (_, i) => [x + Math.cos((i / 16) * TAU) * 0.22, 1.04 + Math.sin((i / 16) * TAU) * 0.22, 1.2]), 0.055, 6, navy, { closed: true });
    k.ball(x * 0.95, 1.06, 1.3, 0.07, 0.08, 0.04, navy, { rows: 5, cols: 8 });
  }
  k.tube(Array.from({ length: 11 }, (_, i) => {
    const s = i / 5 - 1;
    return [s * 0.36, 0.73 + s * s * 0.1, 1.31 - s * s * 0.05];
  }), 0.045, 6, red, { ends: true });
  // The red stripe off the logo, and its raised back
  for (const s of [-1, 1]) k.tube([[s * 0.95, 0.96, -1.15], [s * 0.96, 0.96, 0.2], [s * 0.9, 0.95, 0.66], [s * 0.75, 0.93, 0.98]], 0.065, 6, red, { ends: true });
  k.slab(0, 1.05, -1.1, 1.6, 0.85, 0.32, 0.15, yellow);
  k.slab(0, 1.72, -1.1, 1.64, 0.2, 0.36, 0.09, blue);
}

// An open car with a bench, and the coupling to the one in front
function openCar(k) {
  running(k);
  k.slab(0, 0.6, 0, 1.85, 0.16, 2.6, 0.07, yellow);
  for (const s of [-1, 1]) {
    k.slab(s * 0.83, 0.62, 0, 0.24, 0.7, 2.6, 0.11, yellow);
    k.slab(0, 0.62, s * 1.22, 1.9, 0.7, 0.24, 0.11, yellow);
    k.tube([[s * 0.95, 0.94, -1.15], [s * 0.95, 0.94, 1.15]], 0.06, 6, red, { ends: true });
  }
  const corner = [[0.83, 1.22], [0.83, -1.22], [-0.83, -1.22], [-0.83, 1.22]];
  k.tube(corner.flatMap(([x, z], i) => Array.from({ length: 5 }, (_, j) => {
    const a = ((i + j / 4) * Math.PI) / 2;
    return [x - Math.sign(x) * 0.12 + Math.sin(a) * 0.12, 1.33, z - Math.sign(z) * 0.12 + Math.cos(a) * 0.12];
  })), 0.09, 6, blue, { closed: true });
  k.slab(0, 0.72, -0.45, 1.46, 0.3, 0.66, 0.13, blue);
  k.slab(0, 0.72, -0.92, 1.46, 1.12, 0.26, 0.12, blue);
  k.tube([[-0.8, 1.3, 0.42], [-0.6, 1.52, 0.42], [0.6, 1.52, 0.42], [0.8, 1.3, 0.42]], 0.06, 6, steel);
  k.tube([[0, 0.55, 1.25], [0, 0.55, 1.75]], 0.09, 8, steel);
  k.ball(0, 0.55, 1.75, 0.15, 0.15, 0.15, navy, { rows: 5, cols: 8 });
}

class Coaster {
  constructor(uniforms, curve) {
    this.curve = curve;
    this.length = curve.getLength();
    const material = worldMaterial(uniforms);
    this.front = model(material, frontCar);
    this.front.matrixAutoUpdate = false;
    this.rest = copies(worldMaterial(uniforms, { INSTANCED: "" }), 3, openCar);
    this.cars = [0, 1, 2, 3].map(() => new Matrix4());

    // The front car stops where the whole train stands level with the middle of the platform
    this.stop = 0;
    while (curve.getPointAt(this.stop / this.length, P).x > STATION.x - 1.5 * APART) this.stop += 0.1;
    this.peak = this.stop;
    this.high = 0;
    for (let s = this.stop; s < this.stop + this.length; s += 0.5) {
      const { y } = curve.getPointAt((s % this.length) / this.length, P);
      if (y > this.high) [this.peak, this.high] = [s, y];
    }
    let low = this.high;
    for (let i = 0; i < 200; i++) low = Math.min(low, curve.getPointAt(i / 200, P).y);
    this.gravity = (FASTEST * FASTEST - OVER * OVER) / (2 * (this.high - low));

    this.s = this.stop;
    this.clock = 0;
    this.wait = 0;
    this.step = 0;
    this.away = false;
    this.speed = 0;
    this.heading = new Vector3(-1, 0, 0);
    this.group = new Group();
    this.group.add(this.front, this.rest, this.screen(uniforms));
    this.place();
  }

  // The picture on the phone. It only redraws when what it says changes.
  screen(uniforms) {
    const canvas = document.createElement("canvas");
    canvas.width = 390;
    canvas.height = 740;
    this.ctx = canvas.getContext("2d");
    this.map = new CanvasTexture(canvas);
    this.map.anisotropy = 8;
    this.map.minFilter = LinearMipmapLinearFilter;
    this.map.magFilter = LinearFilter;
    this.write();
    document.fonts.load("40px Minoru").then(() => this.write()).catch(() => {});
    return model(pictureMaterial(uniforms, this.map, 0.9), (k) => {
      k.at(WAIT.x, WAIT.y, WAIT.z, WAIT.yaw, (s) => s.tip(0, 0, 0, { pitch: WAIT.lean }, (t) => t.patch([-WAIT.w / 2, 0.21, 0.262], [WAIT.w, 0, 0], [0, WAIT.h, 0], paint("#ffffff"), { fit: true, grain: 9 })));
    });
  }

  write() {
    const { ctx } = this;
    const go = this.ready();
    const now = WAITS[this.step];
    const say = (text, size, y, ink, wide = 340) => {
      ctx.font = `${size}px Minoru, sans-serif`;
      ctx.fillStyle = ink;
      ctx.fillText(text, 195, y, wide);
    };
    const box = (x, y, w, h, r, ink) => {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
    };
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = go ? "#ffcd36" : "#eef3ff";
    ctx.fillRect(0, 0, 390, 740);
    if (!go) box(0, -40, 390, 176, 40, "#2f74ff");
    say("Desk Coaster", 60, 92, go ? "#14225e" : "#ffffff");
    if (go) {
      say("Go", 250, 360, "#14225e");
      say("now", 200, 525, "#14225e");
      box(45, 600, 300, 90, 45, "#14225e");
      say(`${now} min wait`, 46, 662, "#ffffff", 260);
    } else {
      say("Wait now", 44, 208, "#5d6b9c");
      say(String(now), 310, 462, "#14225e");
      say("minutes", 50, 530, "#5d6b9c");
      // One dot for each check in a row that came in under the limit
      const under = now <= MOST ? 1 : 0;
      for (let i = 0; i < 2; i++) box(153 + i * 52, 562, 32, 32, 16, i < under ? "#fb4a3c" : "#c6d0ee");
      box(24, 628, 342, 84, 30, "#14225e");
      say(`Tell me under ${MOST} min`, 36, 682, "#ffffff", 300);
    }
    this.map.needsUpdate = true;
  }

  ready() {
    return this.step > 0 && WAITS[this.step] <= MOST && WAITS[this.step - 1] <= MOST;
  }

  // Somebody got in, so skip the rest of the wait
  board() {
    this.step = WAITS.length - 1;
    this.wait = 0.9;
    this.write();
  }

  // Where to sit, in the first open car
  seat(out) {
    return out.set(0, 0.74, -0.42).applyMatrix4(this.cars[1]);
  }

  update(time, dt) {
    this.wait += dt;
    if (this.away) this.ride(dt);
    else if (this.wait > (this.ready() ? 2.2 : 3)) {
      this.wait = 0;
      if (this.ready()) this.away = true;
      else {
        this.step++;
        this.write();
      }
    }
    this.place();
  }

  // Dragged up to the top by the chain, then left to gravity until the station brakes
  ride(dt) {
    this.clock += dt;
    let aim = LIFT * (1 + 0.45 * Math.sin(this.clock * 15));
    let least = 0;
    if (this.s >= this.peak) {
      least = OVER;
      const { y } = this.curve.getPointAt((this.s % this.length) / this.length, P);
      aim = Math.sqrt(OVER * OVER + 2 * this.gravity * Math.max(0, this.high - y));
    }
    const left = this.stop + this.length - this.s;
    this.speed = Math.max(least, this.speed + (aim - this.speed) * Math.min(1, dt * 5));
    this.speed = Math.min(this.speed, Math.sqrt(2 * BRAKE * Math.max(0, left)) + 0.4);
    this.s += this.speed * dt;
    if (this.s < this.stop + this.length - 0.02) return;
    this.s = this.stop;
    this.speed = 0;
    this.clock = 0;
    this.away = false;
    this.wait = 0;
    this.step = 0;
    this.write();
  }

  // Each car leans the same way the track does (see track() in places.js)
  place() {
    for (let i = 0; i < 4; i++) {
      const u = ((((this.s - i * APART) / this.length) % 1) + 1) % 1;
      this.curve.getPointAt(u, P);
      this.curve.getTangentAt(u, F);
      this.curve.getTangentAt((u + 0.012) % 1, G);
      if (!i) this.heading.copy(F);
      R.set(-F.z, 0, F.x).normalize();
      const bank = (G.x - F.x) * R.x + (G.z - F.z) * R.z;
      U.set(0, 1, 0).addScaledVector(R, bank * 1.6);
      R.crossVectors(U, F).normalize();
      U.crossVectors(F, R).normalize();
      this.cars[i].makeBasis(R, U, F).setPosition(P);
      if (i) this.rest.setMatrixAt(i - 1, this.cars[i]);
    }
    this.front.matrix.copy(this.cars[0]);
    this.front.matrixWorldNeedsUpdate = true;
    this.rest.instanceMatrix.needsUpdate = true;
  }
}

// Abalone -------------------------------------------------------------------------------

const BALL = 0.72;
const REST = BOARD.top + 0.28; // a marble's middle when it sits in a cup

class Marbles {
  constructor(uniforms) {
    this.group = at("abalone");
    const material = worldMaterial(uniforms, { INSTANCED: "", SHINY: "" });
    this.sets = ["#23252f", "#f4f1ea"].map((color) => {
      const set = copies(material, 14, (k) => k.ball(0, 0, 0, BALL, BALL, BALL, paint(color), { rows: 14, cols: 20 }));
      this.group.add(set);
      return set;
    });
    // The standard opening, black nearest you: two full rows and three in the next
    const row = BOARD.step * 0.866;
    this.pieces = cups()
      .filter(([x, z]) => Math.abs(z) > row * 2.5 || (Math.abs(z) > row * 1.5 && Math.abs(x) < BOARD.step * 1.5))
      .map(([x, z]) => ({ side: z > 0 ? 0 : 1, cell: -1, x, y: REST, z, fx: x, fy: REST, fz: z, tx: x, ty: REST, tz: z, hop: 0 }));
    this.wait = 2.5;
    this.busy = false;
    this.moving = 0;
    this.span = 1;
    this.state = null;
    this.place();
  }

  // The rules and the search come along only once the room is up, and only the once.
  start() {
    return (this.loading ??= this.load());
  }

  async load() {
    try {
      this.engine = await import("../play/abalone/engine.js");
      this.deal("standard");
    } catch (error) {
      console.warn("The marbles stay at their opening:", error.message);
    }
  }

  // Send every marble to the nearest free spot of its colour in a fresh game
  deal(layout) {
    const { newGame, cells } = this.engine;
    this.state = newGame(layout);
    this.lost = [0, 0];
    const free = new Set(this.pieces);
    this.state.board.forEach((who, cell) => {
      if (!who) return;
      const [x, z] = [cells[cell].px * BOARD.step, cells[cell].py * BOARD.step];
      let best = null;
      for (const p of free) if (p.side === who - 1 && (!best || Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z))) best = p;
      free.delete(best);
      const far = Math.hypot(best.x - x, best.z - z);
      Object.assign(best, { cell, tx: x, ty: REST, tz: z, hop: far > 0.1 ? 1.5 + far * 0.2 : 0 });
    });
    this.roll(1.2);
  }

  roll(span) {
    for (const p of this.pieces) Object.assign(p, { fx: p.x, fy: p.y, fz: p.z });
    this.span = span;
    this.moving = 1;
    this.wait = 1.1;
  }

  think() {
    this.busy = true;
    if (this.state.ply < 2) {
      const all = this.engine.legalMoves(this.state);
      return this.play(all[Math.floor(Math.random() * all.length)]);
    }
    if (!this.worker) {
      this.worker = new Worker(new URL("../play/abalone/worker.js", import.meta.url), { type: "module" });
      this.worker.onmessage = ({ data }) => this.play(data.move);
      this.worker.onerror = () => (this.broken = true);
    }
    this.worker.postMessage({ state: this.state, options: { timeMs: 160, maxDepth: 4 } });
  }

  play(move) {
    const { applyMove, cells } = this.engine;
    const moved = [...move.cells, ...move.pushed].map((cell) => this.pieces.find((p) => p.cell === cell));
    for (const p of this.pieces) p.hop = 0;
    for (const p of moved) {
      const to = cells[p.cell].neighbors[move.dir];
      p.cell = to;
      if (to < 0) this.drop(p);
      else Object.assign(p, { tx: cells[to].px * BOARD.step, tz: cells[to].py * BOARD.step });
    }
    this.state = applyMove(this.state, move);
    this.roll(0.6);
    this.busy = false;
  }

  // Over the rim and onto the duvet, in a row of its own colour beside the tray
  drop(p) {
    const n = this.lost[p.side]++;
    const x = (p.side ? -1 : 1) * (BOARD.radius + 2.2);
    const z = -3.9 + n * (BALL * 2 + 0.1);
    Object.assign(p, { tx: x, ty: duvetAt(SITES.abalone.x + x, SITES.abalone.z + z) + BALL, tz: z, hop: 2 + Math.hypot(x - p.x, z - p.z) * 0.18 });
  }

  update(time, dt) {
    if (this.moving > 0) {
      this.moving = Math.max(0, this.moving - dt / this.span);
      const k = 1 - this.moving;
      const e = k * k * (3 - 2 * k);
      for (const p of this.pieces) {
        p.x = p.fx + (p.tx - p.fx) * e;
        p.z = p.fz + (p.tz - p.fz) * e;
        p.y = p.fy + (p.ty - p.fy) * e + p.hop * 4 * e * (1 - e);
      }
      return this.place();
    }
    if (!this.state || this.broken || this.busy) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.state.winner) {
      const { LAYOUTS } = this.engine;
      this.deal(LAYOUTS[Math.floor(Math.random() * LAYOUTS.length)]);
    } else this.think();
  }

  place() {
    let black = 0;
    let white = 0;
    for (const p of this.pieces) this.sets[p.side].setMatrixAt(p.side ? white++ : black++, M.makeTranslation(p.x, p.y, p.z));
    for (const set of this.sets) set.instanceMatrix.needsUpdate = true;
  }
}

// Steam ---------------------------------------------------------------------------------

// One tuft of cotton wool: six lobes run together
const LOBES = [[0, 0, 0, 0.72], [0.66, -0.1, 0.1, 0.46], [-0.64, -0.14, -0.05, 0.5], [0.14, 0.56, 0.05, 0.5], [-0.3, 0.24, 0.52, 0.42], [0.22, 0.02, -0.6, 0.46]];

function tuft(k) {
  k.sculpt([-1.3, -0.9, -1.25], [1.3, 1.25, 1.15], 0.16, (x, y, z) => {
    let best = 9;
    for (const [a, b, c, r] of LOBES) {
      const d = Math.hypot(x - a, y - b, z - c) - r;
      const join = Math.max(0, 0.14 - Math.abs(best - d)) / 0.14;
      best = Math.min(best, d) - join * join * 0.035;
    }
    return best;
  }, paint("#fffaf4", "felt", 1.6));
}

class Steam {
  constructor(uniforms) {
    this.group = at("hotpot");
    this.count = 16;
    this.mesh = copies(worldMaterial(uniforms, { INSTANCED: "", SOFT: "" }), this.count, tuft);
    this.group.add(this.mesh);
    const rnd = dice(3);
    this.puffs = Array.from({ length: this.count }, (_, i) => ({ phase: i / this.count, x: (rnd() - 0.5) * 8, z: (rnd() - 0.5) * 3, spin: rnd() * TAU, big: 0.85 + rnd() * 0.55 }));
  }

  // Up from the back of the pot, so it never hides the sign, swelling, then shrinking away
  update(time) {
    for (let i = 0; i < this.count; i++) {
      const puff = this.puffs[i];
      const t = (time * 0.1 + puff.phase) % 1;
      const size = puff.big * (0.5 + t * 1.35) * Math.min(1, t * 6) * Math.min(1, (1 - t) * 2.6);
      P.set(puff.x * (1 - t * 0.6) + Math.sin(time * 0.7 + puff.spin) * t * 1.6, POT.broth + 0.2 + t * 16, puff.z * (1 - t * 0.5) - 5.6 + Math.cos(time * 0.5 + puff.spin) * t);
      Q.setFromAxisAngle(U.set(0.25, 1, 0.15).normalize(), puff.spin + time * 0.25);
      this.mesh.setMatrixAt(i, M.compose(P, Q, S.set(size, size, size)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// The fans in his PC --------------------------------------------------------------------

function fanBlades(k) {
  const pale = paint("#cfd6ff", "plastic", 2);
  k.tip(0, 0, 0, { pitch: Math.PI / 2 }, (h) => h.lathe(0, -0.1, 0, [[0.55, 0], [0.55, 0.18], [0.42, 0.28], [0.02, 0.32]], 20, black));
  for (let i = 0; i < 9; i++) {
    k.sheet(6, 5, (u, v) => {
      const r = 0.5 + u * 1.45;
      const a = (i / 9) * TAU + v * (0.3 + u * 0.22) + u * 0.5;
      return [Math.cos(a) * r, Math.sin(a) * r, (v - 0.5) * 0.2];
    }, pale, { both: true });
  }
}

// A ring of 24 lit pieces going once round the colour wheel
function fanRing(k) {
  const R = 2.13;
  for (let i = 0; i < 24; i++) {
    const arc = Array.from({ length: 4 }, (_, j) => {
      const a = ((i + j / 3) / 24) * TAU;
      return [Math.cos(a) * R, Math.sin(a) * R, 0];
    });
    k.tube(arc, 0.14, 7, paint("#000000", "plain", 1, { rgb: RAINBOW[i * 2], glow: CIRCUIT.eyes }));
  }
}

class Fans {
  constructor(uniforms) {
    this.group = at("dirk");
    const material = worldMaterial(uniforms, { INSTANCED: "" });
    this.blades = copies(material, FANS.length, fanBlades);
    this.rings = copies(material, FANS.length, fanRing);
    this.group.add(this.blades, this.rings);
    this.angle = 0;
  }

  update(time, dt) {
    this.angle += dt * 7;
    FANS.forEach((f, i) => {
      this.blades.setMatrixAt(i, M.makeRotationZ(-this.angle - i * 2).setPosition(f.x, f.y, f.z + 0.03));
      this.rings.setMatrixAt(i, M.makeRotationZ(time * 1.3 + i * 1.4).setPosition(f.x, f.y, f.z + 0.1));
    });
    this.blades.instanceMatrix.needsUpdate = true;
    this.rings.instanceMatrix.needsUpdate = true;
  }
}

// His keyboard --------------------------------------------------------------------------

// How wide each key is, row by row from the back. Every row comes to 15.
const ones = (n) => Array(n).fill(1);
const LAYOUT = [[...ones(13), 2], [1.5, ...ones(12), 1.5], [2, ...ones(11), 2], [2.5, ...ones(10), 2.5], [1.5, 1.5, 1.5, 6, 1.5, 1.5, 1.5]];
const DECK = 0.26; // the top of the tray desk.js built, measured from KEYS.y
const TRAVEL = 0.08;

class Keyboard {
  constructor(uniforms, still) {
    const { step, cols, rows } = KEYS;
    const kit = new Kit(null);
    this.keys = [];
    this.rows = LAYOUT.map(() => []);
    const cap = paint("#f4f2f9", "plastic", 2);
    const under = paint("#ffffff", "plain", 1, { glow: CIRCUIT.eyes });
    kit.at(KEYS.x, KEYS.y, KEYS.z, KEYS.yaw, (k) => {
      LAYOUT.forEach((widths, row) => {
        let left = 0;
        for (const wide of widths) {
          const x = (left + wide / 2 - cols / 2) * step;
          const z = (row - (rows - 1) / 2) * step;
          const key = { left, wide, note: Math.floor(left + wide / 2), down: 0, hold: 0, from: kit.count };
          k.slab(x, DECK + 0.03, z, wide * step - 0.11, 0.14, step - 0.11, 0.06, cap, { solid: false });
          key.to = key.glow = kit.count;
          k.patch([x - (wide * step) / 2, DECK + 0.012, z + step / 2], [wide * step, 0, 0], [0, 0, -step], under);
          key.end = kit.count;
          this.keys.push(key);
          this.rows[row].push(key);
          left += wide;
        }
      });
    });
    // So the hero stands on the keys and not on the tray under them
    still.at(KEYS.x, KEYS.y, KEYS.z, KEYS.yaw, (k) => k.solid(0, DECK, 0, cols * step, 0.1, rows * step));

    this.mesh = new Mesh(toGeometry(kit), worldMaterial(uniforms));
    this.mesh.frustumCulled = false;
    this.group = this.mesh;
    const { position, color } = this.mesh.geometry.attributes;
    this.position = position;
    this.color = color;
    this.base = position.array.slice();
    this.under = -1;
    this.notes = [];
    this.random = dice(9);
    this.type = 3;
    this.burst = 0;
    this.paintNext = 0;
    this.update(0, 0);
  }

  // The key under the hero's feet goes down, and says its note the first time
  feel(hero) {
    const { step, cols, rows } = KEYS;
    const dx = hero.x - KEYS.x;
    const dz = hero.z - KEYS.z;
    const c = Math.cos(KEYS.yaw);
    const s = Math.sin(KEYS.yaw);
    const col = (dx * c - dz * s) / step + cols / 2;
    const row = Math.floor((dx * s + dz * c) / step + rows / 2);
    const on = hero.grounded && Math.abs(hero.y - KEYS.y - DECK - 0.1) < 0.2 && row >= 0 && row < rows;
    const key = on ? this.rows[row].find((k) => col >= k.left && col < k.left + k.wide) : undefined;
    this.notes.length = 0;
    if (key) {
      key.hold = 0.1;
      this.sink(key, 1);
      if (key !== this.under) this.notes.push(key.note);
    }
    this.under = key;
    return this.notes;
  }

  sink(key, down) {
    if (key.down === down) return;
    key.down = down;
    const a = this.position.array;
    for (let i = key.from * 3 + 1; i < key.to * 3; i += 3) a[i] = this.base[i] - down * TRAVEL;
    this.position.needsUpdate = true;
  }

  update(time, dt) {
    // Now and then somebody who isn't there types a word
    this.type -= dt;
    if (this.type <= 0) {
      if (!this.burst) this.burst = 3 + Math.floor(this.random() * 7);
      this.keys[Math.floor(this.random() * this.keys.length)].hold = 0.12;
      this.burst--;
      this.type = this.burst ? 0.09 + this.random() * 0.1 : 2 + this.random() * 5;
    }
    for (const key of this.keys) {
      key.hold -= dt;
      this.sink(key, key.hold > 0 ? 1 : Math.max(0, key.down - dt * 9));
    }
    if (time < this.paintNext) return;
    this.paintNext = time + 0.08;
    for (const key of this.keys) {
      const hue = (((key.left + key.wide / 2) / KEYS.cols - time * 0.09) % 1) + 1;
      const rgb = RAINBOW[Math.floor(hue * RAINBOW.length) % RAINBOW.length];
      for (let i = key.glow; i < key.end; i++) this.color.array.set(rgb, i * 4);
    }
    this.color.needsUpdate = true;
  }
}

// The robot vacuum ------------------------------------------------------------------------

// Its round over the rug. Every point keeps at least 4.8 from anything standing there.
const ROUND = [[-19, 24], [-14, 20], [-9, 22], [-4, 26], [1.5, 27], [3.5, 33], [0, 40], [-7, 41.5], [-12, 36], [-17, 40], [-21.5, 33]];
const SPEED = 3.5;

function vacuum(k) {
  const shell = paint("#f3f2f8", "plastic", 4);
  const bumper = paint("#3a3947", "plastic", 3);
  const grey = paint("#c9c8d8", "plastic", 3);
  k.lathe(0, 0, 0, [[0.02, 0.1], [3.9, 0.1], [4.4, 0.4], [4.4, 1.25], [4.2, 1.45], [3.6, 1.45]], 48, bumper);
  k.lathe(0, 0, 0, [[3.7, 1.4], [3.7, 2.3], [3.55, 2.5], [3.2, 2.6], [0.02, 2.6]], 48, shell);
  k.tube(ring(48, 2.75, 2.6), 0.06, 5, grey, { closed: true });
  // The sensor dome at the back, and at the front a button and the one green light
  k.lathe(0, 2.58, -1.7, [[1.05, 0], [1.05, 0.1], [0.92, 0.15]], 28, bumper);
  k.lathe(0, 2.72, -1.7, [[0.92, 0], [0.7, 0.09], [0.02, 0.12]], 28, shell);
  k.lathe(0, 2.6, 0.9, [[0.55, 0], [0.5, 0.09], [0.02, 0.11]], 20, grey);
  k.ball(0, 2.62, 2.9, 0.34, 0.18, 0.34, paint("#2ff577", "plain", 1, { glow: CIRCUIT.eyes }), { rows: 6, cols: 12 });
}

class Vacuum {
  constructor(uniforms) {
    this.path = new CatmullRomCurve3(ROUND.map(([x, z]) => new Vector3(x, RUG.top, z)), true, "centripetal");
    this.length = this.path.getLength();
    this.mesh = model(worldMaterial(uniforms), vacuum);
    this.group = this.mesh;
    this.s = 0;
    // Two steps to ride on: the bumper's ledge, then the deck, each within a jump
    this.movers = [[4.4, 1.45], [3.7, 2.6]].map(([r, high]) => ({ x: 0, z: 0, y0: RUG.top, top: RUG.top + high, r, vx: 0, vz: 0 }));
    this.update(0, 0);
  }

  update(time, dt) {
    this.s = (this.s + dt * SPEED) % this.length;
    this.path.getPointAt(this.s / this.length, P);
    this.path.getTangentAt(this.s / this.length, F);
    this.mesh.position.copy(P);
    this.mesh.rotation.y = Math.atan2(F.x, F.z);
    for (const m of this.movers) {
      m.x = P.x;
      m.z = P.z;
      m.vx = F.x * SPEED;
      m.vz = F.z * SPEED;
    }
  }
}

// A paper plane ---------------------------------------------------------------------------

function paperPlane(k) {
  const paper = paint("#fbfaf4", "paper", 1.5);
  const shade = paint("#dfe2ee", "paper", 1.5);
  const flat = () => [0, 0];
  // Paper has two sides
  const fold = (a, b, c, pt) => {
    k.triangle(a, b, c, [0, 1, 0], pt, flat, 9);
    k.triangle(a, c, b, [0, -1, 0], pt, flat, 9);
  };
  const nose = [0, 0, 1.6];
  const tail = [0, 0, -1.4];
  for (const s of [-1, 1]) {
    // The wing, its tip turned up along a fold, and half of the keel under it
    fold(nose, [s * 0.8, 0.16, -1.4], tail, paper);
    fold(nose, [s * 1.3, 0.52, -1.4], [s * 0.8, 0.16, -1.4], shade);
    fold(nose, tail, [s * 0.09, -0.5, -1.4], shade);
    k.tube([nose, [s * 0.8, 0.16, -1.4]], 0.012, 4, paint("#8d93ad"));
  }
}

// Where it is t round its loops: two lazy figures over the middle of the room
function flight(t, out) {
  return out.set(1 + 28 * Math.sin(t), 35.5 + 5.5 * Math.sin(3 * t + 1) + 1.5 * Math.sin(7 * t), 21 * Math.sin(2 * t) + 2 * Math.sin(5 * t));
}

class Plane {
  constructor(uniforms) {
    this.mesh = model(worldMaterial(uniforms), paperPlane);
    this.mesh.rotation.order = "YXZ";
    this.group = this.mesh;
    this.t = 0.6;
    this.update(0, 0);
  }

  update(time, dt) {
    this.t += dt * 0.12;
    flight(this.t, P);
    flight(this.t + 0.03, F).sub(P);
    flight(this.t + 0.2, G);
    const yaw = Math.atan2(F.x, F.z);
    const later = flight(this.t + 0.23, R).sub(G);
    const turn = Math.atan2(later.x, later.z) - yaw;
    // Lean into the turn, and nose up or down the way it is heading
    this.mesh.position.copy(P);
    this.mesh.rotation.set(-Math.atan2(F.y, Math.hypot(F.x, F.z)), yaw, -Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.5 + Math.sin(time * 2.3) * 0.05);
  }
}

// All together --------------------------------------------------------------------------

export class Life {
  constructor(uniforms, track) {
    // Still things made here: the phone and its stand, and what can be stood on
    const kit = (this.kit = new Kit(null));
    kit.at(WAIT.x, WAIT.y, WAIT.z, WAIT.yaw, (k) => {
      k.tip(0, 0, 0, { pitch: WAIT.lean }, (t) => phone(t, WAIT.w, WAIT.h));
      k.slab(0, -0.1, 0.1, 2.8, 0.55, 1.3, 0.18, yellow, { solid: false });
      k.ramp([0, 0, -2.6], [0, 3.4, -1.05], 1.2, 0.25, yellow, { solid: false });
      k.solid(0, 0, -0.7, WAIT.w + 0.4, WAIT.h * 0.98, 1.6);
    });

    this.coaster = new Coaster(uniforms, track);
    this.marbles = new Marbles(uniforms);
    this.keyboard = new Keyboard(uniforms, kit);
    this.vacuum = new Vacuum(uniforms);
    this.parts = [this.coaster, this.marbles, new Steam(uniforms), new Fans(uniforms), this.keyboard, this.vacuum, new Plane(uniforms)];
    this.movers = this.vacuum.movers;

    const still = new Mesh(toGeometry(kit), worldMaterial(uniforms));
    still.frustumCulled = false;
    this.groups = [still, ...this.parts.map((p) => p.group)];
  }

  start() {
    return this.marbles.start();
  }

  feel(hero) {
    return this.keyboard.feel(hero);
  }

  update(time, dt) {
    for (const part of this.parts) part.update(time, dt);
  }
}
