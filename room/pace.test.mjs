// How sharp the room ends up on machines of every speed: node --test room/pace.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import { Pace } from "./pace.js";

// Play for so many seconds, on a machine that takes `cost(sharp, t)` seconds for a frame
function play(cost, seconds, pace = new Pace(1)) {
  const steps = [];
  for (let t = 0; t < seconds; ) {
    const gap = cost(pace.sharp, t);
    t += gap;
    if (pace.frame(gap)) steps.push({ t, sharp: pace.sharp });
  }
  return { pace, steps, first: steps[0]?.t ?? Infinity };
}
const always = (fps) => () => 1 / fps;
// A machine that has to work for every dot: so many frames a second at 1, plus a fixed part
const works = (fps, fixed = 0.15) => (sharp) => (fixed + (1 - fixed) * sharp * sharp) / fps;
const screen = (hertz, cost) => (sharp, t) => Math.max(1 / hertz, cost(sharp, t));

test("a good card never loses any sharpness, whatever its screen", () => {
  for (const hertz of [50, 60, 75, 144, 165, 240, 360]) {
    assert.deepEqual(play(always(hertz), 120).steps, [], `${hertz} Hz`);
    assert.equal(play(always(hertz), 60, new Pace(2)).pace.sharp, 2);
  }
});

test("a slow machine gives up sharpness within two seconds, and stops at the least", () => {
  for (const fps of [2, 4, 7, 10, 15]) {
    const { pace, first, steps } = play(always(fps), 20);
    assert.ok(first < 2, `${fps} fps took ${first.toFixed(1)} s`);
    assert.equal(pace.sharp, 0.45, `${fps} fps`);
    assert.ok(steps.at(-1).t < 4, `${fps} fps was still changing after ${steps.at(-1).t.toFixed(1)} s`);
    assert.ok(pace.late > 4, "nobody was told");
  }
  assert.ok(play(always(4), 20, new Pace(2)).steps.at(-1).t < 5, "a sharp screen took too long");
});

test("gives up no more than it takes to be smooth", () => {
  for (const fps of [24, 30, 40]) {
    const { pace, steps } = play(screen(60, works(fps)), 90);
    assert.ok(works(fps)(pace.sharp) <= 1 / 48, `${fps} fps is still slow at ${pace.sharp.toFixed(2)}`);
    assert.ok(pace.sharp >= 0.6 && pace.sharp < 1);
    assert.equal(pace.late, 0);
    assert.ok(steps.length < 8, `${fps} fps changed ${steps.length} times`);
  }
});

test("stays sharp where the screen or a battery saver holds it back", () => {
  for (const hold of [24, 30, 40, 47]) {
    const { pace, steps } = play(always(hold), 120);
    assert.equal(pace.sharp, 1, `${hold} a second`);
    assert.ok(steps.length <= 3 && steps.at(-1).t < 8, `${hold} a second changed ${steps.length} times`);
  }
  assert.equal(play(always(30), 60, new Pace(2)).pace.sharp, 2);
});

test("takes no notice of a hitch, or of a tab that was put away", () => {
  for (const [name, gap] of [["a hitch", 0.5], ["a hidden tab", 900]]) {
    let done = false;
    const { steps } = play((sharp, t) => (t > 5 && !done ? ((done = true), gap) : 1 / 60), 1000);
    assert.deepEqual(steps, [], name);
  }
  // Again and again, but never twice running
  let n = 0;
  assert.deepEqual(play(() => (++n % 90 ? 1 / 60 : 0.3), 60).steps, []);
  // Coming back to the tab starts the count again before anybody is told it's slow
  const { pace } = play(always(10), 20);
  pace.frame(30);
  assert.equal(pace.late, 0);
});

test("gets its sharpness back after a slow start", () => {
  const { pace, steps } = play((sharp, t) => (t < 2 ? 0.12 : 1 / 60), 60, new Pace(1.5));
  assert.ok(steps.some((s) => s.sharp < 0.8), "never stepped down");
  assert.equal(pace.sharp, 1.5);
  assert.ok(steps.at(-1).t < 40, `took ${steps.at(-1).t.toFixed(0)} s`);
});

test("can't go to and fro", () => {
  // Fast enough at one notch and not at the next, in a room that is heavier on one side
  for (let fps = 18; fps < 60; fps += 1) {
    for (const swing of [0, 0.25, 0.6]) {
      const heavy = (sharp, t) => screen(60, works(fps))(sharp, t) * (1 + swing * (Math.sin(t / 3) > 0));
      const { steps } = play(heavy, 1800);
      assert.ok(steps.length < 40, `${fps} fps, ${swing}: ${steps.length} changes in half an hour`);
    }
  }
});
