// Moving about. The hero is an upright pill; the room is turned boxes (some with sloping
// tops, some of them leaning boards), round posts, and lumpy ground like the duvet.
// Everything is plain arithmetic on those lists, so this file knows nothing about drawing
// and can be tested without a screen.

const RUN = 7;
const JUMP = 9.8;
const RISE = 25; // gravity on the way up while the button is held
const FALL = 36;
const SINK = 1.9; // fall speed with the cloak open
const STEP = 0.52; // tallest thing walked up without jumping
const RADIUS = 0.32;
const TALL = 1.5;
const CELL = 5;
const LATE = 0.12; // jump still counts this long after leaving a ledge
const EARLY = 0.14; // or pressed this long before landing
const SOFT = 0.26; // cloth gives, so its lip can be a bit taller than a step
const STEEP = 1; // cloth rising faster than this is a side, not a slope
const HARD = 6; // the bed only throws you back if you land faster than this
const LIMP = 4; // cloth lying lower than this has no mattress under it, so it doesn't spring
const TRAMPOLINE = 17; // the most it throws, about three jumps high
const TIMING = 0.25; // a press this close to hitting the bed is a bounce, not the cloak
const POLE = 1.5; // round things thinner than this don't block the camera
const STILL = { x: 0, z: 0 };

export class Ground {
  // Each kit hands over its solids and posts, and maybe some fields.
  constructor(kits, edge) {
    this.edge = edge;
    this.cells = new Map();
    this.wide = [];
    this.fields = [];
    this.movers = []; // round platforms somebody else moves: x, z, y0, top, r, vx, vz
    this.on = null; // whatever the last floor() found on top
    const add = (item, x, z, reach) => {
      if (reach > 22) return this.wide.push(item);
      for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) {
        for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
          const key = i * 4096 + j;
          if (!this.cells.has(key)) this.cells.set(key, []);
          this.cells.get(key).push(item);
        }
      }
    };
    for (const kit of kits) {
      for (const s of kit.solids) add(s, s.x, s.z, Math.hypot(s.hw, s.hd) + 0.6);
      for (const p of kit.posts) add(p, p.x, p.z, p.r + 0.6);
      this.fields.push(...(kit.fields ?? []));
    }
  }

  *near(x, z) {
    yield* this.wide;
    yield* this.movers;
    const list = this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (list) yield* list;
  }

  // Height of the highest thing under a point that is no higher than `limit`.
  floor(x, z, limit, reach = 0.16) {
    let best = 0;
    this.on = null;
    for (const f of this.fields) {
      const h = height(f, x, z);
      if (h <= limit + SOFT && h > best) [best, this.on] = [h, h > LIMP ? f : null];
    }
    for (const s of this.near(x, z)) {
      if (s.r !== undefined) {
        if (s.top <= limit && s.top > best && Math.hypot(x - s.x, z - s.z) < s.r + reach) [best, this.on] = [s.top, s];
        continue;
      }
      const lx = (x - s.x) * s.cos - (z - s.z) * s.sin;
      const lz = (x - s.x) * s.sin + (z - s.z) * s.cos;
      if (Math.abs(lx) > s.hw + reach || Math.abs(lz) > s.hd + reach) continue;
      const top = topAt(s, lx);
      if (top <= limit && top > best) [best, this.on] = [top, s];
    }
    return best;
  }

  // Lowest underside above `from` at a point.
  ceiling(x, z, from) {
    let best = Infinity;
    for (const s of this.near(x, z)) {
      if (s.r !== undefined) continue;
      const lx = (x - s.x) * s.cos - (z - s.z) * s.sin;
      const lz = (x - s.x) * s.sin + (z - s.z) * s.cos;
      if (Math.abs(lx) >= s.hw + 0.1 || Math.abs(lz) >= s.hd + 0.1) continue;
      const under = s.under ? topAt(s, lx) - s.under : s.y0;
      if (under >= from && under < best) best = under;
    }
    return best;
  }

  // Slide a circle out of everything it cannot step onto or duck under. `foot` is where
  // the feet are and `lift` how far up they can step.
  push(p, foot, lift, radius = RADIUS, tall = TALL) {
    for (const f of this.fields) slide(f, p, foot, lift * 1.5, radius);
    for (const s of this.near(p.x, p.z)) {
      if (s.r !== undefined) {
        if (s.top <= foot + lift || s.y0 >= foot + tall) continue;
        const dx = p.x - s.x;
        const dz = p.z - s.z;
        const d = Math.hypot(dx, dz) || 1e-4;
        const keep = s.r + radius;
        if (d < keep) {
          p.x = s.x + (dx / d) * keep;
          p.z = s.z + (dz / d) * keep;
        }
        continue;
      }
      if (s.top <= foot + lift || (!s.under && s.y0 >= foot + tall)) continue;
      // Which stretch of it is in the way: all of a box, but only the part of a slope that
      // is too high to step onto, and of a leaning board only the part too low to walk under
      let from = -s.hw;
      let to = s.hw;
      if (s.a !== s.b) {
        const rise = (s.b - s.a) / (2 * s.hw);
        const where = (y) => (y - s.a) / rise - s.hw;
        const step = where(foot + lift);
        const head = s.under ? where(foot + tall + s.under) : rise > 0 ? s.hw : -s.hw;
        from = Math.max(from, rise > 0 ? step : head);
        to = Math.min(to, rise > 0 ? head : step);
        if (from >= to) continue;
      } else if (s.under && s.a - s.under >= foot + tall) continue;
      const half = (to - from) / 2;
      const dx = p.x - s.x;
      const dz = p.z - s.z;
      const lx = dx * s.cos - dz * s.sin - (from + to) / 2;
      const lz = dx * s.sin + dz * s.cos;
      if (Math.abs(lx) >= half + radius || Math.abs(lz) >= s.hd + radius) continue;
      let ox = lx - Math.max(-half, Math.min(half, lx));
      let oz = lz - Math.max(-s.hd, Math.min(s.hd, lz));
      let d = Math.hypot(ox, oz);
      let move;
      if (d > 1e-5) {
        if (d >= radius) continue;
        move = radius - d;
        ox /= d;
        oz /= d;
      } else {
        // Inside it: leave by the nearest side
        const ex = half - Math.abs(lx);
        const ez = s.hd - Math.abs(lz);
        ox = ex < ez ? Math.sign(lx) || 1 : 0;
        oz = ex < ez ? 0 : Math.sign(lz) || 1;
        move = Math.min(ex, ez) + radius;
      }
      p.x += (ox * s.cos + oz * s.sin) * move;
      p.z += (-ox * s.sin + oz * s.cos) * move;
    }
    p.x = Math.max(this.edge.west, Math.min(this.edge.east, p.x));
    p.z = Math.max(this.edge.north, Math.min(this.edge.south, p.z));
  }

  // How far along a ray (unit direction) before something is in the way, up to `far`.
  sight(ox, oy, oz, dx, dy, dz, far, fat = 0.25) {
    let best = far;
    // The walls and the ceiling aren't solids, since nobody can walk into one
    const { west = -Infinity, east = Infinity, north = -Infinity, south = Infinity, high = Infinity } = this.edge.lens ?? {};
    if (dx) best = Math.min(best, ((dx > 0 ? east : west) - ox) / dx);
    if (dy) best = Math.min(best, ((dy > 0 ? high : fat) - oy) / dy);
    if (dz) best = Math.min(best, ((dz > 0 ? south : north) - oz) / dz);
    const seen = new Set();
    const steps = Math.ceil(far / (CELL * 0.5));
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * far;
      for (const s of this.near(ox + dx * t, oz + dz * t)) {
        if (seen.has(s)) continue;
        seen.add(s);
        const hit = s.r !== undefined ? barrel(s, ox, oy, oz, dx, dy, dz, fat) : slab(s, ox, oy, oz, dx, dy, dz, fat);
        if (hit !== null && hit < best) best = hit;
      }
    }
    for (const f of this.fields) {
      const inside = (t) => {
        const h = height(f, ox + dx * t, oz + dz * t);
        return h > 0 && h > oy + dy * t - fat;
      };
      for (let t = 0.4; t < best + 0.4; t += 0.4) {
        if (!inside(Math.min(t, best))) continue;
        // Close in on the exact spot, or the camera jumps in steps
        let clear = t - 0.4;
        let under = Math.min(t, best);
        for (let i = 0; i < 5; i++) {
          const mid = (clear + under) / 2;
          if (inside(mid)) under = mid;
          else clear = mid;
        }
        best = clear;
        break;
      }
    }
    return Math.max(0, best);
  }
}

const topAt = (s, lx) => (s.a === s.b ? s.a : s.a + (s.b - s.a) * Math.max(0, Math.min(1, (lx + s.hw) / (2 * s.hw))));

const height = (f, x, z) => (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1 ? 0 : f.at(x, z));

// Which way is uphill, if the cloth here is too steep or too high for feet at `foot`
function steep(f, x, z, foot, climb, radius) {
  const gx = height(f, x + radius, z) - height(f, x - radius, z);
  const gz = height(f, x, z + radius) - height(f, x, z - radius);
  const g = Math.hypot(gx, gz);
  if (g < 1e-3) return null;
  const up = { x: gx / g, z: gz / g };
  const ahead = (d) => height(f, x + up.x * d, z + up.z * d);
  const near = ahead(radius);
  const wall = height(f, x, z) - foot > climb || near - foot > climb + STEEP * radius;
  // Looking a bit further tells a side from the lip of the hem
  return wall || (near - foot > 0.03 && ahead(radius * 3) - near > STEEP * radius * 2) ? up : null;
}

// Back a circle down the fall of the cloth until it is clear, so it slides along the side
function slide(f, p, foot, climb, radius) {
  let up = steep(f, p.x, p.z, foot, climb, radius);
  for (let i = 0; up && i < 40; i++) {
    const { x, z } = p;
    p.x -= up.x * 0.12;
    p.z -= up.z * 0.12;
    const next = steep(f, p.x, p.z, foot, climb, radius);
    if (!next) {
      // Go back only as far as needed, or it shakes against the side
      let [lo, hi] = [0, 0.12];
      for (let k = 0; k < 4; k++) {
        const mid = (lo + hi) / 2;
        if (steep(f, x - up.x * mid, z - up.z * mid, foot, climb, radius)) lo = mid;
        else hi = mid;
      }
      p.x = x - up.x * hi;
      p.z = z - up.z * hi;
    }
    up = next;
  }
}

// Where a ray meets something round. Thin poles don't count, or the camera would jump past each one.
function barrel(s, ox, oy, oz, dx, dy, dz, fat) {
  if (s.r < POLE) return null;
  const [x, z, r] = [ox - s.x, oz - s.z, s.r + fat];
  const [low, high] = [(s.y0 ?? 0) - fat, s.top + fat];
  const flat = dx * dx + dz * dz;
  const b = x * dx + z * dz;
  const c = x * x + z * z - r * r;
  if (c < 0 && oy > low && oy < high) return null; // already in it
  let [from, to] = [0, Infinity];
  if (flat > 1e-9) {
    const root = b * b - flat * c;
    if (root < 0) return null;
    [from, to] = [(-b - Math.sqrt(root)) / flat, (-b + Math.sqrt(root)) / flat];
  } else if (c > 0) return null;
  if (Math.abs(dy) > 1e-9) {
    const [p, q] = [(low - oy) / dy, (high - oy) / dy];
    [from, to] = [Math.max(from, Math.min(p, q)), Math.min(to, Math.max(p, q))];
  } else if (oy < low || oy > high) return null;
  return from >= 0 && from <= to ? from : null;
}

function slab(s, ox, oy, oz, dx, dy, dz, fat) {
  const px = (ox - s.x) * s.cos - (oz - s.z) * s.sin;
  const pz = (ox - s.x) * s.sin + (oz - s.z) * s.cos;
  const vx = dx * s.cos - dz * s.sin;
  const vz = dx * s.sin + dz * s.cos;
  let near = 0;
  let far = Infinity;
  const top = s.a === s.b ? s.top : (s.a + s.b) / 2;
  // Shearing the ray by a board's slope turns the board into a plain box
  const rise = s.under ? (s.b - s.a) / (2 * s.hw) : 0;
  const base = s.under ? top - s.under : s.y0;
  for (const [p, v, lo, hi] of [[px, vx, -s.hw - fat, s.hw + fat], [oy - rise * px, dy - rise * vx, base - fat, top + fat], [pz, vz, -s.hd - fat, s.hd + fat]]) {
    if (Math.abs(v) < 1e-8) {
      if (p < lo || p > hi) return null;
      continue;
    }
    const a = (lo - p) / v;
    const b = (hi - p) / v;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near > 1e-3 ? near : null;
}

export class Walker {
  constructor(ground, x, y, z, yaw = 0) {
    this.ground = ground;
    this.lifts = []; // columns of rising air: x, z, r, from, top
    this.put(x, y, z, yaw);
  }

  put(x, y, z, yaw = this.yaw) {
    Object.assign(this, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, speed: 0, lean: 0, grounded: true, gliding: false, landed: 0, jumped: false, late: 0, early: 0, holding: false });
    Object.assign(this, { on: null, drift: STILL, sprung: false, fresh: false });
  }

  // want: {x, z} direction to go in the world (length up to 1), jump: button held
  step(dt, want, jump) {
    this.landed = 0;
    this.jumped = false;
    this.fresh = jump && !this.holding;
    this.early = this.fresh ? EARLY : Math.max(0, this.early - dt);
    this.holding = jump;
    const count = Math.max(1, Math.ceil(dt / 0.011));
    for (let i = 0; i < count; i++) this.tick(dt / count, want, jump);
  }

  tick(dt, want, jump) {
    const { ground } = this;
    const push = Math.min(1, Math.hypot(want.x, want.z));
    const fast = this.gliding ? 8.4 : RUN;
    const grip = this.grounded ? (push > 0.05 ? 48 : 60) : this.gliding ? 15 : 24;
    const toX = want.x * fast - this.vx;
    const toZ = want.z * fast - this.vz;
    const gap = Math.hypot(toX, toZ);
    const gain = Math.min(gap, grip * dt);
    if (gap > 1e-5) {
      this.vx += (toX / gap) * gain;
      this.vz += (toZ / gap) * gain;
    }

    // Something moving underfoot carries you, and you keep its speed if you jump off
    if (this.grounded) this.drift = this.on?.vx === undefined ? STILL : { x: this.on.vx, z: this.on.vz };

    this.late = this.grounded ? LATE : Math.max(0, this.late - dt);
    if (this.early > 0 && this.late > 0) {
      this.vy = JUMP;
      this.grounded = false;
      this.jumped = true;
      this.early = this.late = 0;
      this.gliding = false;
      this.sprung = this.on?.bounce === true;
      this.fresh = false;
    }

    if (!this.grounded) {
      const lift = this.lifts.find((l) => this.y < l.top && this.y > l.from && Math.hypot(this.x - l.x, this.z - l.z) < l.r);
      // Over the bed, holding on from a jump off it (or pressing just before you hit) keeps
      // the cloak shut, so you come down hard enough to bounce
      const under = ground.floor(this.x, this.z, this.y + 0.21);
      const bed = ground.on?.bounce === true;
      const landing = bed && this.vy < -HARD && this.y - under < -this.vy * TIMING;
      if (this.fresh && !landing) this.sprung = false;
      this.fresh = false;
      const shut = bed && (this.sprung || landing);
      // Let go and press again, or just keep holding past the top of the jump
      this.gliding = jump && !shut && (this.vy < -0.4 || (this.gliding && !!lift) || (!!lift && this.vy < 4));
      if (this.gliding) {
        const aim = lift ? Math.min(6.5, (lift.top - this.y) * 1.6) : -SINK;
        this.vy += (aim - this.vy) * Math.min(1, dt * (lift ? 5 : 11));
      } else this.vy -= (this.vy > 0 && jump ? RISE : FALL) * dt;
      this.vy = Math.max(-24, this.vy);
    }

    this.x += this.drift.x * dt;
    this.z += this.drift.z * dt;
    const was = { x: this.x, z: this.z };
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const lift = this.grounded ? STEP : 0.2;
    ground.push(this, this.y, lift);
    ground.push(this, this.y, lift);
    // What a wall took off the step comes off the speed too
    const real = { x: (this.x - was.x) / dt, z: (this.z - was.z) / dt };
    if (Math.hypot(real.x, real.z) < Math.hypot(this.vx, this.vz) - 0.05) {
      this.vx = real.x;
      this.vz = real.z;
    }

    if (this.grounded) {
      const floor = ground.floor(this.x, this.z, this.y + STEP);
      if (floor > this.y - 0.42) {
        this.y += (floor - this.y) * Math.min(1, dt * 26); // ease over stairs
        if (Math.abs(floor - this.y) < 0.004) this.y = floor;
        this.vy = 0;
        this.on = ground.on;
      } else {
        this.grounded = false;
        this.vy = 0;
      }
    } else {
      const next = this.y + this.vy * dt;
      if (this.vy > 0) {
        const roof = ground.ceiling(this.x, this.z, this.y + TALL * 0.8);
        if (next + TALL > roof) {
          this.vy = 0;
          this.y = Math.min(this.y, roof - TALL);
        } else this.y = next;
      } else {
        const floor = ground.floor(this.x, this.z, this.y + 0.21);
        if (next <= floor) {
          this.y = floor;
          this.landed = -this.vy;
          this.vy = 0;
          this.grounded = true;
          this.gliding = false;
          this.on = ground.on;
          this.bounce(jump);
        } else this.y = next;
      }
    }

    this.speed = Math.hypot(this.vx, this.vz);
    if (this.speed > 0.4 && push > 0.05) {
      const aim = Math.atan2(want.x, want.z);
      const turn = Math.atan2(Math.sin(aim - this.yaw), Math.cos(aim - this.yaw));
      const rate = this.gliding ? 5 : 15;
      const step = turn * Math.min(1, dt * rate);
      this.yaw += step;
      const lean = Math.max(-0.3, Math.min(0.3, (-step / dt) * (this.gliding ? 0.09 : 0.022)));
      this.lean += (lean - this.lean) * Math.min(1, dt * 9);
    } else this.lean += (0 - this.lean) * Math.min(1, dt * 9);
  }

  // Some things throw you back: a number says how fast. The bed (true) gives back half of a
  // hard landing, or more than you came with if jump is down, so timing it takes you higher.
  bounce(jump) {
    const spring = this.on?.bounce;
    const bed = spring === true;
    this.sprung = false;
    if (!spring || (bed && this.landed <= HARD)) return;
    if (!bed) this.vy = spring;
    else if (jump || this.early > 0) {
      this.vy = Math.min(TRAMPOLINE, Math.max(JUMP, this.landed * 0.95 + 1.5));
      this.sprung = true;
      this.early = 0;
    } else this.vy = this.landed * 0.5;
    // A press just after still counts as a jump, unless this one was already used
    this.late = this.sprung ? 0 : LATE;
    this.grounded = false;
    this.jumped = true;
  }
}

// A camera on a boom. It follows the hero, eases round behind while they run, takes the
// mouse or a finger over that, and never lets a wall come between them.
const LEVEL = 0.17;
const ROOMY = 3.6; // closer than this and it looks for more space higher up
const CLIMB = 0.65; // the most it tips up to find it
const STEEPEST = 1.2;

export class Boom {
  constructor(ground) {
    this.ground = ground;
    this.yaw = 0;
    this.pitch = LEVEL;
    this.lift = 0; // tipped up this much further, with its back to something
    this.reach = 8.2;
    this.long = this.reach;
    this.at = { x: 0, y: 1, z: 0 };
    this.to = this.at;
    this.idle = 9;
    this.patience = 1.1; // seconds without a hand on the camera before it swings round behind
    this.tilted = false; // once somebody has tilted it, how high it looks from is up to them
    this.x = this.y = this.z = 0;
  }

  // Set it straight behind the hero.
  reset(hero, yaw = hero.yaw + Math.PI) {
    this.yaw = yaw;
    this.pitch = LEVEL;
    this.long = this.reach;
    this.at = { x: hero.x, y: hero.y + 1.25, z: hero.z };
    this.place(1);
  }

  turn(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-0.35, Math.min(1.15, this.pitch + dy));
    this.tilted ||= dy !== 0;
    this.idle = 0;
  }

  // eager: how quickly to swing round behind; more on the coaster, which turns faster
  follow(hero, dt, steer = 0, eager = 1) {
    this.idle += dt;
    const k = 1 - Math.exp(-dt * 14);
    this.at.x += (hero.x - this.at.x) * k;
    this.at.z += (hero.z - this.at.z) * k;
    // Follow height lazily on the ground so stairs and hops don't shake the picture
    const rise = hero.y + 1.25 - this.at.y;
    this.at.y += rise * (1 - Math.exp(-dt * (Math.abs(rise) > 1.6 || hero.grounded ? 9 : 3.5)));
    if (this.idle > this.patience && (hero.speed > 1.5 || eager > 1)) {
      // Running toward the camera shouldn't swing it all the way round, but a ride always does
      const off = Math.atan2(Math.sin(hero.yaw + Math.PI - this.yaw), Math.cos(hero.yaw + Math.PI - this.yaw));
      const side = eager > 1 ? Math.max(-1, Math.min(1, off)) : Math.sin(off) * Math.min(1, hero.speed / RUN);
      // Off gently, so it doesn't lurch the moment it runs out of patience
      const start = Math.min(1, (this.idle - this.patience) / 0.8);
      this.yaw += side * start * dt * 0.9 * eager;
      const level = hero.gliding ? 0.4 : LEVEL;
      if (!this.tilted) this.pitch += (level - this.pitch) * (1 - Math.exp(-dt * 0.9 * start));
    }
    if (steer) this.yaw -= steer * dt * 2.2;
    this.place(1 - Math.exp(-dt * 7));
  }

  // Which way the lens lies from the hero at this pitch, and how far it can go
  way(pitch) {
    const flat = Math.cos(pitch) * this.reach;
    const x = Math.sin(this.yaw) * flat;
    const y = Math.sin(pitch) * this.reach + 0.35;
    const z = Math.cos(this.yaw) * flat;
    const far = Math.hypot(x, y, z);
    const { at } = this;
    return { x: x / far, y: y / far, z: z / far, clear: this.ground.sight(at.x, at.y, at.z, x / far, y / far, z / far, far) };
  }

  place(ease) {
    // With its back to something it tips up and looks over the hero, not into the hood. Less
    // so the further you look up yourself, or you never could beside a wall.
    let { clear } = this.way(this.pitch);
    let want = 0;
    const most = Math.min(CLIMB * Math.max(0, Math.min(1, (this.pitch + 0.1) / 0.25)), STEEPEST - this.pitch);
    for (let up = 0.13; up <= most && clear < Math.min(ROOMY, this.reach); up += 0.13) {
      const more = this.way(this.pitch + up).clear;
      if (more > clear + 0.1) [clear, want] = [more, up];
    }
    this.lift += (want - this.lift) * (ease < 1 ? ease * 0.5 : 1);
    const way = this.way(this.pitch + this.lift);
    this.long = way.clear < this.long ? way.clear : this.long + (way.clear - this.long) * ease * 0.6;
    this.x = this.at.x + way.x * this.long;
    this.y = this.at.y + way.y * this.long;
    this.z = this.at.z + way.z * this.long;
    // What it points at is a little past the hero, so it still points somewhere from up close
    this.to = { x: this.at.x - way.x * 0.5, y: this.at.y - way.y * 0.5, z: this.at.z - way.z * 0.5 };
  }
}
