// Everything in the bedroom that shows a picture of its own (the two monitors, the TV, the
// three handhelds and the HIIPS360 phone), and the receipt that never stops coming off his
// printer. All of it is drawn on canvases, so each one has a picture before anything loads.

import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter } from "./vendor/three.js";
import { Kit, dice, paint } from "./kit.js";
import { toGeometry } from "./mesh.js";
import { pictureMaterial, worldMaterial } from "./light.js";
import { MONITORS } from "./desk.js";
import { HANDHELDS, PHONE, SITES, TV, phone } from "./places.js";

const WHITE = paint("#ffffff");
const EVERY = 0.1; // seconds between redraws
const MONO = 'ui-monospace, Consolas, "Courier New", monospace';

function surface(width, height) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  return canvas.getContext("2d");
}

// Sharp is for pixel art. Everything else gets mipmaps so small print doesn't shimmer.
function texture(ctx, { sharp = false } = {}) {
  const map = new CanvasTexture(ctx.canvas);
  map.anisotropy = 8;
  map.magFilter = sharp ? NearestFilter : LinearFilter;
  map.minFilter = sharp ? LinearFilter : LinearMipmapLinearFilter;
  map.generateMipmaps = !sharp;
  return map;
}

// A flat picture w by h standing on (x, y, z), facing +z. u0 to u1 is its share of the texture.
function pane(kit, x, y, z, w, h, u0 = 0, u1 = 1) {
  kit.sheet(1, 1, (u, v) => [x + (u - 0.5) * w, y + v * h, z], WHITE, { uv: (u, v) => [u0 + (u1 - u0) * u, v] });
}

async function picture(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// Pixel lettering -----------------------------------------------------------------------

// Three by five, one octal digit to a row
const FONT = {
  0: "75557", 1: "26227", 2: "71747", 3: "71717", 4: "55711", 5: "74717", 6: "74757", 7: "71111", 8: "75757", 9: "75717",
  A: "25755", C: "34443", D: "65556", E: "74647", G: "34553", H: "55755", I: "72227", L: "44447", M: "57755", N: "65555",
  O: "25552", P: "65644", R: "65655", S: "34216", T: "72222", V: "55552", Y: "55222", $: "36736", ".": "00002",
};

function letters(ctx, text, x, y, color, size = 1) {
  ctx.fillStyle = color;
  [...text].forEach((ch, i) => {
    [...(FONT[ch] ?? "")].forEach((row, j) => {
      for (let k = 0; k < 3; k++) if (row & (4 >> k)) ctx.fillRect(x + (i * 4 + k) * size, y + j * size, size, size);
    });
  });
}
const widthOf = (text, size) => (text.length * 4 - 1) * size;

// Rows of characters, one to a pixel; `colors` says what each one stands for.
function sprite(ctx, rows, x, y, colors, size = 1) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === ".") continue;
      ctx.fillStyle = colors[row[i]] ?? colors["#"];
      ctx.fillRect(x + i * size, y + j * size, size, size);
    }
  });
}

// Left monitor: the hooded hero running across the dunes ----------------------------------

const HOOD = [".....kkkk.....", "....kppppk....", "...kppppppk...", "...kpppkkkkk..", "...kppkksssk..", "...kppkkskskk.", "....kppkssk...", "...kppppkk....", "..kpppppppk..."];
// The hem flaps and the legs swing: four frames
const RUN = [
  [".kdppppppppk..", "kddppppppppk..", ".kkkkkkkkkk...", "....kk...kk...", "...kbbk..kbbk."],
  ["..kdppppppk...", ".kddpppppppk..", "kdkkkkkkkkk...", ".....kk.kk....", ".....kbbkbbk.."],
  [".kdppppppppk..", ".kddppppppppk.", "..kkkkkkkkkk..", "......kkk.....", "......kbbbk..."],
  ["kddppppppppk..", ".kkdpppppppk..", "...kkkkkkkk...", "....kk..kk....", "...kbbk.kbbk.."],
].map((legs) => [...HOOD, ...legs]);
// In the air the cloak opens out behind
const LEAP = [...HOOD.slice(0, 6), "kkk..kppkssk..", "kppkkppppkk...", ".kpppppppppk..", "..kddpppppppk.", "...kddppkkkk..", "....kkkk..kk..", "......kk..kbbk", "......kbbk...."];
const CLOAK = { k: "#35203f", p: "#ef8fbb", d: "#b85a8e", s: "#ffd9b8", b: "#7a4a5c" };

const CACTUS = ["...kk....", "..kggk...", "..kggk.k.", "k.kggkkgk", "gkkggkkgk", "gkkggkggk", "kggggkkk.", ".kkggk...", "..kggk...", "..kggk...", "..kggk..."];
const ROCK = ["..kkkk...", ".krrrrkk.", "krrqrrrrk", "kqqqrqqqk"];
const DESERT = { k: "#35203f", g: "#4f8f66", r: "#a97880", q: "#7b5163" };

const HERO_AT = 46;
const GROUND = 100;

class Runner {
  constructor() {
    this.ctx = surface(208, 120);
    this.sky = surface(208, 120);
    this.map = texture(this.ctx, { sharp: true });
    this.paintSky(this.sky);
  }

  // Dusk in flat bands, dithered where they meet, and a pale sun
  paintSky(c) {
    const bands = ["#6a5496", "#9a5f9b", "#d97391", "#f49a7c", "#fcc489"];
    bands.forEach((color, i) => {
      c.fillStyle = color;
      c.fillRect(0, i * 18, 208, 120 - i * 18);
      if (!i) return;
      for (let row = 1; row <= 3; row++) for (let x = row === 2 ? 2 : 0; x < 208; x += row === 1 ? 2 : 4) c.fillRect(x + (row % 2), i * 18 - row * 2, 1, 1);
    });
    for (const [r, color] of [[19, "#fbc895"], [15, "#fff0c4"]]) {
      c.fillStyle = color;
      for (let y = -r; y <= r; y++) {
        const half = Math.round(Math.sqrt(r * r - y * y));
        c.fillRect(150 - half, 46 + y, half * 2, 1);
      }
    }
  }

  dunes(base, rise, roll, shift, fill, crest) {
    const c = this.ctx;
    for (let x = 0; x < 208; x++) {
      const at = x + shift;
      const y = Math.round(base - rise * Math.sin(at / roll) - rise * 0.5 * Math.sin(at / (roll * 0.43) + 2));
      c.fillStyle = fill;
      c.fillRect(x, y, 1, GROUND - y);
      c.fillStyle = crest;
      c.fillRect(x, y, 1, 1);
    }
  }

  draw(time) {
    const c = this.ctx;
    const gone = time * 52 + 214;
    c.drawImage(this.sky.canvas, 0, 0);

    c.fillStyle = "#ffdcc0";
    for (const [x, y, w] of [[30, 20, 22], [118, 12, 16], [196, 40, 26]]) {
      const left = Math.round((((x - gone * 0.06) % 240) + 240) % 240) - 30;
      c.fillRect(left, y, w, 3);
      c.fillRect(left + 5, y - 2, w - 11, 2);
    }
    this.dunes(74, 8, 31, Math.floor(gone * 0.12), "#e8875f", "#ffc08a");
    this.dunes(88, 6, 23, Math.floor(gone * 0.4) + 90, "#cf6642", "#f29a62");

    c.fillStyle = "#a8462f";
    c.fillRect(0, GROUND, 208, 20);
    c.fillStyle = "#ffbf7a";
    c.fillRect(0, GROUND, 208, 2);
    const run = Math.floor(gone);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = i % 3 ? "#8c3629" : "#d9764a";
      c.fillRect((((i * 37 - run) % 224) + 224) % 224 - 8, GROUND + 5 + ((i * 7) % 13), 2 + (i % 4), 1);
    }

    // Something to hop every so often; the jump is timed off whatever is coming
    let jump = 0;
    const first = Math.floor((gone - 90) / 122);
    for (let n = first; n < first + 4; n++) {
      const rnd = dice(n + 40);
      const x = Math.round(90 + n * 122 + rnd() * 44 - gone);
      if (x < -10 || x > 208) continue;
      const rock = rnd() < 0.5;
      sprite(c, rock ? ROCK : CACTUS, x, GROUND - (rock ? 3 : 10), DESERT);
      const gap = x - HERO_AT;
      if (gap > -18 && gap < 22) jump = Math.sin(((22 - gap) / 40) * Math.PI) * 23;
    }

    const frame = Math.floor(time * 10) % 4;
    const up = Math.round(jump);
    if (up > 1) sprite(c, LEAP, HERO_AT, GROUND - LEAP.length - up, CLOAK);
    else {
      sprite(c, RUN[frame], HERO_AT, GROUND - 14 - (frame % 2), CLOAK);
      c.fillStyle = "#ffd9a0";
      for (let i = 0; i < 3; i++) c.fillRect(HERO_AT - 3 - i * 4 - frame, GROUND - 2 - ((i + frame) % 3), 2, 1);
    }

    const score = String(Math.floor(gone / 9)).padStart(5, "0");
    letters(c, score, 209 - widthOf(score, 2) - 5, 6, "#35203f", 2);
    letters(c, score, 208 - widthOf(score, 2) - 5, 5, "#fff6dc", 2);
    return true;
  }
}

// Right monitor: this site's own source, scrolling by --------------------------------------

// The top of kit.js, shown until the file itself has arrived
const OPENING = `// The room has no model files. Everything in it is made by this kit out of boxes, turned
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
  let s = seed >>> 0;`;

// Comment, string, keyword, number, or the name of something being called
const TOKENS = /(\/\/.*)|("[^"]*"|'[^']*'|`[^`]*`)|\b(const|let|export|import|from|function|return|class|new|if|else|for|of|this|while|yield|async|await)\b|\b(\d+(?:\.\d+)?)\b|(\w+(?=\())/g;
const INKS = ["#7f94cc", "#a5e58c", "#ff8fc4", "#ffd479", "#86d8ff"];
const LINE = 19;
const GUTTER = 52;

// Cut a line into [column, text, colour] once, so scrolling only has to place them
function colored(line) {
  const parts = [];
  let done = 0;
  for (const m of line.matchAll(TOKENS)) {
    if (m.index > done) parts.push([done, line.slice(done, m.index), "#e8edff"]);
    parts.push([m.index, m[0], INKS[m.slice(1).findIndex(Boolean)]]);
    done = m.index + m[0].length;
  }
  if (done < line.length) parts.push([done, line.slice(done), "#e8edff"]);
  return parts;
}

class Editor {
  constructor() {
    this.ctx = surface(832, 480);
    this.map = texture(this.ctx);
    this.read(OPENING);
  }

  read(source) {
    this.source = source.replace(/\r/g, "").split("\n");
    this.lines = this.source.map(colored);
  }

  async load(url) {
    const reply = await fetch(url);
    if (reply.ok) this.read(await reply.text());
  }

  draw(time) {
    const c = this.ctx;
    const scroll = time * 0.45; // lines
    const top = Math.floor(scroll);
    const count = this.lines.length;

    c.fillStyle = "#16245a";
    c.fillRect(0, 0, 832, 480);
    c.font = `15px ${MONO}`;
    c.textBaseline = "middle";
    const wide = c.measureText("m").width;
    c.textAlign = "left";
    for (let i = 0; i < 25; i++) {
      const n = (top + i) % count;
      const y = 26 + (i + 0.5 - (scroll - top)) * LINE;
      c.fillStyle = "#5c70b0";
      c.fillText(String(n + 1).padStart(3), 10, y);
      for (const [col, text, ink] of this.lines[n]) {
        c.fillStyle = ink;
        c.fillText(text, GUTTER + col * wide, y);
      }
    }
    // The cursor sits at the end of a line and rides up with it
    const row = 16 - (top % 8);
    if (time % 1 < 0.6) {
      c.fillStyle = "#ffffff";
      c.fillRect(GUTTER + this.source[(top + row) % count].length * wide + 1, 26 + (row - (scroll - top)) * LINE + 1, 2, LINE - 2);
    }

    c.fillStyle = "#0d1740";
    c.fillRect(0, 0, 832, 26);
    c.fillStyle = "#16245a";
    c.fillRect(GUTTER - 8, 4, 118, 22);
    c.fillStyle = "#ef8fbb";
    c.fillRect(GUTTER - 8, 4, 118, 2);
    c.fillStyle = "#e8edff";
    c.fillText("kit.js", GUTTER + 6, 16);
    return true;
  }
}

// The TV: the real recording, square, with the sides dressed as part of the game ----------

const NIGHT = "#270d2d";

class Television {
  constructor() {
    this.ctx = surface(624, 360);
    this.map = texture(this.ctx);
    const c = this.ctx;
    c.fillStyle = NIGHT;
    c.fillRect(0, 0, 624, 360);
    ["RECOIL", "ASCENT"].forEach((word, i) => letters(c, word, 66 - widthOf(word, 5) / 2, 140 + i * 40, i ? "#ff8a3c" : "#fff0d0", 5));
    // Chevrons going up on the other side
    for (let i = 0; i < 4; i++) {
      c.fillStyle = ["#ffd479", "#ff8a3c", "#c4587a", "#6d3566"][i];
      for (let s = 0; s < 6; s++) for (const side of [-1, 1]) c.fillRect(558 + side * s * 8 - 4, 112 + i * 38 + s * 6, 8, 12);
    }
  }

  show(image) {
    this.ctx.drawImage(image, 132, 0, 360, 360);
    this.map.needsUpdate = true;
  }

  draw() {
    const video = this.video;
    if (!video || video.paused || video.readyState < 2) return false;
    this.show(video);
    return true;
  }
}

// Three handhelds, side by side on one canvas ---------------------------------------------

const SIDE = 160;
const GLYPHS = {
  "#": [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."],
  ".": [".....", ".....", ".....", ".....", "..#..", ".....", "....."],
  ">": ["#....", ".#...", "..#..", "...#.", "..#..", ".#...", "#...."],
  $: ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "@": [".###.", "#...#", "#.###", "#.#.#", "#.###", "#....", ".####"],
};
const glyph = (ctx, ch, x, y, color) => sprite(ctx, GLYPHS[ch], x, y, { "#": color }, 2);

const CAVE = ["#############", "#....#.....$#", "#....#.####.#", "#..$...#....#", "##.###.#.####", "#..#...#....#", "#..#.#####..#", "#$...#....>.#", "#############"];
const floorAt = (x, y) => CAVE[y]?.[x] !== "#";

// The shortest way from one square to another
function way(from, to) {
  const came = new Map([[from.join(), null]]);
  const queue = [from];
  for (const at of queue) {
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const next = [at[0] + dx, at[1] + dy];
      if (!floorAt(...next) || came.has(next.join())) continue;
      came.set(next.join(), at);
      queue.push(next);
    }
  }
  const path = [];
  for (let at = to; at && at.join() !== from.join(); at = came.get(at.join())) path.unshift(at);
  return path;
}

class Dungeon {
  constructor() {
    this.path = [[1, 1]];
    for (const goal of [[3, 3], [1, 7], [11, 1], [10, 7]]) this.path.push(...way(this.path.at(-1), goal));
    // The step on which each square first comes into view
    this.found = CAVE.map((row, y) => [...row].map((_, x) => this.path.findIndex(([px, py]) => Math.hypot(x - px, y - py) < 2.7)));
  }

  draw(c, time) {
    // Start a little way in, and stand on the stairs for a moment before going again
    const step = Math.min(this.path.length - 1, Math.floor(time * 3.5 + 9) % (this.path.length + 8));
    const [px, py] = this.path[step];
    const walked = new Set(this.path.slice(0, step + 1).map(String));
    c.fillStyle = "#0c1014";
    c.fillRect(0, 0, SIDE, SIDE);
    CAVE.forEach((row, y) => [...row].forEach((ch, x) => {
      const first = this.found[y][x];
      if (first < 0 || first > step || (x === px && y === py)) return;
      const near = Math.hypot(x - px, y - py) < 2.7;
      const what = ch === "$" && walked.has(`${x},${y}`) ? "." : ch;
      const color = what === "#" ? (near ? "#c9b58f" : "#4d5560") : what === "." ? (near ? "#8b94a3" : "#343b45") : what === "$" ? "#ffd23e" : "#6fd8ff";
      glyph(c, what, 2 + x * 12, 3 + y * 15, color);
    }));
    glyph(c, "@", 2 + px * 12, 3 + py * 15, "#62e08f");
    c.fillStyle = "#2b333d";
    c.fillRect(0, 141, SIDE, 1);
    letters(c, "HP 20", 4, 146, "#ff8a8a", 2);
    const gold = `$ ${[...walked].filter((k) => CAVE[k.split(",")[1]][k.split(",")[0]] === "$").length}`;
    letters(c, gold, SIDE - 4 - widthOf(gold, 2), 146, "#ffd23e", 2);
  }
}

// Lasers are warned, then fire. The dot picks the safest of the nine squares round it.
class Lasers {
  constructor() {
    this.x = 76;
    this.y = 66;
  }

  draw(c, time) {
    const beams = [];
    for (let n = Math.floor((time - 1.25) / 0.45) + 1; n <= Math.floor(time / 0.45); n++) {
      const rnd = dice(n + 900);
      const across = rnd() < 0.5;
      beams.push({ across, at: Math.round((across ? 12 + rnd() * 116 : 12 + rnd() * 136) / 2) * 2, age: time - n * 0.45 });
    }
    let best = Infinity;
    let to = [this.x, this.y];
    for (const dx of [0, -7, 7]) for (const dy of [0, -7, 7]) {
      const x = Math.max(8, Math.min(142, this.x + dx));
      const y = Math.max(8, Math.min(122, this.y + dy));
      let risk = Math.hypot(x - 76, y - 66) * 0.05;
      for (const b of beams) risk += Math.max(0, 18 - Math.abs(b.across ? y + 7 - b.at : x + 5 - b.at)) * (0.3 + b.age);
      if (risk < best) [best, to] = [risk, [x, y]];
    }
    [this.x, this.y] = to;

    c.fillStyle = "#1c0f22";
    c.fillRect(0, 0, SIDE, SIDE);
    c.fillStyle = "#44284c";
    for (let x = 8; x < SIDE; x += 16) for (let y = 8; y < 140; y += 16) c.fillRect(x, y, 2, 2);
    for (const b of beams) {
      const bar = (thick, color, dash = 0) => {
        c.fillStyle = color;
        const long = b.across ? SIDE : 140;
        for (let s = 0; s < long; s += dash ? dash * 2 : long) {
          const run = dash || long;
          if (b.across) c.fillRect(s, b.at - thick / 2, run, thick);
          else c.fillRect(b.at - thick / 2, s, thick, run);
        }
      };
      if (b.age < 0.85) bar(2, b.age < 0.5 ? "#7a3560" : "#c2508c", 4);
      else {
        bar(10, "#ff5fa8");
        bar(4, "#fff0f7");
      }
    }
    glyph(c, "@", this.x, this.y, "#ffffff");
    c.fillStyle = "#1c0f22";
    c.fillRect(0, 140, SIDE, 20);
    c.fillStyle = "#44284c";
    c.fillRect(0, 141, SIDE, 1);
    letters(c, `TIME ${(time % 600).toFixed(1)}`, 4, 146, "#ffc2de", 2);
  }
}

class Handhelds {
  constructor() {
    this.ctx = surface(SIDE * HANDHELDS.length, SIDE);
    this.map = texture(this.ctx, { sharp: true });
    this.games = { dungeon: new Dungeon(), dodge: new Lasers() };
  }

  // Recoil Ascent has a real picture: the corner of it where its hero is standing
  poster(image) {
    this.still = image;
  }

  draw(time) {
    const c = this.ctx;
    HANDHELDS.forEach(({ id }, i) => {
      c.save();
      c.translate(i * SIDE, 0);
      c.beginPath();
      c.rect(0, 0, SIDE, SIDE);
      c.clip();
      if (this.games[id]) this.games[id].draw(c, time);
      else this.cover(c, time);
      c.restore();
    });
    return true;
  }

  cover(c, time) {
    c.fillStyle = NIGHT;
    c.fillRect(0, 0, SIDE, SIDE);
    if (this.still) c.drawImage(this.still, 40, 440, 320, 320, 0, 0, SIDE, SIDE);
    if (time % 1.2 < 0.75) {
      c.fillStyle = "#ffd479";
      c.fillRect(32, 24, 96, 32);
      letters(c, "PLAY", (SIDE - widthOf("PLAY", 4)) / 2, 30, NIGHT, 4);
    }
  }
}

// The HIIPS360 phone ----------------------------------------------------------------------

// Its stand, its body and its collider, in the hiips corner
function standPhone(kit) {
  const { x, y, z, w, h, lean, yaw } = PHONE;
  const wood = paint("#c99a62", "wood", 4);
  const site = SITES.hiips;
  kit.at(site.x, 0, site.z, site.yaw, (s) => s.at(x, 0, z, yaw, (k) => {
    k.slab(0, 0, -0.7, w + 1.6, y, 3.4, 0.16, wood, { solid: false });
    k.slab(0, y - 0.05, 0.6, w + 1.6, 0.6, 0.45, 0.18, wood, { solid: false });
    k.ramp([0, y, -2.3], [0, 5.2, -1.45], 1.8, 0.3, wood, { solid: false });
    k.tip(0, y, 0, { pitch: lean }, (p) => phone(p, w, h));
    k.solid(0, 0, -0.7, w + 1.6, h + 0.4, 2.4);
  }));
}

function phoneGlass(kit) {
  const { x, y, z, w, h, lean, yaw } = PHONE;
  const site = SITES.hiips;
  kit.at(site.x, 0, site.z, site.yaw, (s) => s.at(x, 0, z, yaw, (k) => k.tip(0, y, 0, { pitch: lean }, (p) => pane(p, 0, 0.21, 0.27, w, h))));
}

// The receipt -----------------------------------------------------------------------------

// Long receipts were Pantry Pilot's hard case. The items are off one of the project's
// made-up receipts, not a real one.
const ITEMS = [
  ["CHICKPEAS", 3.97], ["PAPER TWL", 16.97], ["PAPER TWL", 16.97], ["AA BTTRY", 8.47], ["LEMONS", 2.36, "1.733 KG @ 1.36"], ["CHK WINGS", 11.04, "0.968 KG @ 11.40"], ["POTATO RSST", 1.19, "0.380 KG @ 3.14"],
  ["SWEET CORN", 4.56, "0.588 KG @ 7.76"], ["NAAN 900G", 1.97], ["RED LENTILS", 5.97], ["LAUNDRY DET", 21.97], ["KIMCHI 2L", 0.97], ["BEEF STEAK", 32.85, "1.064 KG @ 30.87"], ["CHICKPEAS 12", 4.97], ["TURKEY BRST", 11.19, "1.054 KG @ 10.62"],
  ["SRKRT 12PK", 7.47], ["MIXING BWL", 9.97], ["CANDLE", 9.97], ["CANDLE", 9.97], ["ONIONS YEL", 7, "1.338 KG @ 5.23"], ["TOY CAR", 7.97], ["SR CRM 12PK", 3.47], ["AVOCADO", 6.74, "1.724 KG @ 3.91"],
  ["BATH TISSUE", 24.97], ["ORG BANANAS", 4.36, "2.074 KG @ 2.10"], ["GRND BEEF", 19.49, "1.837 KG @ 10.61"], ["PHONE CBL", 15.97], ["PORK CHOPS", 7.64, "0.828 KG @ 9.23"],
];

// In the shop's own coordinates: out of the printer, down a slide that clears the awning,
// along the floor in a few loose ripples, and still rolled up at the end.
const STRIP = { x: 4.6, wide: 3.4, slot: -0.7, top: 21.3, floor: 0.42, slope: 1.2, out: 0.6, bend: 2.6, ease: 6, end: 37.6, roll: 0.95 };
const LANDS = STRIP.out + STRIP.bend / 2 + (STRIP.top - STRIP.floor) / STRIP.slope + STRIP.ease / 2;

const ripple = (z, at, half) => (Math.abs(z - at) < half ? Math.cos(((z - at) / half) * (Math.PI / 2)) ** 2 : 0);

function height(z) {
  const { top, floor, slope, out, bend, ease } = STRIP;
  if (z < out) return top;
  if (z < out + bend) return top - (slope * (z - out) ** 2) / (2 * bend);
  if (z < LANDS - ease) return top - slope * (z - out - bend / 2);
  if (z < LANDS) return floor + (slope * (LANDS - z) ** 2) / (2 * ease);
  return floor + 0.45 * ripple(z, 26.5, 1.7) + 0.6 * ripple(z, 32.5, 2);
}

// It wanders a little once it is on the floor
const middle = (z) => STRIP.x + Math.sin(Math.max(0, z - 19) * 0.34) * Math.min(1, Math.max(0, z - 19) / 7) * 0.9;

// The line down its middle, measured from the loose end back to the printer
function centreline() {
  const { slot, end, floor, roll } = STRIP;
  const points = [];
  const steps = Math.ceil((end - slot) / 0.2);
  for (let i = 0; i <= steps; i++) {
    const z = slot + ((end - slot) * i) / steps;
    points.push([middle(z), height(z), z]);
  }
  for (let i = 1; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 1.7;
    const r = roll - (i / 40) * 0.35;
    points.push([middle(end), floor + roll - Math.cos(a) * r, end + Math.sin(a) * r]);
  }
  points.reverse();
  let run = 0;
  const marks = points.map((p, i) => (i ? (run += Math.hypot(p[1] - points[i - 1][1], p[2] - points[i - 1][2])) : 0));
  let i = 0;
  const at = (d) => {
    d = Math.max(0, Math.min(run, d));
    if (marks[i] > d) i = 0;
    while (i < marks.length - 2 && marks[i + 1] < d) i++;
    const t = (d - marks[i]) / (marks[i + 1] - marks[i] || 1);
    const [a, b] = [points[i], points[i + 1]];
    const along = [b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...along) || 1;
    // `up` is square to the paper, on its printed side
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + along[0] * t, z: a[2] + along[1] * t, up: [-along[1] / l, along[0] / l] };
  };
  return { at, long: run };
}

function layPaper(kit, line) {
  const across = 16;
  const at = (u, v) => {
    // Every other point of the loose end is set back, which is the torn edge
    const tooth = v === 0 && Math.round(u * across) % 2 ? 0.26 : 0;
    const d = v * line.long + tooth;
    const p = line.at(d);
    // Thin paper cups a little, but lies flat where it leaves the printer
    const cup = (2 * u - 1) ** 2 * 0.14 * Math.min(1, (line.long - d) / 3);
    return [p.x + (u - 0.5) * STRIP.wide, p.y + p.up[0] * cup, p.z + p.up[1] * cup];
  };
  kit.sheet(across, 240, at, WHITE, { uv: (u, v) => [u, v] });
  // The back is blank and a shade darker
  kit.sheet(across, 240, at, paint("#dcd8d0"), { flip: true, uv: () => [0.004, 0.998] });
}

// What somebody can walk on: a run of short ramps under the paper, and the roll
function walkPaper(kit) {
  const { wide, end, floor, roll } = STRIP;
  const from = -0.45; // the front of the printer
  const pieces = Math.ceil((end - from) / 1.1);
  const long = (end - from) / pieces;
  const point = (z) => [middle(z), height(z), z];
  for (let i = 0; i < pieces; i++) {
    // Each overlaps its neighbours a little, or the bends leave slivers to slip through
    const z0 = Math.max(from, from + i * long - 0.16);
    const z1 = Math.min(end, from + (i + 1) * long + 0.16);
    const [low, high] = [point(z0), point(z1)].sort((a, b) => a[1] - b[1]);
    kit.ramp(low, high, wide, z0 < LANDS ? 0.3 : 0.12, WHITE, { ghost: true });
  }
  kit.solid(middle(end), floor, end + 0.1, wide, roll * 1.7, roll * 1.7);
}

// Read from the middle of the room: the top of the print is at the printer end.
function printReceipt(long) {
  const ctx = surface(512, 4096);
  ctx.fillStyle = "#f7f4ec";
  ctx.fillRect(0, 0, 512, 4096);
  // Work in hundredths of a room unit, with the letters a bit taller than true, since
  // they are mostly seen at a slant
  const tall = 1.35;
  ctx.scale(512 / 340, (4096 / (long * 100)) * tall);
  const foot = (long * 100) / tall;
  ctx.fillStyle = "#24242b";
  ctx.textBaseline = "middle";

  const total = ITEMS.reduce((sum, [, price]) => sum + price, 0);
  const rows = [];
  for (const [name, price, weight] of ITEMS) {
    rows.push([name, weight ? "" : price.toFixed(2)]);
    if (weight) rows.push([` ${weight}`, price.toFixed(2), 28]);
  }
  rows.push(null, ["ITEMS", String(ITEMS.length)], ["TOTAL", total.toFixed(2), 44]);

  const centred = (text, y, size) => {
    ctx.font = `700 ${size}px ${MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(text, 170, y, 310);
  };
  const rule = (y) => {
    for (let x = 18; x < 320; x += 22) ctx.fillRect(x, y, 14, 5);
  };
  centred("THANK YOU", 190, 56);
  rule(250);
  // The last 640 are inside the roll, so the total stops short of them
  const pitch = (foot - 640 - 320) / rows.length;
  rows.forEach((row, i) => {
    const y = 320 + i * pitch;
    if (!row) return rule(y);
    const [left, right, size = 39] = row;
    ctx.font = `700 ${size}px ${MONO}`;
    ctx.textAlign = "left";
    ctx.fillText(left, 18, y, right ? 184 : 304);
    ctx.textAlign = "right";
    ctx.fillText(right, 322, y);
  });
  return ctx;
}

// All together ----------------------------------------------------------------------------

export class Screens {
  constructor(uniforms, base) {
    this.base = base;
    this.groups = [];
    this.kit = new Kit(null);
    const hang = (map, bright, draw) => {
      const kit = new Kit(null);
      draw(kit);
      this.groups.push(new Mesh(toGeometry(kit), pictureMaterial(uniforms, map, bright)));
    };

    this.runner = new Runner();
    this.editor = new Editor();
    this.tv = new Television();
    this.handhelds = new Handhelds();

    [this.runner, this.editor].forEach((screen, i) => {
      const m = MONITORS[i];
      hang(screen.map, 1.1, (kit) => kit.at(m.x, 0, m.z, m.yaw, (k) => pane(k, 0, m.y, -0.29, m.w, m.h)));
    });
    const arcade = SITES.arcade;
    hang(this.tv.map, 1.15, (kit) => kit.at(arcade.x, 0, arcade.z, arcade.yaw, (k) => pane(k, TV.x, TV.y, TV.z + 0.08, TV.w, TV.h)));
    hang(this.handhelds.map, 1.2, (kit) => kit.at(arcade.x, 0, arcade.z, arcade.yaw, (k) => {
      HANDHELDS.forEach(({ x, y, z, w, h, lean }, i) => k.tip(x, 0, z, { pitch: lean }, (one) => pane(one, 0, y, 0.19, w, h, i / HANDHELDS.length, (i + 1) / HANDHELDS.length)));
    }));

    // Phone: a plain orange card until the screenshot is in
    const glass = surface(512, 1046);
    glass.fillStyle = "#ed8b00";
    glass.fillRect(0, 0, 512, 1046);
    glass.fillStyle = "#ffffff";
    glass.font = "700 76px system-ui, sans-serif";
    glass.textAlign = "center";
    glass.fillText("HIIPS360", 256, 260);
    const phoneMap = texture(glass);
    standPhone(this.kit);
    this.groups.push(new Mesh(toGeometry(this.kit), worldMaterial(uniforms)));
    hang(phoneMap, 0.9, phoneGlass);

    const line = centreline();
    const site = SITES.pantry;
    hang(texture(printReceipt(line.long)), 0, (kit) => kit.at(site.x, 0, site.z, site.yaw, (k) => layPaper(k, line)));
    this.kit.at(site.x, 0, site.z, site.yaw, walkPaper);

    // Stagger the redraws so they don't all land on one frame
    this.screens = [this.runner, this.editor, this.tv, this.handhelds];
    this.screens.forEach((screen, i) => {
      screen.draw(0);
      screen.next = (i * EVERY) / this.screens.length;
    });

    this.loaded = Promise.allSettled([
      picture(`${base}assets/projects/recoil-ascent-poster.webp`).then((image) => {
        this.tv.show(image);
        this.handhelds.poster(image);
        this.handhelds.draw(0);
        this.handhelds.map.needsUpdate = true;
      }),
      picture(`${base}room/hiips360.webp`).then((image) => {
        // The picture is a touch taller than the screen, so the foot of it is cut off
        glass.drawImage(image, 0, 0, image.width, (image.width * 1046) / 512, 0, 0, 512, 1046);
        phoneMap.needsUpdate = true;
      }),
    ]);
  }

  // A missing file only means the opening lines stay up
  async start() {
    await Promise.allSettled([this.loaded, this.editor.load(`${this.base}room/kit.js`)]);
  }

  play() {
    this.tv.video ??= Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, src: `${this.base}assets/projects/recoil-ascent.webm` });
    this.tv.video.play().catch(() => {});
  }

  pause() {
    this.tv.video?.pause();
  }

  update(time) {
    for (const screen of this.screens) {
      if (time < screen.next) continue;
      screen.next = time + EVERY - 0.004; // a hair early, so 60 frames a second gives ten
      if (screen.draw(time)) screen.map.needsUpdate = true;
    }
  }
}
