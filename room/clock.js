// The time of day. Lighting an attraction moves the clock on, so the light in the room is
// the progress bar: a bright afternoon with everything off, galaxy lamp with all of it lit.

import { Color } from "./vendor/three.js";

const HOURS = [
  { at: 0.0, sun: "#ffe9c8", power: 0.72, patch: 1.7, zenith: "#4d9be8", horizon: "#cfe8f7", ambient: "#c3cbee", bounce: "#c49c84", fill: 1.12, air: "#cdd4ec", fog: 0.0013, night: 0, galaxy: 0 },
  { at: 0.4, sun: "#ffd49a", power: 0.5, patch: 2.2, zenith: "#6a9bdc", horizon: "#fbdcae", ambient: "#b9b6e0", bounce: "#c08c6c", fill: 0.92, air: "#d6cbd8", fog: 0.0014, night: 0.12, galaxy: 0 },
  { at: 0.66, sun: "#ff9f62", power: 0.4, patch: 2.6, zenith: "#5c62b4", horizon: "#ffb27c", ambient: "#8f88c8", bounce: "#8d6066", fill: 0.8, air: "#b394b4", fog: 0.0019, night: 0.5, galaxy: 0 },
  { at: 0.84, sun: "#c76fa0", power: 0.2, patch: 1.6, zenith: "#2a2c6c", horizon: "#c26a92", ambient: "#6a62b2", bounce: "#4c3f66", fill: 0.7, air: "#54498a", fog: 0.0018, night: 0.88, galaxy: 0.35 },
  { at: 1.0, sun: "#8f9cf0", power: 0.09, patch: 1.6, zenith: "#10143a", horizon: "#2c3470", ambient: "#4d4696", bounce: "#2f2850", fill: 0.62, air: "#2b2560", fog: 0.0016, night: 1, galaxy: 1 },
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
  uniforms.uPatch.value = mix("patch");
  uniforms.uZenith.value.copy(tint("zenith"));
  uniforms.uHorizon.value.copy(tint("horizon"));
  uniforms.uAmbient.value.copy(tint("ambient")).multiplyScalar(mix("fill"));
  uniforms.uBounce.value.copy(tint("bounce")).multiplyScalar(mix("fill") * 0.8);
  uniforms.uAir.value.copy(tint("air"));
  uniforms.uFog.value = mix("fog");
  uniforms.uNight.value = mix("night");
  uniforms.uGalaxy.value = mix("galaxy");
}
