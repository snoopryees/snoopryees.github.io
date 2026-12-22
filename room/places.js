// The seven attractions, each made out of something in his room.

import { paint } from "./kit.js";
import { CIRCUIT } from "./light.js";
import { BED, DESK, ROOM, black, penguin, steel, tub, white } from "./bedroom.js";

export const SITES = {
  dirk: { x: 33, z: -39, yaw: 0 },
  hiips: { x: 40, z: -6, yaw: -0.5 },
  pantry: { x: 42, z: 28, yaw: -1.4 },
  hotpot: { x: -39, z: -1, yaw: 0.4 },
  abalone: { x: -22, z: -19, yaw: 0 },
  arcade: { x: -42, z: 30, yaw: 1.4 },
  shortline: { x: 40, z: -44, yaw: 0 },
};

export const GALAXY = [-51.4, 27.4, -50.5];

// Real point lights, wired to the same circuits as the surfaces
export const lampList = () => [
  { id: "street", x: -39, y: 27, z: -1, color: "#ffdca0", power: 7, reach: 46 },
  { id: "street", x: -51.4, y: 28, z: -47, color: "#8f6bff", power: 5, reach: 44 },
  { id: "street", x: 33.5, y: 27, z: -44, color: "#ff9a3c", power: 3, reach: 30 },
  { id: "street", x: 47.5, y: 27, z: -44, color: "#4a6cff", power: 3, reach: 30 },
  { id: "dirk", x: 33, y: 9, z: -28, color: "#c56bff", power: 3, reach: 26 },
];

const red = paint("#e14b45", "plastic", 5);

function pendant(k, x, y, z) {
  k.lathe(x, y, z, [[4.6, 0], [4.55, 0.45], [4.1, 2.4], [3.1, 4.4], [2, 5.5], [1.8, 6.6], [1.25, 7.1], [1.15, 8], [0.4, 8.3]], 30, red);
  k.lathe(x, y, z, [[1.2, 7.4], [1.75, 5.4], [2.8, 4.2], [3.8, 2.3], [4.35, 0.4], [4.6, 0]], 30, paint("#fff4e2", "plastic", 4, { glow: CIRCUIT.lamp }));
  k.ball(x, y + 2, z, 1.35, 1.5, 1.35, paint("#ffe9bd", "bulb", 1, { glow: CIRCUIT.lamp }), { rows: 9, cols: 14 });
  k.tube([[x, y + 8.2, z], [x, ROOM.high, z]], 0.2, 6, white);
}

// Broth from above: red, gold, white and dark, the four in the game
function hotpot(k) {
  const g = CIRCUIT.hotpot;
  const metal = paint("#cfd4de", "metal", 5);
  const R = 9;
  const H = 6.6;
  k.lathe(0, 0, 0, [[R - 1.6, 0], [R - 0.4, 0.6], [R, 2], [R, H - 0.5], [R + 0.75, H - 0.1], [R + 0.8, H + 0.2], [R + 0.3, H + 0.35], [R - 0.35, H], [R - 0.4, 2]], 48, metal);
  for (const s of [-1, 1]) k.tube([[s * (R - 0.1), H - 2.2, -2.2], [s * (R + 2.1), H - 1.6, -2], [s * (R + 2.1), H - 1.6, 2], [s * (R - 0.1), H - 2.2, 2.2]], 0.55, 8, black);
  k.slab(0, 2, 0, 0.7, H - 1.7, (R - 0.4) * 2, 0.2, metal, { solid: false });
  k.slab(0, 2, 0, (R - 0.4) * 2, H - 1.7, 0.7, 0.2, metal, { solid: false });
  const broth = ["#d63a1e", "#f0a02a", "#f3e6c8", "#8a5630"];
  broth.forEach((color, i) => {
    const a0 = (i * Math.PI) / 2 + 0.03;
    const pt = paint(color, "glass", 5, { glow: g });
    k.sheet(14, 8, (u, v) => {
      const a = a0 + u * (Math.PI / 2 - 0.06);
      const r = 0.5 + v * (R - 0.9);
      return [Math.sin(a) * r, H - 1.4 + Math.sin(a * 9 + r * 2) * 0.06, Math.cos(a) * r];
    }, pt, { flip: true });
  });
  k.post(0, 0, 0, R + 0.6, H - 1.2);
}

function computer(k) {
  const [w, h, d] = [11, 17, 14];
  k.slab(0, 0.6, 0, w, h, d, 0.7, black);
  for (const [x, z] of [[-4, -5], [4, -5], [-4, 5], [4, 5]]) k.drum(x, 0, z, 0.9, 0.9, 0.7, 12, black);
  k.slab(0, 1.4, d / 2, w - 1.6, h - 1.6, 0.5, 0.3, paint("#1b1a22", "mesh", 1.6), { solid: false });
}

function screens(k) {
  for (const [x, yaw] of [[33.4, 0.12], [48.2, -0.12]]) {
    k.at(x, DESK.top, -50, yaw, (m) => {
      m.slab(0, 0, 0, 12, 2.6, 5, 0.4, paint("#e8d9c4", "wood", 5));
      m.slab(0, 2.6, 0, 5, 0.5, 3.4, 0.2, black, { solid: false });
      m.slab(0, 2.8, -0.6, 1.4, 4, 0.7, 0.2, black, { solid: false });
      m.slab(0, 4.4, 0, 14.4, 8.9, 0.9, 0.35, black);
      m.patch([-6.8, 4.9, 0.47], [13.6, 0, 0], [0, 7.9, 0], paint(x < 40 ? "#f08a3c" : "#2f55d8", "bulb", 1, { glow: CIRCUIT.lamp }), { grain: 3 });
    });
  }
}

function drawers(k) {
  const frame = paint("#f4f3f8", "plastic", 4);
  const mesh = paint("#dfe1ec", "mesh", 1.4);
  k.at(-51.3, 0, -50.6, 0, (d) => {
    for (const x of [-3.4, 3.4]) for (const z of [-3.6, 3.6]) d.tube([[x, 0, z], [x, 23.4, z]], 0.36, 8, frame);
    for (let i = 0; i < 4; i++) {
      d.slab(0, 1.6 + i * 5.6, 0.2, 6, 4.2, 7, 0.8, mesh, { solid: false });
      d.slab(0, 5.4 + i * 5.6, 3.8, 6.4, 0.7, 0.5, 0.2, frame, { solid: false });
    }
    d.slab(0, 23.2, 0, 8, 0.9, 8.6, 0.35, white, { solid: false });
    d.solid(0, 0, 0, 8, 24.1, 8.6);
    // The galaxy lamp
    d.lathe(0, 24.1, 0, [[1.5, 0], [1.6, 0.4], [1.1, 1], [1, 1.4]], 18, white);
    d.ball(0, 26.6, 0, 1.9, 1.9, 1.9, white, { rows: 11, cols: 18 });
    d.ball(0.5, 27, 0.95, 1.15, 1.15, 1.15, paint("#b79cff", "bulb", 1, { glow: CIRCUIT.lamp }), { rows: 8, cols: 12 });
  });
}

export function* buildPlaces(kit) {
  const put = (id, draw) => kit.at(SITES[id].x, 0, SITES[id].z, SITES[id].yaw, draw);
  put("hotpot", hotpot);
  pendant(kit, SITES.hotpot.x, 28, SITES.hotpot.z);
  put("dirk", computer);
  screens(kit);
  drawers(kit);
  tub(kit, 32, 39.4, -56, 9.5, 5.6, 6.4);
  tub(kit, 51.5, 39.4, -56, 6.5, 4.6, 6.4, "#9db0cf");
  kit.at(41.2, 39.4, -54.6, 0.15, (k) => penguin(k, 0.8));
  kit.at(45.6, 39.4, -54.8, -0.2, (k) => penguin(k, 0.86));
  yield;
}
