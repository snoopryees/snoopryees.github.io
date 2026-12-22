// The small stuff: things the attractions are put together from.

import { hex, paint } from "./kit.js";
import { LAYER } from "./textures.js";
import { DECALS, PRINTS } from "./print.js";

export const white = paint("#f1eff6", "plastic", 4);
export const oak = paint("#d9a566", "wood", 9);
export const pale = paint("#e8c48d", "wood", 7);
export const black = paint("#2b2a33", "plastic", 4);
export const steel = paint("#dfe3ec", "metal", 3);
export const TAU = Math.PI * 2;

export const ring = (n, r, y = 0, turn = 0) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * TAU + turn) * r, y, Math.cos((i / n) * TAU + turn) * r]);
export const circle = (n, r, x = 0, y = 0, turn = 0) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU + turn) * r, y + Math.sin((i / n) * TAU + turn) * r]);

// A light bulb. `beat` places it in the chase that runs round a sign.
export function bulb(k, x, y, z, r, color, glow, beat = 0) {
  const start = k.count;
  k.ball(x, y, z, r, r, r, paint(color, "bulb", 1, { glow }), { rows: 5, cols: 8 });
  for (let i = start; i < k.count; i++) k.surface[i * 3] = beat;
}

// One of the logos, cut out of foam board and stood up, with bulbs all round the edge.
// x is its middle, y its foot; it faces +z. Returns [width, height].
export function standee(k, name, x, y, z, high, glow, { legs = 1.6, bulbs = "#fff0bf", foam = "#fbf7ff", solid = true } = {}) {
  const { wide, tall, edge } = k.standees[name];
  const w = (high * wide) / tall;
  const [u0, v0, u1, v1] = PRINTS[name];
  const path = edge.map(([a, b]) => [x + (a - 0.5) * w, y + legs + (1 - b) * high]);
  const front = paint("#ffffff", "logo", 1, { glow });
  const uv = (p) => [u0 + (u1 - u0) * ((p[0] - x) / w + 0.5), v0 + (v1 - v0) * ((p[1] - y - legs) / high)];
  k.plate([path], z, 0.55, paint(foam, "paper", 3), { front, uv, grain: 3, solid });
  if (bulbs) {
    // Evenly along the outline, whatever its corners are doing
    const loop = [...path, path[0]];
    const seg = loop.slice(1).map((p, i) => Math.hypot(p[0] - loop[i][0], p[1] - loop[i][1]));
    const total = seg.reduce((a, b) => a + b, 0);
    const turns = Math.sign(path.reduce((sum, p, i) => sum + p[0] * loop[i + 1][1] - loop[i + 1][0] * p[1], 0));
    const n = Math.round(total / 1.05);
    let [i, run] = [0, 0];
    for (let j = 0; j < n; j++) {
      const at = (j / n) * total;
      while (run + seg[i] < at) run += seg[i++];
      const t = (at - run) / seg[i];
      const [dx, dy] = [loop[i + 1][0] - loop[i][0], loop[i + 1][1] - loop[i][1]];
      // Just outside the edge, so none of them sits on the lettering
      const out = (turns * 0.16) / seg[i];
      bulb(k, loop[i][0] + dx * t + dy * out, loop[i][1] + dy * t - dx * out, z - 0.1, 0.23, bulbs, glow, (j % 6) / 6);
    }
  }
  if (legs) for (const s of [-1, 1]) {
    k.tube([[x + s * w * 0.27, y, z - 0.3], [x + s * w * 0.27, y + legs + high * 0.35, z - 0.3]], 0.3, 8, pale);
    k.slab(x + s * w * 0.27, y, z - 0.3, 1.5, 0.3, 2.2, 0.12, pale, { solid: false, seg: 1 });
  }
  return [w, high];
}

// The same logo as a flat patch, on any surface: at(u, v) gives points left to right, foot to top.
export function patch(k, name, at, glow = 0) {
  const [u0, v0, u1, v1] = PRINTS[name];
  k.sheet(24, 14, at, paint("#ffffff", "logo", 1, { glow }), { uv: (u, v) => [u0 + (u1 - u0) * u, v0 + (v1 - v0) * v] });
}

// A strip of print from the sheet, laid along edge `e` with `f` running up it.
export function strip(k, name, a, e, f, { from = 0, to = 1, glow = 0 } = {}) {
  const [u0, v0, u1, v1] = DECALS[name];
  const start = k.count;
  k.patch(a, e, f, paint("#ffffff", "logo", 1, { glow }), { fit: true, grain: 3 });
  for (let i = start; i < k.count; i++) {
    k.surface[i * 3] = u0 + (u1 - u0) * (from + (to - from) * k.surface[i * 3]);
    k.surface[i * 3 + 1] = v0 + (v1 - v0) * k.surface[i * 3 + 1];
  }
}

// Hexagonal pencil lying from a to b, point at b
export function pencil(k, a, b, r, color, { solid = false } = {}) {
  const d = b.map((v, i) => v - a[i]);
  const on = (t) => a.map((v, i) => v + d[i] * t);
  const long = Math.hypot(...d);
  const tip = Math.min(0.2, (r * 4.5) / long);
  const cap = Math.min(0.1, (r * 2.4) / long);
  k.tube([on(cap), on(1 - tip)], r, 6, paint(color, "plastic", 3));
  k.tube([on(1 - tip), on(1 - tip * 0.3)], (t) => r * (1 - t * 0.7), 6, pale);
  k.tube([on(1 - tip * 0.3), on(1)], (t) => r * (0.3 - t * 0.28), 6, black);
  k.tube([on(cap * 0.45), on(cap)], r * 1.04, 10, steel);
  k.tube([on(0), on(cap * 0.45)], r, 10, paint("#ff9fc0", "felt", 2), { ends: true });
  if (solid) k.ramp(a, b, r * 2, r * 2, white, { solid: true });
}

export function book(k, x, y, z, w, h, d, color, yaw = 0) {
  const cover = paint(color, "paper", 5);
  k.at(x, y, z, yaw, (b) => {
    const t = Math.min(0.22, h * 0.14);
    b.slab(0, 0, 0, w, t, d, 0.08, cover, { solid: false, seg: 1 });
    b.slab(0, h - t, 0, w, t, d, 0.08, cover, { solid: false, seg: 1 });
    b.slab(0, 0, d / 2 - t / 2, w, h, t, 0.08, cover, { solid: false, seg: 1 });
    b.box(0, t, -0.15, w - 0.5, h - t * 2, d - 0.5, paint("#f7f0e0", "card", 1.4), { solid: false, faces: "ewn" });
    b.solid(0, 0, 0, w, h, d);
  });
}

export function thimble(k, x, z, y = 0, r = 0.75, color = "#ff7a2f") {
  const skin = paint(color, "plastic", 3);
  const band = paint("#fdf8f2", "plastic", 3);
  k.slab(x, y, z, r * 2.5, 0.16, r * 2.5, 0.1, skin, { solid: false, seg: 1 });
  const h = r * 3.1;
  const at = (t) => r * (0.86 - 0.66 * t);
  for (const [a, b, pt] of [[0, 0.32, skin], [0.32, 0.54, band], [0.54, 1, skin]]) k.drum(x, y + 0.16 + h * a, z, at(a), at(b), h * (b - a), 16, pt, { open: b < 1 });
  k.post(x, y, z, r * 0.8, h);
}

// A plain stuffed animal: round body, round head, two ears of some kind.
export function plush(k, x, y, z, yaw, size, { fur, belly, ears = "round", beak = null }) {
  const coat = paint(fur, "felt", 3);
  const soft = paint(belly, "felt", 3);
  k.at(x, y, z, yaw, (p) => {
    p.ball(0, 1.5, 0, 1.45, 1.55, 1.25, coat, { rows: 8, cols: 13 });
    p.ball(0, 1.35, 0.35, 1, 1.15, 1.02, soft, { rows: 7, cols: 11 });
    p.ball(0, 3.6, 0.1, 1.5, 1.35, 1.3, coat, { rows: 8, cols: 14 });
    for (const s of [-1, 1]) {
      if (ears === "round") p.ball(s * 1.12, 4.65, 0, 0.55, 0.55, 0.32, coat, { rows: 6, cols: 10 });
      if (ears === "long") p.tip(s * 0.55, 4.6, 0, { roll: -s * 0.2 }, (e) => e.ball(0, 1.1, 0, 0.38, 1.35, 0.26, coat, { rows: 7, cols: 9 }));
      if (ears === "cat") p.tip(s * 0.85, 4.5, 0, { roll: -s * 0.35 }, (e) => e.drum(0, 0, 0, 0.55, 0.06, 1, 10, coat));
      p.ball(s * 0.55, 3.75, 1.3, 0.16, 0.2, 0.1, black, { rows: 5, cols: 8 });
      p.ball(s * 1.35, 1.9, 0.5, 0.42, 0.85, 0.42, coat, { rows: 6, cols: 8 });
      p.ball(s * 0.75, 0.32, 1.05, 0.6, 0.42, 0.8, coat, { rows: 6, cols: 9 });
    }
    if (beak) p.ball(0, 3.35, 1.4, 0.42, 0.26, 0.4, paint(beak, "felt", 2), { rows: 5, cols: 9 });
    else {
      p.ball(0, 3.3, 1.15, 0.62, 0.48, 0.42, soft, { rows: 6, cols: 10 });
      p.ball(0, 3.5, 1.55, 0.2, 0.15, 0.12, black, { rows: 5, cols: 8 });
    }
  }, size);
}

// A string of bulbs hanging between two points
export function festoon(k, a, b, sag, n, glow, colors = ["#ffe3a3"]) {
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
  k.tube(Array.from({ length: 33 }, (_, i) => at(i / 32)), 0.09, 5, black);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at((i + 0.5) / n);
    k.drum(x, y - 0.55, z, 0.2, 0.2, 0.5, 8, black, { open: true });
    bulb(k, x, y - 0.95, z, 0.48, colors[i % colors.length], glow, 0.5);
  }
}

export { hex, LAYER };
