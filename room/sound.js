// Every sound is made on the spot with the Web Audio API; there are no recordings.
// Nothing is set up, let alone heard, until somebody presses "Turn sound on".

// One note a sign, so the whole tune only comes out once the room is lit.
const TUNE = [440, 587.33, 659.26, 493.88, 739.99, 659.26, 880];
const BEATS = [0, 1, 1.5, 3, 4, 4.5, 5];

export class Sound {
  constructor() {
    this.loud = false;
  }

  on() {
    if (!this.ctx) this.build();
    this.loud = true;
    clearTimeout(this.nap);
    this.ctx.resume();
    this.out.gain.setTargetAtTime(0.7, this.ctx.currentTime, 0.15);
  }

  off() {
    this.quiet();
    this.loud = false;
  }

  build() {
    const ctx = (this.ctx = new AudioContext());
    this.out = new GainNode(ctx, { gain: 0 });
    const limit = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 6 });
    this.out.connect(limit).connect(ctx.destination);

    const long = ctx.sampleRate * 2;
    this.hiss = new AudioBuffer({ length: long, sampleRate: ctx.sampleRate });
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < long; i++) data[i] = Math.random() * 2 - 1;

    // A short echo, as if off the walls
    const tail = new AudioBuffer({ length: ctx.sampleRate * 1.6, numberOfChannels: 2, sampleRate: ctx.sampleRate });
    for (let c = 0; c < 2; c++) {
      const d = tail.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4;
    }
    this.echo = new GainNode(ctx, { gain: 0.5 });
    this.echo.connect(new ConvolverNode(ctx, { buffer: tail })).connect(this.out);

    this.air = this.loop({ type: "lowpass", frequency: 340 });
    this.air.gain.value = 0.035;
    this.rush = this.loop({ type: "bandpass", frequency: 700, Q: 0.8 });
    this.wheels = this.loop({ type: "bandpass", frequency: 210, Q: 1.4 });
  }

  // Noise that never stops, through a filter, at whatever level its gain is set to
  loop(filter) {
    const { ctx } = this;
    const from = new AudioBufferSourceNode(ctx, { buffer: this.hiss, loop: true });
    const shape = new BiquadFilterNode(ctx, filter);
    const gain = new GainNode(ctx, { gain: 0 });
    gain.tone = shape.frequency;
    from.connect(shape).connect(gain).connect(this.out);
    from.start();
    return gain;
  }

  // A puff of noise: a footstep, a landing, a flick of cloth
  puff({ at = 0, tone = 1200, to = tone, Q = 0.9, level = 0.1, fade = 0.05, attack = 0.002 }) {
    const { ctx } = this;
    const t = ctx.currentTime + at;
    const from = new AudioBufferSourceNode(ctx, { buffer: this.hiss });
    const shape = new BiquadFilterNode(ctx, { type: "bandpass", frequency: tone, Q });
    shape.frequency.exponentialRampToValueAtTime(to, t + attack + fade);
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + fade);
    from.connect(shape).connect(gain).connect(this.out);
    from.start(t, Math.random() * 1.5, attack + fade + 0.05);
  }

  // A clay flute: a plain tone that scoops up to pitch, wavers, and has breath in it
  flute(pitch, at, long, level = 0.16) {
    const { ctx } = this;
    const t = ctx.currentTime + at;
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.05);
    gain.gain.setTargetAtTime(level * 0.7, t + 0.08, 0.2);
    gain.gain.setTargetAtTime(0, t + long, 0.09);
    gain.connect(this.out);
    gain.connect(this.echo);
    const sway = new OscillatorNode(ctx, { frequency: 5.1 });
    const depth = new GainNode(ctx, { gain: 0 });
    depth.gain.setValueAtTime(0, t + 0.16);
    depth.gain.linearRampToValueAtTime(pitch * 0.007, t + 0.5);
    sway.connect(depth);
    const end = t + long + 0.7;
    for (const [times, share] of [[1, 1], [2, 0.1], [3, 0.035]]) {
      const tone = new OscillatorNode(ctx, { frequency: pitch * times * 0.97 });
      tone.frequency.setValueAtTime(pitch * times * 0.965, t);
      tone.frequency.exponentialRampToValueAtTime(pitch * times, t + 0.06);
      depth.connect(tone.frequency);
      tone.connect(new GainNode(ctx, { gain: share })).connect(gain);
      tone.start(t);
      tone.stop(end);
    }
    const breath = new AudioBufferSourceNode(ctx, { buffer: this.hiss, loop: true });
    breath.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: pitch * 2, Q: 2 })).connect(new GainNode(ctx, { gain: 0.16 })).connect(gain);
    breath.start(t);
    breath.stop(end);
    sway.start(t);
    sway.stop(end);
  }

  step(soft) {
    if (!this.loud) return;
    this.puff({ tone: (soft ? 520 : 1500) * (0.9 + Math.random() * 0.25), level: soft ? 0.09 : 0.06, fade: soft ? 0.07 : 0.04 });
  }

  jump() {
    if (this.loud) this.puff({ tone: 500, to: 1500, level: 0.07, fade: 0.13, attack: 0.02 });
  }

  land(hard) {
    if (!this.loud) return;
    this.puff({ tone: 170, Q: 1.2, level: Math.min(0.5, 0.05 + hard * 0.03), fade: 0.12 });
    this.puff({ tone: 1100, level: 0.05, fade: 0.06 });
  }

  // How hard the air is rushing past, and how fast the coaster car is going
  hear(rush, wheels) {
    if (!this.loud) return;
    const t = this.ctx.currentTime;
    this.rush.gain.setTargetAtTime(rush * 0.13, t, 0.12);
    this.rush.tone.setTargetAtTime(480 + rush * 420, t, 0.2);
    this.wheels.gain.setTargetAtTime(Math.min(0.5, wheels * 0.032), t, 0.1);
    this.wheels.tone.setTargetAtTime(130 + wheels * 16, t, 0.1);
  }

  // A key of his keyboard, 0 on the left to 14 on the right: always in tune with the rest
  key(column) {
    if (!this.loud) return;
    const step = [0, 2, 4, 7, 9][column % 5] + 12 * Math.floor(column / 5);
    this.flute(261.63 * 2 ** (step / 12), 0, 0.18, 0.09);
    this.puff({ tone: 2600, Q: 3, level: 0.04, fade: 0.02 });
  }

  // Piper likes that: two low, pleased notes
  pet() {
    if (!this.loud) return;
    this.flute(293.66, 0, 0.16, 0.12);
    this.flute(392, 0.2, 0.3, 0.12);
  }

  // A bulb stutters on, then its note
  light(n) {
    if (!this.loud) return;
    for (const at of [0, 0.09, 0.32, 0.4]) this.puff({ at, tone: 2900, Q: 5, level: 0.09, fade: 0.025 });
    this.flute(TUNE[(n - 1) % TUNE.length], 0.55, 0.75);
  }

  tune() {
    if (!this.loud) return;
    const beat = 0.42;
    TUNE.forEach((pitch, i) => {
      const long = ((BEATS[i + 1] ?? BEATS[i] + 4) - BEATS[i]) * beat;
      this.flute(pitch, 0.3 + BEATS[i] * beat, long * 0.94, 0.17);
      if (i % 3 === 0) this.flute(pitch / 2, 0.3 + BEATS[i] * beat, long * 2.4, 0.07);
    });
  }

  // Everything fades out and stops, the hum of the room as well. `on` brings it back.
  quiet() {
    if (!this.ctx) return;
    this.hear(0, 0);
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    clearTimeout(this.nap);
    this.nap = setTimeout(() => this.ctx.suspend(), 400);
  }
}
