// The seven places. Each is drawn facing south in its own coordinates and then turned to
// face the plaza. `glow` is the light circuit a surface is wired to: a place's circuit
// comes on when somebody visits it, and the pylon by the plaza is wired to all of them.

import { hex, paint } from "./kit.js";

export const CIRCUIT = { hotpot: 1, pantry: 2, hiips: 3, arcade: 4, abalone: 5, shortline: 6, dirk: 7, street: 8, cap: 9, name: 10 };

export const SITES = {
  hotpot: { x: -35, z: 0, yaw: 0.5, sign: "GOOD HOTPOT GAME", face: "#a3201f", ink: "#ffd98a" },
  pantry: { x: -39, z: -23, yaw: 0.62, sign: "PANTRY PILOT", face: "#1c6b3a", ink: "#ffffff" },
  hiips: { x: 39, z: -22, yaw: -0.6, sign: "HIIPS360", face: "#2c2621", ink: "#ff9d1f" },
  arcade: { x: 39.5, z: 1, yaw: -0.5, sign: "ARCADE", face: "#4a1f6b", ink: "#f7b6dc" },
  abalone: { x: -37, z: 26, yaw: 0.35, sign: "ABALONE", face: "#1b2440", ink: "#ffffff" },
  shortline: { x: 39, z: 25, yaw: -0.3, sign: "SHORTLINE", face: "#1d4fd8", ink: "#ffffff" },
  dirk: { x: 0, z: -28, yaw: 0, sign: "DIRK INTERACTIVE", face: "#15161c", ink: "#f4f2ee" },
};

const steel = paint("#8d939e", "plain");
const dark = paint("#33353d", "plain");
const wood = paint("#b98a62", "planks", 3, { jitter: 0.06 });
const roofing = paint("#8b8782", "gravel", 4);
const white = paint("#efece6", "plain");

// A lightbox sign, the lettering stretched to fit the way strip malls do it.
export function sign(k, text, x, y, z, w, h, face, ink, glow, { pad = 0.17, depth = 0.4, rim = "#d9d4cb" } = {}) {
  k.box(x, y, z, w, h, depth, paint(rim, "plain"), { front: paint(face, "plain", 4, { glow }), solid: false, grain: 4 });
  const tall = h * (1 - pad * 2);
  const wide = w - h * pad * 2.4;
  k.word(text, x - wide / 2, y + h * pad, z + depth / 2 + 0.1, wide, tall, 0.12, paint(ink, "plain", 4, { glow }), { side: paint(face, "plain"), grain: 9 });
}

// A row of glass between mullions, with a door in it.
function shopfront(k, x0, x1, z, sill, top, glow, frame, { door = null, bays = 5 } = {}) {
  const glass = paint("#5d7480", "glass", 1, { glow });
  const w = (x1 - x0) / bays;
  for (let i = 0; i < bays; i++) {
    const foot = i === door ? 0.1 : sill;
    k.patch([x0 + w * i + 0.06, foot, z], [w - 0.12, 0, 0], [0, top - foot, 0], glass, { fit: true, grain: 2.4 });
    if (i !== door) k.box(x0 + w * (i + 0.5), 0, z - 0.05, w, sill, 0.3, frame, { solid: false });
    else k.box(x0 + w * (i + 0.5), 0.1, z + 0.04, 0.07, top - 0.3, 0.07, dark, { solid: false, grain: 9 });
  }
  for (let i = 0; i <= bays; i++) k.box(x0 + w * i, 0, z + 0.02, 0.14, top, 0.18, frame, { solid: false, grain: 3 });
}

function lantern(k, x, y, z, color, glow, r = 0.42) {
  const skin = paint(color, "plain", 3, { glow });
  k.drum(x, y, z, r * 0.62, r, r * 0.5, 10, skin, { open: true });
  k.drum(x, y + r * 0.5, z, r, r * 0.62, r * 0.55, 10, skin, { open: true });
  k.drum(x, y - 0.06, z, r * 0.4, r * 0.62, 0.08, 10, paint("#d9a227"), { open: true });
  k.drum(x, y + r * 1.05, z, r * 0.62, r * 0.4, 0.08, 10, paint("#d9a227"));
}

function booth(k, x, z, turn) {
  const seat = paint("#46733a", "plain", 3);
  const gold = paint("#d7a11f", "plain");
  const oak = paint("#c39a6b", "planks", 3);
  k.at(x, 0, z, turn, (b) => {
    for (const s of [-1, 1]) {
      b.box(0, 0, s * 1.75, 2.6, 0.42, 0.9, oak);
      b.box(0, 0.42, s * 1.75, 2.6, 0.16, 0.9, seat, { solid: false });
      b.box(0, 0.5, s * 2.15, 2.6, 1.05, 0.18, seat);
      b.box(0, 1.55, s * 2.2, 2.8, 0.13, 0.2, gold, { solid: false });
      b.box(-1.34, 0, s * 2.2, 0.13, 1.6, 0.2, gold, { solid: false });
      b.box(1.34, 0, s * 2.2, 0.13, 1.6, 0.2, gold, { solid: false });
    }
    b.box(0, 0, 0, 0.9, 0.86, 1.2, oak);
    b.box(0, 0.86, 0, 2.3, 0.12, 1.9, paint("#c9c7c4", "plain"));
    b.box(0, 0.98, 0, 0.92, 0.05, 0.92, dark, { solid: false });
    for (const [px, pz, c] of [[-0.21, -0.21, "#c1351d"], [0.21, -0.21, "#e2a32c"], [-0.21, 0.21, "#e7dbbd"], [0.21, 0.21, "#8a5a33"]]) b.box(px, 1.0, pz, 0.38, 0.05, 0.38, paint(c), { solid: false, faces: "t" });
    b.box(0, 0.42, 0.62, 0.8, 0.34, 0.03, paint("#14663a"), { solid: false });
  });
}

function hotpot(k) {
  const g = CIRCUIT.hotpot;
  const wall = paint("#b4352c", "stucco", 5);
  const gold = paint("#d7a11f", "plain");
  const oak = paint("#a87b50", "planks", 3);
  k.box(0, 0, -0.4, 17, 5.2, 10.4, wall, { top: roofing });
  shopfront(k, -7.6, 7.6, 4.86, 0.7, 3.7, g, oak, { door: 2 });
  k.box(0, 3.7, 4.95, 17.2, 0.3, 0.5, gold, { solid: false });
  k.box(0, 5.2, 4.7, 17.3, 0.28, 0.6, gold, { solid: false });
  for (const x of [-8.45, 8.45]) k.box(x, 0, 4.7, 0.5, 5.4, 0.5, gold);
  k.box(0, 3.98, 5.9, 16.2, 0.14, 2.3, paint("#8e1c1c", "ribs", 3)); // awning
  sign(k, "GOOD HOTPOT GAME", 0, 5.5, 4.9, 15.4, 2.1, SITES.hotpot.face, SITES.hotpot.ink, g);
  for (let i = 0; i < 7; i++) lantern(k, -6.9 + i * 2.3, 2.95, 6.7, "#d42a22", g);

  // The pot on the roof: four broths, as in the game
  const rim = paint("#a7adb6", "plain");
  const y = 5.2;
  k.box(0, y, -1.9, 9.2, 0.5, 7.4, dark);
  k.box(0, y + 0.5, -1.9, 8.4, 2.1, 6.6, rim, { faces: "nsew" });
  for (const [x, z, w, d] of [[0, 1.25, 8.9, 0.5], [0, -5.05, 8.9, 0.5], [-4.2, -1.9, 0.5, 6.8], [4.2, -1.9, 0.5, 6.8]]) k.box(x, y + 2.45, z, w, 0.3, d, rim);
  k.box(0, y + 1, -1.9, 0.2, 1.55, 6.2, rim);
  k.box(0, y + 1, -1.9, 8, 1.55, 0.2, rim);
  const broth = [["#b92f18", -2.02, -3.45], ["#dd9a22", 2.02, -3.45], ["#e6d8b6", -2.02, -0.35], ["#7c4d2a", 2.02, -0.35]];
  for (const [c, x, z] of broth) k.box(x, y + 1.9, z, 3.9, 0.12, 2.95, paint(c, "plain", 3, { glow: g }), { faces: "t" });
  const roll = (x, z, turn) =>
    k.at(x, y + 2.05, z, turn, (r) => {
      r.tube([[-0.7, 0.18, 0], [0.7, 0.18, 0]], 0.3, 8, paint("#c8313a"));
      r.tube([[-0.71, 0.18, 0], [0.71, 0.18, 0]], 0.15, 7, paint("#f3d9d2"));
    });
  roll(-2.7, -3.5, 0.4);
  roll(-1.4, -4.1, 1.2);
  roll(2.6, -0.2, -0.5);
  for (const [x, z, c, r] of [[1.4, -3, "#8fb04a", 0.75], [2.9, -3.9, "#a7c25c", 0.6], [-2.6, 0.2, "#7fa445", 0.7], [1.5, -0.9, "#f0e6d2", 0.4], [-1.1, -0.9, "#f0e6d2", 0.42], [2.9, -2.8, "#f2ead8", 0.4]]) k.blob(x, y + 2.1, z, r, r * 0.62, r, paint(c, "hedge", 2), { rows: 4, cols: 7 });
  // Chopsticks, mid-reach
  const stick = paint("#6d2f22", "planks", 4);
  k.tube([[1.2, y + 2.5, -1.2], [7.6, y + 7.4, 3.2]], 0.17, 6, stick);
  k.tube([[1.9, y + 2.4, -0.4], [8.3, y + 6.6, 3.9]], 0.17, 6, stick);

  // Steps up the side, so the steam is reachable
  for (let i = 0; i < 6; i++) k.box(-9.5, 0, 3.6 - i * 1.25, 1.9, 0.88 * (i + 1), 1.25, paint("#9a8f86", "concrete", 3));

  booth(k, -5.2, 10.6, 0.1);
  booth(k, 4.8, 10.9, -0.15);
}

function pilot(k, y) {
  // Pantry Pilot's mascot: a submarine sandwich with a periscope, in uniform
  const uniform = paint("#f4f1ea", "plain");
  const green = paint("#1c6b3a", "plain");
  const bun = paint("#d99b4e", "stucco", 3);
  k.box(0, y, 0, 5.2, 1.5, 2.2, uniform);
  k.wedge(-2.15, y + 1.5, 0, 0.9, 2, 0.1, 0.7, uniform, { solid: false });
  k.wedge(2.15, y + 1.5, 0, 0.9, 2, 0.7, 0.1, uniform, { solid: false });
  k.box(0, y + 1.5, 0, 3.4, 0.7, 2, uniform);
  k.box(0, y + 0.1, 1.13, 0.5, 1.9, 0.08, green, { solid: false });
  k.box(1.5, y + 1.1, 1.13, 0.9, 0.16, 0.06, green, { solid: false });
  for (const s of [-1, 1]) {
    k.box(s * 2.2, y + 2.15, 0, 1.3, 0.16, 1.4, green, { solid: false });
    k.box(s * 0.5, y + 0.5, 1.13, 0.16, 0.16, 0.08, paint("#d9a227"), { solid: false });
  }
  k.drum(0, y + 2.2, 0, 0.6, 0.6, 0.5, 8, uniform, { open: true });
  k.blob(0, y + 3.35, 0, 3.5, 0.95, 1.55, bun, { rows: 6, cols: 14, rough: 0.02 });
  k.blob(0, y + 4.15, 0, 3.6, 0.32, 1.75, paint("#7fae3e", "hedge", 2), { rows: 4, cols: 16, rough: 0.16 });
  k.tube([[-3.9, y + 4.2, 0], [3.9, y + 4.2, 0]], 0.5, 9, paint("#b04a35"));
  k.blob(0, y + 4.75, 0, 3.5, 1.15, 1.55, bun, { rows: 6, cols: 14, rough: 0.02 });
  for (const s of [-1, 1]) {
    k.at(s * 1.25, y + 4.95, 1.28, 0, (e) => {
      e.tube([[0, 0, -0.2], [0, 0, 0.28]], 0.56, 14, white);
      e.triangle([-0.5, -0.4, 0.29], [0.5, -0.4, 0.29], [0, 0.5, 0.29], [0, 0, 1], white, () => [0, 0]);
      e.tube([[0, 0, 0.1], [0, 0, 0.34]], 0.3, 12, dark);
      e.box(0, -0.2, 0.33, 0.4, 0.4, 0.03, dark, { solid: false });
    });
  }
  k.drum(0, y + 5.7, 0, 0.85, 0.7, 0.9, 10, uniform);
  k.tube([[0.1, y + 6.5, 0], [0.1, y + 7.9, 0], [0.1, y + 7.95, 0.75]], 0.16, 7, green);
}

function pantry(k) {
  const g = CIRCUIT.pantry;
  const wall = paint("#ece6da", "stucco", 6);
  const green = paint("#1c6b3a", "ribs", 4);
  k.box(0, 0, -1, 22, 6, 12, wall, { top: roofing });
  shopfront(k, -9.8, 9.8, 5.08, 0.5, 3.6, g, paint("#d6d0c4", "plain"), { door: 4, bays: 8 });
  k.box(0, 3.9, 6.1, 22.4, 0.5, 2.6, green, { top: paint("#23804a", "ribs", 4) });
  for (const x of [-10.6, -3.6, 3.6, 10.6]) k.box(x, 0, 7.1, 0.28, 3.9, 0.28, white);
  k.box(0, 6, 5, 22.2, 0.5, 0.5, green);
  sign(k, "PANTRY PILOT", -2.6, 4.6, 5.3, 14.5, 2.7, SITES.pantry.face, SITES.pantry.ink, g);
  k.at(7.4, 0, 1.6, 0, (r) => {
    r.box(0, 6, 0, 6.4, 0.5, 3.4, paint("#23804a", "plain"));
    pilot(r, 6.5);
  });

  // Produce out front
  const crate = paint("#a87f52", "planks", 1.6);
  const fruit = [["#e07a1f", 0.24], ["#c5301f", 0.2], ["#7ea53c", 0.3], ["#e6c233", 0.22], ["#6b3b74", 0.2]];
  fruit.forEach(([c, r], i) => {
    const x = -9 + i * 1.75;
    k.box(x, 0, 7.6, 1.55, 0.7, 1.1, crate);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) k.blob(x - 0.52 + a * 0.35, 0.78 + (k.random() * 0.06), 7.24 + b * 0.35, r, r, r, paint(c, "plain", 2, { jitter: 0.14 }), { rows: 3, cols: 6, rough: 0.03 });
  });
  // Trolleys
  for (let i = 0; i < 3; i++) {
    k.at(9.4, 0, 8.4 + i * 0.7, 0, (t) => {
      t.box(0, 0.55, 0, 0.8, 0.55, 1, paint("#b9c0c9", "mesh", 1), { solid: false });
      t.box(0, 1.1, -0.5, 0.8, 0.07, 0.1, paint("#1c6b3a"), { solid: false });
      for (const [a, b] of [[-0.35, -0.4], [0.35, -0.4], [-0.35, 0.4], [0.35, 0.4]]) t.box(a, 0, b, 0.08, 0.55, 0.08, dark, { solid: false });
    });
  }
  k.solid(9.4, 0, 9.1, 0.9, 1.1, 2.6);
}

function hiips(k) {
  const g = CIRCUIT.hiips;
  const slab = paint("#b8b2a8", "concrete", 4);
  const column = paint("#a8a298", "concrete", 4);
  const orange = paint("#ee8b00", "mesh", 2);
  const tube = paint("#c9ced6", "plain");
  const plank = paint("#c79a63", "planks", 3);
  const F = 4.2;
  const w = 17;
  const d = 12;
  // Frame: each floor less finished than the one below
  // A floor, with a slot left open where the ramp comes up through it
  const deck = (y, from, to) => {
    k.box(0, y - 0.35, -5.9, w, 0.35, 2.2, slab);
    k.box(0, y - 0.35, 1.3, w, 0.35, 7.4, slab);
    for (const [a, b] of [[-w / 2, from], [to, w / 2]]) if (b - a > 0.05) k.box((a + b) / 2, y - 0.35, -3.6, b - a, 0.35, 2.4, slab);
  };
  deck(F, 0.1, w / 2);
  deck(F * 2, -7.4, -0.6);
  k.box(-3, F * 3 - 0.35, -1, w - 6, 0.35, d, slab);
  for (let f = 0; f < 3; f++) {
    for (const x of [-7.8, -2.6, 2.6, 7.8]) for (const z of [-6.4, -1, 4.4]) k.box(x, F * f, z, 0.62, F - 0.35, 0.62, column, { grain: 2 });
  }
  for (const x of [-7.8, -2.6, 2.6]) for (const z of [-6.4, -1, 4.4]) {
    k.box(x, F * 3, z, 0.5, 0.9, 0.5, column);
    for (const [a, b] of [[-0.15, -0.15], [0.15, 0.15], [-0.15, 0.15]]) k.box(x + a, F * 3 + 0.9, z + b, 0.05, 1, 0.05, paint("#8a4a32"), { solid: false, grain: 9 });
  }
  k.box(-5.2, 0, -6.4, 5, F - 0.35, 0.25, paint("#b5552f", "brick", 2.4));
  k.box(5.2, F, -6.4, 5, F - 0.35, 0.25, paint("#b5552f", "brick", 2.4));
  k.box(-7.9, F, -3.6, 0.2, F - 0.4, 5, orange);
  // Ramps between floors
  k.at(4.6, 0, -3.6, 0, (r) => r.wedge(0, 0, 0, 9, 2.2, F, 0.02, plank));
  k.at(-4, F, -3.6, 0, (r) => r.wedge(0, 0, 0, 6.8, 2.2, F, 0.02, plank));

  // Scaffold across the front, planks on two lifts
  const zs = [5.6, 7.4];
  for (let i = 0; i <= 5; i++) {
    const x = -7.6 + i * 3.04;
    for (const z of zs) k.box(x, 0, z, 0.11, 10.6, 0.11, tube, { solid: false, grain: 3 });
    for (const y of [2.1, 4.2, 6.3, 8.4]) k.box(x, y, 6.5, 0.08, 0.08, 1.8, tube, { solid: false, grain: 9 });
  }
  for (const y of [2.1, 4.2, 5.2, 6.3, 8.4, 9.4]) for (const z of zs) k.box(0, y, z, 15.3, 0.08, 0.08, tube, { solid: false, grain: 4 });
  for (const y of [4.1, 8.3]) k.box(0, y, 6.5, 15.4, 0.12, 1.6, plank);
  k.tube([[-7.6, 0, 7.4], [-1.5, 4.2, 7.4]], 0.05, 5, tube);
  k.tube([[7.6, 4.2, 7.4], [1.5, 8.4, 7.4]], 0.05, 5, tube);
  sign(k, "HIIPS360", 0, 5.0, 7.75, 14.6, 2.9, SITES.hiips.face, SITES.hiips.ink, g);

  // Tower crane, its arm out over the name
  const crane = paint("#f0b323", "mesh", 1.4);
  k.box(9.8, 0, -8.4, 3, 0.8, 3, slab);
  k.box(9.8, 0.8, -8.4, 1.3, 23, 1.3, crane, { grain: 3 });
  k.at(9.8, 23.8, -8.4, -0.32, (c) => {
    c.box(0, 0, 0, 1.7, 1.7, 1.7, paint("#f0b323"), { solid: false });
    c.box(0.2, 0.2, 1, 1.2, 1.3, 1, paint("#56707c", "glass", 1), { solid: false });
    c.box(-13, 1.7, 0, 26, 1, 0.9, crane, { solid: false, grain: 3 });
    c.box(5, 1.7, 0, 8.5, 0.6, 1, crane, { solid: false, grain: 3 });
    c.box(8, 0.2, 0, 2.2, 1.9, 1.4, slab, { solid: false });
    c.box(0, 1.7, 0, 0.8, 4, 0.8, crane, { solid: false });
    c.tube([[0, 5.6, 0], [-19, 2.7, 0]], 0.05, 4, dark);
    c.tube([[0, 5.6, 0], [8, 2.3, 0]], 0.05, 4, dark);
    c.box(-17, 1.2, 0, 1, 0.5, 1, dark, { solid: false });
    c.tube([[-17, 1.2, 0], [-17, -7, 0]], 0.04, 4, dark);
    c.box(-17, -8.2, 0, 3.2, 0.5, 0.5, paint("#c0392b"), { solid: false });
    c.box(-17, -7.7, 0, 0.3, 0.7, 0.3, dark, { solid: false });
  });

  // Hoarding, cones, a scissor lift with film lights on it
  const board = paint("#f3efe7", "planks", 4);
  for (const [x, z, long, turn] of [[-10.6, 1, 16, Math.PI / 2], [11.8, 3, 11, Math.PI / 2], [-7, 11.6, 7.2, 0], [8, 11.6, 7.4, 0]]) {
    k.at(x, 0, z, turn, (b) => {
      b.box(0, 0, 0, long, 1.9, 0.14, board);
      b.box(0, 1.45, 0, long, 0.32, 0.18, paint("#ee8b00"), { solid: false });
    });
  }
  for (const [x, z] of [[-2.6, 11.4], [2.6, 11.6], [-1.6, 13.4], [3.4, 13.8], [0.4, 9.4]]) {
    k.box(x, 0, z, 0.62, 0.06, 0.62, paint("#e2571e"), { solid: false });
    k.drum(x, 0.06, z, 0.24, 0.06, 0.78, 8, paint("#ef6a22"));
    k.drum(x, 0.36, z, 0.19, 0.15, 0.17, 8, white, { open: true });
    k.post(x, 0, z, 0.22, 0.8);
  }
  k.at(6.6, 0, 9.4, 0.3, (s) => {
    s.box(0, 0.25, 0, 2.3, 0.6, 1.3, paint("#2f6f86"));
    for (const [a, b] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]]) s.box(a, 0, b, 0.5, 0.5, 0.2, dark, { solid: false });
    for (let i = 0; i < 3; i++) for (const z of [-0.45, 0.45]) {
      s.tube([[-0.95, 0.85 + i * 0.85, z], [0.95, 1.7 + i * 0.85, z]], 0.06, 4, steel);
      s.tube([[0.95, 0.85 + i * 0.85, z], [-0.95, 1.7 + i * 0.85, z]], 0.06, 4, steel);
    }
    s.box(0, 3.4, 0, 2.4, 0.16, 1.4, paint("#2f6f86"));
    for (const [a, b, l, m] of [[0, -0.68, 2.4, 0.05], [0, 0.68, 2.4, 0.05], [-1.18, 0, 0.05, 1.4], [1.18, 0, 0.05, 1.4]]) for (const y of [4, 4.5]) s.box(a, y, b, l, 0.05, m, paint("#ee8b00"), { solid: false, grain: 9 });
    for (const x of [-0.6, 0.6]) {
      s.box(x, 4.6, 0, 0.7, 0.55, 0.35, dark, { solid: false, front: paint("#fff1c9", "plain", 2, { glow: g }) });
    }
  });
  k.box(-9, 0, 9.2, 1.3, 2.4, 1.3, paint("#2f8f8f", "ribs", 2), { top: white });
  k.box(4, 0, 0, 2.2, 0.9, 1.4, paint("#b5552f", "brick", 2));
}

function cabinet(k, x, z, color) {
  const side = paint(color, "plain");
  k.at(x, 0, z, 0, (c) => {
    c.box(0, 0, 0, 1.9, 1.15, 1.5, side);
    c.box(0, 1.15, -0.35, 1.9, 2.35, 0.8, side);
    c.box(0, 3.15, 0.05, 1.9, 0.62, 1.35, side, { front: paint("#fff3dc", "plain", 2, { glow: CIRCUIT.arcade }) });
    for (const s of [-1, 1]) c.box(s * 0.89, 1.15, 0.2, 0.12, 2.05, 1.1, side, { solid: false });
    c.box(0, 1.15, 0.4, 1.66, 0.12, 0.7, dark, { solid: false });
    c.tube([[-0.45, 1.25, 0.42], [-0.45, 1.6, 0.46]], 0.05, 5, steel);
    c.blob(-0.45, 1.68, 0.47, 0.12, 0.12, 0.12, paint("#e0342b"), { rows: 4, cols: 7, rough: 0 });
    c.drum(0.2, 1.26, 0.42, 0.11, 0.11, 0.06, 8, paint("#f1c64a"));
    c.drum(0.5, 1.26, 0.34, 0.11, 0.11, 0.06, 8, paint("#3fae6a"));
  });
}

// Where each cabinet's screen goes, for the pictures added later
export const SCREENS = [-4.6, 0, 4.6].map((x) => ({ x, y: 1.36, z: 8.5, w: 1.62, h: 1.62 }));

function arcade(k) {
  const g = CIRCUIT.arcade;
  const wall = paint("#4a2268", "stucco", 5);
  const stone = paint("#8b8fa8", "brick", 2.6);
  k.box(0, 0, -0.6, 16, 5.4, 10.6, wall, { top: roofing });
  shopfront(k, -6.6, 6.6, 4.78, 0.5, 3.7, g, paint("#2a123d"), { door: 2 });
  // The stone blocks Recoil Ascent is built from
  for (const x of [-7.4, 7.4]) k.box(x, 0, 4.8, 1.3, 6.2, 0.9, stone);
  k.box(0, 4, 4.9, 13.6, 0.4, 0.8, stone, { solid: false });
  sign(k, "ARCADE", 0, 4.6, 5.3, 12.6, 2.6, SITES.arcade.face, SITES.arcade.ink, g);
  const y = 5.4;
  k.box(-0.4, y, -2, 7.4, 1.2, 6, paint("#24222e", "plain"));
  k.box(-0.4, y + 1.2, -2, 6.8, 0.25, 5.4, paint("#35313f", "plain"));
  k.drum(-1.9, y + 1.45, -2, 1.3, 0.8, 0.5, 14, paint("#15131c"), { solid: true });
  k.tube([[-1.9, y + 1.8, -2], [-1.5, y + 5.6, -1.9]], 0.3, 9, paint("#c9ced6"));
  k.blob(-1.4, y + 6.4, -1.9, 1.35, 1.35, 1.35, paint("#e33d6e", "plain", 3, { glow: g }), { rows: 9, cols: 14, rough: 0 });
  for (const [x, z, c] of [[1.1, -3.2, "#f1c64a"], [2.2, -1.2, "#4fb06d"]]) k.drum(x, y + 1.45, z, 0.72, 0.62, 0.4, 14, paint(c, "plain", 3, { glow: g }), { solid: true });
  cabinet(k, -4.6, 7.9, "#3d2a7a");
  cabinet(k, 0, 7.9, "#20242c");
  cabinet(k, 4.6, 7.9, "#d2447c");
}

// Hex coordinates for the Abalone board: 61 cups, rows of five to nine and back.
export const BOARD = { radius: 8.8, step: 1.62, top: 0.62 };

export function cups() {
  const list = [];
  for (let row = 0; row < 9; row++) {
    const count = 9 - Math.abs(4 - row);
    for (let i = 0; i < count; i++) list.push([(i - (count - 1) / 2) * BOARD.step, (row - 4) * BOARD.step * 0.866]);
  }
  return list;
}

function abalone(k) {
  const g = CIRCUIT.abalone;
  const { radius, top } = BOARD;
  const turn = Math.PI / 6;
  k.drum(0, 0, 0, radius + 1.5, radius + 1.4, 0.3, 6, paint("#bdb6ac", "concrete", 4), { smooth: false, turn });
  k.drum(0, 0.3, 0, radius + 0.35, radius + 0.35, top - 0.3, 6, paint("#d8a55a", "planks", 3), { smooth: false, turn, top: paint("#1b2440", "plain", 4) });
  k.solid(0, 0, 0, radius * 1.86, 0.3, radius * 1.86);
  k.at(0, 0, 0, 0, (s) => {
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) s.at(0, 0, 0, a, (q) => q.solid(0, 0, 0, radius * 1.04, top, radius * 1.76));
  });
  for (const [x, z] of cups()) k.drum(x, top - 0.02, z, 0.6, 0.6, 0.035, 10, paint("#0e1428"), { open: false });
  // The name stands along the back edge
  k.box(0, 0, -10.4, 13.6, 0.7, 1.4, paint("#bdb6ac", "concrete", 4));
  k.word("ABALONE", -6.4, 0.7, -9.95, 12.8, 2.1, 0.8, paint("#ffffff", "plain", 4, { glow: g }), { side: paint("#1b2440"), back: true, solid: true, grain: 3 });
  for (const s of [-1, 1]) {
    k.box(s * 10.6, 0, 6.4, 0.7, 0.55, 2.8, paint("#b98a62", "planks", 2));
    k.box(s * 10.6, 0.55, 6.4, 0.9, 0.1, 3, paint("#c99b72", "planks", 2), { solid: false });
  }
}

// The coaster's centre line, in the place's own coordinates.
export const TRACK = [[-5, 1.5, 6.4], [0, 1.5, 6.4], [4.5, 1.6, 6.2], [9.6, 3.2, 3.4], [10.4, 6.6, -2], [7, 8.2, -6.4], [1.5, 5.2, -8], [-3.5, 2.2, -6], [-6.4, 3.8, -2.2], [-3.6, 5.4, 0.8], [1, 3.6, 0.2], [3.4, 2.2, -2.8], [0.4, 2.5, -4.6], [-5.4, 4.4, -7.4], [-10, 3.6, -4], [-10.4, 2, 2], [-8.4, 1.5, 5.8]];

function shortline(k, curve) {
  const g = CIRCUIT.shortline;
  const rail = paint("#e8f0ff", "plain");
  const spine = paint("#1d4fd8", "plain");
  const n = 220;
  const mid = [];
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / n);
    const t = curve.getTangentAt(i / n);
    const s = Math.hypot(t.x, t.z) || 1;
    const nx = -t.z / s;
    const nz = t.x / s;
    mid.push([p.x, p.y - 0.3, p.z]);
    left.push([p.x + nx * 0.45, p.y, p.z + nz * 0.45]);
    right.push([p.x - nx * 0.45, p.y, p.z - nz * 0.45]);
    if (i % 4 === 0) k.at(p.x, p.y, p.z, Math.atan2(-t.z, t.x), (b) => b.box(0, -0.12, 0, 0.14, 0.09, 1.15, spine, { solid: false, grain: 9 }));
    if (i % 13 === 5 && p.y > 1.9) {
      k.box(p.x, 0, p.z, 0.26, p.y - 0.4, 0.26, white, { solid: true, grain: 2.4 });
      k.box(p.x, 0, p.z, 0.8, 0.14, 0.8, paint("#b8b2a8", "concrete", 3), { solid: false });
    }
  }
  k.tube(mid, 0.17, 6, spine, { closed: true });
  k.tube(left, 0.07, 5, rail, { closed: true });
  k.tube(right, 0.07, 5, rail, { closed: true });

  // Station, queue rails and the board
  k.box(-0.4, 0, 8.6, 9.6, 1.05, 2.6, paint("#c8b39c", "planks", 3));
  k.at(5.6, 0, 8.6, 0, (r) => r.wedge(0.9, 0, 0, 3.4, 2.2, 1.05, 0.02, paint("#c8b39c", "planks", 3)));
  for (const x of [-4.8, 4]) for (const z of [7.6, 9.6]) k.box(x, 1.05, z, 0.2, 3.2, 0.2, white);
  k.at(-0.4, 4.2, 8.6, 0, (r) => r.gable(0, 0, 0, 10.6, 1.3, 3.8, paint("#1d4fd8", "ribs", 3), paint("#ffffff", "plain")));
  sign(k, "SHORTLINE", -0.4, 5.0, 10.3, 9.6, 1.55, SITES.shortline.face, SITES.shortline.ink, g);
  const gate = paint("#1d4fd8");
  for (let i = 0; i < 3; i++) for (const x of [-3.5, 3]) {
    const z = 11.6 + i * 1.3;
    if (i % 2 === 0 || x < 0) k.box(x, 0, z, 0.09, 1, 0.09, gate, { solid: false });
    k.box(-0.25 + (i % 2 ? 0.8 : -0.8), 0.92, z, 5, 0.07, 0.07, gate, { solid: false, grain: 4 });
  }
  k.box(8.8, 0, 10.6, 0.3, 4.4, 0.3, white);
  k.box(8.8, 3.1, 10.75, 3.6, 2.4, 0.3, paint("#0d1c4a"), { solid: false });
}

function dirk(k) {
  const g = CIRCUIT.dirk;
  const skin = paint("#2b2d36", "ribs", 3.4);
  k.box(0, 0, -1, 27, 8.6, 11, skin, { top: paint("#3b3d47", "ribs", 4) });
  k.box(0, 8.6, -1, 27.4, 0.4, 11.4, paint("#1d1f26"));
  // The elephant door, shut
  k.box(-5.5, 0, 4.6, 9.4, 6.2, 0.3, paint("#3a3d49", "ribs", 2.2), { solid: false });
  k.box(-5.5, 6.2, 4.7, 10, 0.35, 0.5, paint("#15161c"), { solid: false });
  for (let i = 0; i < 6; i++) k.box(-9.4 + i * 1.56, 0, 4.78, 0.75, 0.5, 0.06, paint(i % 2 ? "#15161c" : "#e6b422"), { solid: false });
  k.box(5.6, 0, 4.6, 1.5, 2.7, 0.2, paint("#15161c"), { solid: false });
  k.box(5.6, 3, 4.75, 1.5, 0.5, 0.3, dark, { solid: false, front: paint("#e8322c", "plain", 2, { glow: g }) });
  sign(k, "DIRK INTERACTIVE", 5.4, 6.0, 4.75, 14.6, 1.7, SITES.dirk.face, SITES.dirk.ink, g, { rim: "#50535f" });
  // Unannounced, so its title is the uncut bar
  k.box(5.4, 4.2, 4.75, 14.6, 1.3, 0.35, paint("#0c0d11"), { solid: false, front: paint("#0c0d11") });
  // Flight cases and a covered prop
  const box = paint("#1b1c22", "plain");
  for (const [x, z, w, h] of [[11.4, 6.4, 1.8, 1.2], [11.2, 6.4, 1.4, 2.1], [9.4, 6.8, 1.6, 0.9]]) {
    k.box(x, h > 2 ? 1.2 : 0, z, w, h > 2 ? 0.9 : h, 1.1, box);
    k.box(x, (h > 2 ? 1.2 : 0) + (h > 2 ? 0.9 : h) - 0.06, z, w + 0.06, 0.08, 1.16, steel, { solid: false });
  }
  k.blob(-12.4, 0.9, 7.4, 1.9, 1.7, 1.5, paint("#6b6e7d", "stucco", 3), { rows: 7, cols: 9, rough: 0.1, floor: 0 });
  k.post(-12.4, 0, 7.4, 1.5, 2.2);
}

// Fixtures ------------------------------------------------------------------------------

// The strip-mall directory: one panel a tenant, each wired to its own shop.
export const PYLON = { x: 20.4, z: 17.5, yaw: -0.3, order: ["hiips", "pantry", "hotpot", "abalone", "arcade", "shortline", "dirk"] };

function pylon(k) {
  const post = paint("#e9e4da", "plain");
  const w = 7.5;
  const h = 1.17;
  const step = h + 0.08;
  const head = 2.02 + PYLON.order.length * step;
  for (const x of [-w / 2 - 0.2, w / 2 + 0.2]) k.box(x, 0, 0, 0.42, head + 1.1, 0.8, post);
  k.box(0, 0, 0, w + 1.6, 0.5, 1.9, paint("#b9b0a8", "concrete", 3));
  PYLON.order.forEach((id, i) => {
    const y = head - (i + 1) * step;
    const s = SITES[id];
    const g = CIRCUIT[id];
    sign(k, s.sign, 0, y, 0, w, h, s.face, s.ink, g, { pad: 0.2, depth: 0.62, rim: "#cfc9be" });
    k.at(0, 0, 0, Math.PI, (b) => {
      b.patch([-w / 2, y, 0.32], [w, 0, 0], [0, h, 0], paint(s.face, "plain", 4, { glow: g }), { grain: 4 });
      const wide = w - h * 0.48;
      b.word(s.sign, -wide / 2, y + h * 0.2, 0.42, wide, h * 0.6, 0.11, paint(s.ink, "plain", 4, { glow: g }), { side: paint(s.face), grain: 9 });
    });
  });
  k.box(0, head, 0, w + 0.84, 1.3, 0.95, paint("#f3a0c7", "plain", 4, { glow: CIRCUIT.cap }));
  for (const turn of [0, Math.PI]) {
    k.at(0, 0, 0, turn, (b) => b.word("NO.3 ROAD", -w / 2 + 0.15, head + 0.26, 0.56, w - 0.3, 0.8, 0.1, paint("#2a1b2c"), { side: paint("#f3a0c7"), grain: 9 }));
  }
}

export const STREET_LAMPS = [[-24.6, 8.6], [24.6, 8.6], [-20.5, 26], [20.5, 29.5], [0, -20.4], [-29, -9], [29, -9], [-9, -40.6], [9, -40.6]];

// The light each place throws once its sign is on: where from, how far, what colour.
const THROW = {
  hotpot: [0, 6.4, 10.5, 27, "#ff8a4a", 2.6],
  pantry: [-2, 6.6, 11.5, 28, "#8fe0a0", 2.2],
  hiips: [0, 6.6, 12.5, 28, "#ffa53a", 2.6],
  arcade: [0, 6.2, 10.5, 27, "#e07cf0", 2.6],
  abalone: [0, 5.4, -4, 24, "#cfdcff", 1.9],
  shortline: [0, 6.4, 14, 25, "#6f9bff", 2.4],
  dirk: [3, 6.8, 11, 26, "#ffd9b0", 1.9],
};

export function lampList() {
  const list = Object.entries(THROW).map(([id, [x, y, z, reach, color, power]]) => {
    const s = SITES[id];
    return { id, reach, color, power, x: s.x + x * Math.cos(s.yaw) + z * Math.sin(s.yaw), y, z: s.z - x * Math.sin(s.yaw) + z * Math.cos(s.yaw) };
  });
  for (const [x, z] of STREET_LAMPS.slice(0, 5)) list.push({ id: "street", reach: 21, color: "#ffcf8a", power: 1.9, x, y: 4.7, z });
  // Three floods on the plinth, washing up the front of the name
  for (const x of [-15, 0, 15]) list.push({ id: "street", reach: 23, color: "#ff9ccb", power: 3.4, x, y: 0.9, z: 8.4 });
  return list;
}

function streetLamp(k, x, z) {
  const pole = paint("#2f3b46", "plain");
  k.drum(x, 0, z, 0.24, 0.16, 0.6, 8, pole, { open: true });
  k.drum(x, 0.6, z, 0.09, 0.07, 3.6, 7, pole, { open: true });
  k.drum(x, 4.2, z, 0.12, 0.3, 0.14, 8, pole);
  k.drum(x, 4.34, z, 0.27, 0.36, 0.62, 8, paint("#fbeccb", "plain", 3, { glow: CIRCUIT.street }), { smooth: false });
  k.drum(x, 4.96, z, 0.44, 0.04, 0.34, 8, pole, { bottom: true });
  k.post(x, 0, z, 0.18, 4.4);
}

function bench(k, x, z, turn) {
  k.at(x, 0, z, turn, (b) => {
    for (const s of [-0.8, 0.8]) b.box(s, 0, 0, 0.12, 0.44, 0.6, dark, { solid: false });
    for (let i = 0; i < 3; i++) b.box(0, 0.44, -0.2 + i * 0.2, 2.2, 0.06, 0.17, wood, { solid: false });
    for (let i = 0; i < 2; i++) b.box(0, 0.68 + i * 0.22, -0.34, 2.2, 0.16, 0.06, wood, { solid: false });
    b.solid(0, 0, -0.05, 2.2, 0.5, 0.7);
  });
}

function car(k, x, z, turn, color) {
  const body = paint(color, "plain");
  const glass = paint("#4c606c", "glass", 1);
  k.at(x, 0, z, turn, (c) => {
    c.box(0, 0.36, 0, 4.2, 0.62, 1.8, body);
    c.wedge(1.35, 0.98, 0, 0.9, 1.6, 0.66, 0.02, glass, { solid: false });
    c.wedge(-1.6, 0.98, 0, 0.6, 1.6, 0.02, 0.66, glass, { solid: false });
    c.box(-0.2, 0.98, 0, 2.2, 0.66, 1.6, glass, { top: body });
    c.box(-0.2, 1.62, 0, 2.3, 0.07, 1.64, body, { solid: false });
    for (const [a, b] of [[-1.3, -0.86], [1.3, -0.86], [-1.3, 0.86], [1.3, 0.86]]) c.at(a, 0.36, b, 0, (w) => w.tube([[0, 0, -0.12], [0, 0, 0.12]], 0.36, 10, dark));
    for (const [a, b] of [[-1.3, -1], [1.3, -1], [-1.3, 1], [1.3, 1]]) c.at(a, 0.36, b, b > 0 ? 0 : Math.PI, (w) => w.drum(0, -0.001, 0, 0.001, 0.001, 0.001, 3, dark));
    for (const s of [-0.62, 0.62]) {
      c.box(2.1, 0.62, s, 0.06, 0.18, 0.36, paint("#fff4d6", "plain", 2, { glow: CIRCUIT.street }), { solid: false });
      c.box(-2.1, 0.62, s, 0.06, 0.18, 0.36, paint("#c0261f", "plain", 2, { glow: CIRCUIT.street }), { solid: false });
    }
  });
}

function skytrain(k) {
  const beam = paint("#c2bdb4", "concrete", 5);
  k.box(0, 8.2, -39.5, 1200, 1, 3.4, beam, { solid: false, grain: 5 });
  for (const z of [-41.3, -37.7]) k.box(0, 9.1, z, 1200, 0.7, 0.24, beam, { solid: false, grain: 5 });
  for (let x = -126; x <= 126; x += 18) {
    k.drum(x, 0, -39.5, 0.85, 0.75, 6.9, 10, beam, { solid: true });
    k.box(x, 6.9, -39.5, 1.7, 1.3, 3.2, beam, { solid: false });
  }
}

function skyline(k) {
  // Towers around Brighouse, far enough off to be scenery
  const rnd = k.random;
  const spots = [[-92, -14, 34], [-104, 12, 26], [-86, 22, 21], [-112, -30, 30], [94, -10, 30], [108, 14, 36], [88, 26, 20], [118, -28, 27], [-98, 46, 24], [100, 50, 28], [-60, 92, 26], [62, 96, 31], [-22, 104, 22], [26, 108, 27]];
  for (const [x, z, h] of spots) {
    const w = 11 + rnd() * 6;
    const d = 11 + rnd() * 5;
    k.at(x, 0, z, rnd() * 0.5, (t) => {
      const wall = paint(["#d9cfc4", "#c7ccd4", "#cdbdb2", "#b9c2c9"][Math.floor(rnd() * 4)], "windows", 11, { glow: CIRCUIT.street });
      t.box(0, 0, 0, w, h, d, wall, { solid: false, grain: 9, top: roofing });
      t.box(0, h, 0, w * 0.5, 2.4, d * 0.5, paint("#b9b4ac"), { solid: false, grain: 9, top: roofing });
    });
  }
}

// Yields after each place, so a slow computer gets a breath in between.
export function* buildPlaces(kit, garden, curve) {
  const draw = { hotpot, pantry, hiips, arcade, abalone, dirk, shortline: (k) => shortline(k, curve) };
  const lot = paint("#6a6d74", "asphalt", 6);
  const line = paint("#ece7dc");
  for (const [id, s] of Object.entries(SITES)) {
    kit.at(s.x, 0, s.z, s.yaw, (k) => {
      if (id === "pantry") {
        k.box(0, 0, 13.4, 25, 0.05, 14.6, lot, { solid: false });
        for (let i = 0; i < 7; i++) if (i !== 3 && i !== 4) k.box(-10.6 + i * 3.4, 0.05, 17.4, 0.14, 0.012, 5, line, { solid: false, faces: "t" });
        car(k, -8.9, 17.6, Math.PI / 2, "#d8d3c8");
        car(k, 8, 17.4, -Math.PI / 2, "#7fa3b8");
      }
      if (id === "hiips") k.box(0, 0, 2.5, 25, 0.05, 25, paint("#a48d6d", "gravel", 5), { solid: false });
      if (id === "hotpot" || id === "arcade") k.box(0, 0, 9.4, 18, 0.06, 9.6, paint("#b5a396", "paving", 5), { solid: false });
      if (id === "shortline") k.box(0, 0, 1.4, 25, 0.05, 25, paint("#b5a78f", "gravel", 5), { solid: false });
      if (id === "dirk") k.box(0, 0, 8, 28, 0.05, 7, lot, { solid: false });
      draw[id](k);
    });
    yield;
  }
  kit.at(PYLON.x, 0.12, PYLON.z, PYLON.yaw, pylon);
  for (const [x, z] of STREET_LAMPS) streetLamp(kit, x, z);
  bench(kit, -19.2, 12, Math.PI / 2);
  bench(kit, -19.2, 17.4, Math.PI / 2);
  bench(kit, 19.2, 12.6, -Math.PI / 2);
  car(kit, -16, 40.2, 0, "#c9423b");
  car(kit, 27, 44.8, Math.PI, "#e4dccb");
  skytrain(kit);
  skyline(kit);

  // Low planting against buildings and hoardings
  const rnd = garden.random;
  for (const [x, z, r] of [[-29.5, 12.5, 0.8], [-31, 14.4, 1], [29.8, 12.6, 0.9], [31.4, 14.6, 0.7], [-14.6, -31.5, 1.1], [14.8, -31.8, 1], [-47.5, 10.5, 1.1], [47.8, 10.8, 1.1], [-51.5, -13, 1.2], [52.5, -11, 1], [-25, 37, 0.8], [29, 36.6, 0.8]]) garden.bush(x, 0, z, r, "#3d5a2c", "#9db45c", 20 + Math.floor(rnd() * 6));
}

export { hex };
