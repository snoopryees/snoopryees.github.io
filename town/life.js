// Everything in town that moves by itself.

import { CanvasTexture, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, Quaternion, Texture, Vector3 } from "./vendor/three.js";
import { Kit, dice, paint } from "./kit.js";
import { toGeometry } from "./mesh.js";
import { pictureMaterial, worldMaterial } from "./light.js";
import { BOARD, CIRCUIT, SCREENS, SITES } from "./places.js";

const dark = paint("#262832");
const pane = paint("#4c606c", "glass", 1, { glow: CIRCUIT.street });

function model(material, build, font = null) {
  const kit = new Kit(font);
  build(kit);
  const mesh = new Mesh(toGeometry(kit), material);
  mesh.frustumCulled = false;
  return mesh;
}

// Something standing at one of the places, in that place's own coordinates.
function at(id) {
  const group = new Group();
  group.position.set(SITES[id].x, 0, SITES[id].z);
  group.rotation.y = SITES[id].yaw;
  group.updateMatrixWorld(true);
  return group;
}

function picture(canvas, { sharp = false } = {}) {
  const map = new CanvasTexture(canvas);
  map.anisotropy = 8;
  map.magFilter = sharp ? NearestFilter : LinearFilter;
  map.minFilter = sharp ? LinearFilter : LinearMipmapLinearFilter;
  map.generateMipmaps = !sharp;
  return map;
}

function screenOf(kit, x, y, z, w, h, lean = 0) {
  kit.patch([x - w / 2, y, z], [w, 0, 0], [0, h * Math.cos(lean), -h * Math.sin(lean)], paint("#ffffff"), { fit: true, grain: 9 });
}

// SkyTrain ------------------------------------------------------------------------------

// Two cars over the dyke, back and forth, on the line that ends a block away.
class Train {
  constructor(material) {
    const body = paint("#e8ecf0");
    const band = paint("#1f6fb5");
    this.long = 17.2;
    this.group = new Group();
    for (const s of [-1, 1]) {
      const car = model(material, (k) => {
        k.box(0, 0.35, 0, 16.4, 1.1, 2.7, body, { solid: false, grain: 20 });
        k.box(0, 1.45, 0, 16.4, 1.05, 2.66, body, { solid: false, grain: 20 });
        k.box(0, 2.5, 0, 16, 0.45, 2.3, paint("#cfd5dc"), { solid: false, grain: 20 });
        k.box(0, 0.42, 0, 16.44, 0.3, 2.74, band, { solid: false, grain: 20 });
        k.box(0, 0, 0, 14, 0.4, 1.9, dark, { solid: false, grain: 20 });
        for (const z of [-1.36, 1.36]) {
          for (let i = 0; i < 6; i++) k.box(-6.6 + i * 2.64, 1.35, z, 1.9, 0.95, 0.04, pane, { solid: false, grain: 9 });
        }
        k.box(s * 8.2, 1.25, 0, 0.1, 1.1, 2.2, paint("#2b3a45", "glass", 1, { glow: CIRCUIT.street }), { solid: false, grain: 9 });
        for (const z of [-0.9, 0.9]) k.box(s * 8.23, 0.75, z, 0.08, 0.2, 0.4, paint("#fff3cf", "plain", 1, { glow: 15 }), { solid: false, grain: 9 });
      });
      car.position.x = (s * this.long) / 2;
      this.group.add(car);
    }
    this.group.position.set(0, 9.35, -39.5);
    this.every = 46;
  }

  update(time) {
    const t = (time + 13) % this.every;
    const way = Math.floor((time + 13) / this.every) % 2 ? -1 : 1;
    this.x = way * (-260 + t * 19);
    this.group.position.x = this.x;
    this.group.visible = Math.abs(this.x) < 262;
    this.speed = way * 19;
  }
}

// On its way into YVR, which is just over the river
class Plane {
  constructor(material) {
    this.group = model(material, (k) => {
      const skin = paint("#f2f3f5");
      const pink = paint("#ef8fbb");
      k.tube([[-13, 0, 0], [13, 0, 0]], 1.7, 12, skin);
      k.blob(13, 0, 0, 3, 1.7, 1.7, skin, { rows: 7, cols: 12, rough: 0 });
      k.blob(-13, 0.3, 0, 6, 1.4, 1.5, skin, { rows: 7, cols: 12, rough: 0 });
      for (const s of [-1, 1]) {
        const up = [0, 1, 0];
        const wing = (x0, x1, x2, x3, z, y0, y1) => {
          const q = [[x0, y0, 0], [x1, y0, 0], [x3, y1, s * z], [x2, y1, s * z]];
          for (const f of [1, -1]) {
            const o = f > 0 === s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
            for (let i = 0; i < 6; i += 3) k.triangle(q[o[i]], q[o[i + 1]], q[o[i + 2]], up.map((v) => v * f), skin, () => [0, 0], 99);
          }
        };
        wing(3.5, -3, -6.5, -8.5, 16, -0.7, 0.8);
        wing(-13.5, -16.5, -17.5, -18.8, 6, 0.8, 1.2);
        k.tube([[1.8, -1.9, s * 5.4], [-1.8, -1.9, s * 5.4]], 0.95, 9, skin);
      }
      for (const f of [1, -1]) {
        const q = [[-12.5, 1.2, 0], [-16.8, 1.2, 0], [-19, 7, 0], [-16.6, 7, 0]];
        const o = f > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
        for (let i = 0; i < 6; i += 3) k.triangle(q[o[i]], q[o[i + 1]], q[o[i + 2]], [0, 0, f], pink, () => [0, 0], 99);
      }
    });
    this.group.rotation.set(0, Math.PI, -0.045);
    this.every = 95;
  }

  update(time) {
    const t = ((time + 70) % this.every) / 40;
    this.group.visible = t < 1;
    this.group.position.set(520 - t * 1040, 138 - t * 62, -430);
  }
}

// Shortline's coaster -------------------------------------------------------------------

// The board is the app's rule, running: the wait has to come in at or under your maximum
// twice in a row before it tells you to go. Only then does the train leave.
const WAITS = [55, 45, 40, 30, 35, 25, 20];
const MOST = 30;

class Coaster {
  constructor(material, uniforms, curve) {
    this.curve = curve;
    this.length = curve.getLength();
    this.group = at("shortline");
    this.cars = [0, 1, 2].map((i) => {
      const car = model(material, (k) => {
        const shell = paint(i ? "#f4f6fb" : "#ffd23e");
        k.box(0, 0.14, 0, 0.95, 0.5, 1.42, shell, { solid: false });
        k.box(0, 0.62, -0.56, 0.95, 0.52, 0.2, shell, { solid: false });
        k.box(0, 0.64, 0.02, 0.8, 0.05, 0.9, dark, { solid: false });
        if (!i) k.blob(0, 0.36, 0.72, 0.46, 0.3, 0.46, shell, { rows: 5, cols: 10, rough: 0 });
        k.box(0, 0, 0, 0.7, 0.16, 1.2, dark, { solid: false });
      });
      car.matrixAutoUpdate = false;
      this.group.add(car);
      return car;
    });
    this.stop = 0.045 * this.length;
    this.s = this.stop;
    this.wait = 0;
    this.step = 0;
    this.away = false;
    this.speed = 0;
    this.heading = new Vector3(1, 0, 0);

    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 256;
    this.ctx = canvas.getContext("2d");
    this.map = picture(canvas);
    const board = model(pictureMaterial(uniforms, this.map, 0.9), (k) => screenOf(k, 8.8, 3.22, 10.92, 3.36, 2.16));
    this.group.add(board);
    this.write();
  }

  write() {
    const { ctx, step } = this;
    const now = WAITS[step];
    const go = this.ready();
    ctx.fillStyle = go ? "#ffd23e" : "#0d1c4a";
    ctx.fillRect(0, 0, 384, 256);
    ctx.fillStyle = go ? "#0d1c4a" : "#ffffff";
    ctx.textBaseline = "alphabetic";
    fitText(ctx, go ? "GO NOW" : "WAIT", 24, 74, 196, 46);
    fitText(ctx, String(now), 24, 228, 196, 128);
    ctx.fillStyle = go ? "#0d1c4a" : "#9db8ff";
    fitText(ctx, "MAX", 250, 74, 110, 46);
    fitText(ctx, String(MOST), 250, 228, 110, 128);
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

  // Where the front car is, for anyone riding in it
  seat(out) {
    return out.set(0, 0.34, 0).applyMatrix4(this.cars[0].matrixWorld);
  }

  update(time, dt) {
    this.wait += dt;
    if (!this.away) {
      if (this.wait > (this.ready() ? 2.2 : 3)) {
        this.wait = 0;
        if (this.ready()) {
          this.away = true;
          this.speed = 1;
        } else {
          this.step++;
          this.write();
        }
      }
    } else {
      const y = this.curve.getPointAt((this.s % this.length) / this.length).y;
      const aim = Math.sqrt(Math.max(9, 17 * (8.9 - y)));
      this.speed += (aim - this.speed) * Math.min(1, dt * 1.6);
      const before = this.s;
      this.s += this.speed * dt;
      const goal = this.stop + this.length;
      if (goal - this.s < 7) this.s = before + Math.max(0.5, Math.min(this.speed, (goal - this.s) * 1.5)) * dt;
      if (this.s >= goal - 0.03) {
        this.s = this.stop;
        this.speed = 0;
        this.away = false;
        this.wait = 0;
        this.step = 0;
        this.write();
      }
    }
    this.cars.forEach((car, i) => {
      const u = (((this.s - i * 1.62) / this.length) % 1 + 1) % 1;
      const p = this.curve.getPointAt(u, P);
      const f = this.curve.getTangentAt(u, F);
      if (!i) this.heading.copy(f);
      const g = this.curve.getTangentAt((u + 0.012) % 1, G);
      const side = R.set(-f.z, 0, f.x).normalize();
      const bank = (g.x - f.x) * side.x + (g.z - f.z) * side.z;
      U.set(0, 1, 0).addScaledVector(side, bank * 1.6);
      R.crossVectors(U, f).normalize();
      U.crossVectors(f, R).normalize();
      car.matrix.makeBasis(R, U, f).setPosition(p.x, p.y + 0.06, p.z);
      car.matrixWorldNeedsUpdate = true;
    });
  }
}

const P = new Vector3();
const F = new Vector3();
const G = new Vector3();
const R = new Vector3();
const U = new Vector3();

// Set text in the sign face, squeezed or stretched to a width.
function fitText(ctx, text, x, y, width, tall) {
  ctx.font = `${tall}px "No3 Road", sans-serif`;
  const natural = ctx.measureText(text).width || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / natural, 1);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// Abalone -------------------------------------------------------------------------------

const IN = 1.62;

class Marbles {
  constructor(uniforms) {
    this.group = at("abalone");
    const material = worldMaterial(uniforms, { INSTANCED: "", SHINY: "" });
    this.sets = ["#23252f", "#f4f1ea"].map((color) => {
      const kit = new Kit(null);
      kit.blob(0, 0, 0, 0.68, 0.68, 0.68, paint(color), { rows: 10, cols: 16, rough: 0 });
      const mesh = new InstancedMesh(toGeometry(kit), material, 14);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    this.pieces = [];
    this.random = Math.random;
    this.wait = 1.5;
    this.busy = false;
    this.moving = 0;
    this.state = null;
  }

  // The rules and the search come along only once the town is up.
  async start() {
    this.engine = await import("../play/abalone/engine.js");
    this.deal();
  }

  deal() {
    const { newGame, LAYOUTS, cells } = this.engine;
    this.state = newGame(LAYOUTS[Math.floor(this.random() * 3)]);
    this.pieces = [];
    this.lost = [0, 0];
    this.state.board.forEach((who, cell) => {
      if (who) this.pieces.push({ side: who - 1, cell, ...spot(cells[cell]) });
    });
    this.pieces.forEach((p) => Object.assign(p, { fx: p.x, fz: p.z, tx: p.x, tz: p.z, fy: 4, ty: 0, y: 0 }));
    this.moving = 1;
    this.span = 0.9;
  }

  think() {
    const { legalMoves } = this.engine;
    this.busy = true;
    if (this.state.ply < 2) {
      const all = legalMoves(this.state);
      return this.play(all[Math.floor(this.random() * all.length)]);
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
    for (const cell of [...move.cells, ...move.pushed]) {
      const piece = this.pieces.find((p) => p.cell === cell && !p.moved);
      const to = cells[cell].neighbors[move.dir];
      piece.moved = true;
      piece.next = to;
      if (to < 0) {
        // Off the edge and into the gutter, as on the real board
        const n = this.lost[piece.side]++;
        const a = (piece.side ? 1 : -1) * (0.62 + n * 0.17);
        const wide = ((BOARD.radius + 1.02) * 0.866) / Math.cos(((((a + Math.PI / 6) % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3)) - Math.PI / 6);
        Object.assign(piece, { tx: Math.sin(a) * wide, tz: Math.cos(a) * wide, ty: -0.2 });
      } else {
        const s = spot(cells[to]);
        Object.assign(piece, { tx: s.x, tz: s.z, ty: 0 });
      }
    }
    for (const p of this.pieces) {
      p.fx = p.x;
      p.fz = p.z;
      p.fy = p.y;
      if (!p.moved) Object.assign(p, { tx: p.x, tz: p.z, ty: p.y });
      else p.cell = p.next;
      p.moved = false;
    }
    this.state = applyMove(this.state, move);
    this.moving = 1;
    this.span = 0.55;
    this.busy = false;
    this.wait = 1.1;
  }

  update(time, dt) {
    if (!this.state || this.broken) return;
    if (this.moving > 0) {
      this.moving = Math.max(0, this.moving - dt / this.span);
      const k = 1 - this.moving;
      const e = k * k * (3 - 2 * k);
      const count = [0, 0];
      for (const p of this.pieces) {
        p.x = p.fx + (p.tx - p.fx) * e;
        p.z = p.fz + (p.tz - p.fz) * e;
        p.y = p.fy + (p.ty - p.fy) * e;
        M.makeTranslation(p.x, BOARD.top + 0.5 + p.y, p.z);
        this.sets[p.side].setMatrixAt(count[p.side]++, M);
      }
      for (const set of this.sets) set.instanceMatrix.needsUpdate = true;
      return;
    }
    if (this.busy) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.state.winner) {
      this.wait = 1.5;
      this.deal();
    } else this.think();
  }
}

const M = new Matrix4();
const spot = (cell) => ({ x: cell.px * IN, z: cell.py * IN });

// Steam, crows --------------------------------------------------------------------------

class Steam {
  constructor(uniforms) {
    this.group = at("hotpot");
    const kit = new Kit(null);
    kit.blob(0, 0, 0, 1, 0.9, 1, paint("#ffffff"), { rows: 6, cols: 10, rough: 0.1 });
    this.count = 16;
    this.mesh = new InstancedMesh(toGeometry(kit), worldMaterial(uniforms, { INSTANCED: "", SOFT: "" }), this.count);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    const rnd = dice(3);
    this.seeds = Array.from({ length: this.count }, (_, i) => [i / this.count, (rnd() - 0.5) * 6, (rnd() - 0.5) * 4.6 - 1.9, rnd() * 6]);
  }

  update(time) {
    this.seeds.forEach(([phase, x, z, spin], i) => {
      const t = (time * 0.11 + phase) % 1;
      const grow = Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.7 * (0.45 + t * 1.5);
      M.compose(P.set(x * (1 - t * 0.55) + Math.sin(time * 0.6 + spin) * t * 1.4, 7.2 + t * 13, z * (1 - t * 0.4)), Q.setFromAxisAngle(U.set(0, 1, 0), spin + time * 0.2), R.set(grow, grow, grow));
      this.mesh.setMatrixAt(i, M);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const Q = new Quaternion();

// Every evening thousands of crows cross the city to roost in Burnaby.
class Crows {
  constructor(uniforms) {
    const kit = new Kit(null);
    const black = paint("#16161d");
    const none = () => [0, 0];
    for (const s of [-1, 1]) {
      const wing = [[0.5, 0, 0], [-0.3, 0, 0], [-0.15, 0.55, s * 1.25]];
      kit.triangle(wing[0], wing[1], wing[2], [0, 1, 0], black, none, 9);
      kit.triangle(wing[0], wing[2], wing[1], [0, 1, 0], black, none, 9);
    }
    kit.blob(0, -0.02, 0, 0.62, 0.13, 0.15, black, { rows: 4, cols: 5, rough: 0 });
    this.count = 130;
    this.mesh = new InstancedMesh(toGeometry(kit), worldMaterial(uniforms, { INSTANCED: "" }), this.count);
    this.mesh.frustumCulled = false;
    this.group = this.mesh;
    this.uniforms = uniforms;
    const rnd = dice(17);
    this.birds = Array.from({ length: this.count }, () => ({ lag: rnd() ** 1.4 * 190, y: 21 + rnd() * 17, z: -34 - rnd() * 46, beat: 7 + rnd() * 3, phase: rnd() * 6, size: 0.7 + rnd() * 0.45 }));
  }

  update(time) {
    const night = this.uniforms.uNight.value;
    this.mesh.visible = night > 0.2 && night < 0.97;
    if (!this.mesh.visible) return;
    const lead = ((time * 13) % 620) - 230;
    this.birds.forEach((b, i) => {
      const flap = Math.sin(time * b.beat + b.phase);
      const glide = Math.sin(time * 0.7 + b.phase) > 0.55 ? 0.25 : 1;
      M.makeScale(b.size, b.size * (0.25 + flap * glide), b.size);
      M.setPosition(lead - b.lag, b.y + Math.sin(time * 0.8 + b.phase) * 1.1, b.z + Math.sin(time * 0.33 + b.phase) * 2.5);
      this.mesh.setMatrixAt(i, M);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// The receipt ---------------------------------------------------------------------------

// Long receipts were Pantry Pilot's hard case, so this one runs from the plaza to the
// door. The items are off one of the project's made-up receipts, not a real one.
const ITEMS = [
  ["CHICKPEAS", 3.97], ["PAPER TWL", 16.97], ["PAPER TWL", 16.97], ["AA BTTRY", 8.47], ["LEMONS", 2.36, "1.733 KG @ 1.36"], ["CHK WINGS", 11.04, "0.968 KG @ 11.40"], ["POTATO RSST", 1.19, "0.380 KG @ 3.14"],
  ["SWEET CORN", 4.56, "0.588 KG @ 7.76"], ["NAAN 900G", 1.97], ["RED LENTILS", 5.97], ["LAUNDRY DET", 21.97], ["KIMCHI 2L", 0.97], ["BEEF STEAK", 32.85, "1.064 KG @ 30.87"], ["CHICKPEAS 12", 4.97], ["TURKEY BRST", 11.19, "1.054 KG @ 10.62"],
  ["SRKRT 12PK", 7.47], ["MIXING BWL", 9.97], ["CANDLE", 9.97], ["CANDLE", 9.97], ["ONIONS YEL", 7, "1.338 KG @ 5.23"], ["TOY CAR", 7.97], ["SR CRM 12PK", 3.47], ["AVOCADO", 6.74, "1.724 KG @ 3.91"],
  ["BATH TISSUE", 24.97], ["ORG BANANAS", 4.36, "2.074 KG @ 2.10"], ["GRND BEEF", 19.49, "1.837 KG @ 10.61"], ["PHONE CBL", 15.97], ["PORK CHOPS", 7.64, "0.828 KG @ 9.23"],
];

export const RUNNER = { x: 1.2, from: 5.6, to: 27.4, width: 2.9 };

function printReceipt() {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 2880;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f7f4ec";
  ctx.fillRect(0, 0, 384, 2880);
  ctx.fillStyle = "#2a2a30";
  ctx.textBaseline = "alphabetic";
  let y = 74;
  const row = (left, right, size = 40) => {
    ctx.font = `600 ${size}px ui-monospace, Consolas, "Courier New", monospace`;
    ctx.textAlign = "left";
    ctx.fillText(left, 26, y, 250);
    if (right) {
      ctx.textAlign = "right";
      ctx.fillText(right, 358, y);
    }
    y += size * 1.56;
  };
  ctx.textAlign = "center";
  fitTextCentred(ctx, "THANK YOU", 192, y, 300, 52);
  y += 84;
  for (const [name, price, weight] of ITEMS) {
    row(name, weight ? "" : price.toFixed(2));
    if (weight) row(` ${weight}`, price.toFixed(2), 30);
  }
  y += 20;
  ctx.fillRect(26, y - 44, 332, 4);
  const total = ITEMS.reduce((sum, [, price]) => sum + price, 0);
  row("ITEMS", String(ITEMS.length));
  row("TOTAL", total.toFixed(2), 52);
  return canvas;
}

function fitTextCentred(ctx, text, x, y, width, tall) {
  ctx.textAlign = "left";
  fitText(ctx, text, x - width / 2, y, width, tall);
}

// How high the paper lies off the ground, and how far it wanders, along its length.
const ripple = (t) => 0.1 + 0.2 * Math.max(0, Math.sin(t * 21)) ** 2 * Math.min(1, t * 9) * (t < 0.94 ? 1 : 0);
const wander = (t) => Math.sin(t * 5.2) * 0.9 * t;

function layReceipt(kit) {
  const { x, from, to, width } = RUNNER;
  const n = 84;
  const white = paint("#ffffff");
  const points = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    points.push([x + wander(t), ripple(t), from + (to - from) * t]);
  }
  // Its loose end still wants to be a roll
  const [ex, , ez] = points[n];
  const curl = [];
  for (let i = 1; i <= 20; i++) {
    const a = (i / 20) * Math.PI * 2.5;
    const r = 0.62 - i * 0.017;
    curl.push([ex, 0.1 + 0.62 - Math.cos(a) * r, ez + Math.sin(a) * r]);
  }
  const all = [...points, ...curl];
  let run = 0;
  const lengths = all.map((p, i) => (i ? (run += Math.hypot(p[1] - all[i - 1][1], p[2] - all[i - 1][2])) : 0));
  for (const up of [1, -1]) {
    const start = kit.position.length / 3;
    all.forEach((p, i) => {
      const a = all[Math.max(0, i - 1)];
      const b = all[Math.min(all.length - 1, i + 1)];
      const l = Math.hypot(b[1] - a[1], b[2] - a[2]) || 1;
      const nn = [0, ((b[2] - a[2]) / l) * up, (-(b[1] - a[1]) / l) * up];
      for (const s of [0, 1]) kit.corner([p[0] + (s - 0.5) * width, p[1], p[2]], nn, up > 0 ? white.rgb : [214, 210, 202], 0, s, 1 - lengths[i] / run, 0);
    });
    for (let i = 0; i + 1 < all.length; i++) {
      const o = start + i * 2;
      if (up > 0) kit.index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      else kit.index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  }
  for (let i = 0; i < n; i += 2) {
    const [a, b] = [points[i], points[i + 2]];
    kit.at(a[0], 0, (a[2] + b[2]) / 2, Math.PI / 2, (k) => k.solid(0, 0, 0, b[2] - a[2], b[1], width, a[1]));
  }
  kit.solid(ex, 0.1, ez, width, 1.2, 1.1);
}

// Screens -------------------------------------------------------------------------------

// Three cabinets for the three browser games. Two draw themselves; the third shows the
// real recording once somebody is in town.
class Cabinets {
  constructor(uniforms, base) {
    this.group = at("arcade");
    this.base = base;
    this.maps = SCREENS.map((s) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const map = picture(canvas, { sharp: true });
      this.group.add(model(pictureMaterial(uniforms, map, 1.25), (k) => screenOf(k, s.x, s.y - 0.05, s.z - 0.2, s.w, s.h, 0.17)));
      return map;
    });
    this.pens = this.maps.map((m) => m.image.getContext("2d"));
    this.next = 0;
    this.lasers = [];
    this.hero = { x: 64, y: 80 };
    this.poster(base);
  }

  async poster(base) {
    const image = new Image();
    image.src = `${base}assets/projects/recoil-ascent-poster.webp`;
    await image.decode().catch(() => {});
    if (!image.naturalWidth) return;
    this.still = image;
    this.paintRecoil(image, image.naturalWidth, image.naturalHeight);
  }

  paintRecoil(image, w, h) {
    const side = Math.min(w, h);
    this.pens[0].drawImage(image, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 128, 128);
    this.maps[0].needsUpdate = true;
  }

  play() {
    if (this.video) return this.video.play().catch(() => {});
    const video = (this.video = document.createElement("video"));
    Object.assign(video, { muted: true, loop: true, playsInline: true, src: `${this.base}assets/projects/recoil-ascent.webm` });
    video.play().catch(() => {});
  }

  pause() {
    this.video?.pause();
  }

  update(time) {
    if (time < this.next) return;
    this.next = time + 0.1;
    this.dungeon(this.pens[1], time);
    this.dodge(this.pens[2], time);
    this.maps[1].needsUpdate = this.maps[2].needsUpdate = true;
    const v = this.video;
    if (v && !v.paused && v.readyState >= 2) this.paintRecoil(v, v.videoWidth, v.videoHeight);
  }

  dungeon(c, time) {
    c.fillStyle = "#0b0d10";
    c.fillRect(0, 0, 128, 128);
    c.font = "700 13px Consolas, monospace";
    const map = ["#########", "#..#....#", "#..#.##.#", "#....#..#", "###..#.##", "#....#..#", "#.##...>#", "#########"];
    const walk = [[1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [4, 3], [4, 4], [4, 5], [4, 6], [5, 6], [6, 6]];
    const [x, y] = walk[Math.floor(time * 2) % walk.length];
    map.forEach((line, j) => {
      [...line].forEach((ch, i) => {
        const near = Math.hypot(i - x, j - y);
        c.fillStyle = ch === ">" ? "#ffd23e" : near < 2.6 ? "#d9d3c4" : "#5d6470";
        c.fillText(ch, 8 + i * 13, 20 + j * 14);
      });
    });
    c.fillStyle = "#0b0d10";
    c.fillRect(6 + x * 13, 9 + y * 14, 11, 13);
    c.fillStyle = "#62d38b";
    c.fillText("@", 8 + x * 13, 20 + y * 14);
  }

  dodge(c, time) {
    c.fillStyle = "#1a0f16";
    c.fillRect(0, 0, 128, 128);
    if (this.lasers.length < 5 && Math.random() < 0.25) this.lasers.push({ across: Math.random() < 0.5, at: 8 + Math.random() * 112, born: time });
    this.lasers = this.lasers.filter((l) => time - l.born < 1.6);
    const { hero } = this;
    for (const l of this.lasers) {
      const live = time - l.born > 0.9;
      c.fillStyle = live ? "#ff8fbd" : "#6b2f4d";
      const thick = live ? 6 : 2;
      if (l.across) c.fillRect(0, l.at - thick / 2, 128, thick);
      else c.fillRect(l.at - thick / 2, 0, thick, 128);
      const key = l.across ? "y" : "x";
      const gap = hero[key] - l.at;
      if (Math.abs(gap) < 16) hero[key] += Math.sign(gap || 1) * 3.4;
    }
    hero.x += (64 - hero.x) * 0.03 + Math.sin(time * 2) * 0.8;
    hero.y += (70 - hero.y) * 0.03 + Math.cos(time * 1.7) * 0.8;
    hero.x = Math.max(8, Math.min(120, hero.x));
    hero.y = Math.max(8, Math.min(120, hero.y));
    c.font = "700 16px Consolas, monospace";
    c.fillStyle = "#ffffff";
    c.fillText("@", hero.x - 5, hero.y + 5);
  }
}

// All together --------------------------------------------------------------------------

export class Life {
  constructor(uniforms, curve, base) {
    const material = worldMaterial(uniforms);
    this.train = new Train(material);
    this.plane = new Plane(material);
    this.coaster = new Coaster(material, uniforms, curve);
    this.marbles = new Marbles(uniforms);
    this.steam = new Steam(uniforms);
    this.crows = new Crows(uniforms);
    this.cabinets = new Cabinets(uniforms, base);
    this.parts = [this.train, this.plane, this.coaster, this.marbles, this.steam, this.crows, this.cabinets];

    // The receipt doesn't move, but its print is too fine for the shared tiles
    const kit = (this.kit = new Kit(null));
    const { x, z, yaw } = SITES.pantry;
    kit.at(x, 0, z, yaw, layReceipt);
    this.receipt = new Mesh(toGeometry(kit), pictureMaterial(uniforms, picture(printReceipt()), 0));
    this.receipt.frustumCulled = false;

    // A phone as tall as the hoarding, showing what HIIPS360 opens with
    this.phone = at("hiips");
    this.phone.add(
      model(material, (k) => {
        k.at(-7, 0, 12.5, 0, (p) => {
          p.box(0, 0.3, 0, 2.8, 5.9, 0.3, dark, { solid: false });
          for (const s of [-1, 1]) p.box(s * 0.9, 0, -0.15, 0.3, 0.5, 0.9, paint("#c79a63", "planks", 2), { solid: false });
        });
      }),
    );
    kit.at(SITES.hiips.x, 0, SITES.hiips.z, SITES.hiips.yaw, (k) => k.solid(-7, 0, 12.4, 2.8, 6.2, 0.7));
    this.hiips(uniforms, base);
    this.groups = [...this.parts.map((p) => p.group), this.receipt, this.phone];
  }

  async hiips(uniforms, base) {
    const image = new Image();
    image.src = `${base}town/hiips360.webp`;
    await image.decode().catch(() => {});
    if (!image.naturalWidth) return;
    const map = new Texture(image);
    map.anisotropy = 8;
    map.minFilter = LinearMipmapLinearFilter;
    map.needsUpdate = true;
    this.phone.add(model(pictureMaterial(uniforms, map, 0.35), (k) => screenOf(k, -7, 0.42, 12.67, 2.6, 5.66)));
  }

  start() {
    this.marbles.start().catch(() => {});
  }

  update(time, dt) {
    for (const part of this.parts) part.update(time, dt);
  }
}
