// The town has no model files. Everything in it is drawn by this kit out of boxes, prisms,
// tubes and extruded letters, and goes into one mesh, so the whole place is one draw call.
//
// Light is stored per corner, so big faces are cut into a grid no coarser than GRAIN.
// Whatever is solid also registers a collider, which is all the walking code ever reads.

import { ShapeUtils, Vector2 } from "./vendor/three.js";
import { LAYER } from "./textures.js";

const GRAIN = 1.5;

export function hex(value) {
  const n = parseInt(value.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

// A paint is a tint, a tiling texture and how many units one tile covers.
export function paint(color, tex = "plain", scale = 3, more = {}) {
  return { rgb: hex(color), layer: LAYER[tex], scale, glow: 0, jitter: 0, ...more };
}

// Repeatable randomness: the town must come out the same every time it is built.
export function dice(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const middle = (a, b) => a.map((v, i) => (v + b[i]) / 2);

export class Kit {
  constructor(font) {
    this.font = font;
    this.position = [];
    this.normal = [];
    this.color = [];
    this.surface = [];
    this.index = [];
    this.solids = []; // boxes and ramps, turned about the vertical
    this.posts = []; // upright cylinders
    this.place = { x: 0, y: 0, z: 0, cos: 1, sin: 0, yaw: 0 };
    this.random = dice(7);
  }

  // Draw something in its own coordinates, moved to x, y, z and turned by yaw.
  at(x, y, z, yaw, draw) {
    const was = this.place;
    const [wx, wy, wz] = this.world(x, y, z);
    const turn = was.yaw + yaw;
    this.place = { x: wx, y: wy, z: wz, cos: Math.cos(turn), sin: Math.sin(turn), yaw: turn };
    draw(this);
    this.place = was;
    return this;
  }

  world(x, y, z) {
    const m = this.place;
    return [m.x + x * m.cos + z * m.sin, m.y + y, m.z - x * m.sin + z * m.cos];
  }

  corner(p, n, rgb, glow, u, v, layer) {
    const m = this.place;
    this.position.push(...this.world(p[0], p[1], p[2]));
    this.normal.push(n[0] * m.cos + n[2] * m.sin, n[1], -n[0] * m.sin + n[2] * m.cos);
    this.color.push(rgb[0], rgb[1], rgb[2], glow);
    this.surface.push(u, v, layer);
    return this.position.length / 3 - 1;
  }

  tint(pt) {
    if (!pt.jitter) return pt.rgb;
    const k = 1 + (this.random() - 0.5) * pt.jitter;
    return pt.rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  }

  // A flat patch from corner `a` along edges `e` and `f`; it faces e x f.
  patch(a, e, f, pt, { grain = GRAIN, u0 = 0, v0 = 0, fit = false } = {}) {
    const n = unit(cross(e, f));
    const le = length(e);
    const lf = length(f);
    const nu = Math.max(1, Math.ceil(le / grain));
    const nv = Math.max(1, Math.ceil(lf / grain));
    const rgb = this.tint(pt);
    const start = this.position.length / 3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const s = i / nu;
        const t = j / nv;
        const u = fit ? s : u0 + (le * s) / pt.scale;
        const v = fit ? t : v0 + (lf * t) / pt.scale;
        this.corner([a[0] + e[0] * s + f[0] * t, a[1] + e[1] * s + f[1] * t, a[2] + e[2] * s + f[2] * t], n, rgb, pt.glow, u, v, pt.layer);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const o = start + j * (nu + 1) + i;
        this.index.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1);
      }
    }
  }

  // Any triangle, split along its longest side until it is fine enough to hold light.
  triangle(a, b, c, n, pt, uv, grain = GRAIN, rgb = this.tint(pt)) {
    const sides = [length(sub(b, a)), length(sub(c, b)), length(sub(a, c))];
    const long = Math.max(...sides);
    if (long > grain) {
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

  // A wedge whose top climbs from y + h0 at the west end to y + h1 at the east end.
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

  // A roof with its ridge running east to west.
  gable(x, y, z, w, h, d, pt, end = pt) {
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const half = d / 2;
    this.patch([x0, y, z + half], [w, 0, 0], [0, h, -half], pt);
    this.patch([x1, y, z - half], [-w, 0, 0], [0, h, half], pt);
    const flat = (p) => [p[2] / end.scale, p[1] / end.scale];
    this.triangle([x1, y, z + half], [x1, y, z - half], [x1, y + h, z], [1, 0, 0], end, flat);
    this.triangle([x0, y, z - half], [x0, y, z + half], [x0, y + h, z], [-1, 0, 0], end, flat);
    return this;
  }

  // Cylinder, cone or anything between. `n` sides; r0 at the foot, r1 at the top.
  drum(x, y, z, r0, r1, h, n, pt, { top = pt, bottom = false, open = false, smooth = true, solid = false, turn = 0, inside = false } = {}) {
    const rgb = this.tint(pt);
    const rows = Math.max(1, Math.ceil(h / GRAIN));
    const lean = (r0 - r1) / h;
    const flip = inside ? -1 : 1;
    const start = this.position.length / 3;
    const ring = (k) => (k / n) * Math.PI * 2 + turn;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const r = r0 + (r1 - r0) * t;
      for (let k = 0; k <= n; k++) {
        for (const side of smooth ? [0] : [-0.5, 0.5]) {
          const a = ring(k);
          const f = ring(k + side);
          const nn = unit([Math.sin(f), lean, Math.cos(f)]).map((v) => v * flip);
          this.corner([x + Math.sin(a) * r, y + h * t, z + Math.cos(a) * r], nn, rgb, pt.glow, (k / n) * Math.max(1, Math.round((Math.PI * 2 * Math.max(r0, r1)) / pt.scale)), (h * t) / pt.scale, pt.layer);
        }
      }
    }
    const per = smooth ? 1 : 2;
    const row = (n + 1) * per;
    for (let j = 0; j < rows; j++) {
      for (let k = 0; k < n; k++) {
        const o = start + j * row + (smooth ? k : k * 2 + 1);
        const q = smooth ? [o, o + 1, o + 1 + row, o + row] : [o, o + 1, o + 1 + row, o + row];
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
      if (down) this.triangle([x, y, z], pb, pa, nn, pt, uv, GRAIN, rgb);
      else this.triangle([x, y, z], pa, pb, nn, pt, uv, GRAIN, rgb);
    }
  }

  // Pipe along a list of points.
  tube(points, r, n, pt, { closed = false } = {}) {
    const rgb = this.tint(pt);
    const count = points.length;
    const start = this.position.length / 3;
    let run = 0;
    for (let i = 0; i < count + (closed ? 1 : 0); i++) {
      const p = points[i % count];
      const before = points[closed ? (i - 1 + count) % count : Math.max(0, i - 1)];
      const after = points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)];
      const along = unit(sub(after, before));
      const side = unit(cross(along, Math.abs(along[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
      const up = cross(side, along);
      if (i) run += length(sub(p, points[(i - 1) % count]));
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2;
        const nn = [0, 1, 2].map((j) => side[j] * Math.cos(a) + up[j] * Math.sin(a));
        this.corner([0, 1, 2].map((j) => p[j] + nn[j] * r), nn, rgb, pt.glow, k / n, run / pt.scale, pt.layer);
      }
    }
    const rows = count - 1 + (closed ? 1 : 0);
    for (let i = 0; i < rows; i++) {
      for (let k = 0; k < n; k++) {
        const o = start + i * (n + 1) + k;
        this.index.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2);
      }
    }
    return this;
  }

  // A lumpy ball, for shrubs and steam.
  blob(x, y, z, rx, ry, rz, pt, { rows = 5, cols = 8, rough = 0.12, floor = -Infinity } = {}) {
    const rgb = this.tint(pt);
    const start = this.position.length / 3;
    const bumps = Array.from({ length: (rows + 1) * cols }, () => 1 + (this.random() - 0.5) * 2 * rough);
    for (let j = 0; j <= rows; j++) {
      const lat = (j / rows) * Math.PI;
      for (let k = 0; k <= cols; k++) {
        const lon = (k / cols) * Math.PI * 2;
        const n = [Math.sin(lat) * Math.sin(lon), -Math.cos(lat), Math.sin(lat) * Math.cos(lon)];
        const b = j === 0 || j === rows ? 1 : bumps[j * cols + (k % cols)];
        this.corner([x + n[0] * rx * b, Math.max(floor, y + n[1] * ry * b), z + n[2] * rz * b], unit([n[0] / rx, n[1] / ry, n[2] / rz]), rgb, pt.glow, (k / cols) * 2, j / rows, pt.layer);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let k = 0; k < cols; k++) {
        const o = start + j * (cols + 1) + k;
        this.index.push(o, o + 1, o + cols + 2, o, o + cols + 2, o + cols + 1);
      }
    }
    return this;
  }

  // Letters ---------------------------------------------------------------------------

  // How far apart the letters of a word sit when it is stretched to `width` at `height`.
  measure(text, width, height) {
    const { cap, gap, space, glyphs } = this.font;
    const unitsWide = (width / height) * cap;
    let fixed = -gap;
    let elastic = 0;
    for (const ch of text) {
      if (ch === " ") fixed += space;
      else {
        const { width: w, flex = 1 } = glyphs[ch];
        fixed += gap + w * (1 - flex);
        elastic += w * flex;
      }
    }
    return { stretch: (unitsWide - fixed) / elastic, scale: height / cap };
  }

  // Stands a word up: x is its left edge, y its foot, z its front face.
  word(text, x, y, z, width, height, depth, pt, { side = pt, solid = false, back = false, grain = GRAIN } = {}) {
    const { stretch, scale } = this.measure(text, width, height);
    const { cap, gap, space, glyphs } = this.font;
    let pen = 0;
    for (const ch of text) {
      if (ch === " ") {
        pen += space;
        continue;
      }
      const glyph = glyphs[ch];
      const wide = glyph.width * stretch;
      const paths = glyph.paths.map((path) => path.map(([a, slope, h]) => [x + (pen + a + slope * wide) * scale, y + h * scale]));
      this.letter(paths, z, depth, pt, side, back, grain);
      if (solid) this.letterSolid(paths, z, depth);
      const { flex = 1 } = glyph;
      pen += glyph.width * (1 - flex + flex * stretch) + gap;
    }
    return this;
  }

  letter(paths, z, depth, pt, side, back, grain) {
    const [outer, ...holes] = paths.map((path) => path.map(([a, b]) => new Vector2(a, b)));
    const flat = [...outer, ...holes.flat()];
    const uv = (p) => [p[0] / pt.scale, p[1] / pt.scale];
    const rgb = this.tint(pt);
    for (const face of ShapeUtils.triangulateShape(outer, holes)) {
      const [a, b, c] = face.map((i) => [flat[i].x, flat[i].y, z]);
      const ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      const t = ccw ? [a, b, c] : [a, c, b];
      this.triangle(...t, [0, 0, 1], pt, uv, grain, rgb);
      if (back) {
        const q = t.map((p) => [p[0], p[1], z - depth]);
        this.triangle(q[0], q[2], q[1], [0, 0, -1], pt, uv, grain, rgb);
      }
    }
    for (const path of paths) {
      for (let i = 0; i < path.length; i++) {
        const [ax, ay] = path[i];
        const [bx, by] = path[(i + 1) % path.length];
        if (Math.hypot(bx - ax, by - ay) < 1e-4) continue;
        // Outlines run clockwise with holes the other way, so "left" is always outside.
        this.patch([ax, ay, z], [bx - ax, by - ay, 0], [0, 0, -depth], side, { grain: Math.max(grain, depth / 3) });
      }
    }
  }

  // Slice a letter into upright strips so every ledge and slope can be stood on.
  letterSolid(paths, z, depth) {
    const edges = [];
    for (const path of paths) {
      for (let i = 0; i < path.length; i++) {
        const a = path[i];
        const b = path[(i + 1) % path.length];
        if (Math.abs(a[0] - b[0]) > 1e-6) edges.push(a[0] < b[0] ? [a, b] : [b, a]);
      }
    }
    const cuts = [...new Set(paths.flat().map((p) => +p[0].toFixed(4)))].sort((a, b) => a - b);
    const height = ([a, b], x) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [x0, x1] = [cuts[i], cuts[i + 1]];
      const mid = (x0 + x1) / 2;
      const over = edges.filter(([a, b]) => a[0] < mid && b[0] > mid).sort((p, q) => height(p, mid) - height(q, mid));
      for (let k = 0; k + 1 < over.length; k += 2) {
        const foot = Math.min(height(over[k], x0), height(over[k], x1));
        this.solid(mid, foot, z - depth / 2, x1 - x0, height(over[k + 1], x0) - foot, depth, height(over[k + 1], x1) - foot);
      }
    }
  }

  // Colliders -------------------------------------------------------------------------

  // A box; give h1 to slope the top from h at the west end to h1 at the east.
  solid(x, y, z, w, h, d, h1 = h) {
    const [wx, wy, wz] = this.world(x, y, z);
    this.solids.push({ x: wx, z: wz, hw: w / 2, hd: d / 2, cos: this.place.cos, sin: this.place.sin, y0: wy, a: wy + h, b: wy + h1, top: wy + Math.max(h, h1) });
    return this;
  }

  post(x, y, z, r, h) {
    const [wx, wy, wz] = this.world(x, y, z);
    this.posts.push({ x: wx, z: wz, r, y0: wy, top: wy + h });
    return this;
  }
}
