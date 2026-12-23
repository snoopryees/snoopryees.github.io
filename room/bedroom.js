// His bedroom, seen by somebody six centimetres tall. This file is the furniture the park is
// built around; the seven attractions are in places.js.
//
// x runs left to right, z runs from the headboard (back) towards you, y is up. One unit is
// about 3.6 cm, so the bed is a hill and the desk is a cliff.

import { dice, paint } from "./kit.js";
import { CIRCUIT } from "./light.js";
import { DECALS, PRINTS } from "./print.js";
import { black, pale, white } from "./props.js";

export const ROOM = { left: -56, right: 56, back: -60, front: 62, high: 62 };
// How far your feet can go, and how far the lens can, which has to clear the skirting and the
// door. Feet stop a little sooner, so there is always some room behind you.
export const EDGE = { west: -54, east: 54, north: -53, south: 59, lens: { west: -55, east: 55, north: -58.8, south: 60.6, high: 61 } };
export const BED = { x0: -46, x1: 20, z0: -56, z1: -10, top: 13 };
export const RUG = { x0: -31, x1: 33, z0: -5, z1: 43, top: 0.36 };
export const WINDOW = { z0: -46, z1: -17, y0: 17, y1: 48 };
export const DESK = { x0: 26, x1: 55, z0: -57, z1: -33, top: 19 };

// You start on the end of a ruler, sticking out over the room like a diving board
export const RULER = { x: -5.6, z0: 43.2, z1: 66, wide: 3.5, top: 18.5 };
export const START = { x: -5.4, y: RULER.top, z: 45.6, yaw: Math.PI - 0.08 };

// The box it all happens in ---------------------------------------------------------------

export function buildShell(kit) {
  const { left, right, back, front, high } = ROOM;
  const wide = right - left;
  const deep = front - back;
  const wall = paint("#bcc5e4", "wall", 16);
  const o = { grain: 2.6 };
  kit.patch([left, 0, front], [wide, 0, 0], [0, 0, -deep], paint("#7d5a4d", "floor", 19), { grain: 1.9 });
  kit.patch([left, 0, back], [wide, 0, 0], [0, high, 0], wall, o);
  kit.patch([right, 0, front], [-wide, 0, 0], [0, high, 0], wall, o);
  kit.patch([right, 0, back], [0, 0, deep], [0, high, 0], wall, o);
  kit.patch([left, high, back], [wide, 0, 0], [0, 0, deep], paint("#eceaf4", "wall", 16), { grain: 5 });
  // The window side is four pieces round a hole
  const { z0, z1, y0, y1 } = WINDOW;
  const piece = (za, zb, ya, yb) => kit.patch([left, ya, zb], [0, 0, za - zb], [0, yb - ya, 0], wall, o);
  piece(back, z0, 0, high);
  piece(z1, front, 0, high);
  piece(z0, z1, 0, y0);
  piece(z0, z1, y1, high);
  // The hole's far side, seen past the rounded edge of the frame
  kit.patch([left - 2.2, y0 - 2, z0], [2.2, 0, 0], [0, y1 - y0 + 4, 0], wall, o);
}

export function buildTrim(kit) {
  const { left, right, back, front } = ROOM;
  const board = (x, z, w, d) => kit.slab(x, 0, z, w, 3.1, d, 0.25, white, { solid: false, foot: false, seg: 1, grain: 4 });
  board(0, back + 0.35, right - left, 0.7);
  board(0, front - 0.35, right - left, 0.7);
  board(left + 0.35, (back + front) / 2, 0.7, front - back);
  board(right - 0.35, (back + front) / 2, 0.7, front - back);
}

export function buildWindow(kit) {
  const { z0, z1, y0, y1 } = WINDOW;
  const x = ROOM.left;
  const mid = (z0 + z1) / 2;
  const wide = z1 - z0;
  const tall = y1 - y0;
  kit.patch([x - 2.2, y0 - 2, z1 + 3], [0, 0, -wide - 6], [0, tall + 4, 0], paint("#ffffff", "view", 1), { fit: true, grain: 60 });
  const bar = (z, y, d, h) => kit.slab(x - 0.7, y, z, 1.3, h, d, 0.2, white, { solid: false, seg: 1, grain: 5 });
  bar(z0 + 0.5, y0, 1, tall);
  bar(z1 - 0.5, y0, 1, tall);
  bar(mid, y0, 0.9, tall);
  bar(mid, y0, wide, 1);
  bar(mid, y1 - 1, wide, 1);
  for (const k of [1, 2]) bar(mid, y0 + (tall * k) / 3 - 0.35, wide, 0.7);
  kit.slab(x + 0.9, y0 - 1, mid, 2.6, 1, wide + 3, 0.3, white, { solid: false });

  // Two long curtains on a white rod, pushed to the ends
  const cloth = paint("#f4eee6", "curtain", 9);
  const rod = 52;
  kit.tube([[x + 2.6, rod, z0 - 8], [x + 2.6, rod, z1 + 8]], 0.42, 8, white, { ends: true });
  for (const z of [z0 - 8, z1 + 8]) kit.ball(x + 2.6, rod, z, 0.9, 0.9, 0.9, white);
  for (const [a, b, seed] of [[z0 - 6.5, z0 + 5, 1], [z1 - 5, z1 + 6.5, 4]]) {
    const folds = 5.5;
    const at = (u, v) => {
      const y = 1.2 + (rod - 0.6) * v;
      const gather = 0.82 + 0.18 * (1 - v) + 0.05 * Math.sin(v * 5 + seed);
      const m = (a + b) / 2;
      const z = m + (b - a) * (0.5 - u) * gather;
      const w = u * Math.PI * 2 * folds + seed;
      return [x + 2.6 + Math.sin(w + Math.sin(v * 4 + seed) * 0.35) * (0.75 + 0.5 * (1 - v)), y, z + Math.cos(w) * 0.4];
    };
    kit.sheet(66, 26, at, cloth, { both: true, uv: (u, v) => [u * 2.4, v * 5] });
  }
}

export function buildRug(kit) {
  const { x0, x1, z0, z1, top } = RUG;
  const [w, d] = [x1 - x0, z1 - z0];
  const edge = paint("#b99b84", "weave", 3);
  kit.box((x0 + x1) / 2, 0, (z0 + z1) / 2, w, top, d, edge, { faces: "nsew" });
  kit.patch([x0, top, z1], [w, 0, 0], [0, 0, -d], paint("#ffffff", "rug", 1), { fit: true, grain: 1.5 });
  // Fringe
  const rnd = dice(11);
  const wool = paint("#e9dcc4", "thread", 1, { jitter: 0.12 });
  for (const [x, s] of [[x0, -1], [x1, 1]]) {
    for (let z = z0 + 0.3; z < z1; z += 0.62) {
      const bend = (rnd() - 0.5) * 0.5;
      kit.tube([[x, top * 0.7, z], [x + s * 0.9, 0.22, z + bend * 0.4], [x + s * (1.9 + rnd() * 0.5), 0.1, z + bend]], 0.13, 4, wool);
    }
  }
}

// The bed ---------------------------------------------------------------------------------

// The duvet is worked out as cloth. Past the edge of the bed it turns downwards, falls at
// some lean, and turns flat again when it gets to the floor. How far it leans depends on
// where along the edge you are: nearly straight down, except for one place at the front
// where it slopes gently enough to run up.
const FALL = [];
const LEANS = 48;
const TICK = 0.25;
const REACH = 200;
const smooth = (t) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
for (let i = 0; i <= LEANS; i++) {
  const lean = 0.5 + (i / LEANS) * 0.95;
  const line = [[0, 0]];
  let [out, down] = [0, 0];
  for (let s = 1; s <= REACH; s++) {
    const a = lean * smooth((s * TICK) / 3.4) * smooth((BED.top - 0.25 - down) / 2.4);
    out += Math.cos(a) * TICK;
    down += Math.sin(a) * TICK;
    line.push([out, down]);
  }
  FALL.push(line);
}

const SLOPE = { x: 3, wide: 8 };
const gentle = (x) => smooth(1 - (Math.abs(x - SLOPE.x) - SLOPE.wide) / 9);
const leanAt = (x, front) => LEANS * (1 - gentle(x) * front);

// Cloth length past the edge, to how far out and how far down it has got.
function fall(lean, e) {
  const i = Math.min(LEANS - 1, Math.floor(lean));
  const s = Math.min(REACH - 1.001, e / TICK);
  const j = Math.floor(s);
  const [a, b] = [FALL[i], FALL[i + 1]];
  const [f, g] = [lean - i, s - j];
  return [0, 1].map((k) => (a[j][k] * (1 - g) + a[j + 1][k] * g) * (1 - f) + (b[j][k] * (1 - g) + b[j + 1][k] * g) * f);
}

const creases = (x, z) => 0.3 * Math.sin(x * 0.31 + Math.sin(z * 0.23) * 1.6) * Math.sin(z * 0.37 + x * 0.09) + 0.14 * Math.sin(x * 0.83 - z * 0.52);
const folds = (s) => Math.sin(s * 0.82 + Math.sin(s * 0.29) * 1.9);

// Nearest spot on the bed's edge, and which way is out from it
function offBed(x, z) {
  const cx = Math.max(BED.x0, Math.min(BED.x1, x));
  const cz = Math.min(BED.z1, z);
  const [dx, dz] = [x - cx, z - cz];
  const e = Math.hypot(dx, dz);
  return { cx, cz, e, dx: e ? dx / e : 0, dz: e ? dz / e : 0 };
}

const swell = ({ cx, cz, dx, dz }, e) => (dz * dz * folds(cx) + dx * dx * folds(cz + 40) + 2 * Math.abs(dx * dz) * Math.sin(Math.atan2(dx, dz) * 7)) * 0.95 * smooth(e / 9);

function drape(x, z) {
  const o = offBed(x, z);
  if (!o.e) return [x, BED.top + creases(x, z), z];
  const front = o.dz > 0 ? o.dz * o.dz : 0;
  const [out, down] = fall(leanAt(o.cx, front), o.e);
  const k = 1 - gentle(o.cx) * front;
  const far = out + swell(o, o.e) * k * (down > 0.4 ? 1 : 0.4);
  return [o.cx + o.dx * far, BED.top - down + creases(o.cx, o.cz) * (1 - smooth(down / 4)) + 0.1 * Math.max(0, folds(x + z)) * smooth(o.e / 12), o.cz + o.dz * far];
}

// The same shape as a height for every point of the floor, which is what gets walked on.
export function duvetAt(x, z) {
  const o = offBed(x, z);
  if (z < BED.z0) return 0;
  if (!o.e) return BED.top + creases(x, z);
  const front = o.dz > 0 ? o.dz * o.dz : 0;
  const lean = leanAt(o.cx, front);
  const line = FALL[Math.min(LEANS, Math.round(lean))];
  const want = o.e - swell(o, 9) * (1 - gentle(o.cx) * front) * 0.8;
  let [a, b] = [0, REACH];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (line[m][0] < want) a = m;
    else b = m;
  }
  if (a * TICK > (front ? hem(o.cx) : 14)) return 0;
  return Math.max(0, BED.top - line[b][1]);
}

const hem = (x) => 15.5 + gentle(x) * 13;

export function buildBed(kit) {
  const { x0, x1, z0, z1, top } = BED;
  const mid = (x0 + x1) / 2;
  const wide = x1 - x0;
  const char = paint("#4d4b5e", "weave", 4);
  kit.slab(mid, 0, z0 - 1, wide + 5, 37, 4.4, 1.3, char, { grain: 2.2 });
  // Five rows of squares, pulled in by buttons
  const [nx, ny] = [6, 3];
  const face = z0 + 1.1;
  const high = [5, 36];
  kit.sheet(nx * 11, ny * 11, (u, v) => {
    const puff = (Math.abs(Math.sin(u * nx * Math.PI)) * Math.abs(Math.sin(v * ny * Math.PI))) ** 0.42;
    return [x0 - 1.6 + (wide + 3.2) * u, high[0] + (high[1] - high[0]) * v, face + puff * 1.5];
  }, char);
  for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) kit.ball(x0 - 1.6 + ((wide + 3.2) * i) / nx, high[0] + ((high[1] - high[0]) * j) / ny, face + 0.35, 0.62, 0.62, 0.45, char, { rows: 5, cols: 9 });

  kit.slab(mid, 1, (z0 + z1) / 2, wide - 2, top - 3.4, z1 - z0 - 2, 1, paint("#8b88a0", "weave", 5), { solid: false });
  kit.slab(mid, top - 4.8, (z0 + z1) / 2 - 1, wide - 1, 3.8, z1 - z0 - 3, 1.7, paint("#f0b45e", "weave", 6), { solid: false });

  // The duvet covers it from in front of the pillows down to the floor on three sides
  const cloth = paint("#f3f1f8", "duvet", 1);
  const side = 14;
  const from = -50;
  const [nu, nv] = [132, 92];
  const spot = (u, v) => {
    const x = x0 - side + (wide + side * 2) * u;
    return [x, from + (z1 + hem(Math.max(x0, Math.min(x1, x))) - from) * v];
  };
  kit.sheet(nu, nv, (u, v) => drape(...spot(u, v)), cloth, { flip: true, uv: (u, v) => spot(u, v) });
  const seam = [];
  for (let i = 0; i <= 24; i++) seam.push(drape(...spot(0, i / 24)));
  for (let i = 1; i <= 90; i++) seam.push(drape(...spot(i / 90, 1)));
  for (let i = 23; i >= 0; i--) seam.push(drape(...spot(1, i / 24)));
  kit.tube(seam.map((p) => [p[0], Math.max(0.3, p[1]), p[2]]), 0.42, 6, paint("#f3f1f8", "felt", 3));
  kit.fields.push({ x0: x0 - 16, x1: x1 + 16, z0, z1: z1 + 32, at: duvetAt, bounce: true });

  buildName(kit);
}

// One of the logos, cut out and sewn to the front of the duvet, following it down. x is its
// left side and `from` how far over the edge of the bed it starts, measured along the cloth.
export function duvetPatch(kit, name, x, from, wide) {
  const { wide: a, tall: b, edge } = kit.standees[name];
  const [u0, v0, u1, v1] = PRINTS[name];
  const high = (wide * b) / a;
  const at = (px, py, pz) => {
    const p = drape(x + px, BED.z1 + from + high - py);
    return [p[0], p[1] + pz * 0.25, p[2] + pz];
  };
  const shape = edge.map(([u, v]) => [u * wide, (1 - v) * high]);
  const front = paint("#ffffff", "logo", 1, { glow: CIRCUIT[name] });
  kit.bend(at, (k) => k.plate([shape], 0.32, 0.3, paint("#fbf7ff", "felt", 2), { front, back: null, grain: 1, uv: (p) => [u0 + (u1 - u0) * (p[0] / wide), v0 + (v1 - v0) * (p[1] / high)] }));
  const inside = shape.map(([px, py]) => at(wide / 2 + (px - wide / 2) * 0.966, high / 2 + (py - high / 2) * 0.95, 0.35));
  kit.sew(inside, paint("#5b6bd6", "thread", 1), { closed: true, dash: 0.42, gap: 0.3, wide: 0.13, up: [0, 0.35, 0.94] });
}

// His name in stuffed felt, sewn on both sides. The O is a button. -------------------------

export const NAME = { x: -43, high: 10.5, front: -31.5, behind: -39.5 };
const GAP = 44 / 720;

export function buildName(kit) {
  const { x, high, front, behind } = NAME;
  const felt = paint("#d3f05c", "felt", 4, { glow: CIRCUIT.name });
  const look = { trim: paint("#8fae2c", "felt", 3), thread: paint("#3f5210", "thread", 1) };
  const foot = BED.top + 0.1;
  const wide = "NATHAN".split("").reduce((sum, ch) => sum + (kit.letters.letters[ch].width / 720 + GAP) * high, 0) - GAP * high;

  // Folded blankets hold up the back row
  const pile = [["#f3c25a", 0.4], ["#93a4e6", -0.3], ["#f3ece0", 0.2]];
  pile.forEach(([color, shift], i) => {
    const h = (high + 0.2) / pile.length;
    kit.slab(x + wide / 2 + shift, foot + h * i - 0.15, behind - 0.4, wide + 2.4 - i * 0.5, h + 0.12, 10.5, 1.6, paint(color, i === 1 ? "knit" : "felt", i === 1 ? 5 : 7), { solid: false, seg: 3 });
  });
  kit.solid(x + wide / 2, foot, behind - 0.4, wide + 2, high + 0.15, 10.2);

  const row = (text, y, z) => {
    let at = x;
    for (const [i, ch] of [...text].entries()) {
      const turn = [0.035, -0.03, 0.02, -0.025, 0.03, -0.035][i];
      const w = ch === "O" ? high * 1.03 : (kit.letters.letters[ch].width / 720) * high;
      kit.at(at + w / 2, y, z, turn, (k) => (ch === "O" ? button(k, 0, high / 2, 0, w / 2) : k.cushion(ch, -w / 2, 0, 0, high, 5.4, felt, look)));
      at += w + GAP * high;
    }
  };
  row("NATHAN", foot + high + 0.1, behind);
  row("HONG", foot, front);
}

// A sewn-on button, standing up and facing front.
function button(k, x, y, z, r) {
  const face = paint("#ffcf3f", "plastic", 4, { glow: CIRCUIT.name });
  const ring = (rad, n = 44) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * rad, y + Math.sin((i / n) * Math.PI * 2) * rad]);
  const hole = (a, b) => Array.from({ length: 14 }, (_, i) => [x + a + Math.cos((-i / 14) * Math.PI * 2) * r * 0.105, y + b + Math.sin((-i / 14) * Math.PI * 2) * r * 0.105]);
  const s = r * 0.2;
  const holes = [[-s, -s], [s, -s], [s, s], [-s, s]];
  const thick = r * 0.2;
  k.plate([ring(r * 0.86), ...holes.map((h) => hole(...h))], z + thick * 0.42, thick, face);
  k.tip(x, y, z, { pitch: Math.PI / 2 }, (t) => {
    const n = 9;
    const rim = Array.from({ length: n + 1 }, (_, i) => {
      const a = -Math.PI * 0.42 + (i / n) * Math.PI * 1.84;
      return [r * 0.905 + Math.cos(a) * r * 0.095, Math.sin(a) * thick];
    });
    t.lathe(0, 0, 0, rim, 44, face);
  });
  const thread = paint("#fff6fb", "thread", 0.8);
  for (const [a, b] of [[holes[0], holes[2]], [holes[1], holes[3]]]) {
    const over = z + thick * 0.5;
    k.tube([[x + a[0], y + a[1], z], [x + a[0] * 0.86, y + a[1] * 0.86, over + r * 0.05], [x, y, over + r * (a === holes[0] ? 0.09 : 0.14)], [x + b[0] * 0.86, y + b[1] * 0.86, over + r * 0.05], [x + b[0], y + b[1], z]], r * 0.06, 7, thread);
  }
  k.standing([ring(r, 20)], z + thick, thick * 2);
}

// Things on the walls ------------------------------------------------------------------------

export function buildWalls(kit) {
  const z = ROOM.back;

  // Three black cups on a bar
  kit.at(-14, 42.6, z + 0.8, 0, (l) => {
    l.tube([[-6.4, 0, 0.5], [6.4, 0, 0.5]], 0.75, 10, black, { ends: true });
    for (const x of [-5, 0, 5]) {
      l.tube([[x, 0.3, 0.7], [x, 1.5, 1.7]], 0.3, 7, black);
      l.lathe(x, 1.2, 2, [[0.5, 0], [0.95, 0.3], [1.05, 1.6], [1.5, 3], [1.4, 3], [0.9, 1.6], [0, 0.8]], 16, black);
      l.ball(x, 3, 2, 0.75, 0.75, 0.75, paint("#ffe2a8", "bulb", 1, { glow: CIRCUIT.street }), { rows: 6, cols: 10 });
    }
  });

  // A cap with dog ears on a peg, one grey and one white like Piper's
  kit.at(-27.4, 44.4, z + 2.6, 0.12, (c) => {
    const fur = paint("#f6f4f8", "felt", 3);
    const grey = paint("#a5a1ae", "felt", 3);
    const nose = paint("#d98aa0", "felt", 3);
    c.ball(0, 2.6, 0, 2.7, 3.3, 2.5, fur, { rows: 9, cols: 14 });
    c.tip(0, 0.2, 1.4, { pitch: 0.75 }, (p) => p.ball(0, 0, 0, 2.2, 2.2, 1.1, fur, { rows: 7, cols: 14 }));
    c.ball(0, -1.5, 2.6, 0.75, 0.62, 0.55, nose, { rows: 6, cols: 10 });
    for (const s of [-1, 1]) c.tip(s * 2.6, 3.2, 0, { roll: s * 0.42 }, (e) => e.ball(0, -1.7, 0, 0.85, 2.5, 1.35, s < 0 ? grey : fur, { rows: 8, cols: 12 }));
    c.slab(0, 5.4, -2.2, 0.9, 3, 0.6, 0.2, paint("#6b4a35", "wood", 3), { solid: false });
  });
}

// A clear box with a lid
export function tub(k, x, y, z, w, h, d, color = "#8fa3c4") {
  k.slab(x, y, z, w, h, d, 0.6, paint(color, "glass", 4));
  k.slab(x, y + h, z, w + 0.7, 0.7, d + 0.7, 0.3, white);
}

// Penguins in red hats --------------------------------------------------------------------------

export function penguin(k, size = 1) {
  const coat = paint("#2f3042", "felt", 3);
  const front = paint("#f8f6fa", "felt", 3);
  const red = paint("#e2453c", "knit", 2.2);
  const orange = paint("#ffa733", "felt", 2);
  k.at(0, 0, 0, 0, (p) => {
    p.ball(0, 2.6, 0, 2.5, 2.7, 2.15, coat, { rows: 10, cols: 16 });
    p.ball(0, 2.4, 0.42, 1.95, 2.2, 1.92, front, { rows: 9, cols: 14 });
    p.ball(0, 6, 0, 2.05, 1.85, 1.85, coat, { rows: 9, cols: 16 });
    for (const s of [-1, 1]) {
      p.ball(s * 0.72, 5.85, 0.62, 1.02, 1.25, 1.32, front, { rows: 8, cols: 12 });
      p.ball(s * 0.72, 6.2, 1.82, 0.24, 0.32, 0.14, black, { rows: 6, cols: 9 });
      p.tip(s * 2.3, 3.7, 0.1, { roll: s * 0.45 }, (a) => a.ball(0, -1.1, 0, 0.45, 1.75, 0.95, coat, { rows: 7, cols: 10 }));
      p.ball(s * 1.05, 0.35, 1.7, 0.95, 0.42, 1.25, orange, { rows: 6, cols: 10 });
    }
    p.ball(0, 5.65, 1.95, 0.62, 0.34, 0.6, orange, { rows: 6, cols: 10 });
    p.tube(Array.from({ length: 18 }, (_, i) => [Math.sin((i / 18) * 6.2832) * 1.75, 4.45 + Math.cos((i / 18) * 6.2832) * 0.12, Math.cos((i / 18) * 6.2832) * 1.62]), 0.52, 8, red, { closed: true });
    p.tip(0.95, 4.2, 1.75, { roll: 0.2, pitch: -0.1 }, (s) => s.slab(0, -2.1, 0, 1, 2.2, 0.35, 0.15, red, { solid: false }));
    p.lathe(0, 7, 0, [[1.95, 0], [2.05, 0.5], [1.75, 0.95], [1.5, 1.5], [0.9, 2.5], [0, 3.1]], 18, red);
    p.tube(Array.from({ length: 18 }, (_, i) => [Math.sin((i / 18) * 6.2832) * 1.9, 7.2, Math.cos((i / 18) * 6.2832) * 1.75]), 0.42, 8, front, { closed: true });
    p.ball(0.2, 10.2, 0, 0.75, 0.75, 0.75, front, { rows: 7, cols: 10 });
  }, size);
  k.post(0, 0, 0, 2.3 * size, 9.6 * size);
}

// Where you come in ---------------------------------------------------------------------------

export function buildStart(kit) {
  const { x, z0, z1, wide, top } = RULER;
  kit.slab(x, top - 0.5, (z0 + z1) / 2, wide, 0.5, z1 - z0, 0.12, pale);
  const [u0, v0, u1, v1] = DECALS.ruler;
  // The numbers run away from you, the way they do when you hold one out
  const long = z1 - z0;
  const start = kit.count;
  const ink = paint("#ffffff", "logo", 1);
  kit.patch([x - wide / 2 + 0.06, top + 0.012, z0], [0, 0, long], [wide - 0.12, 0, 0], ink, { fit: true });
  for (let i = start; i < kit.count; i++) {
    kit.surface[i * 3] = u0 + (u1 - u0) * kit.surface[i * 3];
    kit.surface[i * 3 + 1] = v0 + (v1 - v0) * kit.surface[i * 3 + 1];
  }

  // It lies across the top of a low white shelf
  const [w, h, d] = [66, 18, 9];
  const sz = 57.2;
  const t = 1;
  const inside = paint("#d9d7e6", "plastic", 4);
  kit.slab(-1, 0, sz, w, t, d, 0.2, white, { solid: false });
  kit.slab(-1, h - t, sz, w, t, d, 0.2, white, { solid: false });
  kit.box(-1, 0, sz + d / 2 - 0.3, w, h, 0.4, inside, { solid: false, faces: "n" });
  for (let i = 0; i <= 5; i++) kit.slab(-1 - w / 2 + t / 2 + ((w - t) * i) / 5, 0, sz, t, h, d, 0.2, white, { solid: false });
  kit.slab(-1, h / 2 - t / 2, sz, w, t, d - 0.4, 0.2, white, { solid: false });
  kit.solid(-1, 0, sz, w, h, d);

  // Fabric bins, folded clothes and a few boxes in the cubbies
  const cell = (w - t) / 5;
  const cubby = (i, j, draw) => kit.at(-1 - w / 2 + t / 2 + cell * (i + 0.5), j ? h / 2 + t / 2 : t, sz, 0, draw);
  const bin = (color) => (k) => {
    k.slab(0, 0, 0.2, cell - 2.4, 6.4, 8.6, 0.7, paint(color, "felt", 5), { solid: false });
    k.slab(0, 4.2, -4.2, 2.6, 0.9, 0.4, 0.2, pale, { solid: false, seg: 1 });
  };
  const pile = (colors) => (k) => colors.forEach((c, i) => k.slab((i % 2) * 0.3 - 0.15, i * 1.25, -0.2, 8.6 - i * 0.2, 1.3, 7, 0.55, paint(c, "knit", 3), { solid: false }));
  cubby(0, 0, bin("#6f86d6"));
  cubby(1, 1, bin("#ffb1d2"));
  cubby(2, 0, pile(["#4d4b5e", "#e8e4ee", "#ffcf6b", "#93a4e6"]));
  cubby(3, 1, bin("#ffcf6b"));
  cubby(3, 0, bin("#7fc9a3"));
  cubby(4, 1, pile(["#e8e4ee", "#ff9fc6", "#4d4b5e"]));
}

