// His desk, the corner with the galaxy lamp, and the end of the room you start from.

import { dice, paint } from "./kit.js";
import { CIRCUIT } from "./light.js";
import { BED, DESK, ROOM, penguin, tub } from "./bedroom.js";
import { TAU, black, book, bulb, oak, pale, plush, ring, standee, steel, white } from "./props.js";

// Two monitors; life.js draws what is on them.
export const MONITORS = [
  { x: 33.8, y: 24.6, z: -47.4, yaw: 0.1 },
  { x: 47.6, y: 24.6, z: -47.4, yaw: -0.1 },
].map((m) => ({ ...m, w: 13, h: 7.5 }));

// The keyboard, whose keys go down and play when you walk on them
export const KEYS = { x: 40.4, y: DESK.top + 0.14, z: -43.2, yaw: 0.04, cols: 15, rows: 5, step: 0.62 };

export function buildDesk(kit) {
  const { x0, x1, z0, z1, top } = DESK;
  const mid = (x0 + x1) / 2;
  kit.slab(mid, top - 1.1, (z0 + z1) / 2, x1 - x0, 1.1, z1 - z0, 0.35, white);
  for (const x of [x0 + 2.6, x1 - 2.6]) {
    kit.slab(x, 0, (z0 + z1) / 2, 2.4, 0.9, z1 - z0 - 4, 0.35, white);
    kit.slab(x, 0.6, (z0 + z1) / 2 - 2, 2, top - 1.6, 3, 0.35, white);
  }

  for (const m of MONITORS) {
    kit.at(m.x, 0, m.z, m.yaw, (k) => {
      k.slab(0, m.y - 0.35, -0.62, m.w + 0.7, m.h + 0.7, 0.6, 0.24, black, { solid: false });
      k.slab(0, m.y + 1.2, -1.3, 6, 4.6, 0.9, 0.4, black, { solid: false });
      k.slab(0, top + 0.3, -1.6, 1.2, m.y - top + 2.4, 0.5, 0.2, black, { solid: false });
      k.slab(0, top, -0.8, 5.4, 0.35, 4, 0.16, black);
      k.solid(0, m.y - 0.35, -0.7, m.w + 0.7, m.h + 0.7, 1);
      k.solid(0, top, -1.6, 1.4, 6, 0.8);
    });
  }

  // Mat, keyboard tray, mouse
  kit.slab(40.6, top, -43.2, 17, 0.12, 5, 0.05, paint("#2f2e3b", "weave", 2), { solid: false });
  kit.at(KEYS.x, KEYS.y, KEYS.z, KEYS.yaw, (k) => k.slab(0, -0.04, 0, KEYS.cols * KEYS.step + 0.45, 0.3, KEYS.rows * KEYS.step + 0.45, 0.14, black));
  kit.at(47.6, top + 0.1, -43, -0.2, (k) => {
    k.tip(0, 0.35, 0, {}, (m) => m.ball(0, 0, 0, 0.95, 0.75, 1.6, black, { rows: 8, cols: 14 }));
    k.slab(0, 0.95, -0.7, 0.16, 0.2, 0.5, 0.07, paint("#9a7bff", "bulb", 1, { glow: CIRCUIT.eyes }), { solid: false, seg: 1 });
    k.post(0, 0, 0, 1.1, 1);
  });

  // White bottle, and headphones lying down
  kit.lathe(29.4, top, -52.4, [[1.6, 0], [1.75, 0.3], [1.75, 6.6], [1.5, 7.4], [1, 7.9], [1, 8.4]], 24, white, { solid: true });
  kit.drum(29.4, top + 8.3, -52.4, 1.2, 1.15, 1.2, 20, black);
  kit.at(30.4, top, -45.2, 0.7, (h) => {
    for (const s of [-1, 1]) h.tip(s * 2, 0.9, 0.7, { roll: s * 0.25 }, (e) => {
      e.drum(0, -0.8, 0, 1.45, 1.35, 0.8, 22, black);
      e.lathe(0, -0.05, 0, [[1.4, 0], [1.5, 0.4], [1.2, 0.8], [0.7, 0.75], [0.6, 0.35]], 22, paint("#3d3b4a", "felt", 2));
    });
    h.tube(Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI) * 2.3, 0.8, 0.2 - Math.sin((i / 16) * Math.PI) * 3.4]), 0.42, 8, black);
    h.solid(0, 0, -0.6, 5.4, 1.3, 5);
  });

  // A round black microphone on a bent stand
  kit.lathe(30.6, top, -50, [[1.9, 0], [1.9, 0.3], [0.5, 0.7]], 20, black, { solid: true });
  kit.tube([[30.6, top, -50], [30.6, 24, -50], [30.2, 28.4, -50.2], [29, 31.4, -49.6], [28, 31.8, -48], [27.6, 30.6, -47]], 0.24, 8, black);
  kit.tip(27.5, 28.6, -46.8, {}, (m) => {
    m.ball(0, 1.1, 0, 1.15, 1.25, 1.15, paint("#24232c", "mesh", 1), { rows: 9, cols: 16 });
    m.drum(0, -0.9, 0, 0.75, 0.85, 1.3, 16, black, { bottom: true });
    m.tube(ring(24, 1.75, 0.6), 0.14, 6, black, { closed: true });
  });

  // Shortline's sign goes over the station
  standee(kit, "shortline", 46.6, 32.5, -47.7, 5.7, CIRCUIT.shortline, { legs: 0.25, solid: false });
}

export function buildNook(kit) {
  const z = ROOM.back;

  // The long shelf over the desk, with the penguins on it
  kit.slab(40, 38.4, z + 4.2, 32, 1, 8, 0.25, oak, { grain: 2.4 });
  for (const x of [28, 52]) kit.slab(x, 35.4, z + 3, 0.7, 3, 5.6, 0.3, white, { solid: false });
  tub(kit, 30.4, 39.4, z + 4.2, 9.4, 5.4, 6.8);
  tub(kit, 51, 39.4, z + 4.2, 8.4, 6.4, 6.8, "#a7b2c9");
  for (const [x, turn] of [[38.4, 0.2], [44, -0.18]]) kit.at(x, 39.4, z + 4.6, turn, (k) => penguin(k, 0.94));

  // White drawers in the corner, and on top of them the galaxy lamp
  kit.slab(-50.4, 0, -51.8, 9, 24, 9, 0.4, white);
  for (let i = 0; i < 4; i++) kit.slab(-50.4, 1.2 + i * 5.7, -47.2, 7.8, 5, 0.4, 0.2, paint("#e2e0ee", "plastic", 4), { solid: false });
  kit.lathe(-51.4, 24, -50.5, [[1.5, 0], [1.6, 0.3], [1, 0.9], [0.9, 1.4]], 18, white);
  kit.ball(-51.4, 27.4, -50.5, 2.3, 2.3, 2.3, paint("#e9e2ff", "bulb", 1, { glow: CIRCUIT.lamp }), { rows: 12, cols: 20 });

  // The guitar, on its hook over by the scaffold
  kit.tip(ROOM.right - 1.7, 23, -25.5, { yaw: -Math.PI / 2, roll: 0.05 }, guitar);
}

function guitar(g) {
  const wood = paint("#d9803a", "wood", 6);
  const side = paint("#8a4524", "wood", 5);
  const neck = paint("#4a2c22", "wood", 5);
  const shape = [];
  // Two circles pinched together
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const y = Math.sin(a);
    const pinch = 1 - 0.27 * Math.exp(-(((y - 0.18) / 0.27) ** 2));
    const w = (y > 0.18 ? 4.35 : 5.55) * pinch + (Math.abs(y) > 0.9 ? 0.1 : 0);
    shape.push([Math.cos(a) * w * Math.min(1, 1.12 - 0.12 * Math.abs(y)), 7 + y * 7]);
  }
  const hole = Array.from({ length: 20 }, (_, i) => [Math.cos((-i / 20) * TAU) * 1.55, 8.6 + Math.sin((-i / 20) * TAU) * 1.55]);
  g.plate([shape, hole], 1.1, 2.4, wood, { side, back: null });
  g.box(0, 6.8, -0.6, 4, 4, 0.2, paint("#2a1712"), { solid: false, faces: "s" });
  g.tube(Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * TAU) * 1.8, 8.6 + Math.sin((i / 24) * TAU) * 1.8, 1.12]), 0.12, 5, paint("#f4e3c0"), { closed: true });
  g.slab(0, 3.4, 1.25, 4.2, 0.7, 0.5, 0.2, neck, { solid: false });
  g.slab(0, 10.4, 1.35, 1.5, 15.6, 0.7, 0.2, neck, { solid: false });
  g.slab(0, 25.8, 1.2, 2.3, 4.2, 0.6, 0.3, neck, { solid: false });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    g.tube([[s * 1.1, 26.7 + i * 1.15, 1.3], [s * 1.7, 26.7 + i * 1.15, 1.3]], 0.14, 6, steel);
    g.ball(s * 1.95, 26.7 + i * 1.15, 1.3, 0.38, 0.3, 0.22, paint("#f4ead2", "plastic"), { rows: 5, cols: 8 });
  }
  for (let i = 0; i < 6; i++) g.tube([[-0.55 + i * 0.22, 3.8, 1.85], [-0.45 + i * 0.18, 25.8, 1.85]], 0.035, 4, steel);
}

// Ways up ---------------------------------------------------------------------------------

export function buildWays(kit) {
  // Bed to desk
  kit.ramp([15.5, 13.5, -28.6], [27.6, 19.35, -42.4], 3, 0.36, pale, { round: 0.12 });
  // Floor back up to the shelf you started on
  kit.ramp([0.5, 0.3, 51], [31.6, 18.2, 51], 3.2, 0.45, pale, { round: 0.12 });
}

// Behind you ----------------------------------------------------------------------------------

export function buildBehind(kit) {
  const z = ROOM.front;

  // A plain white door
  const door = paint("#f4f2f7", "plastic", 6);
  const [x, w, h] = [43, 21, 54];
  for (const s of [-1, 1]) kit.slab(x + s * (w / 2 + 1), 0, z - 0.5, 2, h + 2, 1.4, 0.3, white, { solid: false });
  kit.slab(x, h, z - 0.5, w + 4, 2, 1.4, 0.3, white, { solid: false });
  kit.at(x, 0.4, z - 0.4, Math.PI, (d) => {
    d.slab(0, 0, 0, w, h - 0.4, 0.9, 0.2, door, { solid: false });
    for (const s of [-1, 1]) for (const [y, t] of [[4, 20], [28, 21]]) d.slab(s * 4.7, y, 0.4, 7.4, t, 0.35, 0.3, door, { solid: false });
    d.ball(8.6, 25.6, 1.6, 0.95, 0.95, 0.95, steel, { rows: 8, cols: 14 });
    d.drum(8.6, 25.6, 0.4, 0.3, 0.3, 0.1, 10, steel);
    d.tube([[8.6, 25.6, 0.3], [8.6, 25.6, 1.4]], 0.4, 10, steel);
  });

  // Nobody fits in the slot between the bookcase and the low shelf
  kit.solid(-34.95, 0, 57.2, 1.9, 18, 9);

  // Bookcase with everybody on it
  const c = -45.4;
  const [bw, bh, bd] = [19, 44, 9];
  const inside = paint("#dedcea", "plastic", 4);
  kit.at(c, 0, z - 0.4, Math.PI, (b) => {
    for (const s of [-1, 1]) b.slab(s * (bw / 2 - 0.4), 0, bd / 2, 0.8, bh, bd, 0.2, white, { solid: false });
    b.box(0, 0, 0.3, bw - 1, bh, 0.2, inside, { solid: false, faces: "s" });
    const levels = [0, 9.4, 18.6, 27.4, 35.6, bh - 0.8];
    for (const y of levels) b.slab(0, y, bd / 2, bw - 1, 0.8, bd, 0.2, white, { solid: false });
    b.solid(0, 0, bd / 2, bw, bh, bd);
    // Books
    const rnd = dice(23);
    const covers = ["#e5534b", "#3f6fd8", "#ffc72e", "#3f9d6b", "#9a7bff", "#ff8fbd", "#f2efe8", "#2f3042"];
    let run = -8.2;
    for (let i = 0; run < 7; i++) {
      const wide = 0.7 + rnd() * 0.9;
      b.slab(run + wide / 2, 0.8, 4.2 + rnd() * 0.5, wide, 5.6 + rnd() * 2.2, 5.4, 0.12, paint(covers[Math.floor(rnd() * 8)], "paper", 4), { solid: false, seg: 1 });
      run += wide + 0.06;
    }
    // A treasure chest and a few boxes
    b.at(-4.6, 10.2, 4.6, 0.12, (t) => {
      const wood = paint("#a5652f", "wood", 4);
      const gold = paint("#ffcf4a", "metal", 3);
      t.slab(0, 0, 0, 6.6, 2.8, 4, 0.2, wood, { solid: false });
      t.tip(-3.3, 2.8, 0, { roll: -Math.PI / 2 }, (l) => l.drum(0, 0, 0, 2, 2, 6.6, 22, wood, { bottom: true }));
      for (const s of [-2.4, 2.4]) t.tip(s - 0.35, 2.8, 0, { roll: -Math.PI / 2 }, (l) => l.drum(0, 0, 0, 2.1, 2.1, 0.7, 22, gold, { bottom: true }));
      t.slab(0, 1.8, 2, 1.3, 1.7, 0.5, 0.2, gold, { solid: false });
    });
    b.slab(4.4, 10.2, 4.4, 7, 5, 5.4, 0.4, paint("#ff9fc6", "card", 4), { solid: false });
    b.slab(-4, 19.4, 4.4, 9, 6, 5.8, 0.5, paint("#c98a4c", "wicker", 1.6), { solid: false });
    plush(b, 4.4, 19.4, 4.8, -0.2, 1.35, { fur: "#8fb7e8", belly: "#eef4ff", ears: "round" });
    [["#f2b8d2", "#fff0f6", "long"], ["#a9d8a0", "#f0fbe9", "round"], ["#ffd36b", "#fff6d8", "cat"]].forEach(([fur, belly, ears], i) => plush(b, -5.6 + i * 5.6, 28.2, 4.8, (i - 1) * -0.18, 1.12, { fur, belly, ears }));
    [["#c9b7f0", "#f6f1ff", "cat"], ["#8a8794", "#e8e6ee", "round"], ["#ffffff", "#ffe7ef", "long"]].forEach(([fur, belly, ears], i) => plush(b, -5.4 + i * 5.4, 36.4, 4.6, (1 - i) * 0.2, 1.05, { fur, belly, ears }));
  });

  // His purple mesh chair, pushed out of the way
  kit.at(44.6, 0, 50, 2.5, chair);

  // Coat tree with two coats on it
  kit.at(-51, 0, 9.4, 0, (t) => {
    const pole = paint("#2b2a33", "wood", 4);
    t.tube([[0, 1.4, 0], [0, 44, 0]], 0.62, 10, pole, { ends: true });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      t.tube([[0, 2.6, 0], [Math.sin(a) * 2.4, 1.6, Math.cos(a) * 2.4], [Math.sin(a) * 4, 0.4, Math.cos(a) * 4]], 0.5, 8, pole, { ends: true });
      t.tube([[0, 40, 0], [Math.sin(a) * 1.8, 40.6, Math.cos(a) * 1.8], [Math.sin(a) * 2.8, 42.8, Math.cos(a) * 2.8]], 0.32, 7, pole, { ends: true });
    }
    t.post(0, 0, 0, 0.8, 44);
    for (const [turn, color, long] of [[1.2, "#c9c7d2", 21], [2.75, "#35334a", 27]]) t.at(Math.sin(turn) * 1.3, 0, Math.cos(turn) * 1.3, turn, (c) => coat(c, color, long));
  });
}

function coat(k, color, long) {
  const cloth = paint(color, "felt", 4);
  k.sheet(40, 16, (u, v) => {
    const a = (u - 0.5) * 4.6;
    const t = 1 - v;
    const r = 0.5 + 2.3 * Math.min(1, t * 5) ** 0.6 + t * 1.1 + Math.sin(a * 5 + t * 2) * 0.34 * t;
    return [Math.sin(a) * r * 1.15, 41.4 - t * long - Math.abs(Math.sin(a * 0.5)) * 0.8, Math.cos(a) * r * 0.62 + 1];
  }, cloth, { both: true });
  for (const s of [-1, 1]) k.tube([[s * 2, 38.8, 1.2], [s * 3.2, 34, 1.5], [s * 3.3, 41.4 - long * 0.72, 1.7]], (t) => 1.15 - t * 0.2, 10, cloth, { ends: true });
}

function chair(k) {
  const dark = paint("#2d2b38", "plastic", 4);
  const net = paint("#8d63d8", "mesh", 1.6);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    k.tube([[0, 3, 0], [Math.sin(a) * 7.6, 1.9, Math.cos(a) * 7.6]], (t) => 0.75 - t * 0.25, 8, dark, { ends: true });
    k.ball(Math.sin(a) * 7.8, 0.95, Math.cos(a) * 7.8, 0.9, 0.95, 0.9, black, { rows: 7, cols: 10 });
    k.post(Math.sin(a) * 7.8, 0, Math.cos(a) * 7.8, 0.9, 1.9);
  }
  k.drum(0, 2.4, 0, 0.9, 0.7, 9, 14, dark);
  k.post(0, 0, 0, 1.2, 11);
  k.slab(0, 11.2, 0, 13.6, 1.9, 13, 0.9, paint("#7a52c4", "felt", 4));
  const back = (u, v) => {
    const s = (u - 0.5) * 2;
    return [s * (6.2 - 0.9 * v * v), 14.6 + v * 15.5, -6 - Math.sin(v * 2.4) * 1.1 + s * s * 1.5];
  };
  k.sheet(16, 18, back, net, { both: true });
  const rim = [];
  for (let i = 0; i <= 12; i++) rim.push(back(0, i / 12));
  for (let i = 1; i <= 8; i++) rim.push(back(i / 8, 1));
  for (let i = 11; i >= 0; i--) rim.push(back(1, i / 12));
  for (let i = 7; i > 0; i--) rim.push(back(i / 8, 0));
  k.tube(rim, 0.45, 8, dark, { closed: true });
  k.tube([[0, 11, -5.4], [0, 14, -8.2], [0, 32, -8]], 0.8, 8, dark, { ends: true });
  k.slab(0, 31.6, -7, 8, 3.4, 1.4, 0.7, net, { solid: false });
  for (const s of [-1, 1]) {
    k.tube([[s * 6.6, 11.6, -1], [s * 8, 14, -1], [s * 8, 18.4, -1]], 0.5, 8, dark);
    k.slab(s * 8, 18.4, 0.6, 2.2, 0.9, 6.6, 0.4, dark, { solid: false });
  }
}
