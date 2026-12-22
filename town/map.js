// The lie of the land: grass, plaza, road, dyke, and the name standing in the middle.
// x runs east, z runs south, y is up. One unit is roughly a metre.

import { hex, paint } from "./kit.js";
import { CIRCUIT } from "./places.js";

export const SHORE = -58;
export const EDGE = { west: -60, east: 60, north: -55, south: 66.5 };

// Where you come in: the station platform, a storey up, with the whole town in front of it
export const PLATFORM = { x: -2, z: 61, width: 34, depth: 10, top: 5.8 };
export const START = { x: -7.2, y: PLATFORM.top, z: 58.4, yaw: Math.PI - 0.1 };

export const NAME = { width: 44, tall: 8, base: 0.5, front: 2.6, ledge: 2.2 };

const GRASS = "#8a9a55";

export function buildGround(kit, garden) {
  const grass = paint(GRASS, "grass", 7);
  const far = paint("#879655", "grass", 26);
  const paving = paint("#c3ab98", "paving", 5, { jitter: 0.03 });
  const border = paint("#8d7a78", "concrete", 4);
  const curb = paint("#b9b0a8", "concrete", 5);
  const asphalt = paint("#5c6069", "asphalt", 6);
  const gravel = paint("#ab977a", "gravel", 4);

  // Inside town the grass is cut fine enough to hold shade; outside it is four big sheets.
  kit.patch([-62, 0, 54], [124, 0, 0], [0, 0, -104], grass, { grain: 1.9 });
  kit.patch([-900, -0.02, 900], [1800, 0, 0], [0, 0, -846], far, { grain: 120 });
  kit.patch([-900, -0.02, 54], [838, 0, 0], [0, 0, -104], far, { grain: 60 });
  kit.patch([62, -0.02, 54], [838, 0, 0], [0, 0, -104], far, { grain: 60 });

  // The dyke, with the gravel path everyone in Richmond has cycled
  for (const [x, w] of [[-430, 740], [0, 120], [430, 740]]) {
    const grain = w > 200 ? 40 : 2;
    kit.patch([x - w / 2, 0, -46], [w, 0, 0], [0, 1.9, -4.5], grass, { grain });
    kit.patch([x - w / 2, 1.9, -50.5], [w, 0, 0], [0, 0, -3.4], gravel, { grain });
    kit.patch([x - w / 2, 1.9, -53.9], [w, 0, 0], [0, -3.2, -6], paint("#8d9a68", "gravel", 5), { grain });
  }
  kit.at(0, 0, -48.25, Math.PI / 2, (k) => k.solid(0, -0.5, 0, 4.5, 0.5, 124, 2.4)); // slope up
  kit.solid(0, -0.5, -52.2, 124, 2.4, 3.4);

  // The plaza
  kit.box(0, 0, 13, 52, 0.12, 41, paving, { top: paving });
  for (const x of [-4.9, 4.9]) kit.box(x, 0.12, 20, 0.34, 0.012, 27.4, border, { solid: false, faces: "t" });
  for (const z of [6.5, 33.5]) kit.box(0, 0.12, z, 10.14, 0.012, 0.34, border, { solid: false, faces: "t" });
  for (const x of [-26.2, 26.2]) kit.box(x, 0, 13, 0.4, 0.2, 41, curb, { solid: false });

  // The road out front
  kit.box(0, 0, 42.5, 1200, 0.04, 9.5, asphalt, { solid: false, grain: 6 });
  kit.box(0, 0, 36.4, 1200, 0.16, 2.6, paint("#b4aaa0", "paving", 6), { solid: false, grain: 5 });
  kit.box(0, 0, 48.6, 1200, 0.16, 2.6, paint("#b4aaa0", "paving", 6), { solid: false, grain: 5 });
  const line = paint("#f1c64a");
  for (let x = -90; x <= 90; x += 5) if (Math.abs(x) > 6) kit.box(x, 0.04, 42.5, 2.6, 0.015, 0.18, line, { solid: false, faces: "t" });
  const zebra = paint("#f2efe8");
  for (let i = 0; i < 9; i++) kit.box(-4 + i, 0.04, 42.5, 0.55, 0.015, 8.4, zebra, { solid: false, faces: "t" });

  buildPlatform(kit);

  // Paths from the plaza to each front door
  const path = (x0, z0, x1, z1, w) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const long = Math.hypot(dx, dz);
    kit.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(-dz, dx), (k) => k.box(0, 0, 0, long, 0.07, w, paving, { solid: false }));
  };
  path(-26, 9, -29, 9, 6);
  path(26, 8, 33, 6, 6);
  path(-24, -2, -36, -12, 5);
  path(24, -2, 36, -12, 5);
  path(-24, 24, -32, 25, 5);
  path(24, 24, 33, 25, 5);
  path(-25, -6, -12, -20, 4.5);
  path(25, -6, 12, -20, 4.5);
  path(0, -46.5, 0, -34, 4);

  // Grass that stands up, kept off anything paved
  const rnd = garden.random;
  const base = hex(GRASS);
  const paved = (x, z) =>
    (Math.abs(x) < 27 && z > -9 && z < 35) || (z > 34.5 && z < 50.5) || z < -45.5 || (Math.abs(x) > 24 && Math.abs(x) < 50 && z > -32 && z < 34);
  for (let i = 0; i < 1700; i++) {
    const x = (rnd() - 0.5) * 122;
    const z = -45 + rnd() * 96;
    if (paved(x, z)) continue;
    garden.tuft(x, z, [base[0] + rnd() * 26, base[1] + rnd() * 22, base[2] + rnd() * 10], 0.62);
  }
  for (let i = 0; i < 260; i++) {
    const x = (rnd() - 0.5) * 130;
    garden.tuft(x, -56 - rnd() * 2.6, [150, 150, 96], 1.5, "reed", -0.4);
  }
}

function buildPlatform(kit) {
  const { x, z, width, depth, top } = PLATFORM;
  const slab = paint("#c4beb5", "concrete", 5);
  const floor = paint("#94898a", "tile", 3);
  const steel = paint("#5b6672");
  kit.box(x, top - 0.75, z, width, 0.75, depth, slab, { top: floor });
  kit.box(x, top - 1.5, z, width - 5, 0.75, 3, slab, { solid: false });
  for (const dx of [-13, -4.4, 4.4, 13]) kit.drum(x + dx, 0, z, 0.75, 0.65, top - 1.5, 10, slab, { solid: true, open: true });
  // The yellow bumps along the edge
  const yellow = paint("#f2c230");
  kit.box(x, top, z - depth / 2 + 0.75, width, 0.02, 0.62, yellow, { solid: false, faces: "tns" });
  const stud = paint("#d9a71d");
  for (let i = 0; i < width * 3; i++) for (const dz of [0.55, 0.75, 0.95]) kit.box(x - width / 2 + 0.17 + i / 3, top + 0.02, z - depth / 2 + dz, 0.1, 0.018, 0.1, stud, { solid: false, faces: "tsn", grain: 9 });
  // Rails on the closed sides, and stairs down at the east end
  const rail = (x0, z0, x1, z1) => {
    const long = Math.hypot(x1 - x0, z1 - z0);
    kit.at((x0 + x1) / 2, top, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), (k) => {
      for (const y of [0.55, 1.05]) k.box(0, y, 0, long, 0.06, 0.06, steel, { solid: false, grain: 4 });
      for (let i = 0; i <= Math.round(long / 2); i++) k.box(-long / 2 + (i * long) / Math.round(long / 2), 0, 0, 0.07, 1.08, 0.07, steel, { solid: false, grain: 9 });
      k.solid(0, 0, 0, long, 1.05, 0.14);
    });
  };
  const [w, e, n, s] = [x - width / 2, x + width / 2, z - depth / 2, z + depth / 2];
  rail(w + 0.1, n + 1.6, w + 0.1, s);
  rail(w, s - 0.1, e, s - 0.1);
  rail(e - 0.1, n + 1.2, e - 0.1, z - 1.6);
  const steps = 16;
  const run = 11;
  const flight = z + 0.4;
  for (let i = 0; i < steps; i++) {
    const h = top * (1 - (i + 1) / (steps + 1));
    kit.box(e + (run / steps) * (i + 0.5), Math.max(0, h - 0.32), flight, run / steps + 0.05, Math.min(h, 0.32), 3.4, slab, { solid: false, grain: 4 });
  }
  kit.at(e + run / 2, 0, flight, 0, (k) => k.solid(0, 0, 0, run, top - 0.3, 3.4, 0.05));
  for (const dz of [-1.75, 1.75]) kit.tube([[e, top + 1, flight + dz], [e + run, 1, flight + dz]], 0.05, 5, steel);
  // A shelter with a bench under it
  for (const dx of [8.4, 13.6]) kit.box(x + dx, top, z + 3.4, 0.18, 3, 0.18, steel);
  kit.box(x + 11, top + 3, z + 2.7, 6.6, 0.16, 3.2, paint("#3e7fb0"));
  kit.box(x + 11, top + 0.44, z + 3.5, 4, 0.1, 0.6, paint("#b98a62", "planks", 2));
}

export function buildName(kit) {
  const { width, tall, base, front, ledge } = NAME;
  const pink = paint("#f5a2d3", "stucco", 9, { glow: CIRCUIT.name });
  const deep = paint("#d9689b", "stucco", 9);
  const stone = paint("#cdbfb4", "concrete", 4);
  const half = width / 2;
  kit.box(0, 0, 0, width + 5, base, 8.4, stone);
  kit.word("HONG", -half, base, front, width, tall, 5.2, pink, { side: deep, solid: true, back: true });
  kit.word("NATHAN", -half, base + tall, front - ledge, width, tall, 3, pink, { side: deep, solid: true, back: true });

  // A shallow step along the front of the plinth
  kit.box(0, 0, 5, width + 5, base / 2, 1.6, stone);

  // Round the back: two flights up, one to each line of the name
  const wood = paint("#b98a62", "planks", 3, { jitter: 0.08 });
  const steel = paint("#5b5f72", "plain");
  const flight = (x0, x1, y0, y1, z, wide) => {
    const steps = Math.round((y1 - y0) / 0.38);
    const run = (x1 - x0) / steps;
    for (let i = 0; i < steps; i++) {
      kit.box(x0 + run * (i + 0.5), y0 + ((y1 - y0) * (i + 1)) / steps - 0.12, z, Math.abs(run) + 0.06, 0.12, wide, wood, { solid: false, grain: 3 });
    }
    const west = Math.min(x0, x1);
    const long = Math.abs(x1 - x0);
    kit.at(west + long / 2, y0 - 0.3, z, 0, (k) => k.solid(0, 0, 0, long, (x1 > x0 ? 0 : y1 - y0) + 0.3, wide, (x1 > x0 ? y1 - y0 : 0) + 0.3));
    for (const s of [-1, 1]) {
      const zz = z + (s * wide) / 2;
      kit.tube([[x0, y0 + 1, zz], [x1, y1 + 1, zz]], 0.05, 5, steel);
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        kit.box(x, y - 0.1, zz, 0.07, 1.1, 0.07, steel, { solid: false, grain: 9 });
      }
    }
  };
  const backs = -4.2;
  flight(21, 4, base, base + tall, backs, 2.2);
  kit.box(1.4, base + tall - 0.16, backs, 5.4, 0.16, 2.4, wood);
  kit.box(-1.6, base + tall - 0.16, -2.6, 2.4, 0.16, 5.2, wood); // through to the ledge between the lines
  for (const x of [-10.9, -1.07, 11.6]) kit.box(x, base + tall, 1.5, 2.8, 0.1, 1.5, wood); // over the gaps in the ledge
  flight(-1.2, -18, base + tall, base + tall * 2, backs, 2.2);
  kit.box(-20, base + tall * 2 - 0.16, backs + 0.5, 4.2, 0.16, 3.4, wood);
  for (const x of [1.4, -20]) {
    for (const z of [backs - 1, backs + 0.9]) kit.box(x, base, z, 0.22, (x < 0 ? tall * 2 : tall) - 0.16, 0.22, steel, { solid: false });
  }
}

export const CHERRIES = [
  [-30.5, 32.5, 1.2], [30.5, 34, 1.15], [27.5, -4, 0.95],
  [-21, -13, 1.1], [22.5, -12, 1.1],
  [-9, -13, 0.9], [9.5, -13, 1.0],
  [-50.5, 14, 1.1], [51.5, 13, 1.0], [-50.5, 34, 1.0], [53.5, 32, 1.1],
  [-54, -34, 1.15], [-26, -34.5, 1.0], [-19, -35, 0.95], [18.5, -35, 1.05], [25, -34.5, 0.95], [55, -34, 1.1],
];

export function buildTrees(kit, garden) {
  for (const [x, z, s] of CHERRIES) {
    garden.cherry(kit, x, z, s, { y: Math.abs(x) < 26 && z > -7 && z < 34 ? 0.12 : 0 });
    if (Math.abs(x) < 26 && z > -7 && z < 34) {
      kit.box(x, 0.12, z, 2.4, 0.16, 2.4, paint("#a4826f", "gravel", 3), { solid: false });
    }
  }
}
