// The room has no model files. Everything in it is made by this kit out of boxes, turned
// shapes, sheets, tubes and lumps of clay, and goes into one mesh, so the whole place is
// one draw call.
//
// Light is stored per corner, so big faces are cut into a grid no coarser than GRAIN.
// Whatever is solid also registers a collider, which is all the walking code ever reads.

import { ShapeUtils, Vector2 } from "./vendor/three.js";
import { LAYER } from "./textures.js";

const GRAIN = 1.6;

export function hex(value) {
  const n = parseInt(value.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

// A paint is a tint, a tiling texture and how many units one tile covers.
export function paint(color, tex = "plain", scale = 3, more = {}) {
  return { rgb: hex(color), layer: LAYER[tex], scale, glow: 0, jitter: 0, ...more };
}

// Repeatable randomness: the room must come out the same every time it is built.
export function dice(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const middle = (a, b) => a.map((v, i) => (v + b[i]) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const HOME = { x: 0, y: 0, z: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1], size: 1, yaw: 0, level: true };

export class Kit {
  constructor(letters = null) {
    this.letters = letters; // the cushion alphabet, from type/name.json
    this.count = 0;
    this.room = 4096;
    this.position = new Float32Array(this.room * 3);
    this.normal = new Float32Array(this.room * 3);
    this.color = new Uint8Array(this.room * 4);
    this.surface = new Float32Array(this.room * 3);
    this.index = [];
    this.solids = []; // boxes and ramps, turned about the vertical
    this.posts = []; // upright cylinders
    this.fields = []; // lumpy ground: a height for every point
    this.place = HOME;
    this.random = dice(7);
  }

  grow() {
    this.room *= 2;
    for (const [key, Type, size] of [["position", Float32Array, 3], ["normal", Float32Array, 3], ["color", Uint8Array, 4], ["surface", Float32Array, 3]]) {
      const more = new Type(this.room * size);
      more.set(this[key]);
      this[key] = more;
    }
  }

  // Where things go -------------------------------------------------------------------

  // Draw something in its own coordinates, moved to x, y, z, turned by yaw and resized.
  at(x, y, z, yaw, draw, size = 1) {
    return this.tip(x, y, z, { yaw, size }, draw);
  }

  // The same, but leaning as well. Nothing drawn at a lean gets a collider.
  tip(x, y, z, { yaw = 0, pitch = 0, roll = 0, size = 1 }, draw) {
    const was = this.place;
    const [wx, wy, wz] = this.world(x, y, z);
    const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
    // Turn, then nod, then roll: the images of the three axes
    const own = [
      [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr],
      [-cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr],
      [sy * cp, -sp, cy * cp],
    ];
    const m = own.flatMap((a) => this.turn(a[0], a[1], a[2]));
    this.place = { x: wx, y: wy, z: wz, m, size: was.size * size, yaw: was.yaw + yaw, level: was.level && !pitch && !roll };
    draw(this);
    this.place = was;
    return this;
  }

  turn(x, y, z) {
    const { m } = this.place;
    return [x * m[0] + y * m[3] + z * m[6], x * m[1] + y * m[4] + z * m[7], x * m[2] + y * m[5] + z * m[8]];
  }

  world(x, y, z) {
    const p = this.place;
    const t = this.turn(x * p.size, y * p.size, z * p.size);
    return [p.x + t[0], p.y + t[1], p.z + t[2]];
  }

  corner(p, n, rgb, glow, u, v, layer) {
    if (this.count === this.room) this.grow();
    const { m, size, x, y, z } = this.place;
    const i = this.count * 3;
    const [a, b, c] = [p[0] * size, p[1] * size, p[2] * size];
    this.position[i] = x + a * m[0] + b * m[3] + c * m[6];
    this.position[i + 1] = y + a * m[1] + b * m[4] + c * m[7];
    this.position[i + 2] = z + a * m[2] + b * m[5] + c * m[8];
    this.normal[i] = n[0] * m[0] + n[1] * m[3] + n[2] * m[6];
    this.normal[i + 1] = n[0] * m[1] + n[1] * m[4] + n[2] * m[7];
    this.normal[i + 2] = n[0] * m[2] + n[1] * m[5] + n[2] * m[8];
    this.surface[i] = u;
    this.surface[i + 1] = v;
    this.surface[i + 2] = layer;
    const o = this.count * 4;
    this.color[o] = rgb[0];
    this.color[o + 1] = rgb[1];
    this.color[o + 2] = rgb[2];
    this.color[o + 3] = glow;
    return this.count++;
  }

  tint(pt) {
    if (!pt.jitter) return pt.rgb;
    const k = 1 + (this.random() - 0.5) * pt.jitter;
    return pt.rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  }

  // Flat things -----------------------------------------------------------------------

  // A flat patch from corner `a` along edges `e` and `f`; it faces e x f.
  patch(a, e, f, pt, { grain = GRAIN, u0 = 0, v0 = 0, fit = false } = {}) {
    const n = unit(cross(e, f));
    const le = length(e);
    const lf = length(f);
    const { size } = this.place;
    const nu = Math.max(1, Math.ceil((le * size) / grain));
    const nv = Math.max(1, Math.ceil((lf * size) / grain));
    const rgb = this.tint(pt);
    const start = this.count;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const s = i / nu;
        const t = j / nv;
        const u = fit ? s : u0 + (le * s) / pt.scale;
        const v = fit ? t : v0 + (lf * t) / pt.scale;
        this.corner([a[0] + e[0] * s + f[0] * t, a[1] + e[1] * s + f[1] * t, a[2] + e[2] * s + f[2] * t], n, rgb, pt.glow, u, v, pt.layer);
      }
    }
    this.weave(start, nu, nv);
    return this;
  }

  // Join a grid of corners, (nu + 1) to a row, into triangles.
  weave(start, nu, nv, flip = false) {
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const o = start + j * (nu + 1) + i;
        if (flip) this.index.push(o, o + nu + 2, o + 1, o, o + nu + 1, o + nu + 2);
        else this.index.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1);
      }
    }
  }

  // Any triangle, split along its longest side until it is fine enough to hold light.
  triangle(a, b, c, n, pt, uv, grain = GRAIN, rgb = this.tint(pt)) {
    const sides = [length(sub(b, a)), length(sub(c, b)), length(sub(a, c))];
    const long = Math.max(...sides);
    if (long * this.place.size > grain) {
      if (long === sides[0]) {
        const m = middle(a, b);
        this.triangle(a, m, c, n, pt, uv, grain, rgb);
        this.triangle(m, b, c, n, pt, uv, grain, rgb);
      } else if (long === sides[1]) {
        const m = middle(b, c);
        this.triangle(a, b, m, n, pt, uv, grain, rgb);
        this.triangle(a, m, c, n, pt, uv, grain, rgb);
      } else {
        const m = middle(c, a);
        this.triangle(a, b, m, n, pt, uv, grain, rgb);
        this.triangle(m, b, c, n, pt, uv, grain, rgb);
      }
      return;
    }
    this.index.push(...[a, b, c].map((p) => this.corner(p, n, rgb, pt.glow, ...uv(p), pt.layer)));
  }

  // x and z are the middle of the box, y its underside.
  box(x, y, z, w, h, d, pt, { top = pt, front = pt, faces = "tnsewb", solid = true, grain } = {}) {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    const y1 = y + h;
    const o = { grain };
    if (faces.includes("s")) this.patch([x0, y, z1], [w, 0, 0], [0, h, 0], front, o);
    if (faces.includes("n")) this.patch([x1, y, z0], [-w, 0, 0], [0, h, 0], pt, o);
    if (faces.includes("e")) this.patch([x1, y, z1], [0, 0, -d], [0, h, 0], pt, o);
    if (faces.includes("w")) this.patch([x0, y, z0], [0, 0, d], [0, h, 0], pt, o);
    if (faces.includes("t")) this.patch([x0, y1, z1], [w, 0, 0], [0, 0, -d], top, o);
    if (faces.includes("b") && y + this.place.y > 0.05) this.patch([x0, y, z0], [w, 0, 0], [0, 0, d], pt, o);
    if (solid) this.solid(x, y, z, w, h, d);
    return this;
  }

  // A box with its edges rubbed round by r. This is what most things in the room are.
  slab(x, y, z, w, h, d, r, pt, { solid = true, grain = 2.4, seg = 2, foot = true } = {}) {
    const half = [w / 2, h / 2, d / 2];
    r = Math.min(r, ...half.map((v) => v * 0.999));
    const mid = [x, y + h / 2, z];
    const { size } = this.place;
    const lines = half.map((H) => {
      const flat = H - r;
      const n = Math.max(1, Math.ceil((flat * 2 * size) / grain));
      const edge = Array.from({ length: seg }, (_, i) => flat + r * Math.tan(((i + 1) / seg) * (Math.PI / 4)));
      return [...edge.map((v) => -v).reverse(), ...Array.from({ length: n + 1 }, (_, i) => -flat + (2 * flat * i) / n), ...edge];
    });
    const rgb = this.tint(pt);
    for (let axis = 0; axis < 3; axis++) {
      const [ua, va] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const side of [1, -1]) {
        if (!foot && axis === 1 && side < 0) continue;
        const start = this.count;
        for (const v of lines[va]) {
          for (const u of lines[ua]) {
            const p = [0, 0, 0];
            p[axis] = side * half[axis];
            p[ua] = u;
            p[va] = v;
            const core = p.map((c, i) => clamp(c, -(half[i] - r), half[i] - r));
            const n = unit(sub(p, core));
            this.corner(core.map((c, i) => mid[i] + c + n[i] * r), n, rgb, pt.glow, (axis === 0 ? v : u) / pt.scale, (axis === 0 ? u : v) / pt.scale, pt.layer);
          }
        }
        this.weave(start, lines[ua].length - 1, lines[va].length - 1, side < 0);
      }
    }
    if (solid) this.solid(x, y, z, w, h, d);
    return this;
  }

  // A wedge whose top climbs from y + h0 at the left end to y + h1 at the right.
  wedge(x, y, z, w, d, h0, h1, pt, { solid = true, top = pt } = {}) {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    const flat = (p) => [p[0] / pt.scale, p[1] / pt.scale];
    const south = [[x0, y, z1], [x1, y, z1], [x1, y + h1, z1], [x0, y + h0, z1]];
    const north = [[x1, y, z0], [x0, y, z0], [x0, y + h0, z0], [x1, y + h1, z0]];
    for (const [q, n] of [[south, [0, 0, 1]], [north, [0, 0, -1]]]) {
      this.triangle(q[0], q[1], q[2], n, pt, flat);
      this.triangle(q[0], q[2], q[3], n, pt, flat);
    }
    if (h1 > 0) this.patch([x1, y, z1], [0, 0, -d], [0, h1, 0], pt);
    if (h0 > 0) this.patch([x0, y, z0], [0, 0, d], [0, h0, 0], pt);
    this.patch([x0, y + h0, z1], [w, h1 - h0, 0], [0, 0, -d], top);
    if (solid) this.solid(x, y, z, w, h0, d, h1);
    return this;
  }

  // A board from one point to another, `thick` through and with its top on the line.
  // Lean it on something and it becomes a ramp.
  ramp(a, b, wide, thick, pt, { solid = true, grain = 2, round = 0.08, ghost = false } = {}) {
    const run = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const rise = b[1] - a[1];
    const long = Math.hypot(run, rise);
    const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    this.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, yaw, (k) => {
      if (!ghost) k.tip(0, 0, 0, { roll: Math.atan2(rise, run) }, (r) => r.slab(0, -thick, 0, long, thick, wide, round, pt, { grain }));
      if (solid) k.solid(0, -rise / 2 - thick, 0, run, thick, wide, rise + thick, { under: thick });
    });
    return this;
  }

  // Turned things -----------------------------------------------------------------------

  // Cylinder, cone or anything between. `n` sides; r0 at the foot, r1 at the top.
  drum(x, y, z, r0, r1, h, n, pt, { top = pt, bottom = false, open = false, smooth = true, solid = false, turn = 0, inside = false } = {}) {
    const rgb = this.tint(pt);
    const rows = Math.max(1, Math.ceil((h * this.place.size) / (GRAIN * 1.4)));
    const lean = (r0 - r1) / h;
    const flip = inside ? -1 : 1;
    const start = this.count;
    const ring = (k) => (k / n) * Math.PI * 2 + turn;
    const around = Math.max(1, Math.round((Math.PI * 2 * Math.max(r0, r1)) / pt.scale));
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const r = r0 + (r1 - r0) * t;
      for (let k = 0; k <= n; k++) {
        for (const side of smooth ? [0] : [-0.5, 0.5]) {
          const a = ring(k);
          const f = ring(k + side);
          const nn = unit([Math.sin(f), lean, Math.cos(f)]).map((v) => v * flip);
          this.corner([x + Math.sin(a) * r, y + h * t, z + Math.cos(a) * r], nn, rgb, pt.glow, (k / n) * around, (h * t) / pt.scale, pt.layer);
        }
      }
    }
    const per = smooth ? 1 : 2;
    const row = (n + 1) * per;
    for (let j = 0; j < rows; j++) {
      for (let k = 0; k < n; k++) {
        const o = start + j * row + (smooth ? k : k * 2 + 1);
        const q = [o, o + 1, o + 1 + row, o + row];
        if (inside) this.index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        else this.index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
    }
    if (!open && r1 > 0.01) this.disc(x, y + h, z, r1, n, top, turn);
    if (bottom) this.disc(x, y, z, r0, n, pt, turn, true);
    if (solid) this.post(x, y, z, Math.max(r0, r1), h);
    return this;
  }

  disc(x, y, z, r, n, pt, turn = 0, down = false) {
    const nn = [0, down ? -1 : 1, 0];
    const uv = (p) => [p[0] / pt.scale, p[2] / pt.scale];
    const rgb = this.tint(pt);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + turn;
      const b = ((k + 1) / n) * Math.PI * 2 + turn;
      const pa = [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
      const pb = [x + Math.sin(b) * r, y, z + Math.cos(b) * r];
      if (down) this.triangle([x, y, z], pb, pa, nn, pt, uv, GRAIN * 1.5, rgb);
      else this.triangle([x, y, z], pa, pb, nn, pt, uv, GRAIN * 1.5, rgb);
    }
    return this;
  }

  // Spin an outline of [radius, height] points round the vertical, the way a lathe would.
  // Go up the outside (and down the inside); corners sharper than about 40 degrees stay sharp.
  // Parts that lie nearly flat take their texture from above, or it would pinch to a point.
  lathe(x, y, z, outline, n, pt, { solid = false } = {}) {
    const face = outline.slice(1).map((b, i) => {
      const a = outline[i];
      return unit([b[1] - a[1], a[0] - b[0], 0]);
    });
    const flat = face.map((f) => Math.abs(f[1]) > 0.8);
    const rows = [];
    let run = 0;
    outline.forEach((p, i) => {
      if (i) run += Math.hypot(p[0] - outline[i - 1][0], p[1] - outline[i - 1][1]);
      const [before, after] = [face[i - 1], face[i]];
      const pair = !before ? [after] : !after ? [before] : before[0] * after[0] + before[1] * after[1] > 0.76 ? [unit([before[0] + after[0], before[1] + after[1], 0])] : [before, after];
      if (pair.length === 1 && before && after && flat[i - 1] !== flat[i]) pair.push(pair[0]);
      pair.forEach((nn, k) => rows.push({ p, nn, run, cut: k === 1, flat: flat[k || !before ? i : i - 1] }));
    });
    const wide = Math.max(...outline.map((p) => p[0]));
    const around = Math.max(1, Math.round((Math.PI * 2 * wide) / pt.scale));
    const rgb = this.tint(pt);
    const start = this.count;
    for (const { p, nn, run: v, flat: above } of rows) {
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2;
        const [px, pz] = [Math.sin(a) * p[0], Math.cos(a) * p[0]];
        const [tu, tv] = above ? [px / pt.scale, pz / pt.scale] : [(k / n) * around, v / pt.scale];
        this.corner([x + px, y + p[1], z + pz], [Math.sin(a) * nn[0], nn[1], Math.cos(a) * nn[0]], rgb, pt.glow, tu, tv, pt.layer);
      }
    }
    rows.forEach((row, j) => {
      if (!j || row.cut) return;
      for (let k = 0; k < n; k++) {
        const o = start + (j - 1) * (n + 1) + k;
        this.index.push(o, o + 1, o + n + 2, o, o + n + 2, o + n + 1);
      }
    });
    if (solid) this.post(x, y, z, wide, Math.max(...outline.map((p) => p[1])));
    return this;
  }

  ball(x, y, z, rx, ry, rz, pt, { rows = 7, cols = 12 } = {}) {
    const rgb = this.tint(pt);
    const start = this.count;
    for (let j = 0; j <= rows; j++) {
      const lat = (j / rows) * Math.PI;
      for (let k = 0; k <= cols; k++) {
        const lon = (k / cols) * Math.PI * 2;
        const n = [Math.sin(lat) * Math.sin(lon), -Math.cos(lat), Math.sin(lat) * Math.cos(lon)];
        this.corner([x + n[0] * rx, y + n[1] * ry, z + n[2] * rz], unit([n[0] / rx, n[1] / ry, n[2] / rz]), rgb, pt.glow, (k / cols) * Math.max(1, Math.round((6 * rx) / pt.scale)), ((j / rows) * 3 * ry) / pt.scale, pt.layer);
      }
    }
    this.weave(start, cols, rows);
    return this;
  }

  // Pipe along a list of points. `r` can change along the way if it is a function of 0 to 1.
  tube(points, r, n, pt, { closed = false, ends = false } = {}) {
    const rgb = this.tint(pt);
    const count = points.length;
    const start = this.count;
    const thick = typeof r === "function" ? r : () => r;
    // Each ring carries on from the last, so the pipe never twists, even where it turns upright
    const rings = [];
    for (let i = 0; i < count + (closed ? 1 : 0); i++) {
      const before = points[closed ? (i - 1 + count) % count : Math.max(0, i - 1)];
      const after = points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)];
      const along = unit(sub(after, before));
      const last = rings[i - 1]?.side ?? cross(along, Math.abs(along[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]);
      const off = dot(last, along);
      rings.push({ along, side: unit(last.map((v, j) => v - along[j] * off)) });
    }
    // A loop has to meet its own start: share what's left over around it
    const [first, end] = [rings[0], rings[rings.length - 1]];
    const over = closed ? Math.atan2(dot(cross(first.side, end.side), first.along), dot(first.side, end.side)) : 0;
    let run = 0;
    for (let i = 0; i < rings.length; i++) {
      const p = points[i % count];
      const { along, side } = rings[i];
      const up = cross(side, along);
      const spin = (over * i) / count;
      if (i) run += length(sub(p, points[(i - 1) % count]));
      const rr = thick(i / (count - 1));
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2 + spin;
        const nn = [0, 1, 2].map((j) => side[j] * Math.cos(a) + up[j] * Math.sin(a));
        this.corner([0, 1, 2].map((j) => p[j] + nn[j] * rr), nn, rgb, pt.glow, k / n, run / pt.scale, pt.layer);
      }
    }
    this.weave(start, n, count - 1 + (closed ? 1 : 0), true);
    if (ends && !closed) {
      for (const [at, near, far] of [[0, points[0], points[1]], [count - 1, points[count - 1], points[count - 2]]]) {
        const nn = unit(sub(near, far));
        const c = this.corner(near, nn, rgb, pt.glow, 0, 0, pt.layer);
        const rim = start + at * (n + 1);
        const first = this.count;
        for (let k = 0; k <= n; k++) {
          const o = (rim + k) * 3;
          this.copy(o, nn);
        }
        for (let k = 0; k < n; k++) this.index.push(c, first + (at ? k : k + 1), first + (at ? k + 1 : k));
      }
    }
    return this;
  }

  // Repeat a corner that's already placed, facing another way.
  copy(o, n) {
    if (this.count === this.room) this.grow();
    const i = this.count * 3;
    for (let k = 0; k < 3; k++) {
      this.position[i + k] = this.position[o + k];
      this.surface[i + k] = this.surface[o + k];
    }
    this.normal.set(this.turn(...n), i);
    this.color.set(this.color.subarray((o / 3) * 4, (o / 3) * 4 + 4), this.count * 4);
    return this.count++;
  }

  // Soft things ---------------------------------------------------------------------------

  // A curved sheet. at(u, v) gives the point, with u and v from 0 to 1; it faces du x dv.
  sheet(nu, nv, at, pt, { uv = null, flip = false, both = false } = {}) {
    const rgb = this.tint(pt);
    const grid = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) grid.push(at(i / nu, j / nv));
    const get = (i, j) => grid[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)];
    for (const side of both ? [1, -1] : [flip ? -1 : 1]) {
      const start = this.count;
      for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
          const n = unit(cross(sub(get(i + 1, j), get(i - 1, j)), sub(get(i, j + 1), get(i, j - 1)))).map((v) => v * side);
          const p = get(i, j);
          const [u, v] = uv ? uv(i / nu, j / nv, p) : [p[0] / pt.scale, (p[1] + p[2]) / pt.scale];
          this.corner(p, n, rgb, pt.glow, u, v, pt.layer);
        }
      }
      this.weave(start, nu, nv, side < 0);
    }
    return this;
  }

  // Clay. `far(x, y, z)` says how far a point is from the surface, less than zero inside;
  // the skin is found on a grid `step` apart. pt can be a function of the point.
  sculpt(lo, hi, step, far, pt) {
    const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1);
    const at = (i, j, k) => i + n[0] * (j + n[1] * k);
    const field = new Float32Array(n[0] * n[1] * n[2]);
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) field[at(i, j, k)] = far(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
    const made = new Int32Array(field.length).fill(-1);
    const e = step * 0.35;
    for (let k = 0; k < n[2] - 1; k++) {
      for (let j = 0; j < n[1] - 1; j++) {
        for (let i = 0; i < n[0] - 1; i++) {
          let inside = 0;
          for (let c = 0; c < 8; c++) if (field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) inside++;
          if (inside === 0 || inside === 8) continue;
          // The corner goes in the middle of wherever the surface crosses this cell's edges
          const sum = [0, 0, 0];
          let hits = 0;
          for (let axis = 0; axis < 3; axis++) {
            for (let c = 0; c < 4; c++) {
              const o = [0, 0, 0];
              o[(axis + 1) % 3] = c & 1;
              o[(axis + 2) % 3] = c >> 1;
              const a = field[at(i + o[0], j + o[1], k + o[2])];
              o[axis] = 1;
              const b = field[at(i + o[0], j + o[1], k + o[2])];
              if (a < 0 === b < 0) continue;
              o[axis] = a / (a - b);
              for (let q = 0; q < 3; q++) sum[q] += o[q];
              hits++;
            }
          }
          const p = [lo[0] + (i + sum[0] / hits) * step, lo[1] + (j + sum[1] / hits) * step, lo[2] + (k + sum[2] / hits) * step];
          const g = unit([0, 1, 2].map((q) => {
            const [a, b] = [p.slice(), p.slice()];
            a[q] += e;
            b[q] -= e;
            return far(...a) - far(...b);
          }));
          const ink = typeof pt === "function" ? pt(...p, g) : pt;
          // Textures are laid on from whichever side the surface faces most
          const [ax, ay, az] = g.map(Math.abs);
          const uv = ay > ax && ay > az ? [p[0], p[2]] : ax > az ? [p[2], p[1]] : [p[0], p[1]];
          made[at(i, j, k)] = this.corner(p, g, ink.rgb, ink.glow, uv[0] / ink.scale, uv[1] / ink.scale, ink.layer);
        }
      }
    }
    for (let k = 0; k < n[2] - 1; k++) {
      for (let j = 0; j < n[1] - 1; j++) {
        for (let i = 0; i < n[0] - 1; i++) {
          const here = field[at(i, j, k)] < 0;
          for (let axis = 0; axis < 3; axis++) {
            const o = [i, j, k];
            const [a, b] = [(axis + 1) % 3, (axis + 2) % 3];
            if (!o[a] || !o[b]) continue;
            o[axis]++;
            if (here === field[at(...o)] < 0) continue;
            o[axis]--;
            const back = (da, db) => {
              const q = [i, j, k];
              q[a] -= da;
              q[b] -= db;
              return made[at(...q)];
            };
            const quad = [back(1, 1), back(0, 1), back(0, 0), back(1, 0)];
            if (quad.includes(-1)) continue;
            if (here) this.index.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
            else this.index.push(quad[0], quad[2], quad[1], quad[0], quad[3], quad[2]);
          }
        }
      }
    }
    return this;
  }

  // Sewing ------------------------------------------------------------------------------------

  // Running stitch along a line of points. `up` is which way the cloth faces.
  sew(points, pt, { dash = 0.55, gap = 0.4, wide = 0.13, up = [0, 1, 0], closed = false } = {}) {
    const loop = closed ? [...points, points[0]] : points;
    const seg = loop.slice(1).map((p, i) => length(sub(p, loop[i])));
    const total = seg.reduce((a, b) => a + b, 0);
    const n = Math.max(1, Math.round(total / (dash + gap)));
    const step = total / n;
    const on = (s) => {
      let i = 0;
      while (i < seg.length - 1 && s > seg[i]) s -= seg[i++];
      const t = Math.min(1, s / (seg[i] || 1));
      return loop[i].map((v, q) => v + (loop[i + 1][q] - v) * t);
    };
    const rgb = this.tint(pt);
    for (let i = 0; i < n; i++) {
      const a = on(i * step + gap / 2);
      const b = on(i * step + gap / 2 + dash * (step / (dash + gap)));
      const along = unit(sub(b, a));
      const side = unit(cross(up, along)).map((v) => (v * wide) / 2);
      const lift = up.map((v) => v * wide * 0.55);
      const start = this.count;
      // A grain of rice: low at the ends, high in the middle
      for (const [t, h] of [[0, 0.1], [0.22, 1], [0.78, 1], [1, 0.1]]) {
        const c = a.map((v, q) => v + (b[q] - v) * t + lift[q] * h);
        const w = h < 0.5 ? 0.4 : 1;
        this.corner(c.map((v, q) => v + side[q] * w - lift[q] * h), side, rgb, pt.glow, 0, t, pt.layer);
        this.corner(c, up, rgb, pt.glow, 0.5, t, pt.layer);
        this.corner(c.map((v, q) => v - side[q] * w - lift[q] * h), side.map((v) => -v), rgb, pt.glow, 1, t, pt.layer);
      }
      this.weave(start, 2, 3);
    }
    return this;
  }

  // A stuffed letter standing up, both halves sewn together round the edge.
  // x is its left side, y its foot and z the seam. Returns how wide it came out.
  cushion(ch, x, y, z, height, depth, pt, { trim, thread, solid = true } = {}) {
    const { cap, letters } = this.letters;
    const g = letters[ch];
    const s = height / cap;
    const puff = depth / 2 / Math.max(...g.points.map((p) => p[2]));
    // Corners on the seam belong to both halves, which is what makes the edge look round
    const half = g.points.length;
    const at = [];
    for (const side of [1, -1]) for (const p of g.points) at.push([x + p[0] * s, y + p[1] * s, z + side * p[2] * puff]);
    const same = (i) => (i >= half && !g.points[i - half][2] ? i - half : i);
    const faces = [...g.faces, ...g.faces.map((f) => [f[0] + half, f[2] + half, f[1] + half])].map((f) => f.map(same));
    const lean = at.map(() => [0, 0, 0]);
    for (const [a, b, c] of faces) {
      const n = cross(sub(at[b], at[a]), sub(at[c], at[a]));
      for (const i of [a, b, c]) for (let q = 0; q < 3; q++) lean[i][q] += n[q];
    }
    const rgb = this.tint(pt);
    const start = this.count;
    at.forEach((p, i) => this.corner(p, unit(lean[i]), rgb, pt.glow, p[0] / pt.scale, p[1] / pt.scale, pt.layer));
    for (const f of faces) this.index.push(...f.map((i) => i + start));
    const loops = g.seam.map((loop) => loop.map(([a, b]) => [x + a * s, y + b * s, z]));
    if (trim) for (const loop of loops) this.tube(loop, height * 0.02, 6, trim, { closed: true });
    if (thread) for (const [a, b, rise] of g.stitches) for (const side of [1, -1]) this.sew([a, b].map((p) => [x + p[0] * s, y + p[1] * s, z + side * (rise * puff + height * 0.002)]), thread, { dash: 1, gap: 0, wide: height * 0.022, up: [0, 0, side] });
    if (solid) this.standing(g.seam.map((loop) => loop.map(([a, b]) => [x + a * s, y + b * s])), z + depth * 0.36, depth * 0.72);
    return g.width * s;
  }

  // A flat shape with holes, stood up and given thickness: the front is at z.
  plate(paths, z, depth, pt, { side = pt, back = pt, front = pt, grain = GRAIN, uv = null, solid = false } = {}) {
    const [outer, ...holes] = paths.map((path) => path.map(([a, b]) => new Vector2(a, b)));
    const flat = [...outer, ...holes.flat()];
    const spread = uv ?? ((p) => [p[0] / pt.scale, p[1] / pt.scale]);
    for (const face of ShapeUtils.triangulateShape(outer, holes)) {
      const [a, b, c] = face.map((i) => [flat[i].x, flat[i].y, z]);
      const ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      const t = ccw ? [a, b, c] : [a, c, b];
      if (front) this.triangle(...t, [0, 0, 1], front, spread, grain, front.rgb);
      if (back) {
        const q = t.map((p) => [p[0], p[1], z - depth]);
        this.triangle(q[0], q[2], q[1], [0, 0, -1], back, (p) => [p[0] / back.scale, p[1] / back.scale], grain, back.rgb);
      }
    }
    paths.forEach((path, which) => {
      // Outsides have to run clockwise and holes the other way, so "left" is always outside
      const area = path.reduce((sum, p, i) => sum + p[0] * path[(i + 1) % path.length][1] - path[(i + 1) % path.length][0] * p[1], 0);
      const run = area < 0 === (which === 0) ? path : [...path].reverse();
      for (let i = 0; i < run.length; i++) {
        const [ax, ay] = run[i];
        const [bx, by] = run[(i + 1) % run.length];
        if (Math.hypot(bx - ax, by - ay) < 1e-4) continue;
        this.patch([ax, ay, z], [bx - ax, by - ay, 0], [0, 0, -depth], side, { grain: Math.max(grain, depth) });
      }
    });
    if (solid) this.standing(paths, z, depth);
    return this;
  }

  // Draw something flat and facing +z, then move every corner of it: map(x, y, z) says where.
  bend(map, draw) {
    const start = this.count;
    draw(this);
    const e = 0.05;
    for (let i = start * 3; i < this.count * 3; i += 3) {
      const [x, y, z] = this.position.subarray(i, i + 3);
      const across = sub(map(x + e, y, z), map(x - e, y, z));
      const up = sub(map(x, y + e, z), map(x, y - e, z));
      this.normal.set(unit(cross(across, up)), i);
      this.position.set(map(x, y, z), i);
    }
    return this;
  }

  // Colliders ---------------------------------------------------------------------------------

  // Slice an upright shape into strips so every ledge and slope can be stood on.
  standing(paths, z, depth) {
    const edges = [];
    for (const path of paths) {
      for (let i = 0; i < path.length; i++) {
        const a = path[i];
        const b = path[(i + 1) % path.length];
        if (Math.abs(a[0] - b[0]) > 1e-6) edges.push(a[0] < b[0] ? [a, b] : [b, a]);
      }
    }
    const cuts = [...new Set(paths.flat().map((p) => +p[0].toFixed(3)))].sort((a, b) => a - b);
    const height = ([a, b], x) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [x0, x1] = [cuts[i], cuts[i + 1]];
      if (x1 - x0 < 0.004) continue;
      const mid = (x0 + x1) / 2;
      const over = edges.filter(([a, b]) => a[0] < mid && b[0] > mid).sort((p, q) => height(p, mid) - height(q, mid));
      for (let k = 0; k + 1 < over.length; k += 2) {
        const foot = Math.min(height(over[k], x0), height(over[k], x1));
        this.solid(mid, foot, z - depth / 2, x1 - x0, height(over[k + 1], x0) - foot, depth, height(over[k + 1], x1) - foot);
      }
    }
  }

  // A box; give h1 to slope the top from h at the left end to h1 at the right.
  solid(x, y, z, w, h, d, h1 = h, more = null) {
    const { m, size, level, yaw } = this.place;
    if (!level) return this;
    const [wx, wy, wz] = this.world(x, y, z);
    this.solids.push({ x: wx, z: wz, hw: (w * size) / 2, hd: (d * size) / 2, cos: Math.cos(yaw), sin: Math.sin(yaw), y0: wy, a: wy + h * size, b: wy + h1 * size, top: wy + Math.max(h, h1) * size, ...more });
    return this;
  }

  post(x, y, z, r, h, more = null) {
    const { size, level } = this.place;
    if (!level) return this;
    const [wx, wy, wz] = this.world(x, y, z);
    this.posts.push({ x: wx, z: wz, r: r * size, y0: wy, top: wy + h * size, ...more });
    return this;
  }
}
