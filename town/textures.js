// Small tiling textures, drawn in code when the town loads. They hold grain, not colour:
// mid grey means "leave the paint alone", so one brick tile serves a red wall and a white one.

import { ClampToEdgeWrapping, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from "./vendor/three.js";

const SIZE = 128;

const NAMES = ["plain", "grass", "paving", "asphalt", "brick", "planks", "ribs", "shingle", "concrete", "stucco", "windows", "gravel", "hedge", "bark", "mesh", "glass", "tile"];
export const LAYER = Object.fromEntries(NAMES.map((name, i) => [name, i]));

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth noise that wraps, `n` cells across the tile.
function noise(u, v, n, s = 0) {
  const x = u * n;
  const y = v * n;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const w = (i) => ((i % n) + n) % n;
  const a = hash(w(xi), w(yi), s);
  const b = hash(w(xi + 1), w(yi), s);
  const c = hash(w(xi), w(yi + 1), s);
  const d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

const fbm = (u, v, n, s) => noise(u, v, n, s) * 0.55 + noise(u, v, n * 2, s + 1) * 0.3 + noise(u, v, n * 4, s + 2) * 0.15;
const grey = (k) => [k, k, k];

// Courses of blocks; returns how close we are to a joint, and which block this is.
function courses(u, v, across, down, shift = 0.5) {
  const row = Math.floor(v * down);
  const x = u * across + (row % 2 ? shift : 0);
  const col = Math.floor(x) % across;
  const fx = x - Math.floor(x);
  const fy = v * down - row;
  return { edge: Math.min(Math.min(fx, 1 - fx) / across, Math.min(fy, 1 - fy) / down), id: hash(col, row, 11), fy };
}

const DRAW = {
  plain: (u, v) => grey(0.5 + (fbm(u, v, 6, 1) - 0.5) * 0.09),
  grass: (u, v) => {
    const blades = noise(u, v, 64, 3) * 0.5 + noise(u, v, 32, 4) * 0.5;
    const patch = fbm(u, v, 4, 5);
    const k = 0.5 + (blades - 0.5) * 0.24 + (patch - 0.5) * 0.24;
    return [k + (patch - 0.5) * 0.08, k, k - 0.03];
  },
  paving: (u, v) => {
    const c = courses(u, v, 4, 8);
    const joint = c.edge < 0.009 ? -0.13 : 0;
    return grey(0.51 + (c.id - 0.5) * 0.1 + (noise(u, v, 32, 7) - 0.5) * 0.06 + joint);
  },
  asphalt: (u, v) => grey(0.5 + (noise(u, v, 64, 8) - 0.5) * 0.18 + (fbm(u, v, 4, 9) - 0.5) * 0.12),
  brick: (u, v) => {
    const c = courses(u, v, 4, 8);
    if (c.edge < 0.012) return [0.6, 0.6, 0.6];
    const k = 0.48 + (c.id - 0.5) * 0.16 + (noise(u, v, 32, 12) - 0.5) * 0.08;
    return [k + 0.02, k, k - 0.01];
  },
  planks: (u, v) => {
    const row = Math.floor(v * 6);
    const fy = v * 6 - row;
    const joint = fy < 0.07 ? -0.2 : 0;
    const wood = noise(u + hash(row, 1, 13), v, 8, 14) * 0.4 + noise(u * 1, v * 6, 24, 15) * 0.6;
    const k = 0.5 + (hash(row, 3, 16) - 0.5) * 0.14 + (wood - 0.5) * 0.13 + joint;
    return [k + 0.01, k, k - 0.02];
  },
  ribs: (u) => {
    const f = (u * 10) % 1;
    return grey(0.5 + Math.sin(f * Math.PI * 2) * 0.11);
  },
  shingle: (u, v) => {
    const c = courses(u, v, 6, 8);
    return grey(0.5 + (c.id - 0.5) * 0.18 - (1 - c.fy) * 0.12 + (c.edge < 0.006 ? -0.1 : 0.04));
  },
  concrete: (u, v) => {
    const seam = Math.min(u, 1 - u, v, 1 - v) < 0.012 ? -0.09 : 0;
    const hole = [0.25, 0.75].some((x) => [0.25, 0.75].some((y) => Math.hypot(u - x, v - y) < 0.018)) ? -0.16 : 0;
    return grey(0.5 + (fbm(u, v, 5, 17) - 0.5) * 0.2 + seam + hole);
  },
  stucco: (u, v) => grey(0.5 + (noise(u, v, 64, 18) - 0.5) * 0.035 + (fbm(u, v, 3, 19) - 0.5) * 0.05),
  // Floors of flats: panes between slabs. Alpha marks the panes that can light up.
  windows: (u, v) => {
    const cx = Math.floor(u * 8);
    const cy = Math.floor(v * 8);
    const fx = u * 8 - cx;
    const fy = v * 8 - cy;
    const pane = fx > 0.1 && fx < 0.9 && fy > 0.26;
    if (!pane) return [0.58, 0.58, 0.58, 0];
    const k = 0.24 + hash(cx, cy, 20) * 0.1;
    return [k, k + 0.03, k + 0.07, hash(cx, cy, 21) > 0.5 ? 0.5 + hash(cx, cy, 22) * 0.5 : 0];
  },
  gravel: (u, v) => {
    const k = 0.5 + (noise(u, v, 32, 23) - 0.5) * 0.26 + (fbm(u, v, 5, 24) - 0.5) * 0.14;
    return [k + 0.01, k, k - 0.02];
  },
  hedge: (u, v) => {
    const leaf = noise(u, v, 28, 25);
    return grey(0.5 + (leaf - 0.5) * 0.44 + (noise(u, v, 9, 26) - 0.5) * 0.2);
  },
  bark: (u, v) => grey(0.5 + (noise(u, v * 0.25, 24, 27) - 0.5) * 0.34),
  mesh: (u, v) => {
    const a = Math.abs((((u + v) * 16) % 1) - 0.5);
    const b = Math.abs((((u - v + 4) * 16) % 1) - 0.5);
    return grey(a < 0.14 || b < 0.14 ? 0.64 : 0.44);
  },
  glass: (u, v) => {
    const frame = Math.min(u, 1 - u) < 0.025 || Math.min(v, 1 - v) < 0.025;
    return frame ? [0.3, 0.3, 0.3, 0] : [0.5, 0.5, 0.5, 1];
  },
  tile: (u, v) => {
    const e = Math.min(((u * 6) % 1), 1 - ((u * 6) % 1), ((v * 6) % 1), 1 - ((v * 6) % 1));
    return grey(e < 0.05 ? 0.4 : 0.52 + (hash(Math.floor(u * 6), Math.floor(v * 6), 28) - 0.5) * 0.06);
  },
};

// Yields between tiles; the finished texture is what the generator returns.
export function* makeTextures(anisotropy = 4) {
  const data = new Uint8Array(SIZE * SIZE * 4 * NAMES.length);
  for (const [layer, name] of NAMES.entries()) {
    if (layer % 4 === 3) yield;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const [r, g, b, a = 1] = DRAW[name]((x + 0.5) / SIZE, (y + 0.5) / SIZE);
        const o = (layer * SIZE * SIZE + y * SIZE + x) * 4;
        data[o] = Math.max(0, Math.min(255, r * 255));
        data[o + 1] = Math.max(0, Math.min(255, g * 255));
        data[o + 2] = Math.max(0, Math.min(255, b * 255));
        data[o + 3] = Math.max(0, Math.min(255, a * 255));
      }
    }
  }
  const texture = new DataArrayTexture(data, SIZE, SIZE, NAMES.length);
  texture.format = RGBAFormat;
  texture.type = UnsignedByteType;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}
