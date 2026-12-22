// Moving about. The hero is an upright pill; the town is a list of turned boxes, some with
// sloping tops, and round posts. Everything is plain arithmetic on those lists, so this
// file knows nothing about drawing and can be tested without a screen.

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

export class Ground {
  constructor(solids, posts, edge) {
    this.edge = edge;
    this.cells = new Map();
    this.wide = [];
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
    for (const s of solids) add(s, s.x, s.z, Math.hypot(s.hw, s.hd) + 0.6);
    for (const p of posts) add(p, p.x, p.z, p.r + 0.6);
  }

  *near(x, z) {
    yield* this.wide;
    const list = this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (list) yield* list;
  }

  // Height of the highest thing under a point that is no higher than `limit`.
  floor(x, z, limit, reach = 0.16) {
    let best = 0;
    for (const s of this.near(x, z)) {
      if (s.r !== undefined) {
        if (s.top <= limit && s.top > best && Math.hypot(x - s.x, z - s.z) < s.r + reach) best = s.top;
        continue;
      }
      const lx = (x - s.x) * s.cos - (z - s.z) * s.sin;
      const lz = (x - s.x) * s.sin + (z - s.z) * s.cos;
      if (Math.abs(lx) > s.hw + reach || Math.abs(lz) > s.hd + reach) continue;
      const top = topAt(s, lx);
      if (top <= limit && top > best) best = top;
    }
    return best;
  }

  // Lowest underside above `from` at a point.
  ceiling(x, z, from) {
    let best = Infinity;
    for (const s of this.near(x, z)) {
      if (s.r !== undefined || s.y0 < from || s.y0 >= best) continue;
      const lx = (x - s.x) * s.cos - (z - s.z) * s.sin;
      const lz = (x - s.x) * s.sin + (z - s.z) * s.cos;
      if (Math.abs(lx) < s.hw + 0.1 && Math.abs(lz) < s.hd + 0.1) best = s.y0;
    }
    return best;
  }

  // Slide a circle out of everything it cannot step onto or duck under. `foot` is where
  // the feet are and `lift` how far up they can step.
  push(p, foot, lift, radius = RADIUS, tall = TALL) {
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
      if (s.top <= foot + lift || s.y0 >= foot + tall) continue;
      const dx = p.x - s.x;
      const dz = p.z - s.z;
      const lx = dx * s.cos - dz * s.sin;
      const lz = dx * s.sin + dz * s.cos;
      if (Math.abs(lx) >= s.hw + radius || Math.abs(lz) >= s.hd + radius) continue;
      const nx = Math.max(-s.hw, Math.min(s.hw, lx));
      const nz = Math.max(-s.hd, Math.min(s.hd, lz));
      if (topAt(s, nx) <= foot + lift) continue; // the low end of a ramp
      let ox = lx - nx;
      let oz = lz - nz;
      let d = Math.hypot(ox, oz);
      let move;
      if (d > 1e-5) {
        if (d >= radius) continue;
        move = radius - d;
        ox /= d;
        oz /= d;
      } else {
        // Inside it: leave by the nearest side
        const ex = s.hw - Math.abs(lx);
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
    if (dy < 0) best = Math.min(best, (oy - fat) / -dy);
    const seen = new Set();
    const steps = Math.ceil(far / (CELL * 0.5));
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * far;
      for (const s of this.near(ox + dx * t, oz + dz * t)) {
        if (seen.has(s)) continue;
        seen.add(s);
        const hit = s.r !== undefined ? null : slab(s, ox, oy, oz, dx, dy, dz, fat);
        if (hit !== null && hit < best) best = hit;
      }
    }
    return Math.max(0, best);
  }
}

const topAt = (s, lx) => (s.a === s.b ? s.a : s.a + (s.b - s.a) * Math.max(0, Math.min(1, (lx + s.hw) / (2 * s.hw))));

function slab(s, ox, oy, oz, dx, dy, dz, fat) {
  const px = (ox - s.x) * s.cos - (oz - s.z) * s.sin;
  const pz = (ox - s.x) * s.sin + (oz - s.z) * s.cos;
  const vx = dx * s.cos - dz * s.sin;
  const vz = dx * s.sin + dz * s.cos;
  let near = 0;
  let far = Infinity;
  const top = s.a === s.b ? s.top : (s.a + s.b) / 2;
  for (const [p, v, lo, hi] of [[px, vx, -s.hw - fat, s.hw + fat], [oy, dy, s.y0 - fat, top + fat], [pz, vz, -s.hd - fat, s.hd + fat]]) {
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
    this.lifts = []; // columns of rising air: x, z, r, top
    this.put(x, y, z, yaw);
  }

  put(x, y, z, yaw = this.yaw) {
    Object.assign(this, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, speed: 0, lean: 0, grounded: true, gliding: false, landed: 0, jumped: false, late: 0, early: 0, holding: false });
  }

  // want: {x, z} direction to go in the world (length up to 1), jump: button held
  step(dt, want, jump) {
    this.landed = 0;
    this.jumped = false;
    this.early = jump && !this.holding ? EARLY : Math.max(0, this.early - dt);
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

    this.late = this.grounded ? LATE : Math.max(0, this.late - dt);
    if (this.early > 0 && this.late > 0) {
      this.vy = JUMP;
      this.grounded = false;
      this.jumped = true;
      this.early = this.late = 0;
      this.gliding = false;
    }

    if (!this.grounded) {
      const lift = this.lifts.find((l) => this.y < l.top && this.y > l.from && Math.hypot(this.x - l.x, this.z - l.z) < l.r);
      // Let go and press again, or just keep holding past the top of the jump
      this.gliding = jump && (this.vy < -0.4 || (this.gliding && !!lift) || (!!lift && this.vy < 4));
      if (this.gliding) {
        const aim = lift ? Math.min(6.5, (lift.top - this.y) * 1.6) : -SINK;
        this.vy += (aim - this.vy) * Math.min(1, dt * (lift ? 5 : 11));
      } else this.vy -= (this.vy > 0 && jump ? RISE : FALL) * dt;
      this.vy = Math.max(-24, this.vy);
    }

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
}

// A camera on a boom. It follows the hero, eases round behind while they run, takes the
// mouse or a finger over that, and never lets a wall come between them.
const LEVEL = 0.17;

export class Boom {
  constructor(ground) {
    this.ground = ground;
    this.yaw = 0;
    this.pitch = LEVEL;
    this.reach = 8.2;
    this.long = this.reach;
    this.at = { x: 0, y: 1, z: 0 };
    this.idle = 9;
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
    if (this.idle > 1.1 && (hero.speed > 1.5 || eager > 1)) {
      // Running toward the camera shouldn't swing it all the way round
      const off = Math.atan2(Math.sin(hero.yaw + Math.PI - this.yaw), Math.cos(hero.yaw + Math.PI - this.yaw));
      const side = Math.sin(off);
      this.yaw += side * Math.min(1, eager > 1 ? 1 : hero.speed / RUN) * dt * 1.15 * eager;
      const level = hero.gliding ? 0.4 : LEVEL;
      this.pitch += (level - this.pitch) * (1 - Math.exp(-dt * 0.9));
    }
    if (steer) this.yaw -= steer * dt * 2.2;
    this.place(1 - Math.exp(-dt * 7));
  }

  place(ease) {
    const flat = Math.cos(this.pitch);
    const dir = { x: Math.sin(this.yaw) * flat, y: Math.sin(this.pitch), z: Math.cos(this.yaw) * flat };
    const clear = this.ground.sight(this.at.x, this.at.y, this.at.z, dir.x, dir.y, dir.z, this.reach);
    this.long = clear < this.long ? clear : this.long + (clear - this.long) * ease * 0.6;
    const long = Math.max(0.9, this.long);
    this.x = this.at.x + dir.x * long;
    this.y = Math.max(0.3, this.at.y + dir.y * long + 0.35 * Math.min(1, long / 4));
    this.z = this.at.z + dir.z * long;
  }
}
