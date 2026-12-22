// The seven attractions, each put together from things in his room. A place is drawn
// facing +z in its own coordinates and then turned to face the rug. `glow` is the light
// circuit a surface is wired to: a place's circuit comes on when somebody visits it.

import { CatmullRomCurve3, Vector3 } from "./vendor/three.js";
import { paint } from "./kit.js";
import { CIRCUIT } from "./light.js";
import { BED, DESK, ROOM, duvetPatch } from "./bedroom.js";
import { TAU, black, book, bulb, circle, festoon, oak, pale, pencil, ring, standee, steel, strip, thimble, white } from "./props.js";

export const SITES = {
  dirk: { x: 43, z: -41, yaw: 0 },
  hiips: { x: 41, z: -7, yaw: -0.58 },
  pantry: { x: 45.5, z: 27, yaw: -1.4 },
  hotpot: { x: -40, z: -1.5, yaw: 0.42 },
  abalone: { x: -26, z: -19.2, yaw: 0 },
  arcade: { x: -45, z: 33.5, yaw: 1.4 },
  shortline: { x: 44, z: -38, yaw: 0 },
};

export const GALAXY = [-51.4, 27.4, -50.5];

// Real point lights, wired to the same circuits as the surfaces
export const lampList = () => [
  { id: "street", x: -40, y: 27.5, z: -1.5, color: "#ffdca0", power: 7, reach: 46 },
  { id: "street", x: -51.4, y: 28, z: -47, color: "#8f6bff", power: 5, reach: 44 },
  { id: "street", x: 33.5, y: 27, z: -44, color: "#ff9a3c", power: 3, reach: 30 },
  { id: "street", x: 47.5, y: 27, z: -44, color: "#4a6cff", power: 3, reach: 30 },
  { id: "dirk", x: 43, y: 9, z: -28, color: "#c56bff", power: 3, reach: 26 },
];

// good HOTPOT game --------------------------------------------------------------------------

export const POT = { r: 9, foot: 2.4, broth: 7.4, rim: 8.7 };

function pendant(k, x, y, z) {
  const red = paint("#e14b45", "plastic", 5);
  k.lathe(x, y, z, [[4.6, 0], [4.55, 0.45], [4.1, 2.4], [3.1, 4.4], [2, 5.5], [1.8, 6.6], [1.25, 7.1], [1.15, 8], [0.4, 8.3]], 30, red);
  k.lathe(x, y, z, [[1.2, 7.4], [1.75, 5.4], [2.8, 4.2], [3.8, 2.3], [4.35, 0.4], [4.6, 0]], 30, paint("#fff4e2", "plastic", 4, { glow: CIRCUIT.lamp }));
  k.ball(x, y + 2, z, 1.35, 1.5, 1.35, paint("#ffe9bd", "bulb", 1, { glow: CIRCUIT.lamp }), { rows: 9, cols: 14 });
  k.tube([[x, y + 8.2, z], [x, ROOM.high, z]], 0.2, 6, white);
}

function hotpot(k) {
  const g = CIRCUIT.hotpot;
  const { r: R, foot, broth, rim } = POT;

  // The stove it cooks on
  k.slab(0, 0, 0, 19.5, foot, 19.5, 0.9, paint("#3a3944", "plastic", 4), { grain: 3 });
  k.slab(0, 0.55, 9.6, 12, 1.2, 0.5, 0.2, steel, { solid: false });
  for (const x of [-4.4, 4.4]) k.tip(x, 1.15, 9.9, { pitch: Math.PI / 2 }, (t) => {
    t.drum(0, 0, 0, 0.85, 0.75, 0.6, 18, black);
    t.box(0, 0.6, -0.35, 0.16, 0.04, 0.6, white, { solid: false, faces: "t" });
  });
  k.tube(ring(40, 8.2, foot + 0.12), 0.3, 6, paint("#ff6a3a", "bulb", 1, { glow: g }), { closed: true });

  // The pot
  const metal = paint("#e6e9f1", "metal", 5);
  k.lathe(0, 0, 0, [[R - 1.4, foot], [R - 0.3, foot + 0.6], [R, foot + 1.8], [R, rim - 0.7], [R + 0.75, rim - 0.25], [R + 0.85, rim], [R + 0.4, rim + 0.2], [R - 0.4, rim - 0.1], [R - 0.45, broth - 0.5]], 56, metal);
  for (const s of [-1, 1]) k.tube([[s * (R - 0.1), rim - 2.4, -2.4], [s * (R + 1.7), rim - 2, -2.4], [s * (R + 2.5), rim - 1.8, -1.5], [s * (R + 2.5), rim - 1.8, 1.5], [s * (R + 1.7), rim - 2, 2.4], [s * (R - 0.1), rim - 2.4, 2.4]], 0.6, 9, black);
  for (const turn of [0, Math.PI / 2]) k.at(0, 0, 0, turn, (w) => w.slab(0, foot + 1, 0, 0.7, rim - foot - 1.3, (R - 0.4) * 2, 0.3, metal));

  // Four broths, as in the game: spicy, golden, milk and mushroom
  ["#e2401f", "#f5a92b", "#f8eed6", "#93592f"].forEach((color, i) => {
    const a0 = (i * Math.PI) / 2 + 0.035;
    k.sheet(16, 9, (u, v) => {
      const a = a0 + u * (Math.PI / 2 - 0.07);
      const r = 0.45 + v * (R - 0.85);
      return [Math.sin(a) * r, broth + Math.sin(a * 9 + r * 2) * 0.07, Math.cos(a) * r];
    }, paint(color, "broth", 6, { glow: g }), { flip: true });
  });
  k.post(0, 0, 0, R - 0.2, broth, { bounce: 7 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    k.at(Math.sin(a) * (R + 0.2), 0, Math.cos(a) * (R + 0.2), a, (w) => w.solid(0, 0, 0, 2.5, rim + 0.15, 1));
  }

  // Things to eat, which are also things to stand on
  const y = broth - 0.35;
  const tofu = paint("#fff6e0", "plastic", 3);
  for (const [x, z, t] of [[3.4, 4.6, 0.3], [-4.6, 2.4, -0.4], [-2.4, -5.4, 0.7]]) k.at(x, y, z, t, (q) => q.slab(0, 0, 0, 2.1, 1.35, 2.1, 0.25, tofu));
  const fish = paint("#fbe9cd", "felt", 3);
  for (const [x, z] of [[1.7, 2.2], [5.9, 1.9], [-1.6, 6], [-6.3, 4.2]]) {
    k.ball(x, y + 0.5, z, 0.95, 0.9, 0.95, fish, { rows: 8, cols: 12 });
    k.post(x, y, z, 0.8, 1.3);
  }
  // Lotus root
  for (const [x, z, t] of [[4.4, -3.4, 0.2], [-5.6, -2.4, 1]]) k.tip(x, y + 0.95, z, { yaw: t, pitch: -Math.PI / 2 + 0.14 }, (q) => {
    const holes = Array.from({ length: 7 }, (_, i) => circle(8, 0.24, Math.cos((i / 7) * TAU) * 0.95, Math.sin((i / 7) * TAU) * 0.95).reverse());
    q.plate([circle(22, 1.55), ...holes], 0, 0.5, paint("#f3ddb4", "felt", 3), { side: paint("#d9b27c", "felt", 2), grain: 2 });
  });
  for (const [x, z] of [[4.4, -3.4], [-5.6, -2.4]]) k.post(x, y, z, 1.5, 1);
  // Fish cake with a swirl
  k.tip(6.2, y + 0.35, -1.6, { pitch: -0.1 }, (q) => {
    q.drum(0, 0, 0, 1.15, 1.15, 0.55, 22, white);
    q.tube(Array.from({ length: 26 }, (_, i) => [Math.cos(i * 0.42) * (0.1 + i * 0.03), 0.6, Math.sin(i * 0.42) * (0.1 + i * 0.03)]), 0.12, 5, paint("#ff7fae", "felt", 2));
  });
  k.post(6.2, y, -1.6, 1.1, 0.9);
  for (const [x, z, s] of [[-3.6, -2.2, 1], [1.8, -6.4, 0.85]]) k.at(x, y, z, 0.4, (q) => {
    q.lathe(0, 0, 0, [[0.5, 0], [0.45, 0.8], [1.35, 0.85], [1.3, 1.3], [0.9, 1.75], [0, 1.9]], 16, paint("#a8683c", "felt", 2));
    q.post(0, 0, 0, 1.2, 1.6);
  }, s);
  // Corn on the cob
  k.tip(-1.9, y + 0.6, 2.9, { yaw: 0.6, roll: Math.PI / 2 }, (q) => {
    q.drum(0, -1.3, 0, 0.85, 0.85, 2.6, 14, paint("#ffd54a", "wicker", 1.1), { bottom: true, top: paint("#fff0b0") });
  });
  k.at(-1.9, 0, 2.9, 0.6, (q) => q.solid(0, y, 0, 2.6, 1.4, 1.5));

  // A pair of chopsticks to walk up
  const lacquer = paint("#8e2230", "plastic", 4);
  const gold = paint("#f4c34b", "metal", 3);
  const [from, to] = [[18.5, 0.3, 7.5], [5.2, 11.5, 1.4]];
  for (const s of [-0.62, 0.62]) {
    const side = [0.42 * s, 0, 0.91 * s];
    const on = (t) => from.map((v, i) => v + (to[i] - v) * t + side[i]);
    k.tube([on(0), on(0.16)], (t) => 0.62 - t * 0.02, 10, gold, { ends: true });
    k.tube([on(0.16), on(1)], (t) => 0.6 - t * 0.2, 10, lacquer, { ends: true });
  }
  k.ramp([18.5, 0.75, 7.5], [5.2, 11.95, 1.4], 2.6, 0.7, white, { ghost: true });

  // The sign stands in the soup on two more
  k.at(-1.4, broth, -3.4, -0.3, (s) => standee(s, "hotpot", 0, 0, 0, 5.8, g, { legs: 3.4 }));

  // Bowls and sauce
  for (const [x, z, s] of [[12.6, -3.4, 1], [13.8, 1.6, 0.82]]) k.at(x, 0, z, 0, (q) => {
    q.lathe(0, 0, 0, [[1.1, 0], [1.2, 0.35], [2.2, 1.2], [2.7, 2.3], [2.55, 2.35], [2, 1.3], [0.9, 0.6], [0, 0.55]], 26, white, { solid: true });
    q.tube(ring(26, 2.56, 1.85), 0.09, 5, paint("#3f6fd8", "plastic"), { closed: true });
  }, s);
  k.lathe(-13.6, 0, 6.4, [[1.5, 0], [1.6, 0.3], [1.6, 3.2], [0.9, 4.4], [0.6, 4.9], [0.6, 5.5]], 20, paint("#6b2a22", "glass", 3), { solid: true });
  k.drum(-13.6, 5.4, 6.4, 0.75, 0.7, 0.8, 16, paint("#e8443a", "plastic"));
  k.drum(-13.6, 1, 6.4, 1.63, 1.63, 1.6, 20, paint("#fdf3dc", "paper", 3), { open: true });
}

// Dirk Interactive: his computer, as a sound stage ----------------------------------------------

// Where the three fans go, for life.js to spin
export const FANS = [3.7, 8.9, 14.1].map((y) => ({ x: 0, y, z: 7.42, r: 2.25 }));

function dirk(k) {
  const g = CIRCUIT.dirk;
  const [w, h, d] = [11, 17.2, 14];
  k.slab(0, 0.5, 0, w, h - 0.5, d, 0.7, black);
  for (const [x, z] of [[-4, -5], [4, -5], [-4, 5], [4, 5]]) k.drum(x, 0, z, 0.9, 0.9, 0.7, 14, black);
  k.slab(0, 1.2, d / 2 + 0.05, w - 1.4, h - 2, 0.5, 0.3, paint("#1d1c25", "mesh", 1.5), { solid: false });
  for (const f of FANS) k.tube(circle(32, f.r + 0.22, f.x, f.y).map(([a, b]) => [a, b, f.z - 0.02]), 0.24, 7, black, { closed: true });
  bulb(k, 4.4, h - 1.1, d / 2 + 0.3, 0.3, "#ff5a4f", g, 0.5);

  // The floor is a mouse mat
  k.slab(-6, 0, 16.5, 25, 0.34, 14.5, 0.3, paint("#2b2a36", "weave", 2));
  k.sew([[-18, 0.35, 9.8], [6, 0.35, 9.8], [6, 0.35, 23.2], [-18, 0.35, 23.2]], paint("#9a86ff", "thread", 1), { closed: true, dash: 0.8, gap: 0.55, wide: 0.17 });

  // Unannounced, so it is under a cloth
  const velvet = paint("#6a3fb8", "felt", 3);
  k.at(2.6, 0.34, 17.4, 0.2, (s) => {
    s.drum(0, 0, 0, 3.1, 2.9, 0.9, 32, white);
    s.sheet(72, 20, (u, v) => {
      const a = u * TAU;
      const box = 1.75 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.55;
      const t = Math.max(0, (v - 0.32) / 0.68);
      const over = Math.min(1, v / 0.32);
      const fold = Math.sin(a * 9 + Math.sin(a * 3) * 1.4) * 0.3 * t + Math.sin(a * 4) * 0.16 * t;
      const r = box * Math.sin(over * Math.PI * 0.5) + t * 0.62 + fold;
      const y = 5.3 + 0.75 * Math.cos(over * Math.PI * 0.5) - Math.pow(t, 0.92) * 4.95 + Math.cos(a * 2 + 1) * 0.2 * (1 - t);
      return [Math.sin(a) * r, Math.max(0.95, y), Math.cos(a) * r];
    }, velvet, { flip: true });
    s.post(0, 0, 0, 2.7, 5.4);
  });
  // Two lamps on it
  const shell = paint("#2c2836", "metal", 3);
  const metal = paint("#8d889c", "metal", 3);
  for (const [x, z, aim] of [[-1.6, 21.6, 2.2], [6.6, 21.9, -2.5]]) k.at(x, 0.34, z, aim, (s) => {
    for (let i = 0; i < 3; i++) s.tube([[0, 3.6, 0], [Math.sin((i / 3) * TAU) * 1.2, 0, Math.cos((i / 3) * TAU) * 1.2]], 0.13, 6, black);
    // It hangs in a yoke, with ribs round the back to let the heat out
    s.tube([[-0.9, 4.6, 0], [-0.9, 4.1, 0], [-0.62, 3.68, 0], [0, 3.56, 0], [0.62, 3.68, 0], [0.9, 4.1, 0], [0.9, 4.6, 0]], 0.08, 6, metal, { ends: true });
    s.tip(0, 4.6, 0, { pitch: 0.18 }, (q) => {
      for (const x of [-0.9, 0.9]) q.ball(x, 0, 0, 0.12, 0.19, 0.19, metal, { rows: 6, cols: 10 });
      q.tip(0, 0, 0, { pitch: Math.PI / 2 }, (e) => {
        const ribs = [-1, -0.8, -0.6].flatMap((y) => [[0.46, y - 0.07], [0.6, y - 0.05], [0.6, y + 0.05], [0.46, y + 0.07]]);
        e.lathe(0, 0, 0, [[0, -1.24], [0.3, -1.22], [0.46, -1.12], ...ribs, [0.76, -0.42], [0.76, 0.74], [0.85, 0.78], [0.85, 1], [0.72, 1], [0.68, 0.9], [0, 0.9]], 24, shell);
        e.drum(0, 0.88, 0, 0.66, 0.66, 0.06, 20, paint("#fff0cf", "bulb", 1, { glow: g }));
      });
    });
    s.post(0, 0, 0, 0.7, 5.4);
  });
  standee(k, "dirk", -8.6, 0.34, 14.2, 5.6, g, { legs: 1.6 });
}

// HIIPS360: a ladder shelf going up as a building -----------------------------------------------

export const PHONE = { x: -4.4, y: 0.35, z: 15.4, w: 4.6, h: 9.4, lean: -0.16, yaw: 0.25 };

const stick = (k, a, b, wide = 2, color = "#efcf9c") => k.ramp(a, b, wide, 0.32, paint(color, "wood", 6), { round: 0.12 });

function hiips(k) {
  const g = CIRCUIT.hiips;
  const levels = [4.8, 9.8, 14.8, 19.8];
  const deep = [8.4, 7, 5.6, 4.2];
  for (const x of [-7, 7]) {
    k.tube([[x, 0, 4.6], [x, 21.6, -0.6]], 0.5, 4, white, { ends: true });
    k.tube([[x, 0, -4.4], [x, 21.6, -4.4]], 0.5, 4, white, { ends: true });
    k.solid(x, 0, -4.4, 1, 21, 1);
  }
  levels.forEach((y, i) => k.slab(0, y - 0.7, -4.6 + deep[i] / 2, 14.4, 0.7, deep[i], 0.2, white));

  // Scaffold: steel straws, with lolly sticks to walk on
  const tube = paint("#ff9a2b", "metal", 3);
  const zs = [5.4, 8];
  for (const x of [-8.2, -2.8, 2.8, 8.2]) for (const z of zs) {
    k.tube([[x, 0, z], [x, 15.6, z]], 0.17, 7, tube, { ends: true });
    k.post(x, 0, z, 0.2, 15.6);
  }
  for (const y of [4.6, 9.6, 14.6]) for (const z of zs) k.tube([[-8.7, y, z], [8.7, y, z]], 0.14, 6, tube);
  for (const x of [-8.2, 8.2]) for (const y of [4.6, 9.6, 14.6]) k.tube([[x, y, 5], [x, y, 8.4]], 0.14, 6, tube);
  k.tube([[-8.2, 0, 8], [-2.8, 4.6, 8]], 0.12, 6, tube);
  k.tube([[8.2, 9.6, 8], [2.8, 14.6, 8]], 0.12, 6, tube);
  for (const y of [4.78, 9.78]) for (const z of [5.75, 7.6]) k.slab(0, y - 0.3, z, 17, 0.32, 1.8, 0.14, pale);
  stick(k, [13.5, 0.1, 6.7], [8.4, 4.8, 6.7], 2.6);
  stick(k, [-7.6, 4.8, 9.9], [5.4, 9.8, 9.9], 2.2);
  for (const x of [-7.8, 6.2]) k.slab(x, x < 0 ? 4.48 : 9.48, 9.6, 2.6, 0.32, 3.2, 0.14, pale);
  stick(k, [5.4, 9.85, 3.9], [-5, 14.9, 1.4], 2);
  stick(k, [-5.4, 14.85, 0.4], [5, 19.85, 0.4], 1.6);

  standee(k, "hiips360", 0, 10.1, 8.9, 6, g, { legs: 0.25 });

  // A hard hat, taped edges, cones
  const hat = paint("#ffc72e", "plastic", 4);
  k.at(3.2, levels[2], -1.9, 0.3, (q) => {
    q.lathe(0, 0, 0, [[3.1, 0], [3.2, 0.25], [2.55, 0.5], [2.5, 1.2], [2.1, 2.2], [1.2, 2.9], [0, 3.1]], 26, hat, { solid: true });
    // Three ridges that follow the dome
    const dome = [[0, 3.1], [1.2, 2.9], [2.1, 2.2], [2.5, 1.2], [2.56, 0.45]];
    const over = (r) => {
      const i = Math.max(1, dome.findIndex(([far]) => r <= far + 1e-6));
      const [[r0, y0], [r1, y1]] = [dome[i - 1], dome[i]];
      return y0 + ((y1 - y0) * (r - r0)) / (r1 - r0);
    };
    for (const s of [-0.75, 0, 0.75]) q.tube(Array.from({ length: 17 }, (_, i) => {
      const along = Math.cos((i / 16) * Math.PI) * Math.sqrt(2.55 ** 2 - s * s);
      return [s, over(Math.hypot(s, along)), along];
    }), 0.22, 8, hat);
  });
  for (const [x, z, w, turn] of [[3.6, 13.2, 9, 0.08], [12.6, 11.2, 7.5, 0.9]]) k.at(x, 0, z, turn, (q) => {
    for (const s of [-1, 1]) {
      q.tube([[s * w * 0.5, 0, 0], [s * w * 0.5, 2.5, 0]], 0.2, 8, white, { ends: true });
      q.slab(s * w * 0.5, 0, 0, 1.3, 0.25, 1.3, 0.1, black, { solid: false, seg: 1 });
    }
    for (const f of [1, -1]) strip(q, "hazard", [f * -w * 0.5, 1.5, f * 0.04], [f * w, 0, 0], [0, 0.75, 0], { to: 0.62 });
    q.solid(0, 0, 0, w, 2.4, 0.3);
  });
  for (const [x, z] of [[-13.4, 5.6], [-5.2, 13.6], [9.4, 14.8], [16, 8.6], [-14, 11.4]]) thimble(k, x, z, 0, 0.85);

  // A crane made of perforated strips
  const yellow = paint("#ffc72e", "plastic", 3);
  const bar = (q, x, y, z, long, along) => {
    const [w, h, d] = along === "y" ? [0.9, long, 0.22] : [long, 0.9, 0.22];
    q.slab(x, y, z, w, h, d, 0.1, yellow, { solid: false, seg: 1 });
    const n = Math.floor(long / 1.4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * (long / n);
      const [px, py] = along === "y" ? [x, y + t] : [x - long / 2 + t, y + 0.45];
      for (const s of [-1, 1]) q.tip(px, py, z + s * 0.12, { pitch: (s * Math.PI) / 2 }, (e) => e.drum(0, 0, 0, 0.22, 0.22, 0.02, 10, black));
    }
  };
  k.at(12.4, 0, -4.2, -0.75, (c) => {
    c.slab(0, 0, 0, 5, 0.8, 5, 0.3, paint("#3f9d6b", "plastic", 3));
    for (const s of [-1, 1]) for (const z of [-0.7, 0.7]) bar(c, s * 0.8, 0.6, z, 24, "y");
    for (let i = 0; i < 6; i++) for (const z of [-0.95, 0.95]) c.tube([[i % 2 ? -0.8 : 0.8, 1.5 + i * 3.9, z], [i % 2 ? 0.8 : -0.8, 5 + i * 3.9, z]], 0.1, 5, steel);
    c.solid(0, 0, 0, 2.6, 24, 2.4);
    for (const z of [-0.7, 0.7]) {
      bar(c, 5, 24.4, z, 22, "x");
      c.tube([[-5, 25, z], [0, 29.5, 0], [15.4, 25, z]], 0.1, 5, black);
    }
    c.tube([[0, 24, 0], [0, 29.8, 0]], 0.5, 8, yellow, { ends: true });
    c.slab(-4.4, 22.8, 0, 2.6, 2, 2, 0.3, paint("#e5534b", "plastic", 3), { solid: false });
    c.tube([[14, 24.6, 0], [14, 15.4, 0]], 0.09, 5, black);
    c.slab(14, 12.6, 0, 4, 1.4, 1.4, 0.2, paint("#e5534b", "plastic", 3), { solid: false });
    c.tube([[12.4, 14, 0], [14, 15.6, 0], [15.6, 14, 0]], 0.08, 5, black);
  });

  // Lights for a film shoot, one of the jobs an officer might be sent to
  k.at(14.2, 0, 0.6, -0.3, (s) => {
    s.slab(0, 0.35, 0, 3.6, 1, 2.2, 0.25, paint("#3aa0c9", "plastic", 3));
    for (const [a, b] of [[-1.2, -1], [1.2, -1], [-1.2, 1], [1.2, 1]]) s.tip(a, 0.5, b, { pitch: Math.PI / 2 }, (q) => q.drum(0, -0.25, 0, 0.5, 0.5, 0.5, 14, black, { bottom: true }));
    for (let i = 0; i < 3; i++) for (const z of [-0.7, 0.7]) {
      s.tube([[-1.5, 1.4 + i * 1.25, z], [1.5, 2.65 + i * 1.25, z]], 0.12, 5, steel);
      s.tube([[1.5, 1.4 + i * 1.25, z], [-1.5, 2.65 + i * 1.25, z]], 0.12, 5, steel);
    }
    s.slab(0, 5.1, 0, 3.8, 0.35, 2.4, 0.12, paint("#3aa0c9", "plastic", 3));
    s.solid(0, 0, 0, 3.6, 5.1, 2.2);
    for (const x of [-0.95, 0.95]) {
      s.tube([[x, 5.4, 0], [x, 6.6, 0]], 0.12, 6, black);
      s.slab(x, 6.4, 0, 1.4, 1.2, 0.7, 0.15, black, { solid: false });
      s.slab(x, 6.55, 0.36, 1.1, 0.9, 0.08, 0.03, paint("#fff3cf", "bulb", 1, { glow: g }), { solid: false, seg: 1 });
    }
  });
}

// Pantry Pilot: the cube shelf as a corner shop, and the printer that won't stop ---------------

export const SHOP = { top: 19.6, wide: 29 };

function can(k, x, y, z, color, r = 0.95, h = 2.4) {
  k.drum(x, y, z, r, r, h, 18, paint(color, "paper", 3), { top: steel });
  for (const t of [0.04, h - 0.04]) k.tube(ring(18, r, y + t).map((p) => [p[0] + x, p[1], p[2] + z]), 0.08, 5, steel, { closed: true });
  k.drum(x, y + h * 0.3, z, r + 0.015, r + 0.015, h * 0.4, 18, white, { open: true });
}

// Woven in bands, each one bulging a little
function basket(k, x, y, z, w, h, d) {
  const n = 7;
  for (let i = 0; i < n; i++) k.slab(x, y + (h / n) * i, z, w - (i % 2) * 0.22, h / n + 0.06, d - (i % 2) * 0.22, 0.42, paint(i % 2 ? "#b97a3d" : "#d69b56", "wicker", 2.6), { solid: false });
  k.slab(x, y + h - 0.1, z, w + 0.3, 0.7, d + 0.3, 0.34, paint("#a8692f", "wicker", 2), { solid: false });
  k.slab(x, y + h * 0.58, z + d / 2 - 0.05, 2.4, 0.9, 0.3, 0.14, paint("#4a2f1c"), { solid: false, seg: 1 });
  k.ball(x, y + h, z, w * 0.4, 0.9, d * 0.4, paint("#f3ece0", "knit", 3), { rows: 6, cols: 14 });
}

function carton(k, x, y, z, color, yaw = 0) {
  k.at(x, y, z, yaw, (c) => {
    c.slab(0, 0, 0, 1.8, 3, 1.8, 0.1, white, { seg: 1 });
    c.slab(0, 0.9, 0, 1.83, 1.2, 1.83, 0.1, paint(color, "paper", 3), { solid: false, seg: 1 });
    for (const s of [-1, 1]) c.tip(0, 3, s * 0.88, { pitch: s * -0.95 }, (q) => q.slab(0, 0, 0, 1.76, 1.15, 0.08, 0.03, paint(color, "paper", 3), { solid: false, seg: 1 }));
    c.slab(0, 3.55, 0, 1.76, 0.65, 0.14, 0.05, white, { solid: false, seg: 1 });
  });
}

function pantry(k) {
  const g = CIRCUIT.pantry;
  const { top, wide } = SHOP;
  const [cell, t, d] = [8.6, 0.8, 8.6];
  const back = paint("#dcdbe8", "plastic", 4);
  for (let i = 0; i <= 3; i++) k.slab(-wide / 2 + t / 2 + i * (cell + t), 0, -d / 2, t, top, d, 0.18, white);
  for (let j = 0; j <= 2; j++) k.slab(0, j * (cell + t), -d / 2, wide, t, d, 0.18, white);
  k.box(0, 0, -d + 0.2, wide - 1, top, 0.2, back, { solid: false, faces: "s" });

  // Upstairs: two wicker baskets and the games
  for (const x of [-9.4, 9.4]) basket(k, x, 10.2, -d / 2 + 0.2, cell - 1, 6.6, d - 1.4);
  ["#e5534b", "#e5534b", "#ffc72e", "#e5534b", "#3aa0c9"].forEach((c, i) => k.slab(-1 + (i % 2) * 0.3, 10.25 + i * 1.05, -4 + (i % 3) * 0.2, 5.8, 0.95, 4.2, 0.1, paint(c, "plastic", 3), { solid: false, seg: 1 }));

  // Downstairs, open for business
  const shelf = paint("#e9c08a", "wood", 5);
  for (const x of [-9.4, 9.4]) k.slab(x, 4.7, -d / 2 - 0.4, cell, 0.4, d - 2.4, 0.1, shelf, { solid: false, seg: 1 });
  const cans = ["#e5534b", "#3f9d6b", "#ffc72e", "#3aa0c9", "#ff8a3c"];
  for (let i = 0; i < 4; i++) {
    can(k, -12.2 + i * 1.95, 0.8, -3.1, cans[i]);
    if (i < 3) can(k, -11.2 + i * 1.95, 3.2 - 0.02, -3.2, cans[(i + 2) % 5], 0.9, 1.4);
    can(k, -12.2 + i * 1.95, 5.1, -3.4, cans[(i + 3) % 5]);
    k.lathe(6.6 + i * 1.95, 5.1, -3.4, [[0.8, 0], [0.9, 0.2], [0.9, 1.6], [0.7, 1.9]], 16, paint(["#d8344f", "#f2a93a", "#7a4bb0", "#5f9f3a"][i], "glass", 3));
    k.drum(6.6 + i * 1.95, 7, -3.4, 0.82, 0.82, 0.5, 16, white);
  }
  for (const [x, c, y] of [[6.8, "#3aa0c9", 0.1], [8.9, "#ff8fbd", -0.12], [11.2, "#3f9d6b", 0.05]]) carton(k, x, 0.8, -3, c, y);
  k.slab(0, 0.8, -4.6, 6.4, 5.6, 2, 0.2, paint("#ffdf9b", "paper", 3), { solid: false });

  // A striped awning over the lot
  for (let i = 0; i < 16; i++) {
    const x = -wide / 2 + 0.9 + i * 1.813;
    const cloth = paint(i % 2 ? "#fdf9f2" : "#2f9e5b", "felt", 3);
    k.tip(x, 10, 0.2, { pitch: 0.52 }, (a) => {
      a.slab(0, 0, 2.6, 1.8, 0.24, 5.2, 0.1, cloth, { solid: false, seg: 1 });
      a.tip(0, 0.12, 5.2, { pitch: 1 }, (e) => e.drum(0, -0.12, 0, 0.9, 0.9, 0.24, 14, cloth, { bottom: true }));
    });
  }
  k.solid(0, 7.4, 2.4, wide, 0.4, 4.6);
  for (const s of [-1, 1]) {
    pencil(k, [s * 13.6, 0, 4.7], [s * 13.6, 8.6, 4.7], 0.4, s < 0 ? "#ffc72e" : "#3aa0c9");
    k.post(s * 13.6, 0, 4.7, 0.5, 8);
  }

  // Crates outside
  const crate = paint("#d49a5a", "wood", 3);
  const stock = [["#e8392f", 0.62], ["#ff9a2b", 0.66], ["#8fc04a", 0.58], ["#6b4bb0", 0.6]];
  stock.forEach(([c, r], i) => {
    k.at(-11.6 + i * 4.4 + (i > 1 ? 6 : 0), 0, 6.8, [0.06, -0.05, 0.04, -0.07][i], (q) => {
      for (const s of [-1, 1]) {
        q.slab(s * 1.85, 0.2, 0, 0.25, 1.5, 3, 0.08, crate, { solid: false, seg: 1 });
        for (const y of [0.3, 1.1]) q.slab(0, y, s * 1.42, 3.9, 0.55, 0.22, 0.08, crate, { solid: false, seg: 1 });
      }
      q.slab(0, 0.15, 0, 3.7, 0.3, 2.8, 0.08, crate, { solid: false, seg: 1 });
      for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) {
        const [x, z] = [-1.1 + a * 1.1 + (b ? 0.15 : 0), -0.62 + b * 1.24];
        q.ball(x, 1.42, z, r, r * 0.94, r, paint(c, "plastic", 3), { rows: 8, cols: 12 });
        q.tube([[x, 1.42 + r * 0.8, z], [x + 0.08, 1.42 + r * 1.25, z]], 0.07, 5, paint("#4c7a35", "felt"));
      }
      q.solid(0, 0, 0, 4, 1.9, 3);
    });
  });

  // The till
  k.at(-2.2, 0, 7.4, -0.1, (q) => {
    q.slab(0, 0, 0, 5.4, 2.6, 2.8, 0.25, shelf);
    q.slab(0.6, 2.6, 0, 2.8, 1.3, 2, 0.25, paint("#2f9e5b", "plastic", 3));
    q.tip(0.6, 3.8, -0.4, { pitch: -0.35 }, (e) => e.slab(0, 0, 0, 2.3, 1.5, 0.3, 0.12, black, { solid: false }));
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) q.slab(0 + a * 0.6, 3.85, 0.25 + b * 0.5, 0.42, 0.14, 0.34, 0.05, white, { solid: false, seg: 1 });
  });

  // His printer, on top of the shelf where it lives
  k.at(4.6, top, -4.2, 0, (p) => {
    p.slab(0, 0, 0, 12, 4.4, 7.4, 0.8, paint("#e9e8f1", "plastic", 4));
    p.slab(0, 1, 3.5, 8.6, 1.7, 0.7, 0.2, black, { solid: false });
    p.tip(0, 4, -2.6, { pitch: -0.4 }, (q) => q.slab(0, 0, 0, 8.4, 5, 0.3, 0.1, white, { solid: false }));
    p.slab(-4.6, 4.3, 1.8, 1.8, 0.25, 1.8, 0.1, black, { solid: false });
    bulb(p, -4.6, 4.6, 1.8, 0.28, "#6dff9c", g, 0.5);
  });
  standee(k, "pantry-pilot", -8, top, -2.6, 7.6, g, { legs: 1.1 });
}

// Abalone, on the bed ----------------------------------------------------------------------------

export const BOARD = { radius: 9.2, step: 1.72, top: 14.85 };

export function cups() {
  const list = [];
  for (let row = 0; row < 9; row++) {
    const count = 9 - Math.abs(4 - row);
    for (let i = 0; i < count; i++) list.push([(i - (count - 1) / 2) * BOARD.step, (row - 4) * BOARD.step * 0.866]);
  }
  return list;
}

function abalone(k) {
  const { radius: R, top } = BOARD;
  const g = CIRCUIT.abalone;
  const navy = paint("#27336e", "felt", 4);
  const frame = paint("#e0a75c", "wood", 8);
  const flat = Math.PI / 2;
  const hexa = (r) => Array.from({ length: 6 }, (_, i) => [Math.sin((i / 6) * TAU + flat) * r, Math.cos((i / 6) * TAU + flat) * r]);
  k.drum(0, top - 1.7, 0, R + 0.5, R + 0.9, 1.35, 6, frame, { smooth: false, turn: flat, top: navy });
  const rim = hexa(R + 0.55);
  rim.forEach((p, i) => {
    const q = rim[(i + 1) % 6];
    k.tube([[p[0], top - 0.1, p[1]], [q[0], top - 0.1, q[1]]], 0.55, 10, frame);
    k.ball(p[0], top - 0.1, p[1], 0.62, 0.62, 0.62, frame, { rows: 6, cols: 9 });
    k.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), (s) => s.solid(0, top - 2, 0, R + 0.9, 2.3, 1));
  });
  const cup = paint("#151b45", "plastic", 2);
  const lip = paint("#4a5cb0", "plastic", 2);
  for (const [x, z] of cups()) {
    k.disc(x, top - 0.325, z, 0.66, 16, cup);
    k.tube(ring(16, 0.7).map((p) => [p[0] + x, top - 0.33, p[2] + z]), 0.07, 4, lip, { closed: true });
  }
  for (const a of [-1, 0, 1]) k.at(0, 0, 0, (a * Math.PI) / 3, (s) => s.solid(0, top - 2, 0, R * 1.0, 1.68, R * 1.732));
  for (let i = 0; i < 36; i++) {
    const [p, q] = [rim[Math.floor(i / 6)], rim[(Math.floor(i / 6) + 1) % 6]];
    const t = ((i % 6) + 0.5) / 6;
    bulb(k, p[0] + (q[0] - p[0]) * t, top + 0.5, p[1] + (q[1] - p[1]) * t, 0.2, "#cfe0ff", g, (i % 6) / 6);
  }
}

// Shortline, off the edge of the desk ---------------------------------------------------------------

// The way the track runs: out behind his name, round the window and back along the headboard
export const TRACK = [
  [52, 20.7, -35.2], [45, 20.7, -35.2], [36, 20.7, -35.2], [28, 21.2, -37], [22.6, 23.2, -42], [15, 26.4, -47], [0, 31.4, -48.6], [-18, 36.8, -48.8],
  [-35, 40.8, -48], [-46.5, 41, -44], [-50.6, 36, -37], [-50.2, 27.5, -30.5], [-48.4, 20.6, -33.5], [-46.6, 17.4, -42], [-39, 16.4, -50.2], [-20, 16.6, -51.6],
  [2, 17.2, -51.6], [17, 18.4, -51.2], [25.6, 20.2, -54], [34, 21, -55.6], [46, 21, -55.6], [52.4, 21, -53], [53.6, 21, -46], [53.8, 20.8, -39],
];
export const curve = () => new CatmullRomCurve3(TRACK.map((p) => new Vector3(...p)), true, "centripetal");
export const STATION = { x: 44, z: -38.2 };

function track(k, line) {
  const rail = paint("#2f6bff", "plastic", 3);
  const tie = paint("#eef2ff", "plastic", 3);
  const n = 330;
  const [left, right, spine] = [[], [], []];
  const [p, f, g, r, u] = Array.from({ length: 5 }, () => new Vector3());
  for (let i = 0; i < n; i++) {
    const t = i / n;
    line.getPointAt(t, p);
    line.getTangentAt(t, f);
    line.getTangentAt((t + 0.012) % 1, g);
    // Lean into the turns
    r.set(-f.z, 0, f.x).normalize();
    const bank = (g.x - f.x) * r.x + (g.z - f.z) * r.z;
    u.set(0, 1, 0).addScaledVector(r, bank * 1.6);
    r.crossVectors(u, f).normalize();
    u.crossVectors(f, r).normalize();
    left.push([p.x - r.x * 0.6, p.y - r.y * 0.6, p.z - r.z * 0.6]);
    right.push([p.x + r.x * 0.6, p.y + r.y * 0.6, p.z + r.z * 0.6]);
    spine.push([p.x - u.x * 0.55, p.y - u.y * 0.55, p.z - u.z * 0.55]);
    if (i % 3 === 0) k.tube([left[i], spine[i], right[i]], 0.1, 4, tie);
  }
  for (const side of [left, right]) k.tube(side, 0.17, 6, rail, { closed: true });
  k.tube(spine, 0.24, 6, rail, { closed: true });
  return spine;
}

function shortline(k, line) {
  const g = CIRCUIT.shortline;
  const spine = track(k, line);
  // Pencils hold it up
  const colors = ["#ffc72e", "#ff8fbd", "#3f9d6b", "#ff8a3c"];
  const near = (x, z) => spine.reduce((best, p) => (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(best[0] - x, best[2] - z) ? p : best));
  [[15, -47, BED.top], [0, -48.6, BED.top], [-18, -48.8, BED.top], [-35, -48, BED.top], [-50.5, -38, 0], [-49.6, -30.4, 0], [28, -37, DESK.top], [40, -55.6, DESK.top], [53.6, -45, DESK.top]].forEach(([x, z, foot], i) => {
    const p = near(x, z);
    pencil(k, [p[0], foot, p[2]], [p[0], p[1] - 0.2, p[2]], 0.42, colors[i % 4]);
    k.post(p[0], foot, p[2], 0.45, p[1] - foot);
  });

  // The platform: a wooden pencil box with a roof of lolly sticks
  const { top } = DESK;
  const { x, z } = STATION;
  k.slab(x, top, z, 13.5, 1, 3.6, 0.3, oak);
  k.sew([[x - 6.3, top + 1.02, z + 1.45], [x + 6.3, top + 1.02, z + 1.45]], paint("#ffe071", "thread", 1), { dash: 0.7, gap: 0.45, wide: 0.2 });
  for (const s of [-1, 1]) {
    k.tube([[x + s * 5.6, top + 1.2, z - 1.2], [x + s * 5.6, top + 6, z - 1.2]], 0.22, 8, white);
    k.post(x + s * 5.6, top, z - 1.2, 0.3, 6);
  }
  for (let i = 0; i < 8; i++) k.tip(x - 5.6 + i * 1.6, top + 6 + (i % 2) * 0.05, z - 0.6, { pitch: 0.14 }, (q) => q.slab(0, 0, 0, 1.5, 0.22, 4.4, 0.1, paint(["#2f6bff", "#eef2ff"][i % 2], "wood", 5), { solid: false, seg: 1 }));
  k.solid(x, top + 6, z - 0.6, 13, 0.3, 4.2);
  // Steps up to it from the desk
  k.slab(x - 7.6, top, z, 1.8, 0.5, 3, 0.15, pale);
}

// The board that decides when it goes is somebody's phone
export const WAIT = { x: 33.6, y: 19.1, z: -40.4, w: 3.9, h: 7.4, yaw: 0.16, lean: -0.2 };

export function phone(k, w, h, color = "#2b2a33") {
  k.slab(0, 0, 0, w + 0.42, h + 0.42, 0.5, 0.24, paint(color, "plastic", 3), { solid: false, seg: 3 });
  k.slab(w * 0.5 + 0.22, h * 0.6, 0, 0.12, 1.1, 0.2, 0.05, black, { solid: false, seg: 1 });
}

// Arcade: the old TV and three handhelds as big as cabinets ---------------------------------------------

export const TV = { x: -1.5, y: 11.1, z: -3.1, w: 19, h: 11 };
export const HANDHELDS = [
  { id: "recoil", x: -8.4, color: "#ff7d6b" },
  { id: "dungeon", x: 0, color: "#4fc3a1" },
  { id: "dodge", x: 8.4, color: "#9a7bff" },
].map((h) => ({ ...h, z: 6.4, w: 4.3, h: 4.3, y: 5, lean: -0.13 }));

function handheld(k, { x, z, color, id, lean }) {
  const g = CIRCUIT.arcade;
  const shell = paint(color, "plastic", 4);
  k.tip(x, 0, z, { pitch: lean }, (h) => {
    h.slab(0, 0, -0.95, 6.2, 11, 1.9, 0.8, shell, { solid: false, seg: 3 });
    h.slab(0, 4.35, 0.02, 5.3, 5.6, 0.3, 0.14, black, { solid: false });
    // d-pad, two buttons, a grille
    h.slab(-1.5, 1.55, 0.12, 1.9, 0.62, 0.42, 0.14, black, { solid: false, seg: 1 });
    h.slab(-1.5, 0.91, 0.12, 0.62, 1.9, 0.42, 0.14, black, { solid: false, seg: 1 });
    for (const [a, b, c] of [[0.9, 1.45, "#ffe071"], [2, 2.25, "#ffffff"]]) h.tip(a, b, 0, { pitch: Math.PI / 2 }, (q) => q.lathe(0, 0, 0, [[0.52, 0], [0.52, 0.2], [0.4, 0.34], [0, 0.38]], 16, paint(c, "plastic", 2, { glow: g })));
    for (let i = 0; i < 4; i++) h.slab(0.6 + i * 0.5, 0.42, 0.02, 0.2, 0.5, 0.1, 0.04, black, { solid: false, seg: 1 });
    strip(h, id, [-2.5, 10.05, 0.02], [5, 0, 0], [0, 0.6, 0]);
  });
  // Something to lean on
  k.slab(x, 0, z - 2.2, 4, 0.5, 3.4, 0.2, black, { solid: false });
  k.solid(x, 0, z - 1.3, 6.2, 10.9, 2.8);
}

function arcade(k) {
  const g = CIRCUIT.arcade;
  const door = paint("#f4f3f8", "plastic", 4);
  // The low white cabinet
  k.slab(0, 0, -4, 28, 9.4, 8.6, 0.3, white);
  for (const x of [-9.2, 9.2]) k.slab(x, 0.8, 0.3, 8.6, 7.8, 0.35, 0.12, door, { solid: false, seg: 1 });
  for (const x of [-5.6, 5.6]) k.ball(x, 4.8, 0.62, 0.3, 0.3, 0.3, steel, { rows: 5, cols: 8 });
  k.box(0, 0.8, 0.31, 8.4, 7.8, 0.02, paint("#55536a", "plastic", 4), { solid: false, faces: "s" });
  // Two consoles in the cubby
  k.slab(-0.6, 0.8, 0.5, 6, 1.1, 1.6, 0.2, white, { solid: false });
  k.slab(0.4, 1.9, 0.5, 5.6, 1.6, 1.6, 0.2, black, { solid: false });

  // The TV
  const { x, y, z, w, h } = TV;
  k.slab(x, 9.4, z - 0.4, 9, 0.6, 4, 0.2, black);
  k.slab(x, 9.8, z - 0.7, 3, 1.4, 1, 0.2, black, { solid: false });
  k.slab(x, y - 0.8, z - 0.7, w + 1.8, h + 1.9, 1.5, 0.45, black);
  k.slab(x, y - 0.6, z - 1.9, w - 5, h - 1.5, 1.4, 0.5, black, { solid: false });
  bulb(k, x + w / 2 - 0.6, y - 0.4, z + 0.1, 0.16, "#7dffb0", g, 0.5);
  standee(k, "arcade", x, y + h + 1, z - 0.4, 6.4, g, { legs: 0.7 });

  for (const one of HANDHELDS) handheld(k, one);

  // A neck pillow, a game box and a stack of cases for steps
  k.slab(11.4, 9.4, -3, 5.2, 3.4, 3.4, 0.2, paint("#e5534b", "paper", 4));
  ["#3aa0c9", "#e5534b", "#ffc72e", "#3f9d6b", "#e5534b", "#9a7bff"].forEach((c, i) => {
    for (let j = 0; j <= i; j++) k.slab(15.2 + (5 - i) * 1.5, j * 1.5, -2.6 + (j % 2) * 0.15, 1.45, 1.45, 5.6, 0.12, paint(["#3aa0c9", "#e5534b", "#ffc72e", "#3f9d6b", "#ff8fbd", "#9a7bff"][(i + j) % 6], "plastic", 3), { seg: 1 });
  });

  // His controller, big enough to sit on
  k.at(1, 0.3, 15.4, 0.16, (c) => {
    const shell = paint("#f5f4fa", "plastic", 4);
    const shape = (px, py, pz) => {
      const s = Math.abs(px);
      const slab = Math.hypot(Math.max(0, s - 2.4), Math.max(0, Math.abs(pz + 0.3) - 1.5), (py - 1.2) * 1.25) - 1.25;
      const grip = Math.hypot(s - 3.5 - (pz - 0.4) * 0.22, Math.max(0, Math.abs(pz - 0.9) - 1.7), (py - 1.1) * 1.15) - 1.22;
      const m = Math.max(0, 1.1 - Math.abs(slab - grip)) / 1.1;
      return Math.max(Math.min(slab, grip) - m * m * 0.27, 0.02 - py);
    };
    c.sculpt([-5.4, 0, -3.6], [5.4, 2.9, 4.6], 0.27, shape, shell);
    // Everything on top sits on the shell wherever that is, and leans the way it leans
    const seat = (px, pz, draw) => {
      let [low, high] = [1, 3];
      for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2;
        if (shape(px, mid, pz) < 0) low = mid;
        else high = mid;
      }
      const slope = (dx, dz) => (shape(px + dx, low, pz + dz) - shape(px - dx, low, pz - dz)) / (shape(px, low + 0.05, pz) - shape(px, low - 0.05, pz));
      c.tip(px, low, pz, { pitch: Math.atan(slope(0, 0.05)), roll: -Math.atan(slope(0.05, 0)) }, draw);
    };
    const rubber = paint("#34323f", "plastic", 3);
    for (const [px, pz] of [[-2.7, -0.75], [1.35, 0.55]]) {
      seat(px, pz, (t) => {
        t.lathe(0, 0, 0, [[1.02, -0.3], [1.02, 0.05], [0.94, 0.11], [0.84, 0.09], [0.5, 0.02], [0, 0.02]], 32, black);
        t.lathe(0, 0, 0, [[0.36, 0], [0.32, 0.2], [0.36, 0.36]], 20, black);
        t.lathe(0, 0.34, 0, [[0.34, 0], [0.68, 0.04], [0.76, 0.12], [0.76, 0.22], [0.71, 0.3], [0.62, 0.32], [0.52, 0.28], [0.3, 0.23], [0, 0.22]], 32, rubber);
      });
    }
    seat(-1.35, 0.55, (t) => {
      t.lathe(0, 0, 0, [[0.86, -0.3], [0.86, 0.03], [0.8, 0.07], [0, 0.07]], 32, paint("#dddbe8", "plastic", 3));
      t.slab(0, 0, 0, 1.3, 0.24, 0.42, 0.1, rubber, { solid: false });
      t.slab(0, 0, 0, 0.42, 0.24, 1.3, 0.1, rubber, { solid: false });
    });
    [["#ffe071", 0, -0.62], ["#ff7d6b", 0.62, 0], ["#4fc3a1", 0, 0.62], ["#6b9bff", -0.62, 0]].forEach(([color, a, b]) =>
      seat(2.75 + a, -0.75 + b, (t) => t.lathe(0, 0, 0, [[0.3, -0.3], [0.3, 0.1], [0.27, 0.16], [0.18, 0.2], [0, 0.21]], 20, paint(color, "plastic", 2, { glow: g })))
    );
    for (const px of [-0.42, 0.42]) seat(px, -0.75, (t) => t.lathe(0, 0, 0, [[0.14, -0.2], [0.14, 0.04], [0.1, 0.07], [0, 0.07]], 14, rubber));
    c.solid(0, 0, -0.2, 8.4, 2.35, 4, 2.35, { bounce: 5 });
  });
}

// ----------------------------------------------------------------------------------------------------

export function* buildPlaces(kit, line) {
  const put = (id, draw) => kit.at(SITES[id].x, 0, SITES[id].z, SITES[id].yaw, draw);
  put("hotpot", hotpot);
  pendant(kit, SITES.hotpot.x, 28, SITES.hotpot.z);
  yield;
  put("dirk", dirk);
  put("hiips", hiips);
  yield;
  put("pantry", pantry);
  yield;
  put("abalone", abalone);
  duvetPatch(kit, "abalone", -35, 1.4, 16);
  shortline(kit, line);
  yield;
  put("arcade", arcade);
  festoon(kit, [-53.4, 51.4, -8.4], [24.6, 39.6, -53], 5.5, 16, CIRCUIT.street);
  yield;
}
