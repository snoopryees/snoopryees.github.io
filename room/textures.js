// Small tiling textures, drawn in code when the room loads. They hold grain, not colour:
// mid grey means "leave the paint alone", so one felt tile serves a red pot and a white dog.

import { ClampToEdgeWrapping, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from "./vendor/three.js";

const SIZE = 128;

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth noise that wraps, `n` cells across the tile and `m` down.
function noise(u, v, n, s = 0, m = n) {
  const x = u * n;
  const y = v * m;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wx = (i) => ((i % n) + n) % n;
  const wy = (i) => ((i % m) + m) % m;
  const a = hash(wx(xi), wy(yi), s);
  const b = hash(wx(xi + 1), wy(yi), s);
  const c = hash(wx(xi), wy(yi + 1), s);
  const d = hash(wx(xi + 1), wy(yi + 1), s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

const fbm = (u, v, n, s) => noise(u, v, n, s) * 0.55 + noise(u, v, n * 2, s + 1) * 0.3 + noise(u, v, n * 4, s + 2) * 0.15;
const grey = (k) => [k, k, k];
const wave = (t) => Math.sin(t * Math.PI);

// Long boards laid in rows, each its own shade, with the grain running along them
function boards(u, v, rows, seed, joint, veins) {
  const row = Math.floor(v * rows);
  const fy = v * rows - row;
  const slide = u + hash(row, 1, seed);
  const end = Math.abs(((slide * 1) % 1) - 0.5) < 0.004 ? joint : 0;
  const wood = noise(slide, v, 6, seed + 1, 48) * 0.6 + noise(slide, v, 14, seed + 2, 96) * 0.4;
  return 0.5 + (hash(row, 3, seed + 3) - 0.5) * 0.12 + (wood - 0.5) * veins + (fy < 0.035 ? joint : 0) + end;
}

const DRAW = {
  plain: (u, v) => grey(0.5 + (fbm(u, v, 6, 1) - 0.5) * 0.06),
  // Fibres lying every which way
  felt: (u, v) => {
    const f = noise(u, v, 64, 3, 20) * 0.34 + noise(u, v, 20, 4, 64) * 0.34 + noise(u + v, v - u, 48, 5) * 0.32;
    return grey(0.5 + (f - 0.5) * 0.17 + (fbm(u, v, 5, 6) - 0.5) * 0.05);
  },
  // Rows of little Vs
  knit: (u, v) => {
    const x = (u * 8) % 1;
    const half = x < 0.5 ? x * 2 : (1 - x) * 2;
    const y = (v * 10 + half * 0.55) % 1;
    return grey(0.34 + 0.26 * wave(y) ** 0.7 * wave(Math.min(1, half * 1.02)) ** 0.5 + (noise(u, v, 64, 7) - 0.5) * 0.08);
  },
  // Over one, under one
  weave: (u, v) => {
    const [x, y] = [u * 24, v * 24];
    const over = (Math.floor(x) + Math.floor(y)) % 2;
    const [a, b] = over ? [x % 1, y % 1] : [y % 1, x % 1];
    return grey(0.4 + 0.15 * wave(b) * (0.7 + 0.3 * wave(a)) + (noise(u, v, 48, 8) - 0.5) * 0.08);
  },
  cord: (u) => grey(0.42 + 0.14 * wave((u * 14) % 1) ** 0.6),
  wood: (u, v) => {
    const k = boards(u, v, 1, 13, 0, 0.16);
    return [k + 0.012, k, k - 0.02];
  },
  floor: (u, v) => {
    const k = boards(u, v, 5, 23, -0.13, 0.13);
    return [k + 0.01, k, k - 0.015];
  },
  paper: (u, v) => grey(0.5 + (noise(u, v, 64, 31) - 0.5) * 0.04 + (fbm(u, v, 4, 32) - 0.5) * 0.04),
  card: (u, v) => grey(0.5 + Math.sin(v * Math.PI * 2 * 20) * 0.022 + (noise(u, v, 64, 33) - 0.5) * 0.1 + (fbm(u, v, 4, 34) - 0.5) * 0.06),
  plastic: () => grey(0.5),
  metal: (u, v) => grey(0.5 + (noise(u, v, 4, 35, 64) - 0.5) * 0.05),
  wicker: (u, v) => {
    const [x, y] = [u * 8, v * 8];
    const over = (Math.floor(x) + Math.floor(y)) % 2;
    const [a, b] = over ? [x % 1, y % 1] : [y % 1, x % 1];
    const strand = Math.abs(((b * 2) % 1) - 0.5) < 0.07 ? -0.12 : 0;
    return grey(0.36 + 0.2 * wave(a) * (0.5 + 0.5 * wave(b)) + strand + (noise(u, v, 48, 36) - 0.5) * 0.1);
  },
  mesh: (u, v) => {
    const a = Math.abs((((u + v) * 16) % 1) - 0.5);
    const b = Math.abs((((u - v + 4) * 16) % 1) - 0.5);
    return grey(a < 0.14 || b < 0.14 ? 0.6 : 0.42);
  },
  curtain: (u, v) => grey(0.5 + (noise(u, v, 64, 37, 24) - 0.5) * 0.04 + (noise(u, v, 24, 38, 64) - 0.5) * 0.03),
  glass: () => grey(0.5),
  // Soup: slow swirls, and rings of oil floating on top
  broth: (u, v) => {
    const swirl = fbm(u + noise(u, v, 3, 81) * 0.25, v + noise(u, v, 3, 82) * 0.25, 4, 83);
    const [x, y] = [u * 7, v * 7];
    let oil = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const [cx, cy] = [Math.floor(x) + i, Math.floor(y) + j];
      const [wx, wy] = [((cx % 7) + 7) % 7, ((cy % 7) + 7) % 7];
      const r = 0.1 + hash(wx, wy, 84) * 0.3;
      const d = Math.hypot(x - cx - hash(wx, wy, 85), y - cy - hash(wx, wy, 86));
      if (hash(wx, wy, 87) > 0.35) oil = Math.max(oil, d < r ? 0.35 + 0.65 * Math.max(0, 1 - (r - d) / 0.07) : 0);
    }
    const k = 0.44 + (swirl - 0.5) * 0.24;
    return [k + oil * 0.1, k + oil * 0.075, k + oil * 0.02];
  },
  bulb: () => grey(0.5),
  wall: (u, v) => grey(0.5 + (noise(u, v, 64, 39) - 0.5) * 0.028 + (fbm(u, v, 3, 40) - 0.5) * 0.012),
  thread: (u, v) => grey(0.46 + 0.1 * wave((u * 2 + v * 5) % 1)),
  // Not a surface: three separate noises the shaders draw on
  cloud: (u, v) => [fbm(u, v, 4, 51), fbm(u, v, 4, 61), noise(u, v, 64, 71)],
};

// These four are drawn by the shader itself, from the corner's texture coordinates.
const DRAWN = ["duvet", "rug", "logo", "view"];

const NAMES = Object.keys(DRAW);
export const LAYER = Object.fromEntries([...NAMES, ...DRAWN].map((name, i) => [name, i]));

// How each material takes the light: fuzz is the pale edge soft cloth gets when you look
// along it, gloss is how much of a highlight it has.
const FUZZ = { felt: 0.9, knit: 0.7, weave: 0.3, cord: 0.5, curtain: 0.35, duvet: 0.45, rug: 0.5, thread: 0.4 };
const GLOSS = { plastic: 0.55, metal: 0.8, glass: 1, broth: 0.35, bulb: 1, floor: 0.16, wood: 0.1, logo: 0.12 };
export const LAYERS = NAMES.length + DRAWN.length;
const table = (from) => `float[${LAYERS}](${Object.keys(LAYER).map((name) => (from[name] ?? 0).toFixed(2)).join(",")})`;
export const FUZZ_TABLE = table(FUZZ);
export const GLOSS_TABLE = table(GLOSS);

// Yields between tiles; the finished texture is what the generator returns.
export function* makeTextures(anisotropy = 4) {
  const data = new Uint8Array(SIZE * SIZE * 4 * NAMES.length);
  for (const [layer, name] of NAMES.entries()) {
    if (layer % 3 === 2) yield;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const [r, g, b] = DRAW[name]((x + 0.5) / SIZE, (y + 0.5) / SIZE);
        const o = (layer * SIZE * SIZE + y * SIZE + x) * 4;
        data[o] = Math.max(0, Math.min(255, r * 255));
        data[o + 1] = Math.max(0, Math.min(255, g * 255));
        data[o + 2] = Math.max(0, Math.min(255, b * 255));
        data[o + 3] = 255;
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
