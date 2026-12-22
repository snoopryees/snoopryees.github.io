// The town's collision, checked without drawing it: node --test town/walk.test.mjswalk.test.mjs
// The real colliders are built, and the hero is sent round them on autopilot.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CatmullRomCurve3, Vector3 } from "./vendor/three.js";
import { Kit, dice } from "./kit.js";
import { Garden } from "./plants.js";
import { EDGE, NAME, PLATFORM, START, buildGround, buildName, buildTrees } from "./map.js";
import { SITES, TRACK, buildPlaces } from "./places.js";
import { Ground, Walker } from "./walk.js";

const font = JSON.parse(readFileSync(new URL("../type/letters.json", import.meta.url)));
const kit = new Kit(font);
const garden = new Garden();
buildGround(kit, garden);
buildName(kit);
for (const _ of buildPlaces(kit, garden, new CatmullRomCurve3(TRACK.map((p) => new Vector3(...p)), true, "centripetal")));
buildTrees(kit, garden);
const ground = new Ground(kit.solids, kit.posts, EDGE);

const still = { x: 0, z: 0 };
const spot = (id, x, z) => {
  const s = SITES[id];
  return [s.x + x * Math.cos(s.yaw) + z * Math.sin(s.yaw), s.z - x * Math.sin(s.yaw) + z * Math.cos(s.yaw)];
};

// Head for each point in turn; hop when stuck. Returns how long it took, or null.
function go(hero, points, { hop = false, limit = 60 } = {}) {
  let t = 0;
  for (const [x, z] of points) {
    let slow = 0;
    while (Math.hypot(x - hero.x, z - hero.z) > 0.5) {
      const d = Math.hypot(x - hero.x, z - hero.z);
      slow = hero.speed < 1.2 ? slow + 1 : 0;
      hero.step(1 / 60, { x: (x - hero.x) / d, z: (z - hero.z) / d }, hop && slow > 6 && slow % 24 < 14);
      if ((t += 1 / 60) > limit) return null;
    }
  }
  return t;
}

test("steps off the platform edge and glides down into the plaza", () => {
  const hero = new Walker(ground, START.x, START.y, START.z, START.yaw);
  for (let i = 0; i < 30; i++) hero.step(1 / 60, still, false);
  assert.equal(hero.y, PLATFORM.top);
  let t = 0;
  while ((hero.grounded || t < 0.5) && t < 3) hero.step(1 / 60, { x: 0, z: -1 }, t > 0.1), (t += 1 / 60);
  assert.ok(!hero.grounded, "left the platform");
  let sink = 0;
  while (!hero.grounded && t < 12) {
    hero.step(1 / 60, { x: 0, z: -1 }, true);
    if (hero.gliding) sink = Math.min(sink, hero.vy);
    t += 1 / 60;
  }
  assert.ok(hero.grounded && hero.z < 45, `landed at z ${hero.z.toFixed(1)}`);
  assert.ok(sink > -3.2, `fell at ${sink.toFixed(1)}`);
});

test("walks back up the platform stairs", () => {
  const hero = new Walker(ground, 32, 0, 61.4);
  assert.ok(go(hero, [[10, 61.4]], { limit: 12 }));
  assert.ok(Math.abs(hero.y - PLATFORM.top) < 0.05, `y ${hero.y}`);
});

const doors = {
  hotpot: [[-21, 12], spot("hotpot", 0, 8)],
  pantry: [[-24, 2], spot("pantry", 1.2, 16)],
  hiips: [[25, -2], spot("hiips", 0.3, 9)],
  arcade: [[24, 9], spot("arcade", 0, 10.2)],
  abalone: [[-22, 24], spot("abalone", 0, 3)],
  shortline: [[24, 25], spot("shortline", 6.5, 13)],
  dirk: [[26, -9], [13, -21], spot("dirk", 0, 7.4)],
};
for (const [id, points] of Object.entries(doors)) {
  test(`reaches ${id} on foot`, () => {
    const hero = new Walker(ground, 0, 0.12, 24);
    const t = go(hero, points, { hop: true, limit: 30 });
    assert.ok(t, `stuck at ${hero.x.toFixed(1)}, ${hero.y.toFixed(1)}, ${hero.z.toFixed(1)}`);
  });
}

test("climbs the back stairs to the top of the name", () => {
  const hero = new Walker(ground, 24, 0.5, -4.2);
  const t = go(hero, [[3, -4.2], [-1.4, -4.2], [-17, -4.2], [-20, -3.6], [-20, -1]], { hop: true, limit: 30 });
  assert.ok(t, `stuck at ${hero.x.toFixed(1)}, ${hero.y.toFixed(1)}, ${hero.z.toFixed(1)}`);
  assert.ok(Math.abs(hero.y - (NAME.base + NAME.tall * 2)) < 0.2, `y ${hero.y.toFixed(2)}`);
});

test("walks out along the ledge between the two words", () => {
  const hero = new Walker(ground, 24, 0.5, -4.2);
  const t = go(hero, [[3, -4.2], [-1.6, -4.2], [-1.6, 0], [-1.6, 1.6], [20, 1.6], [-20, 1.6]], { hop: true, limit: 30 });
  assert.ok(t, `stuck at ${hero.x.toFixed(1)}, ${hero.y.toFixed(1)}, ${hero.z.toFixed(1)}`);
  assert.ok(hero.y > NAME.base + NAME.tall - 0.3, `y ${hero.y.toFixed(2)}`);
});

test("climbs the ramps of the unfinished building", () => {
  const hero = new Walker(ground, ...[spot("hiips", 10.4, 2)].flatMap(([x, z]) => [x, 0, z]));
  const t = go(hero, [spot("hiips", 9.6, -3.6), spot("hiips", 0, -3.6), spot("hiips", -7.8, -3.6)], { hop: true, limit: 30 });
  assert.ok(t, `stuck at ${hero.x.toFixed(1)}, ${hero.y.toFixed(1)}, ${hero.z.toFixed(1)}`);
  assert.ok(hero.y > 7.9, `y ${hero.y.toFixed(2)}`);
});

test("never leaves the world, sinks or breaks, whatever is pressed", () => {
  const rnd = dice(99);
  for (let run = 0; run < 24; run++) {
    const hero = new Walker(ground, (rnd() - 0.5) * 100, 30, -40 + rnd() * 90);
    hero.grounded = false;
    let want = still;
    let jump = false;
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 20 === 0) {
        const a = rnd() * Math.PI * 2;
        want = rnd() < 0.15 ? still : { x: Math.sin(a), z: Math.cos(a) };
        jump = rnd() < 0.45;
      }
      hero.step(rnd() < 0.02 ? 0.05 : 1 / 60, want, jump);
      assert.ok([hero.x, hero.y, hero.z, hero.yaw, hero.vy].every(Number.isFinite), "not a number");
      assert.ok(hero.x >= EDGE.west && hero.x <= EDGE.east && hero.z >= EDGE.north && hero.z <= EDGE.south, "left the map");
      assert.ok(hero.y >= -1e-6 && hero.y < 45, `y ${hero.y}`);
    }
  }
});
