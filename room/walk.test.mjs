// The room's collision, checked without drawing it: node --test room/walk.test.mjs
// The real colliders are built, and the hero is sent round them on autopilot.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Kit, dice } from "./kit.js";
import { BED, DESK, EDGE, RUG, RULER, START, buildBed, buildRug, buildShell, buildStart, buildTrim, buildWalls, buildWindow, duvetAt } from "./bedroom.js";
import { buildBehind, buildDesk, buildNook, buildWays } from "./desk.js";
import { POT, SITES, STATION, buildPlaces, curve } from "./places.js";
import { PRINTS } from "./print.js";
import { Boom, Ground, Walker } from "./walk.js";
import { Hero } from "./hero.js";
import { makeUniforms } from "./light.js";

const json = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const kit = new Kit(json("../type/name.json"));
kit.standees = json("../logos/standees.json");
// The sheet of logos is printed on a canvas; only where each one sits matters here
for (const name in kit.standees) PRINTS[name] = [0, 0, 1, 1];
for (const build of [buildShell, buildTrim, buildWindow, buildRug, buildBed, buildWalls, buildStart, buildDesk, buildNook, buildWays, buildBehind]) build(kit);
for (const _ of buildPlaces(kit, curve()));
// Piper, as build.js stands her on the bed
kit.at(8.6, BED.top, -29.5, 0.12, (k) => {
  k.solid(0.5, 0, -0.5, 7, 5.5, 6);
  k.post(-5.7, 0, 1.6, 2.4, 5.5);
});
const ground = new Ground([kit], EDGE);

const DT = 1 / 60;
const still = { x: 0, z: 0 };
const where = (h) => `at ${h.x.toFixed(2)}, ${h.y.toFixed(2)}, ${h.z.toFixed(2)}`;
// A point given in a place's own coordinates
const spot = (id, x, z) => {
  const s = SITES[id];
  return [s.x + x * Math.cos(s.yaw) + z * Math.sin(s.yaw), s.z - x * Math.sin(s.yaw) + z * Math.cos(s.yaw)];
};

function stand(x, y, z) {
  const hero = new Walker(ground, x, y, z);
  for (let i = 0; i < 30; i++) hero.step(DT, still, false);
  return hero;
}

const toward = (hero, x, z, ease = 0) => {
  const d = Math.hypot(x - hero.x, z - hero.z) || 1e-4;
  const push = ease ? Math.min(1, d / ease) : 1;
  return { x: ((x - hero.x) / d) * push, z: ((z - hero.z) / d) * push };
};

// Head for each point in turn; hop when stuck. Returns whether it got to them all.
function go(hero, points, { hop = true, limit = 20 } = {}) {
  for (const [x, z] of points) {
    let slow = 0;
    for (let t = 0; Math.hypot(x - hero.x, z - hero.z) > 0.5; t += DT) {
      if (t > limit) return false;
      slow = hero.speed < 1.2 ? slow + 1 : 0;
      hero.step(DT, toward(hero, x, z), hop && slow > 6 && slow % 24 < 14);
    }
  }
  return true;
}

// Jump at a spot and steer onto it, letting go at the top so the cloak stays shut
function leap(hero, [x, z]) {
  hero.step(DT, still, false);
  let falling = false;
  for (let t = 0; t < 4 && (t < 0.1 || !hero.grounded); t += DT) {
    falling ||= !hero.grounded && hero.vy <= 0;
    hero.step(DT, toward(hero, x, z, 0.8), !falling);
  }
  for (let i = 0; i < 20; i++) hero.step(DT, still, false);
}

// Already on the mattress, so there's no fall to bounce from
const onBed = (x, z) => stand(x, duvetAt(x, z), z);

const climb = (hero) => assert.ok(go(hero, [[3, RUG.z1 - 19], [3, BED.z1 - 4]], { hop: false }) && hero.y > BED.top - 0.6, `not on the bed, ${where(hero)}`);
// The boards in desk.js: up to the desk from the bed, and back up to the shelf from the floor
const toDesk = [[14, -27], [15.5, -28.6], [27.6, -42.4], [32, -40.5]];
const PLANK = 51;

test("leaves the ruler, glides, and lands on the rug or the bed", () => {
  const hero = stand(START.x, START.y, START.z);
  assert.equal(hero.y, RULER.top);
  for (let t = 0; hero.grounded && t < 3; t += DT) hero.step(DT, { x: 0, z: -1 }, t > 0.1);
  assert.ok(!hero.grounded, "never left the ruler");
  let sink = 0;
  for (let t = 0; !hero.grounded && t < 12; t += DT) {
    hero.step(DT, { x: 0, z: -1 }, true);
    if (hero.gliding) sink = Math.min(sink, hero.vy);
  }
  const onRug = Math.abs(hero.y - RUG.top) < 0.05;
  const onBed = hero.z < BED.z1 + 26 && Math.abs(hero.y - duvetAt(hero.x, hero.z)) < 0.05;
  assert.ok(hero.grounded && (onRug || onBed), where(hero));
  assert.ok(sink < -1 && sink > -3.2, `fell at ${sink.toFixed(1)}`);
});

test("walks from the floor up the plank to the shelf and out onto the ruler", () => {
  const hero = stand(-3, 0.4, PLANK);
  assert.ok(go(hero, [[0.6, PLANK], [31, PLANK]], { hop: false }), where(hero));
  assert.ok(hero.y > 17, `the top of the plank, ${where(hero)}`);
  assert.ok(go(hero, [[31, 55], [RULER.x + 6, 55], [RULER.x, 55], [RULER.x, START.z]]), where(hero));
  assert.ok(Math.abs(hero.y - RULER.top) < 0.05, where(hero));
});

test("runs up the front of the duvet onto the bed", () => {
  const hero = stand(3, 0.4, 24);
  climb(hero);
});

const sides = {
  "the window side": [-54, -22, 1, 0],
  "the desk side": [33, -22, -1, 0],
  "the desk side further down": [32, -14, -1, 0],
  "the front under abalone": [-30, 12, 0, -1],
  "the front left": [-18, 12, 0, -1],
  "the front right": [19, 12, 0, -1],
};
for (const [name, [x, z, dx, dz]] of Object.entries(sides)) {
  test(`cannot walk or hop up ${name}`, () => {
    const hero = stand(x, 0.4, z);
    let high = 0;
    for (let i = 0; i < 60 * 8; i++) {
      hero.step(DT, { x: dx, z: dz }, i > 180 && i % 40 < 20);
      high = Math.max(high, hero.y);
    }
    assert.ok(high < 5, `got to ${high.toFixed(1)}, ${where(hero)}`);
  });
}

test("slides along the side of the duvet without shaking", () => {
  for (const [x, z, want] of [[30, -40, [-1, 1]], [-30, 6, [1, -1]], [-52, -30, [1, 1]]]) {
    const hero = stand(x, 0.4, z);
    const d = Math.hypot(...want);
    let [turns, was, last] = [0, 0, { x: hero.x, z: hero.z }];
    for (let i = 0; i < 60 * 4; i++) {
      hero.step(DT, { x: want[0] / d, z: want[1] / d }, false);
      // Movement straight into or out of the side should settle, not flip back and forth
      const into = z === 6 ? hero.z - last.z : hero.x - last.x;
      if (i > 90 && Math.abs(into) > 0.02) {
        if (was && Math.sign(into) !== was) turns++;
        was = Math.sign(into);
      }
      assert.ok(Math.hypot(hero.x - last.x, hero.z - last.z) < 0.3, `jumped, ${where(hero)}`);
      last = { x: hero.x, z: hero.z };
    }
    assert.ok(turns < 8, `shook ${turns} times from ${x}, ${z}`);
  }
});

test("goes from the bed up the ramp to the desk and along to the station", () => {
  const hero = stand(10, BED.top + 0.5, -22);
  assert.ok(go(hero, toDesk, { hop: false }), where(hero));
  assert.ok(Math.abs(hero.y - DESK.top) < 0.2, where(hero));
  assert.ok(go(hero, [[STATION.x - 7.6, STATION.z], [STATION.x, STATION.z]], { hop: false }), where(hero));
  assert.ok(hero.y > DESK.top + 0.9, where(hero));
});

// The front of each place, from the middle of the rug
const doors = {
  hotpot: [spot("hotpot", 0, 13)],
  pantry: [spot("pantry", 2, 12)],
  hiips: [spot("hiips", 0, 15)],
  arcade: [[-24, 23], spot("arcade", 0, 10)],
  dirk: [[26, -9], spot("dirk", -6, 16)],
  abalone: [[3, 20], [3, -14], [-10, -12], [SITES.abalone.x, BED.z1 - 0.4]],
  shortline: [[3, 20], [3, -14], ...toDesk, [STATION.x - 7.6, STATION.z], [STATION.x, STATION.z]],
};
for (const [id, points] of Object.entries(doors)) {
  test(`reaches ${id} on foot`, () => {
    const hero = stand(0, 0.4, 20);
    assert.ok(go(hero, points), where(hero));
  });
}

test("walks up the chopsticks, hops across the food and stays out of the soup", () => {
  const hero = stand(spot("hotpot", 21, 8.6)[0], 0, spot("hotpot", 21, 8.6)[1]);
  assert.ok(go(hero, [spot("hotpot", 19, 7.8), spot("hotpot", 12, 4.6), spot("hotpot", 7, 2.3)]), where(hero));
  assert.ok(hero.y > POT.rim, `over the rim, ${where(hero)}`);
  for (const [x, z] of [[3.4, 4.6], [1.7, 2.2], [-1.9, 2.9], [-4.6, 2.4], [-3.6, -2.2], [-5.6, -2.4]]) {
    leap(hero, spot("hotpot", x, z));
    assert.ok(hero.grounded && hero.y > POT.broth + 0.5, `fell in going to ${x}, ${z}: ${where(hero)}`);
  }
});

test("bounces out of the soup, and can jump back over the rim", () => {
  const [x, z] = spot("hotpot", 2.2, -1.2);
  const hero = new Walker(ground, x, POT.broth + 3, z);
  hero.grounded = false;
  let bounces = 0;
  for (let i = 0; i < 60 * 4; i++) {
    hero.step(DT, still, false);
    if (hero.jumped) bounces++;
    assert.ok(!hero.grounded, "stood in the soup");
  }
  assert.ok(bounces > 4, `${bounces} bounces`);
  const out = spot("hotpot", 14, 6);
  for (let i = 0; i < 60 * 6 && Math.hypot(hero.x - SITES.hotpot.x, hero.z - SITES.hotpot.z) < POT.r + 2; i++) hero.step(DT, toward(hero, ...out), i % 30 < 20);
  assert.ok(Math.hypot(hero.x - SITES.hotpot.x, hero.z - SITES.hotpot.z) > POT.r, `still in the pot, ${where(hero)}`);
});

// Up to the second floor of the scaffold, by the two lolly-stick ramps
function scaffold() {
  const hero = stand(spot("hiips", 16, 6.7)[0], 0, spot("hiips", 16, 6.7)[1]);
  const up = (...points) => assert.ok(go(hero, points.map((p) => spot("hiips", ...p))), where(hero));
  up([14, 6.7], [8, 6.7]);
  assert.ok(Math.abs(hero.y - 4.8) < 0.3, `first level, ${where(hero)}`);
  up([-7.8, 7.6], [-7.8, 9.9], [5.6, 9.9], [7.3, 9.6], [7.3, 7]);
  assert.ok(Math.abs(hero.y - 9.8) < 0.2, `second level, ${where(hero)}`);
  return { hero, up };
}

test("climbs the lolly sticks of the scaffold to the second level", () => {
  scaffold();
});

test("carries on to the third level", () => {
  const { hero, up } = scaffold();
  up([5.4, 5], [5, 3.8], [2, 3.1], [-4.6, 1.5], [-6, 0.4]);
  assert.ok(Math.abs(hero.y - 14.8) < 0.3, where(hero));
});

test("reaches the top of the scaffold", () => {
  const { hero, up } = scaffold();
  up([5.4, 5], [5, 3.8], [2, 3.1], [-4.6, 1.5], [-6, 0.4], [-5.2, 0.4], [4.9, 0.4]);
  assert.ok(hero.y > 19.5, where(hero));
});

test("goes up the game cases onto the arcade cabinet", () => {
  const hero = stand(spot("arcade", 22.7, 2)[0], 0, spot("arcade", 22.7, 2)[1]);
  for (const x of [22.7, 21.2, 19.7, 18.2, 16.7, 15.2]) leap(hero, spot("arcade", x, -1.2));
  leap(hero, spot("arcade", 12, -0.5));
  assert.ok(Math.abs(hero.y - 9.4) < 0.2, where(hero));
});

test("gets back to the rug after walking off the window side of the bed", () => {
  const hero = onBed(-40, -18);
  assert.ok(go(hero, [[-53, -18]]) && hero.y < 3, `still up, ${where(hero)}`);
  go(hero, [[-53, 1], spot("arcade", 22.7, -6)]);
  leap(hero, spot("arcade", 22.7, -2.6));
  go(hero, [spot("arcade", 22.7, 3), [-30, 14]]);
  assert.ok(hero.x > -31, where(hero));
});

test("walks beneath the plank, and bumps its head where it is low", () => {
  const under = (x) => 0.3 + ((x - 0.5) * 17.9) / 31.1 - 0.45;
  const across = stand(22, 0, 45);
  assert.ok(go(across, [[22, 52]], { hop: false }), where(across));
  assert.equal(across.y, 0);
  // Along it from the tall end, until there is no headroom left
  const along = stand(14, 0, PLANK);
  for (let i = 0; i < 60 * 3; i++) along.step(DT, { x: -1, z: 0 }, false);
  assert.ok(along.y === 0 && along.x > 3 && under(along.x) >= 1.5, where(along));
  const low = stand(4.5, 0, PLANK);
  let head = 0;
  for (let i = 0; i < 60; i++) {
    low.step(DT, still, true);
    head = Math.max(head, low.y + 1.5);
  }
  assert.ok(head > 1.7 && head <= under(low.x) + 0.2, `head reached ${head.toFixed(2)} under ${under(low.x).toFixed(2)}`);
});

test("is carried by a mover, keeps its speed jumping off, and is shoved by one", () => {
  const mover = { x: 0, z: 20, y0: 0.4, top: 1.4, r: 2, vx: 3, vz: 0 };
  ground.movers = [mover];
  const ride = (hero, seconds, jump = false) => {
    for (let i = 0; i < seconds * 60; i++) {
      mover.x += mover.vx * DT;
      hero.step(DT, still, jump);
    }
  };
  const hero = new Walker(ground, 0, 1.4, 20);
  ride(hero, 2);
  assert.ok(hero.grounded && hero.y === 1.4 && Math.abs(hero.x - mover.x) < 0.1, `left behind, ${where(hero)}`);
  const from = hero.x;
  ride(hero, 0.1, true);
  ride(hero, 0.4);
  assert.ok(!hero.grounded && hero.x - from > 1.3, `dropped its speed, moved ${(hero.x - from).toFixed(2)}`);

  Object.assign(mover, { x: -6, y0: 0.4, top: 2.4 });
  const bystander = stand(0, 0.4, 20);
  ride(bystander, 2);
  assert.ok(bystander.y < 0.5 && bystander.x >= mover.x + mover.r + 0.3, `run over, ${where(bystander)} with it at ${mover.x.toFixed(1)}`);
  ground.movers = [];
});

test("walks about on the bed like normal ground", () => {
  const hero = onBed(0, -20);
  for (const [x, z] of [[14, -20], [17, -32], [14, -20], [-12, -24], [0, -14], [0, -20]]) {
    for (let i = 0; i < 600 && Math.hypot(x - hero.x, z - hero.z) > 0.5; i++) {
      hero.step(DT, toward(hero, x, z), false);
      assert.ok(hero.grounded && !hero.jumped, `left the bed, ${where(hero)}`);
    }
    assert.ok(Math.hypot(x - hero.x, z - hero.z) <= 0.5, where(hero));
  }
});

// Bounce in place. `press` says whether jump is down; returns the height of each leap.
function bounces(press, seconds = 7) {
  const hero = onBed(2, -20);
  const floor = hero.y;
  const leaps = [];
  let top = 0;
  for (let i = 0; i < seconds * 60; i++) {
    hero.step(DT, still, press(hero, floor, i));
    if (!hero.grounded) top = Math.max(top, hero.y - floor);
    if ((hero.jumped || hero.grounded) && top > 0.3 && hero.vy >= 0) {
      leaps.push(top);
      top = 0;
    }
  }
  return { hero, leaps };
}

const rising = ({ leaps }) => {
  const list = leaps.map((v) => v.toFixed(1)).join(" ");
  assert.ok(leaps[0] > 1.6 && leaps[0] < 2.3, list);
  assert.ok(leaps[1] > leaps[0] + 0.8 && leaps[2] > leaps[1] + 0.8, list);
  assert.ok(Math.max(...leaps) < 6.5 && leaps.at(-1) > 5, list);
};

test("goes higher on the bed with jump held, up to a limit", () => {
  rising(bounces(() => true));
});

test("goes higher on the bed by jumping in time", () => {
  // Press just before landing, let go at the top
  let down = true;
  rising(bounces((hero, floor) => {
    const near = hero.y - floor < -hero.vy * 0.12;
    if (down && !hero.grounded && hero.vy <= 0 && hero.y - floor > 1 && !near) down = false;
    else if (!down && (hero.grounded || (hero.vy < -6 && near))) down = true;
    return down;
  }));
});

test("stops bouncing once jump is let go", () => {
  const { hero, leaps } = bounces((h, floor, i) => i < 60 * 3.2);
  assert.ok(hero.grounded && Math.abs(hero.y - duvetAt(hero.x, hero.z)) < 0.05, where(hero));
  const list = leaps.map((v) => v.toFixed(1)).join(" ");
  assert.ok(leaps.length < 9 && leaps.at(-1) < 2, list);
});

test("glides off the ruler onto the bed without being thrown", () => {
  const hero = new Walker(ground, 0, BED.top + 8, -20);
  hero.grounded = false;
  for (let i = 0; i < 60 * 8; i++) {
    hero.step(DT, still, true);
    assert.ok(!hero.jumped, "bounced");
  }
  assert.ok(hero.grounded, where(hero));
});

// Whether the middle of the hero is in something
function buried(hero) {
  const y = hero.y + 0.7;
  if (duvetAt(hero.x, hero.z) > y && hero.z >= BED.z0) return true;
  for (const s of ground.near(hero.x, hero.z)) {
    if (s.r !== undefined) {
      if (y > s.y0 && y < s.top && Math.hypot(hero.x - s.x, hero.z - s.z) < s.r - 0.05) return true;
      continue;
    }
    const lx = (hero.x - s.x) * s.cos - (hero.z - s.z) * s.sin;
    const lz = (hero.x - s.x) * s.sin + (hero.z - s.z) * s.cos;
    if (Math.abs(lx) > s.hw - 0.05 || Math.abs(lz) > s.hd - 0.05) continue;
    const top = s.a + (s.b - s.a) * ((lx + s.hw) / (2 * s.hw));
    if (y > (s.under ? top - s.under : s.y0) && y < top) return true;
  }
  return false;
}

test("never leaves the room, sinks, breaks or gets stuck inside things, whatever is pressed", () => {
  const rnd = dice(99);
  for (let run = 0; run < 30; run++) {
    const hero = new Walker(ground, (rnd() - 0.5) * 108, 20 + rnd() * 20, EDGE.north + rnd() * (EDGE.south - EDGE.north));
    hero.grounded = false;
    let want = still;
    let jump = false;
    let inside = 0;
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 20 === 0) {
        const a = rnd() * Math.PI * 2;
        want = rnd() < 0.15 ? still : { x: Math.sin(a), z: Math.cos(a) };
        jump = rnd() < 0.45;
      }
      hero.step(rnd() < 0.02 ? 0.05 : DT, want, jump);
      assert.ok([hero.x, hero.y, hero.z, hero.yaw, hero.vy].every(Number.isFinite), "not a number");
      assert.ok(hero.x >= EDGE.west && hero.x <= EDGE.east && hero.z >= EDGE.north && hero.z <= EDGE.south, `left the room, ${where(hero)}`);
      assert.ok(hero.y >= -1e-6 && hero.y < 60, where(hero));
      // The first second is the fall from wherever it was dropped
      inside = i > 120 && buried(hero) ? inside + 1 : 0;
      assert.ok(inside < 45, `stuck inside something, ${where(hero)}`);
    }
  }
});

test("keeps the camera out of the duvet", () => {
  // From the floor beside the bed, looking back through its side
  for (const [x, y, z, dx, dz] of [[30, 2, -30, -1, 0], [-20, 2, 14, 0, -1], [3, 6, 14, 0, -1]]) {
    const far = ground.sight(x, y, z, dx, 0, dz, 40);
    assert.ok(far > 0 && far < 40, `${far}`);
    assert.ok(duvetAt(x + dx * far, z + dz * far) <= y, `inside at ${far.toFixed(2)}`);
  }
});

test("keeps the camera out of round things", () => {
  const drum = { x: 0, z: 0, r: 3, y0: 0, top: 4 };
  const yard = new Ground([{ solids: [], posts: [drum] }], EDGE);
  assert.ok(Math.abs(yard.sight(10, 2, 0, -1, 0, 0, 20) - 6.75) < 0.01, "should stop at its side");
  assert.ok(Math.abs(yard.sight(0, 10, 0, 0, -1, 0, 20) - 5.75) < 0.01, "should stop at its top");
  assert.equal(yard.sight(10, 6, 0, -1, 0, 0, 20), 20, "should pass over it");
  assert.equal(yard.sight(10, 2, 8, -1, 0, 0, 20), 20, "should pass beside it");
});

test("lets the camera see under a leaning board", () => {
  assert.equal(ground.sight(22, 3, 46, 0, 0, 1, 6), 6);
  assert.ok(ground.sight(22, 20, PLANK, 0, -1, 0, 30) < 8, "looked through the plank");
});

test("keeps the camera in the room, whichever way it looks", () => {
  const { lens } = EDGE;
  for (const [x, z] of [[EDGE.east, 0], [EDGE.east, 45], [EDGE.west, -30], [-20, EDGE.south], [EDGE.west, EDGE.south], [0, 20]]) {
    for (const top of [2, 60]) {
      const hero = stand(x, ground.floor(x, z, top), z);
      const boom = new Boom(ground);
      for (const reach of [4, 16]) {
        for (const pitch of [-0.35, 0.17, 1.15]) {
          for (let yaw = 0; yaw < 6.28; yaw += 0.2) {
            boom.reach = reach;
            boom.reset(hero, yaw);
            boom.pitch = pitch;
            boom.place(1);
            const at = `${where(boom)}, looking ${yaw.toFixed(1)} and ${pitch} from ${where(hero)}`;
            assert.ok(boom.x >= lens.west - 1e-6 && boom.x <= lens.east + 1e-6 && boom.z >= lens.north - 1e-6 && boom.z <= lens.south + 1e-6 && boom.y > 0 && boom.y <= lens.high, `out ${at}`);
            // It still has somewhere to point when it is right inside the hood
            assert.ok(Math.hypot(boom.to.x - boom.x, boom.to.y - boom.y, boom.to.z - boom.z) > 0.4, `lost ${at}`);
          }
        }
      }
    }
  }
});

test("tips the camera up when there is a wall behind", () => {
  const boom = new Boom(ground);
  const hero = stand(EDGE.east - 0.5, 0, 45);
  boom.reset(hero, Math.PI / 2);
  assert.ok(boom.lift > 0.3 && boom.long > 1.5, `tipped ${boom.lift.toFixed(2)}, ${boom.long.toFixed(2)} away`);
  boom.reset(stand(0, 0, 25), Math.PI / 2);
  assert.equal(boom.lift, 0, "should stay level in the open");
});

test("stops when a key is let go with Alt still down", async () => {
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: null, exitPointerLock() {} });
  globalThis.matchMedia = () => ({ matches: false });
  const { Input } = await import("./input.js");
  const input = new Input(window, new EventTarget());
  const key = (type, code, more = {}) => window.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, key: code, repeat: false, ...more }));
  key("keydown", "KeyW");
  assert.equal(input.read().y, 1);
  key("keydown", "AltLeft", { key: "Alt", altKey: true });
  key("keyup", "KeyW", { altKey: true });
  key("keyup", "AltLeft", { key: "Alt" });
  assert.equal(input.read().y, 0);
  key("keydown", "KeyF");
  assert.equal(input.read().read, true);
  assert.equal(input.read().read, false);
  input.end();
});

// A surface that faces away from where it is lit can't be seen from outside, only through
test("nothing is built inside out", () => {
  const { position: p, normal: n, index } = kit;
  const wrong = new Set();
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]);
    const v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...face);
    const lit = [0, 1, 2].map((k) => (n[a + k] + n[b + k] + n[c + k]) / 3);
    if (size > 0.02 && (face[0] * lit[0] + face[1] * lit[1] + face[2] * lit[2]) / size < -0.6) wrong.add([0, 1, 2].map((k) => Math.round(p[a + k])).join(", "));
  }
  assert.equal(wrong.size, 0, `inside out near ${[...wrong].slice(0, 12).join(" / ")}`);
});

// Whatever he has been doing, and however fast the screen is, a moment later the cloak hangs straight
test("the cloak always comes back down", () => {
  const open = new Ground([{ solids: [], posts: [] }], { west: -900, east: 900, north: -900, south: 900 });
  const cloak = new Hero(makeUniforms());
  for (const rate of [30, 60, 144, 240]) {
    const random = dice(rate);
    for (let n = 0; n < 5; n++) {
      const hero = new Walker(open, 0, 0, 0);
      cloak.settle(hero);
      const run = (long, push, jump) => {
        for (let t = 0; t < long; t += 1 / rate) {
          hero.step(1 / rate, push, jump);
          cloak.update(hero, 1 / rate);
        }
      };
      for (let k = 0; k < 9; k++) {
        const way = random() * Math.PI * 2;
        run(0.15 + random() * 0.6, { x: Math.sin(way), z: Math.cos(way) }, random() < 0.4);
      }
      run(2.5, still, false);
      const off = Math.max(...cloak.points.map((v, i) => Math.abs(v - cloak.aim[i])));
      assert.ok(off < 0.1, `at ${rate} frames a second a corner was still ${off.toFixed(2)} out of place`);
    }
  }
});
