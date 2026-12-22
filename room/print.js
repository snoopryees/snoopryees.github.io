// Everything in the room with ink on it: one sheet that holds the seven logos and a few
// strips of small print, and the rug.

import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from "./vendor/three.js";
import { dice } from "./kit.js";

const [WIDE, TALL] = [2048, 2048];
const CELL = [1024, 512];
const LOGOS = ["dirk", "hiips360", "pantry-pilot", "hotpot", "abalone", "arcade", "shortline"];

// Where each logo ended up on the sheet, as u0, v0, u1, v1 with v measured up from the foot
export const PRINTS = {};
const at = (x, y, w, h) => [x / WIDE, 1 - (y + h) / TALL, (x + w) / WIDE, 1 - y / TALL];

// The last cell is cut into strips
const [SX, SY] = [1024, 1536];
const STRIPS = { ruler: [0, 152], tape: [160, 48], hazard: [216, 48], recoil: [272, 60], dungeon: [340, 60], dodge: [408, 60] };
export const DECALS = Object.fromEntries(Object.entries(STRIPS).map(([name, [y, h]]) => [name, at(SX + 4, SY + 4 + y, 1016, h)]));

export function sheetTexture(canvas, anisotropy) {
  const map = new CanvasTexture(canvas);
  map.anisotropy = anisotropy;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  return map;
}

export async function printLogos(base) {
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDE, height: TALL });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDE, TALL);
  await Promise.all(LOGOS.map(async (name, i) => {
    const image = new Image();
    image.src = `${base}logos/${name}.svg`;
    await image.decode();
    const [cx, cy] = [(i % 2) * CELL[0], Math.floor(i / 2) * CELL[1]];
    const s = Math.min((CELL[0] - 16) / image.width, (CELL[1] - 16) / image.height);
    const [w, h] = [image.width * s, image.height * s];
    const [x, y] = [cx + (CELL[0] - w) / 2, cy + (CELL[1] - h) / 2];
    ctx.drawImage(image, x, y, w, h);
    PRINTS[name] = at(x, y, w, h);
  }));
  const strip = (name, draw, ...more) => draw(ctx, SX + 4, SY + 4 + STRIPS[name][0], 1016, STRIPS[name][1], ...more);
  strip("ruler", printRuler);
  strip("tape", printTape);
  strip("hazard", printHazard);
  strip("recoil", printLabel, "Recoil Ascent", "#ffe071", "#4a1d3f");
  strip("dungeon", printLabel, "Dungeon Crawler", "#8df0b4", "#17352c");
  strip("dodge", printLabel, "Dodge the lasers", "#ffd9ec", "#7a2154");
  return canvas;
}

function printRuler(ctx, x, y, w, h) {
  ctx.fillStyle = "#ecc88f";
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = "#4b2c33";
  ctx.font = `${h * 0.36}px Minoru, sans-serif`;
  ctx.textAlign = "center";
  const cm = w / 18;
  for (let i = 0; i < 180; i++) {
    const long = i % 10 === 0 ? 0.42 : i % 5 === 0 ? 0.3 : 0.18;
    ctx.fillRect(x + (i / 10) * cm + cm * 0.5, y, i % 10 === 0 ? 3 : 1.6, h * long);
  }
  for (let i = 1; i < 18; i++) ctx.fillText(String(i), x + i * cm + cm * 0.5, y + h * 0.86, cm * 0.86);
}

function printTape(ctx, x, y, w, h) {
  ctx.fillStyle = "#ff8cc0";
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = "#fff3f9";
  for (let i = 0; i < w; i += h) {
    ctx.beginPath();
    ctx.arc(x + i + h / 2, y + h / 2, h * 0.2, 0, 7);
    ctx.fill();
  }
}

function printHazard(ctx, x, y, w, h) {
  ctx.fillStyle = "#ffcf3a";
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 4, y - 4, w + 8, h + 8);
  ctx.clip();
  ctx.fillStyle = "#2b2530";
  for (let i = -2; i * h < w + h * 2; i += 1.6) {
    ctx.beginPath();
    ctx.moveTo(x + i * h, y + h + 4);
    ctx.lineTo(x + (i + 0.8) * h, y + h + 4);
    ctx.lineTo(x + (i + 1.8) * h, y - 4);
    ctx.lineTo(x + (i + 1) * h, y - 4);
    ctx.fill();
  }
  ctx.restore();
}

function printLabel(ctx, x, y, w, h, text, back, ink) {
  ctx.fillStyle = back;
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `${h * 0.86}px Minoru, sans-serif`;
  ctx.save();
  ctx.translate(x + w / 2, y + h * 0.82);
  ctx.scale(Math.min(1.7, (w * 0.94) / ctx.measureText(text).width), 1);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// The rug ------------------------------------------------------------------------------------

// Big worn flowers. The wear itself is cut back out with hundreds of short dashes, which is
// how a real distressed rug loses its pile: along the rows.
export function printRug(size = 1024) {
  const [w, h] = [size, Math.round(size * 0.75)];
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d");
  const rnd = dice(41);
  const ground = "#eadfcb";
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);

  const petal = (x, y, r, a, long, wide) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(r * wide, -r * long * 0.35, r * wide * 0.9, -r * long, 0, -r * long);
    ctx.bezierCurveTo(-r * wide * 0.9, -r * long, -r * wide, -r * long * 0.35, 0, 0);
    ctx.fill();
    ctx.restore();
  };
  const flower = (x, y, r, petals, inks, turn) => {
    ctx.fillStyle = inks[0];
    for (let i = 0; i < petals; i++) petal(x, y, r, turn + (i / petals) * Math.PI * 2, 1, 0.52);
    ctx.fillStyle = inks[1];
    for (let i = 0; i < petals; i++) petal(x, y, r * 0.66, turn + ((i + 0.5) / petals) * Math.PI * 2, 1, 0.42);
    ctx.fillStyle = inks[2];
    ctx.beginPath();
    ctx.arc(x, y, r * 0.24, 0, 7);
    ctx.fill();
  };
  const leaf = (x, y, r, a, ink) => {
    ctx.fillStyle = ink;
    petal(x, y, r, a, 1, 0.3);
  };
  const [plum, gold, rose, teal, dusk] = ["#7d5a86", "#e0a83f", "#df8fae", "#7fa9a4", "#a79bc4"];
  const beds = [[0.16, 0.24, 0.13], [0.5, 0.17, 0.1], [0.83, 0.26, 0.14], [0.33, 0.56, 0.12], [0.68, 0.6, 0.12], [0.12, 0.8, 0.12], [0.5, 0.86, 0.11], [0.88, 0.84, 0.12]];
  beds.forEach(([x, y, r], i) => {
    for (let k = 0; k < 7; k++) leaf(x * w, y * h, r * w * 1.5, (k / 7) * 6.2832 + i, k % 2 ? teal : dusk);
    flower(x * w, y * h, r * w, 7 + (i % 3), [[plum, rose, gold], [gold, "#f0cf86", plum], [rose, "#f2c3d2", gold]][i % 3], i * 0.7);
  });
  for (let i = 0; i < 34; i++) {
    const [x, y] = [rnd() * w, rnd() * h];
    flower(x, y, w * (0.018 + rnd() * 0.016), 5, [[gold, "#f0cf86", plum], [rose, "#f2c3d2", gold], [dusk, "#c9c0dc", gold]][i % 3], rnd() * 6);
  }
  // A border of two bands
  ctx.lineWidth = w * 0.012;
  ctx.strokeStyle = plum;
  ctx.strokeRect(w * 0.028, w * 0.028, w * 0.944, h - w * 0.056);
  ctx.lineWidth = w * 0.005;
  ctx.strokeStyle = gold;
  ctx.strokeRect(w * 0.046, w * 0.046, w * 0.908, h - w * 0.092);

  // Wear
  ctx.fillStyle = ground;
  for (let i = 0; i < 9000; i++) {
    const [x, y] = [rnd() * w, rnd() * h];
    const worn = 0.5 + 0.5 * Math.sin(x * 0.011 + Math.sin(y * 0.013) * 2) * Math.sin(y * 0.017 + 1);
    if (rnd() > worn * worn + 0.12) continue;
    ctx.globalAlpha = 0.25 + rnd() * 0.5;
    ctx.fillRect(x, y, 6 + rnd() * 34, 1 + rnd() * 2.2);
  }
  ctx.globalAlpha = 1;
  return canvas;
}
