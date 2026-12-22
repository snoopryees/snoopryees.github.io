// The hooded hero. Body parts are rigid pieces turned at the joints, the way early 3D
// characters worked. The cloak is real cloth: a small grid of points pulled about by
// gravity, wind and whatever the hero just did.

import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Vector3 } from "./vendor/three.js";
import { Kit, dice, hex, paint } from "./kit.js";
import { CIRCUIT, worldMaterial } from "./light.js";
import { LAYER } from "./textures.js";
import { toGeometry } from "./mesh.js";

// The cloak takes on the colours of whichever place you walk into, and goes back to lime when
// you leave: cloth, edge, lining and collar.
const [CLOTH, EDGE, LINING, COLLAR] = [0, 1, 2, 3];
const DYES = {
  own: ["#c6e84a", "#f4ffd0", "#4f6614", "#b0d235"],
  dirk: ["#c3c6d2", "#ff5a4f", "#26252e", "#a9acba"],
  hiips: ["#ff8a1f", "#fff0d8", "#8a3f05", "#f07a10"],
  pantry: ["#2f9d5c", "#e6ffe9", "#0f4526", "#268a4e"],
  hotpot: ["#dd3a40", "#ffe3d6", "#6d1016", "#c92f36"],
  abalone: ["#2b3a8c", "#ffffff", "#141b4a", "#24317a"],
  arcade: ["#8a4be0", "#ff8fc3", "#3b1a78", "#7a3ed0"],
  shortline: ["#2f74ff", "#ffcf3f", "#123a9c", "#2563e8"],
};

// Cloak: a sheet of ROWS x COLS points, wrapped round the shoulders and open at the front
const COLS = 15;
const ROWS = 7;
const NECK = 1.0;
const HEM = 0.24;
const OPEN = 0.5;

// Hood: rings from inside the opening, over the rim, round the head and out to the tail.
// [half width, half height, y, z]
const RINGS = [
  [0.2, 0.212, 0.24, 0.03],
  [0.2, 0.215, 0.243, 0.17],
  [0.214, 0.231, 0.246, 0.212],
  [0.242, 0.26, 0.25, 0.206],
  [0.266, 0.285, 0.255, 0.16],
  [0.292, 0.306, 0.262, 0.075],
  [0.3, 0.315, 0.274, -0.03],
  [0.286, 0.3, 0.294, -0.13],
  [0.244, 0.258, 0.33, -0.215],
  [0.186, 0.196, 0.376, -0.292],
  [0.13, 0.136, 0.42, -0.365],
  [0.084, 0.088, 0.452, -0.438],
  [0.05, 0.05, 0.47, -0.506],
  [0.028, 0.028, 0.476, -0.556],
  [0.001, 0.001, 0.477, -0.578],
];
const SPOKES = 20;

export const HEIGHT = 1.6;

function part(material, build) {
  const kit = new Kit(null);
  build(kit);
  const mesh = new Mesh(toGeometry(kit), material);
  mesh.frustumCulled = false;
  return mesh;
}

// A mesh whose points move every frame.
function skin(material, points, color, surface, index) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(points, 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(points.length), 3));
  geometry.setAttribute("color", new BufferAttribute(color, 4, true));
  geometry.setAttribute("surface", new BufferAttribute(surface, 3));
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function smooth(geometry) {
  const p = geometry.attributes.position.array;
  const n = geometry.attributes.normal.array;
  const idx = geometry.index.array;
  n.fill(0);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3;
    const b = idx[t + 1] * 3;
    const c = idx[t + 2] * 3;
    const ux = p[b] - p[a];
    const uy = p[b + 1] - p[a + 1];
    const uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a];
    const vy = p[c + 1] - p[a + 1];
    const vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    n[a] += x, n[a + 1] += y, n[a + 2] += z;
    n[b] += x, n[b + 1] += y, n[b + 2] += z;
    n[c] += x, n[c + 1] += y, n[c + 2] += z;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l, n[i + 1] /= l, n[i + 2] /= l;
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.normal.needsUpdate = true;
}

export class Hero {
  constructor(uniforms) {
    this.group = new Group();
    this.skins = []; // the parts of the cloak, and how each corner is dyed
    this.lining = uniforms.uLining.value;
    const material = worldMaterial(uniforms, { SELF: "" });
    this.material = material;
    const shade = paint("#1b1420");
    const boot = paint("#5a3b33");
    const cream = paint("#f6ead6");
    const tunic = paint("#54466f", "felt", 1.2);
    const round = { rows: 7, cols: 11 };

    this.body = new Group();
    this.group.add(this.body);
    this.body.add(
      part(material, (k) => {
        k.drum(0, 0.36, 0, 0.215, 0.15, 0.6, 10, tunic);
        k.drum(0, 0.52, 0, 0.21, 0.2, 0.07, 10, boot, { open: true });
        k.box(0, 0.525, 0.205, 0.08, 0.06, 0.03, paint("#e8b23a"), { solid: false });
      }),
    );

    this.legs = [-1, 1].map((side) => {
      const leg = part(material, (k) => {
        k.drum(0, -0.27, 0, 0.074, 0.088, 0.28, 8, shade);
        k.drum(0, -0.35, 0, 0.088, 0.095, 0.17, 8, boot, { top: cream });
        k.ball(0, -0.345, 0.055, 0.1, 0.075, 0.16, boot, round);
      });
      leg.position.set(side * 0.11, 0.4, 0);
      this.body.add(leg);
      return leg;
    });

    this.arms = [-1, 1].map((side) => {
      const arm = part(material, (k) => {
        k.drum(0, -0.3, 0, 0.056, 0.066, 0.3, 7, tunic);
        k.ball(0, -0.34, 0, 0.082, 0.082, 0.082, cream, round);
      });
      arm.position.set(side * 0.14, 0.88, 0);
      this.body.add(arm);
      return arm;
    });

    this.head = new Group();
    this.head.position.set(0, 0.97, 0);
    this.body.add(this.head);
    this.head.add(
      part(material, (k) => k.ball(0, 0.245, -0.06, 0.212, 0.225, 0.222, shade, { rows: 9, cols: 14 })),
    );
    this.makeHood(uniforms);

    // A five-petal pin holds the hood shut
    this.body.add(
      part(material, (k) => {
        k.at(0, 0.925, 0.262, 0, (p) => {
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            p.ball(Math.sin(a) * 0.036, Math.cos(a) * 0.036, 0, 0.032, 0.032, 0.02, paint("#fff0f5"), { rows: 4, cols: 6 });
          }
          p.ball(0, 0, 0.016, 0.02, 0.02, 0.016, paint("#e8b23a"), { rows: 4, cols: 6 });
        });
      }),
    );

    this.eyes = [-1, 1].map((side) => {
      const eye = part(material, (k) => k.ball(0, 0, 0, 0.034, 0.062, 0.018, paint("#fff6dc", "plain", 2, { glow: 15 }), { rows: 6, cols: 9 }));
      eye.position.set(side * 0.082, 0.25, 0.152);
      eye.rotation.y = side * 0.35;
      this.head.add(eye);
      return eye;
    });

    this.makeCloak(uniforms);
    this.wear();
    this.soak(1);
    this.phase = 0;
    this.squash = 0;
    this.blink = 2;
    this.time = 0;
    this.glide = 0;
    this.air = 0;
    this.tail = { pitch: 0, yaw: 0, vp: 0, vy: 0, was: 0 };
    this.random = dice(5);
    this.v = new Vector3();
    this.hands = [new Vector3(), new Vector3()];
  }

  makeHood(uniforms) {
    const count = RINGS.length * SPOKES;
    this.hoodRest = new Float32Array(count * 3);
    const color = new Uint8Array(count * 4);
    const surface = new Float32Array(count * 3);
    const index = [];
    const parts = [];
    RINGS.forEach(([rx, ry, y, z], r) => {
      for (let k = 0; k < SPOKES; k++) {
        const i = r * SPOKES + k;
        const a = (k / SPOKES) * Math.PI * 2 + Math.PI; // starts under the chin
        const top = Math.max(0, Math.cos(a));
        // Drawn up to a slight point over the brow, as a real hood hangs
        this.hoodRest.set([Math.sin(a) * rx * (1 - 0.1 * top ** 3), y + Math.cos(a) * ry * (1 + 0.1 * top ** 8), z + (r > 1 && r < 5 ? 0.03 * top ** 4 : 0)], i * 3);
        parts.push([r < 2 ? LINING : r < 4 ? EDGE : CLOTH, 0.12 * (r / RINGS.length)]);
        surface.set([k / 9, r / 7, LAYER.felt], i * 3);
        if (r) {
          const n = (k + 1) % SPOKES;
          const [p, q] = [(r - 1) * SPOKES, r * SPOKES];
          index.push(p + k, q + n, q + k, p + k, p + n, q + n);
        }
      }
    });
    this.hood = skin(worldMaterial(uniforms, { SELF: "", TWOSIDED: "" }, { side: DoubleSide }), this.hoodRest.slice(), color, surface, index);
    this.skins.push({ mesh: this.hood, color, parts });
    this.head.add(this.hood);
    this.bend(0, 0);

    // The collar lies over the shoulders in six petals
    const rows = [[0.15, 0.045], [0.235, -0.01], [0.292, -0.1]];
    const spokes = 36;
    const points = new Float32Array(rows.length * spokes * 3);
    const shades = new Uint8Array(rows.length * spokes * 4);
    const petals = [];
    const coat = new Float32Array(rows.length * spokes * 3);
    const faces = [];
    rows.forEach(([radius, y], r) => {
      for (let k = 0; k < spokes; k++) {
        const i = r * spokes + k;
        const a = (k / spokes) * Math.PI * 2;
        const petal = r === 2 ? Math.abs(Math.cos(a * 3)) ** 0.6 : 0;
        const wide = radius + petal * 0.012;
        points.set([Math.sin(a) * wide, 0.97 + y - petal * 0.055, Math.cos(a) * wide], i * 3);
        petals.push([r === 2 ? EDGE : COLLAR, 0.15 + r * 0.03]);
        coat.set([k / 12, r / 6, LAYER.felt], i * 3);
        if (r) {
          const n = (k + 1) % spokes;
          const [p, q] = [(r - 1) * spokes, r * spokes];
          faces.push(p + k, q + k, q + n, p + k, q + n, p + n);
        }
      }
    });
    this.collar = skin(worldMaterial(uniforms, { SELF: "", TWOSIDED: "" }, { side: DoubleSide }), points, shades, coat, faces);
    smooth(this.collar.geometry);
    this.skins.push({ mesh: this.collar, color: shades, parts: petals });
    this.body.add(this.collar);
  }

  // Swing the hood's tail; each ring further out turns a little more.
  bend(pitch, yaw) {
    const rest = this.hoodRest;
    const p = this.hood.geometry.attributes.position.array;
    const from = 7;
    for (let r = 0; r < RINGS.length; r++) {
      const w = r <= from ? 0 : ((r - from) / (RINGS.length - 1 - from)) ** 1.1;
      const [cp, sp] = [Math.cos(pitch * w), Math.sin(pitch * w)];
      const [cy, sy] = [Math.cos(yaw * w), Math.sin(yaw * w)];
      for (let i = r * SPOKES * 3; i < (r + 1) * SPOKES * 3; i += 3) {
        const x = rest[i];
        const y = rest[i + 1] - 0.3;
        const z = rest[i + 2] + 0.16;
        const y2 = y * cp - z * sp;
        const z2 = y * sp + z * cp;
        p[i] = x * cy + z2 * sy;
        p[i + 1] = y2 + 0.3;
        p[i + 2] = -x * sy + z2 * cy - 0.16;
      }
    }
    smooth(this.hood.geometry);
  }

  makeCloak(uniforms) {
    const count = COLS * ROWS;
    this.points = new Float32Array(count * 3);
    this.before = new Float32Array(count * 3);
    this.rest = [];
    const color = new Uint8Array(count * 4);
    const surface = new Float32Array(count * 3);
    const index = [];
    const parts = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        const edge = r === ROWS - 1 || c === 0 || c === COLS - 1;
        parts.push([edge ? EDGE : CLOTH, 0.2 + (r / ROWS) * 0.4]);
        surface.set([c / 6, r / 6, LAYER.felt], i * 3);
        if (r && c) index.push(i - COLS - 1, i, i - COLS, i - COLS - 1, i - 1, i);
      }
    }
    this.cloak = skin(worldMaterial(uniforms, { SELF: "", TWOSIDED: "" }, { side: DoubleSide }), this.points, color, surface, index);
    this.skins.push({ mesh: this.cloak, color, parts });

    this.shape = (r, c) => {
      const t = r / (ROWS - 1);
      const a = OPEN + (c / (COLS - 1)) * (Math.PI * 2 - OPEN * 2);
      const wide = 0.2 + 0.29 * t ** 0.8;
      return [Math.sin(a) * wide, NECK - (NECK - HEM) * t, Math.cos(a) * wide];
    };
    // Where every point hangs when nothing is happening, on him and then in the room
    this.hang = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) this.hang.set(this.shape(Math.floor(i / COLS), i % COLS), i * 3);
    this.aim = new Float32Array(count * 3);
    this.last = null; // where his shoulders were a frame ago
    this.stood = 0; // how long he has been standing still
    const link = (a, b, stiff) => {
      const p = this.shape(Math.floor(a / COLS), a % COLS);
      const q = this.shape(Math.floor(b / COLS), b % COLS);
      this.rest.push([a, b, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), stiff]);
    };
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        if (c + 1 < COLS) link(i, i + 1, 0.9);
        if (r + 1 < ROWS) link(i, i + COLS, 1);
        if (c + 1 < COLS && r + 1 < ROWS) {
          link(i, i + COLS + 1, 0.4);
          link(i + 1, i + COLS, 0.4);
        }
        if (c + 2 < COLS) link(i, i + 2, 0.2);
      }
    }
  }

  // Put the cloth back where it hangs, after a jump in place or time.
  settle(state) {
    if (state) {
      this.group.position.set(state.x, state.y, state.z);
      this.group.rotation.y = state.yaw;
      this.tail.was = state.yaw;
    }
    this.group.updateMatrixWorld(true);
    this.last = this.shoulders();
    this.hung();
    this.points.set(this.aim);
    this.before.set(this.aim);
    smooth(this.cloak.geometry);
  }

  // Dye the cloak for a place, or back to its own lime
  wear(place) {
    const next = DYES[place] ? place : "own";
    if (next === this.worn) return;
    this.worn = next;
    this.dyes = DYES[next].map(hex);
    for (const skin of this.skins) skin.was = skin.color.slice();
    this.linedWith = this.lining.toArray();
    this.soaked = 0;
  }

  // The colour runs down from the hood to the hem
  soak(dt) {
    if (this.soaked === 1) return;
    this.soaked = Math.min(1, this.soaked + dt / 0.75);
    const wet = (late) => Math.max(0, Math.min(1, (this.soaked - late) / 0.45));
    for (const { color, was, parts, mesh } of this.skins) {
      parts.forEach(([part, late], i) => {
        const k = wet(late);
        for (let c = i * 4; c < i * 4 + 3; c++) color[c] = was[c] + (this.dyes[part][c % 4] - was[c]) * k;
        color[i * 4 + 3] = CIRCUIT.cloak;
      });
      mesh.geometry.attributes.color.needsUpdate = true;
    }
    this.lining.fromArray(this.linedWith.map((v, c) => v + (this.dyes[LINING][c] / 255 - v) * wet(0.3)));
  }

  // state: x, y, z, yaw, speed, vy, grounded, gliding, sitting, landed, jumped, and
  // sometimes pitch (in a coaster car) and look (which way to turn the head)
  update(state, dt) {
    this.time += dt;
    this.soak(dt);
    const { group, body, head, legs, arms, tail } = this;
    group.position.set(state.x, state.y, state.z);
    group.rotation.set(state.pitch || 0, state.yaw, 0, "YXZ");
    const sit = state.sitting ? 1 : 0;

    const pace = Math.min(1, state.speed / 7);
    this.phase += state.speed * dt * 1.72;
    this.glide += ((state.gliding ? 1 : 0) - this.glide) * Math.min(1, dt * 10);
    this.air += ((state.grounded || sit ? 0 : 1) - this.air) * Math.min(1, dt * 16);
    const { air, glide } = this;
    const run = pace * (1 - air) * (1 - sit);

    this.squash += (0 - this.squash) * Math.min(1, dt * 11);
    if (state.landed) this.squash = Math.min(0.32, state.landed * 0.024);
    if (state.jumped) this.squash = -0.2;
    const s = 1 - this.squash;
    body.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));

    const swing = Math.sin(this.phase);
    const breath = Math.sin(this.time * 2.1) * 0.5 + 0.5;
    body.position.y = Math.abs(Math.cos(this.phase)) * 0.08 * run + breath * 0.008 - sit * 0.24;
    body.rotation.x = 0.2 * run + 0.6 * glide;
    body.rotation.z = -swing * 0.04 * run + (state.lean || 0);

    legs.forEach((leg, i) => {
      const side = i ? 1 : -1;
      const tuck = state.vy > 0 ? (i ? 0.95 : -0.25) : i ? 0.4 : -0.4;
      leg.rotation.x = swing * side * 1.05 * run + (0.5 * glide - tuck * (1 - glide)) * air - sit * 1.45;
      leg.position.y = 0.4 + Math.max(0, -swing * side) * 0.06 * run;
    });
    // Arms stay under the cloak on the ground and come out to steer in the air
    const out = Math.max(air * 0.75, glide);
    arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      arm.position.x = side * (0.13 + 0.07 * out);
      arm.rotation.x = -swing * side * 0.45 * run - 0.45 * air * (1 - glide) + 0.05 * breath - sit * 1.1;
      arm.rotation.z = side * (0.12 + 0.95 * out + 0.45 * glide);
    });

    head.rotation.x = -0.12 * run - 0.42 * glide + Math.sin(this.time * 0.9) * 0.02;
    const idle = run < 0.05 && !sit && state.grounded;
    head.rotation.y = idle ? state.look ?? Math.sin(this.time * 0.43) * Math.max(0, Math.sin(this.time * 0.21)) * 0.55 : 0;

    // The tail is a weight on a spring: it trails speed, floats on a fall, swings on a turn
    const turn = Math.atan2(Math.sin(state.yaw - tail.was), Math.cos(state.yaw - tail.was)) / Math.max(dt, 1e-3);
    tail.was = state.yaw;
    const down = 0.75 - run * 0.55 - glide * 0.5 + Math.max(-0.9, Math.min(0.5, state.vy * 0.07)) * air;
    const aside = Math.max(-0.8, Math.min(0.8, turn * 0.07));
    tail.vp += ((down - tail.pitch) * 85 - tail.vp * 7.5) * dt;
    tail.vy += ((aside - tail.yaw) * 85 - tail.vy * 7.5) * dt;
    tail.pitch += tail.vp * dt;
    tail.yaw += tail.vy * dt;
    this.bend(tail.pitch, tail.yaw);

    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.6 + this.random() * 3.6;
    for (const eye of this.eyes) eye.scale.y = this.blink < 0 ? 0.1 : 1;

    group.updateMatrixWorld(true);
    this.cloth(dt, state);
  }

  // Between his shoulders, where the cloak hangs from
  shoulders() {
    const { x, y, z } = this.v.set(0, 1, 0).applyMatrix4(this.body.matrixWorld);
    return { x, y, z, yaw: this.group.rotation.y };
  }

  // Where it would hang right now, stirring a little in the air
  hung(sit) {
    const { v, time } = this;
    for (let i = 0; i < COLS * ROWS; i++) {
      v.fromArray(this.hang, i * 3);
      if (sit) v.y = Math.max(v.y, 0.56); // gathered up on the seat
      v.applyMatrix4(this.body.matrixWorld);
      const low = (Math.floor(i / COLS) / (ROWS - 1)) ** 2;
      v.x += low * (0.03 * Math.sin(time * 1.7) + 0.012 * Math.sin(time * 2.6 + i * 0.9));
      v.z += low * 0.025 * Math.sin(time * 1.3 + i * 0.4);
      v.toArray(this.aim, i * 3);
    }
  }

  cloth(dt, state) {
    const { points: p, before: q, rest, hands, glide, aim, last } = this;
    this.arms.forEach((arm, i) => hands[i].set(0, -0.33, 0).applyMatrix4(arm.matrixWorld));
    const m = this.body.matrixWorld;
    const steps = Math.min(4, Math.max(1, Math.round(dt / 0.0085)));
    const h = Math.min(dt, 0.034) / steps;
    const gust = Math.sin(this.time * 1.7) * 0.5 + Math.sin(this.time * 4.1) * 0.25;
    const cx = m.elements[12];
    const cz = m.elements[14];

    // The cloak goes along with him and feels only part of each move. Left to lag, it wrapped
    // round him on a quick turn and was dragged off by the coaster.
    const sit = !!state.sitting;
    const free = 1 - glide;
    const [along, up, round] = sit ? [0.94, 0.94, 1] : [0.6 * free, 0.8 * free, 0.85];
    const now = (this.last = this.shoulders());
    const turn = Math.atan2(Math.sin(now.yaw - last.yaw), Math.cos(now.yaw - last.yaw)) * round;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    for (const a of [p, q]) {
      for (let o = COLS * 3; o < a.length; o += 3) {
        const x = a[o] - last.x;
        const z = a[o + 2] - last.z;
        a[o] = last.x + x * cos + z * sin + (now.x - last.x) * along;
        a[o + 1] += (now.y - last.y) * up;
        a[o + 2] = last.z - x * sin + z * cos + (now.z - last.z) * along;
      }
    }
    this.hung(sit);
    const neck = p.slice(0, COLS * 3);
    // It remembers its shape: barely on the move, more once he stops, and firmly after a moment
    // of standing still, so no fold can last
    const calm = 1 - Math.min(1, state.speed / 3);
    this.stood = state.grounded && calm > 0.9 ? this.stood + dt : 0;
    const hold = sit ? 0.08 : state.grounded ? 0.004 + 0.036 * calm + Math.min(0.9, this.stood * 0.6) : 0.004;
    const reach = 1 + glide * 0.8; // how far round him a point may swing
    // Rates are per 1/120 s, whatever the screen runs at. Per frame, a 240 Hz screen had twice the
    // drag, and the cloak came down as if it were under water.
    const beat = h * 120;
    const drag = 0.95 ** (beat * (1 + glide));
    const first = (drag * h) / (this.h || h);
    const ease = 1 - (1 - hold) ** beat;
    const passes = Math.max(1, Math.round(4 * beat));
    this.h = h;
    const [hx, hy, hz] = this.v.set(0, 1.24, -0.03).applyMatrix4(m).toArray();

    for (let step = 0; step < steps; step++) {
      for (let i = COLS; i < COLS * ROWS; i++) {
        const o = i * 3;
        const flutter = Math.sin(this.time * 13 + i * 1.7) * (0.5 + state.speed * 0.3);
        const force = [0.9 + gust * 0.8 + flutter, 4 * glide - 12, gust * 0.5 + flutter * 0.6];
        for (let k = 0; k < 3; k++) {
          const now = p[o + k];
          const back = (aim[o + k] - now) * ease;
          p[o + k] = now + (now - q[o + k]) * (step ? drag : first) + force[k] * h * h + back;
          q[o + k] = now + back * 0.9;
        }
      }
      for (let o = 0; o < neck.length; o++) p[o] = neck[o] + ((aim[o] - neck[o]) * (step + 1)) / steps;
      const loose = 1 + glide * 0.35;
      for (let pass = 0; pass < passes; pass++) {
        for (const [a, b, long, stiff] of rest) {
          const i = a * 3;
          const j = b * 3;
          const dx = p[j] - p[i];
          const dy = p[j + 1] - p[i + 1];
          const dz = p[j + 2] - p[i + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const w = ((d - long * loose) / d) * 0.5 * stiff;
          const wa = a < COLS ? 0 : b < COLS ? 2 : 1;
          const wb = b < COLS ? 0 : a < COLS ? 2 : 1;
          p[i] += dx * w * wa;
          p[i + 1] += dy * w * wa;
          p[i + 2] += dz * w * wa;
          p[j] -= dx * w * wb;
          p[j + 1] -= dy * w * wb;
          p[j + 2] -= dz * w * wb;
        }
        // Gliding, the hands hold the front corners out wide
        if (glide > 0.05) {
          for (const [c, k] of [[0, 1], [COLS - 1, 0]]) {
            const o = ((ROWS - 3) * COLS + c) * 3;
            p[o] += (hands[k].x - p[o]) * glide * 0.7;
            p[o + 1] += (hands[k].y - p[o + 1]) * glide * 0.7;
            p[o + 2] += (hands[k].z - p[o + 2]) * glide * 0.7;
          }
        }
        // Keep it outside the body and off the floor
        for (let i = COLS; i < COLS * ROWS; i++) {
          const o = i * 3;
          const dx = p[o] - cx;
          const dz = p[o + 2] - cz;
          const r = Math.hypot(dx, dz) || 1e-6;
          const tall = p[o + 1] - state.y;
          const keep = 0.25 + 0.05 * Math.max(0, 1 - tall) + state.speed * 0.006;
          if (r < keep && tall < 1 && glide < 0.4) {
            p[o] += (dx / r) * (keep - r);
            p[o + 2] += (dz / r) * (keep - r);
          }
          if (tall < 0.05 && state.grounded) p[o + 1] = state.y + 0.05;
          // and off his head
          const [ox, oy, oz] = [p[o] - hx, p[o + 1] - hy, p[o + 2] - hz];
          const near = Math.hypot(ox, oy, oz) || 1e-6;
          if (near < 0.36) {
            const out = 0.36 / near;
            p[o] = hx + ox * out;
            p[o + 1] = hy + oy * out;
            p[o + 2] = hz + oz * out;
          }
        }
      }
      // It can't swing round to his other side or stand up over his head
      for (let i = COLS; i < COLS * ROWS; i++) {
        const o = i * 3;
        const dx = p[o] - cx;
        const dz = p[o + 2] - cz;
        const own = state.yaw + OPEN + ((i % COLS) / (COLS - 1)) * (Math.PI * 2 - OPEN * 2);
        const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - own), Math.cos(Math.atan2(dx, dz) - own));
        if (Math.abs(off) > reach) {
          const r = Math.hypot(dx, dz);
          p[o] = q[o] = cx + Math.sin(own + Math.sign(off) * reach) * r;
          p[o + 2] = q[o + 2] = cz + Math.cos(own + Math.sign(off) * reach) * r;
        }
        const top = aim[o + 1] + 0.5 + glide * 0.3;
        if (p[o + 1] > top) p[o + 1] = q[o + 1] = top;
      }
    }
    // A long stall must not tie it in a knot
    const hem = p.length - 3;
    if (!(Math.hypot(p[hem] - state.x, p[hem + 1] - state.y, p[hem + 2] - state.z) < 5)) this.settle();
    smooth(this.cloak.geometry);
  }
}
