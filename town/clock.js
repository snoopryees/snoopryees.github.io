// The time of day. Lighting a sign moves the clock on, so the sky is the progress bar:
// mid afternoon with every sign off, night with all of them lit.

import { Color } from "./vendor/three.js";

const HOURS = [
  { at: 0.0, sun: "#ffe7c0", power: 1.5, zenith: "#2a78c8", horizon: "#b4d8ee", ambient: "#8fb2e2", bounce: "#b09a78", fill: 0.42, fog: 0.0015, stars: 0, night: 0 },
  { at: 0.4, sun: "#ffcf8c", power: 1.55, zenith: "#3a76bd", horizon: "#f6d9b0", ambient: "#8fa2d8", bounce: "#b48c62", fill: 0.4, fog: 0.0017, stars: 0, night: 0.1 },
  { at: 0.65, sun: "#ffa160", power: 1.4, zenith: "#4058a8", horizon: "#ffbd86", ambient: "#7e90d2", bounce: "#96685f", fill: 0.4, fog: 0.002, stars: 0.05, night: 0.45 },
  { at: 0.82, sun: "#e0788a", power: 0.62, zenith: "#28306e", horizon: "#e08494", ambient: "#6066b6", bounce: "#4c4468", fill: 0.42, fog: 0.002, stars: 0.4, night: 0.85 },
  { at: 1.0, sun: "#8fa9e8", power: 0.3, zenith: "#0c1230", horizon: "#34386a", ambient: "#46529a", bounce: "#2a2a4c", fill: 0.4, fog: 0.0018, stars: 1, night: 1 },
];

const a = new Color();
const b = new Color();

export function setClock(uniforms, t) {
  const now = Math.min(1, Math.max(0, t));
  let i = 0;
  while (i < HOURS.length - 2 && now > HOURS[i + 1].at) i++;
  const from = HOURS[i];
  const to = HOURS[i + 1];
  const k = (now - from.at) / (to.at - from.at);
  const mix = (key) => from[key] + (to[key] - from[key]) * k;
  const tint = (key) => a.set(from[key]).lerp(b.set(to[key]), k);
  uniforms.uSun.value.copy(tint("sun")).multiplyScalar(mix("power"));
  uniforms.uZenith.value.copy(tint("zenith"));
  uniforms.uHorizon.value.copy(tint("horizon"));
  uniforms.uAmbient.value.copy(tint("ambient")).multiplyScalar(mix("fill"));
  uniforms.uBounce.value.copy(tint("bounce")).multiplyScalar(mix("fill") * 0.8);
  uniforms.uFog.value = mix("fog");
  uniforms.uStars.value = mix("stars");
  uniforms.uNight.value = mix("night");
}
