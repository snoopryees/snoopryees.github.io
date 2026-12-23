// How sharp to draw the room, going by how long the frames take. Sharpness goes before
// smoothness does, and comes back when there turns out to be room for it. This is only
// arithmetic, so it can be tested without a screen: node --test room/pace.test.mjs

const SPAN = 0.8; // seconds of frames behind every decision
const SLOW = 1 / 48; // a frame that takes longer than this, on average, is too slow
const NOTCH = 0.82;
const LEAST = 0.6; // as blurry as it gets,
const CRAWL = 1 / 20; // unless even that is slower than this
const BLUR = 0.45;

export class Pace {
  // Both in dots per pixel: the sharpest it may be, and what to start at
  constructor(most, start = most) {
    this.most = most;
    this.sharp = Math.min(most, start);
    this.limit = SLOW;
    this.way = []; // how long a frame took at each sharpness on the way down
    this.sure = 0; // what to go back to if the last step up was one too many
    this.good = 0; // seconds it has kept up for
    this.late = 0; // seconds it hasn't, with nothing left to give up
    this.fresh();
  }

  // Start counting again
  fresh() {
    this.sum = this.count = 0;
  }

  // The last frame took `gap` seconds. Returns whether the sharpness has changed.
  frame(gap) {
    // One long frame is a hitch, or a tab that was put away for a while. Two running are slow.
    const long = gap > 0.2;
    const lone = long && !this.long;
    this.long = long;
    if (lone) {
      if (gap > 1) {
        this.fresh();
        this.late = 0;
      }
      return false;
    }
    this.sum += Math.min(gap, 1);
    if (++this.count < 2 || this.sum < SPAN) return false;
    const [span, each] = [this.sum, this.sum / this.count];
    this.fresh();
    return each > this.limit ? this.down(each, span) : this.up(span);
  }

  down(each, span) {
    const { sharp, way } = this;
    this.good = 0;
    // A little too slow has to last before it counts
    this.doubt = !this.doubt && each < 1 / 30;
    if (this.doubt) return false;
    if (this.sure) {
      this.most = this.sharp = this.sure;
      this.sure = 0;
      return true;
    }
    // Half the dots and no quicker? Then the screen or a battery saver only gives out this many
    // frames, and there's nothing to be had from blurring them.
    if (each < 1 / 19 && way.some((was) => was.sharp > sharp * 1.38 && Math.abs(was.each / each - 1) < 0.04)) {
      this.sharp = way[0].sharp;
      this.limit = each * 1.12;
      this.way = [];
      return true;
    }
    const least = each > CRAWL ? BLUR : LEAST;
    if (sharp <= least) {
      this.late = each > 1 / 28 ? this.late + span : 0;
      return false;
    }
    way.push({ sharp, each });
    // A long way off, it goes most of the way at once
    const next = sharp * Math.max(LEAST, Math.min(NOTCH, Math.sqrt(1 / 60 / each)));
    this.sharp = next < least * 1.08 ? least : next;
    return true;
  }

  // A notch back up after five good seconds. A notch that turns out to be too many is never
  // tried again, so this can't go to and fro.
  up(span) {
    this.doubt = false;
    this.late = 0;
    this.way = [];
    this.good += span;
    if (this.good > 60) this.sure = 0;
    if (this.sharp >= this.most || this.good < 5) return false;
    this.good = 0;
    this.sure = this.sharp;
    this.sharp = Math.min(this.most, this.sharp / NOTCH);
    return true;
  }
}
