// How the room is lit.
//
//   Sun     one shadow map, drawn once, because no furniture ever moves. Part of the floor
//           gets more: the shape of a window, worked out from the sun's own direction.
//           The hero has a small shadow map that follows along, plus a dark patch underfoot.
//   Air     light from all round, per corner. It is path traced ahead of time in Blender,
//           bounces and all, and stored in light.webp (see bake/bake.py). If that picture
//           no longer fits the room, it is gathered when the room loads instead: draw the
//           room's depth from about a hundred points overhead and count how many each corner
//           can see.
//   Lamps   real point lights, off until somebody visits.
//   Galaxy  his galaxy lamp, which throws a nebula on every wall once it is dark.
//
// Everything shares the uniforms below, so moving the clock is one write.

import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DepthTexture,
  DoubleSide,
  GLSL3,
  HalfFloatType,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  NearestFilter,
  OneFactor,
  OrthographicCamera,
  Points,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  UnsignedIntType,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from "./vendor/three.js";
import { FUZZ_TABLE, GLOSS_TABLE, LAYER, LAYERS } from "./textures.js";

export const LAMPS = 15;
export const GLOWS = 16;

// What can be switched on. A paint's `glow` is the circuit it is wired to.
export const CIRCUIT = { hotpot: 1, pantry: 2, hiips: 3, arcade: 4, abalone: 5, shortline: 6, dirk: 7, street: 8, name: 9, lamp: 10, eyes: 15 };
const BAKE_WIDTH = 1024;
// The brightest each stored term can be. bake.py is told these by export.mjs.
export const SKY_TOP = 1.5;
export const BOUNCE_TOP = 2;

const SUN = new Vector3(-0.55, 0.62, 0.56).normalize();
const RIGHT = new Vector3(0, 1, 0).cross(SUN).normalize();
const UP = SUN.clone().cross(RIGHT);

export function makeUniforms() {
  return {
    uTime: { value: 0 },
    uTex: { value: null },
    uRug: { value: null },
    uLogos: { value: null },
    uSunDir: { value: SUN.clone() },
    uSunRight: { value: RIGHT.clone() },
    uSunUp: { value: UP.clone() },
    uSun: { value: new Color() },
    uPatch: { value: 0 }, // how much brighter it is where the window's light lands
    uPane: { value: new Vector4(0, 0, 10, 10) },
    uZenith: { value: new Color() },
    uHorizon: { value: new Color() },
    uAmbient: { value: new Color() },
    uBounce: { value: new Color() },
    uAir: { value: new Color() },
    uFog: { value: 0.002 },
    uNight: { value: 0 },
    uGalaxy: { value: 0 },
    uGalaxyAt: { value: new Vector3() },
    uShadow: { value: null },
    uShadowMatrix: { value: new Matrix4() },
    uShadowTexel: { value: 1 / 4096 },
    uHeroShadow: { value: null },
    uHeroMatrix: { value: new Matrix4() },
    uHeroAt: { value: new Vector3(0, -100, 0) },
    uBake: { value: null },
    uBakeScale: { value: 1 },
    uGlow: { value: new Float32Array(GLOWS) },
    uLampAt: { value: Array.from({ length: LAMPS }, () => new Vector4(0, -100, 0, 1)) },
    uLampColor: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
  };
}

// Aim the window's light: where its middle lands, and half its size as seen from the sun.
export function aimWindow(uniforms, x, y, z, wide, high) {
  const p = new Vector3(x, y, z);
  uniforms.uPane.value.set(p.dot(RIGHT), p.dot(UP), wide, high);
}

export const PRECISION = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
precision highp sampler2DShadow;
`;

export const FINISH = `
vec3 finish(vec3 c) {
  // Leave colours alone until they are bright, then roll off so sunlit pink stays pink.
  vec3 over = max(c - 0.72, 0.0);
  c = min(c, 0.72) + 0.28 * (1.0 - exp(-over / 0.28));
  return pow(c, vec3(1.0 / 2.2));
}
`;

const LIGHT = `
uniform vec3 uSunDir, uSunRight, uSunUp, uSun, uAmbient, uBounce, uAir;
uniform vec4 uPane;
uniform float uFog, uNight, uPatch, uGalaxy;
uniform vec3 uGalaxyAt;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowMatrix;
uniform float uShadowTexel;
uniform sampler2DShadow uHeroShadow;
uniform mat4 uHeroMatrix;
uniform vec3 uHeroAt;
uniform vec4 uLampAt[${LAMPS}];
uniform vec3 uLampColor[${LAMPS}];

// A window two panes wide and three high. q runs from -1 to 1 across it.
float panes(vec2 q, vec2 bar, vec2 soft, float dark) {
  vec2 e = smoothstep(vec2(0.0), soft * 2.0, 1.0 + soft - abs(q));
  float down = smoothstep(bar.x, bar.x + soft.x, abs(q.x));
  float over = smoothstep(bar.y, bar.y + soft.y, abs(abs(q.y) - 0.3333));
  return e.x * e.y * mix(1.0, down * over, dark);
}

float shadowAt(vec3 p, vec3 n) {
  vec3 c = (uShadowMatrix * vec4(p + n * 0.09, 1.0)).xyz;
  float s = 1.0;
  if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0 && c.z < 1.0) {
    c.z -= 0.0006;
    float t = uShadowTexel * 2.2;
    s = (texture(uShadow, c) * 2.0
      + texture(uShadow, c + vec3(t, t * 0.4, 0.0)) + texture(uShadow, c + vec3(-t * 0.4, t, 0.0))
      + texture(uShadow, c + vec3(-t, -t * 0.4, 0.0)) + texture(uShadow, c + vec3(t * 0.4, -t, 0.0))) / 6.0;
  }
  #ifndef SELF
  vec3 h = (uHeroMatrix * vec4(p, 1.0)).xyz;
  if (h.x > 0.01 && h.x < 0.99 && h.y > 0.01 && h.y < 0.99 && h.z < 1.0) {
    float q = 0.0045;
    s *= (texture(uHeroShadow, h) * 2.0
      + texture(uHeroShadow, h + vec3(q, q * 0.4, 0.0)) + texture(uHeroShadow, h + vec3(-q * 0.4, q, 0.0))
      + texture(uHeroShadow, h + vec3(-q, -q * 0.4, 0.0)) + texture(uHeroShadow, h + vec3(q * 0.4, -q, 0.0))) / 6.0;
  }
  #endif
  return s;
}

// Sun on a point: some everywhere, more where the window's shape falls.
float sunlight(vec3 p, vec3 n) {
  vec2 q = (vec2(dot(p, uSunRight), dot(p, uSunUp)) - uPane.xy) / uPane.zw;
  return shadowAt(p, n) * (1.0 + uPatch * panes(q, vec2(0.045, 0.028), vec2(0.05, 0.035), 1.0));
}

// How much of the room the hero hides from a point: a ball is close enough.
float underfoot(vec3 p, vec3 n) {
  #ifdef SELF
  return 1.0;
  #else
  vec3 to = uHeroAt - p;
  float d2 = dot(to, to);
  return 1.0 - 0.62 * clamp(max(dot(n, to), 0.0) * 0.16 / (d2 * sqrt(d2) + 0.02), 0.0, 1.0);
  #endif
}

vec3 lamps(vec3 p, vec3 n) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 to = uLampAt[i].xyz - p;
    float d2 = dot(to, to);
    float reach = uLampAt[i].w;
    float fade = max(1.0 - d2 / (reach * reach), 0.0);
    if (fade <= 0.0) continue;
    float facing = max(dot(n, to) / sqrt(d2 + 0.01), 0.0) * 0.8 + 0.2;
    sum += uLampColor[i] * facing * fade * fade / (1.0 + d2 * 0.02);
  }
  return sum;
}

// The nebula, by which way it left the lamp
vec3 galaxy(vec3 p, vec3 n) {
  vec3 d = p - uGalaxyAt;
  float far = length(d);
  d /= far;
  float facing = max(dot(n, -d), 0.0) * 0.85 + 0.15;
  vec2 q = d.xz / (1.0 + abs(d.y)) * 0.5 + vec2(uTime * 0.004, 0.0);
  vec3 a = texture(uTex, vec3(q, ${LAYER.cloud}.0)).rgb;
  vec3 b = texture(uTex, vec3(q.yx * 2.3 + a.rg * 0.35 + 0.31, ${LAYER.cloud}.0)).rgb;
  float thick = smoothstep(0.38, 0.78, a.r * 0.62 + b.g * 0.42);
  vec3 c = mix(vec3(0.16, 0.14, 0.95), vec3(0.86, 0.16, 0.92), smoothstep(0.35, 0.68, b.r));
  c = mix(c, vec3(0.2, 0.75, 1.0), smoothstep(0.6, 0.78, a.g) * 0.7);
  float star = smoothstep(0.955, 0.985, texture(uTex, vec3(q * 3.1, ${LAYER.cloud}.0)).b);
  return (c * thick * thick * 1.7 + vec3(0.7, 0.8, 1.0) * star * 0.9) * facing * smoothstep(1.0, 9.0, far);
}

vec3 haze(vec3 c, vec3 p) {
  float far = length(p - cameraPosition);
  return mix(c, uAir, 1.0 - exp(-pow(far * uFog, 1.6)));
}

// What a shiny thing reflects: floor below, pale ceiling above, the window, and round the
// walls the dark and light of furniture, which is what makes metal look like metal.
vec3 mirror(vec3 d) {
  vec3 c = mix(uBounce, uAmbient * 1.3, smoothstep(-0.4, 0.5, d.y));
  float a = atan(d.x, d.z);
  float things = 0.5 + 0.5 * sin(a * 3.0 + 0.8) * cos(a * 5.0 - 0.6);
  c *= mix(1.0, mix(0.42, 1.55, smoothstep(0.25, 0.75, things)), smoothstep(0.75, 0.1, abs(d.y - 0.05)));
  float f = dot(d, uSunDir);
  if (f > 0.1) {
    vec2 q = vec2(dot(d, uSunRight), dot(d, uSunUp)) / f;
    c += uSun * 9.0 * panes(q / vec2(0.46, 0.66), vec2(0.05, 0.03), vec2(0.14, 0.1), 0.4);
  }
  return c;
}
`;

const PATTERNS = `
uniform sampler2D uRug, uLogos;

// His duvet: hexagons of hand-drawn rings, white down every corner.
float hexes(vec2 p) {
  p /= 11.5;
  const vec2 s = vec2(1.0, 1.7320508);
  const vec2 h = s * 0.5;
  vec4 cell = floor(vec4(p, p - h) / s.xyxy + 0.5);
  vec4 o = vec4(p - cell.xy * s, p - h - cell.zw * s);
  vec2 c = dot(o.xy, o.xy) < dot(o.zw, o.zw) ? o.xy : o.zw;
  float a = atan(c.y, c.x);
  float b = a - floor(a / 1.0471976 + 0.5) * 1.0471976;
  float r = length(c);
  float away = r * cos(b); // 0 in the middle, 0.5 at the edge
  float seam = away * 0.57735 - abs(r * sin(b));
  vec3 wobble = texture(uTex, vec3(p * 0.9, ${LAYER.cloud}.0)).rgb;
  float nib = texture(uTex, vec3(p * 2.7, ${LAYER.cloud}.0)).r;
  float t = away * 16.0 + (wobble.r - 0.5) * 0.9;
  float w = fwidth(away) * 16.0;
  float line = abs(fract(t) - 0.5) * 2.0;
  float ink = 1.0 - smoothstep(0.5 - w, 0.5 + w, line + (nib - 0.5) * 0.5);
  ink *= smoothstep(0.01, 0.01 + fwidth(seam) * 1.5 + 0.004, seam + (nib - 0.5) * 0.05);
  // A white hexagon in the middle of each, and a white line where two meet
  ink *= smoothstep(0.1, 0.11, away) * smoothstep(0.498, 0.49, away);
  return mix(ink, 0.44, smoothstep(0.55, 1.5, w));
}
`;

const WORLD_VERTEX = `
${PRECISION}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
in vec3 position;
in vec3 normal;
in vec4 color;
in vec3 surface;
#ifdef INSTANCED
in mat4 instanceMatrix;
#endif
uniform vec3 uSun, uAmbient, uBounce;
#ifdef STORED
in vec4 sky;    // light from the ceiling, all bounces counted
in vec4 bounce; // sunlight that has bounced at least once
#elif defined(BAKED)
uniform sampler2D uBake;
uniform float uBakeScale;
#endif
out vec3 vWorld;
out vec3 vNormal;
out vec3 vTint;
out vec3 vSurface;
out vec3 vAir; // light from all round
out float vOpen; // how much of the room's light gets here, for shine and the galaxy
flat out int vGlow;
void main() {
  mat4 m = modelMatrix;
  #ifdef INSTANCED
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(m) * normal);
  vTint = pow(color.rgb, vec3(2.2));
  vSurface = surface;
  vGlow = int(color.a * 255.0 + 0.5);
  float up = 0.5 + 0.5 * vNormal.y;
  #ifdef STORED
  // Stored as square roots, so the dim corners get more of the 256 steps
  vec3 lit = sky.rgb * sky.rgb * ${SKY_TOP.toFixed(1)};
  vAir = uAmbient * lit + uSun * bounce.rgb * bounce.rgb * ${BOUNCE_TOP.toFixed(1)};
  vOpen = dot(lit, vec3(1.0 / 3.0));
  #else
  #ifdef BAKED
  float seen = texelFetch(uBake, ivec2(gl_VertexID % ${BAKE_WIDTH}, gl_VertexID / ${BAKE_WIDTH}), 0).r * uBakeScale;
  float open = clamp(seen / max(up, 0.2), 0.0, 1.0);
  // Up by the ceiling even what faces down sees most of a bright room
  float high = smoothstep(34.0, 60.0, vWorld.y);
  vec2 share = vec2(seen + (1.0 - up) * 0.62 * high, (1.0 - up) * mix(0.3, 1.0, open));
  #else
  vec2 share = vec2(up, 1.0 - up);
  #endif
  vAir = uAmbient * share.x + uBounce * share.y;
  vOpen = share.x;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const WORLD_FRAGMENT = `
${PRECISION}
uniform vec3 cameraPosition;
uniform float uTime;
uniform sampler2DArray uTex;
uniform float uGlow[${GLOWS}];
uniform vec3 uZenith, uHorizon;
#ifdef PICTURE
uniform sampler2D uMap;
uniform float uBright;
#endif
${LIGHT}
${PATTERNS}
${FINISH}
const float FUZZ[${LAYERS}] = ${FUZZ_TABLE};
const float GLOSS[${LAYERS}] = ${GLOSS_TABLE};
in vec3 vWorld;
in vec3 vNormal;
in vec3 vTint;
in vec3 vSurface;
in vec3 vAir;
in float vOpen;
flat in int vGlow;
out vec4 pixel;
void main() {
  int layer = int(vSurface.z + 0.5);
  float glow = uGlow[vGlow];
  vec3 g = vec3(1.0);
  vec3 albedo = vTint;
  #ifdef PICTURE
  albedo *= pow(texture(uMap, vSurface.xy).rgb, vec3(2.2));
  #else
  if (layer < ${LAYER.duvet}) g = texture(uTex, vSurface).rgb * 2.0;
  else if (layer == ${LAYER.duvet}) {
    g = texture(uTex, vec3(vSurface.xy * 0.31, ${LAYER.weave}.0)).rgb * 2.0;
    albedo = mix(vTint, vec3(0.04, 0.047, 0.15), hexes(vSurface.xy));
  } else if (layer == ${LAYER.rug}) {
    g = texture(uTex, vec3(vSurface.xy * 21.0, ${LAYER.weave}.0)).rgb * 2.0;
    albedo = pow(texture(uRug, vSurface.xy).rgb, vec3(2.2));
  } else if (layer == ${LAYER.logo}) albedo = pow(texture(uLogos, vSurface.xy).rgb, vec3(2.2));
  else {
    // Outside the window: nothing but weather
    float h = vSurface.y;
    vec3 cloud = texture(uTex, vec3(vSurface.xy * vec2(0.5, 0.7) + vec2(uTime * 0.0012, 0.2), ${LAYER.cloud}.0)).rgb;
    vec3 sky = mix(uHorizon, uZenith, h * 0.85);
    sky = mix(sky, sky + (uSun * 0.35 + uAmbient * 0.3), smoothstep(0.5, 0.72, cloud.r) * 0.8);
    pixel = vec4(finish(sky), 1.0);
    return;
  }
  albedo *= g * g;
  #endif
  vec3 n = normalize(vNormal);
  #ifdef TWOSIDED
  if (!gl_FrontFacing) {
    n = -n;
    albedo = pow(INSIDE, vec3(2.2)) * g * g;
  }
  #endif
  vec3 look = normalize(vWorld - cameraPosition);
  float level = max(dot(-look, n), 0.0);

  float facing = max(dot(n, uSunDir), 0.0);
  float sun = facing > 0.0 ? sunlight(vWorld, n) : 0.0;
  vec3 light = uSun * sun * facing + vAir;
  if (layer == ${LAYER.curtain}) light += uSun * max(dot(-n, uSunDir), 0.0) * 0.55;
  if (uNight > 0.0) light += lamps(vWorld, n) * uNight;
  if (uGalaxy > 0.0) light += galaxy(vWorld, n) * uGalaxy * (0.35 + 0.65 * min(1.0, vOpen * 2.0));
  light *= underfoot(vWorld, n);
  #ifdef SOFT
  light = max(light, uAmbient * 0.9 + uSun * 0.3);
  #endif
  vec3 c = albedo * light;
  #ifdef PICTURE
  c = mix(c, albedo, uBright * (0.45 + 0.4 * uNight));
  #else

  // Cloth has a pale edge where you look along the fibres
  float fuzz = FUZZ[layer];
  if (fuzz > 0.0) {
    float edge = 1.0 - level;
    c += mix(albedo, vec3(0.8), 0.22) * light * fuzz * edge * edge * edge * 0.7;
  }
  #ifdef SHINY
  float gloss = 1.0;
  #else
  float gloss = GLOSS[layer];
  #endif
  if (gloss > 0.0) {
    float edge = 0.04 + 0.6 * pow(1.0 - level, 5.0);
    vec3 seen = mirror(reflect(look, n)) * min(1.0, 0.25 + vOpen * 1.4);
    if (layer == ${LAYER.metal}) c = mix(c, albedo * seen * 1.35, 0.62);
    else c += seen * edge * gloss;
  }

  if (layer == ${LAYER.bulb}) {
    // Bulbs round a sign run in a chase
    float turn = 0.35 + 0.65 * smoothstep(0.35, 0.65, abs(fract(vSurface.x - uTime * 0.9) - 0.5) * 2.0);
    c += vTint * glow * turn * 2.4;
  } else if (layer == ${LAYER.logo}) c = mix(c, albedo * 1.02, min(1.0, glow));
  else c += vTint * g * glow;
  #endif
  pixel = vec4(finish(haze(c, vWorld)), 1.0);
}
`;

export function worldMaterial(uniforms, defines = {}, more = {}) {
  return new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: WORLD_VERTEX,
    fragmentShader: WORLD_FRAGMENT,
    uniforms: { ...uniforms },
    defines,
    ...more,
  });
}

// A surface showing one picture of its own; `bright` is how much of it is a lit screen.
export function pictureMaterial(uniforms, map, bright = 0) {
  const material = worldMaterial(uniforms, { PICTURE: "" });
  material.uniforms.uMap = { value: map };
  material.uniforms.uBright = { value: bright };
  return material;
}

export const LIGHT_CHUNK = LIGHT;

// What the stored light was baked for: how many corners, and a hash of where they are.
export function stamp(geometry) {
  const { array, count } = geometry.attributes.position;
  let hash = 2166136261;
  // The odd offset keeps round numbers off the rounding edge
  for (let i = 0; i < count * 3; i++) hash = Math.imul(hash ^ Math.floor(array[i] * 64 + 0.637), 16777619) >>> 0;
  return { count, hash };
}

// light.webp as raw bytes, or null if it is not there.
export async function loadLight() {
  try {
    const reply = await fetch(new URL("light.webp", import.meta.url));
    if (!reply.ok) return null;
    const picture = await createImageBitmap(await reply.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const canvas = Object.assign(document.createElement("canvas"), { width: picture.width, height: picture.height });
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(picture, 0, 0);
    return ctx.getImageData(0, 0, picture.width, picture.height);
  } catch {
    return null;
  }
}

// Give the room its stored light, one texel a corner: the sky rows, then the bounce rows,
// then a row saying what it was baked for. False means it has to be gathered here instead.
export function useLight(mesh, picture) {
  const { geometry, material } = mesh;
  const { count, hash } = stamp(geometry);
  const rows = Math.ceil(count / BAKE_WIDTH);
  const bytes = picture && new Uint8Array(picture.data.buffer);
  const word = (i) => {
    const at = (rows * 2 * BAKE_WIDTH + i) * 4;
    return bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
  };
  const fits = picture && picture.width === BAKE_WIDTH && picture.height === rows * 2 + 1
    && word(0) === count && word(1) === (hash & 0xffffff) && word(2) === hash >>> 24;
  if (!fits) {
    console.info(`light.webp ${picture ? "was baked for a different room" : "is missing"}: gathering the light here instead (node room/bake/export.mjs, then python room/bake/bake.py)`);
    return false;
  }
  [["sky", 0], ["bounce", rows]].forEach(([name, row]) => geometry.setAttribute(name, new BufferAttribute(bytes.subarray(row * BAKE_WIDTH * 4, (row * BAKE_WIDTH + count) * 4), 4, true)));
  material.defines.STORED = "";
  return true;
}

// Depth only, for casting shadows. Works on the room and on instanced props.
export function castMaterial(defines = {}) {
  return new RawShaderMaterial({
    glslVersion: GLSL3,
    defines,
    side: DoubleSide,
    vertexShader: `${PRECISION}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
in vec3 position;
#ifdef INSTANCED
in mat4 instanceMatrix;
#endif
void main() {
  mat4 m = modelMatrix;
  #ifdef INSTANCED
  m = m * instanceMatrix;
  #endif
  gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
}`,
    fragmentShader: `${PRECISION} out vec4 pixel; void main() { pixel = vec4(1.0); }`,
  });
}

function depthTarget(size) {
  const target = new WebGLRenderTarget(size, size, { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false });
  target.depthTexture = new DepthTexture(size, size, UnsignedIntType);
  target.depthTexture.compareFunction = LessEqualCompare;
  target.depthTexture.minFilter = LinearFilter;
  target.depthTexture.magFilter = LinearFilter;
  return target;
}

const HALF = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

function aim(camera, direction, center, radius) {
  camera.left = -radius;
  camera.right = radius;
  camera.top = radius;
  camera.bottom = -radius;
  camera.near = 0;
  camera.far = radius * 2.4;
  camera.up.set(0, Math.abs(direction.y) > 0.99 ? 0 : 1, Math.abs(direction.y) > 0.99 ? 1 : 0);
  camera.position.copy(center).addScaledVector(direction, radius * 1.2);
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return new Matrix4().copy(HALF).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
}

// `casters` is a scene holding everything solid, already wearing cast materials.
export function drawSunShadow(renderer, uniforms, casters, center, radius, size) {
  const target = depthTarget(size);
  const camera = new OrthographicCamera();
  uniforms.uShadowMatrix.value.copy(aim(camera, uniforms.uSunDir.value, center, radius));
  uniforms.uShadowTexel.value = 1 / size;
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(casters, camera);
  renderer.setRenderTarget(null);
  uniforms.uShadow.value = target.depthTexture;
}

// The one shadow that is redrawn: whatever is in `scene`, in a box about the hero.
export class HeroShadow {
  constructor(uniforms, scene, size = 512) {
    this.uniforms = uniforms;
    this.scene = scene;
    this.target = depthTarget(size);
    this.camera = new OrthographicCamera();
    this.center = new Vector3();
    uniforms.uHeroShadow.value = this.target.depthTexture;
  }

  draw(renderer, x, y, z) {
    this.uniforms.uHeroAt.value.set(x, y + 0.55, z);
    this.center.set(x, y + 0.8, z);
    const radius = 2.2;
    const camera = this.camera;
    const matrix = aim(camera, this.uniforms.uSunDir.value, this.center, radius);
    // Reach far down the light, so the shadow still lands during a high jump
    camera.far = 60;
    camera.updateProjectionMatrix();
    this.uniforms.uHeroMatrix.value.copy(matrix.copy(HALF).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse));
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(null);
  }
}

export class SkyBake {
  constructor(renderer, uniforms, casters, geometry, center, radius, { directions = 96, size = 1024 } = {}) {
    this.renderer = renderer;
    this.uniforms = uniforms;
    this.casters = casters;
    this.center = center;
    this.radius = radius;
    this.total = directions;
    this.done = 0;
    this.camera = new OrthographicCamera();
    this.depth = depthTarget(size);
    const rows = Math.ceil(geometry.attributes.position.count / BAKE_WIDTH);
    this.sum = new WebGLRenderTarget(BAKE_WIDTH, rows, {
      type: HalfFloatType,
      format: RGBAFormat,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
      generateMipmaps: false,
    });
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      uniforms: { uDir: { value: new Vector3() }, uFrom: { value: new Matrix4() }, uDepth: { value: this.depth.depthTexture } },
      vertexShader: `${PRECISION}
uniform vec3 uDir;
uniform mat4 uFrom;
in vec3 position;
in vec3 normal;
out vec3 vAt;
out float vWeight;
void main() {
  vec2 cell = vec2(gl_VertexID % ${BAKE_WIDTH}, gl_VertexID / ${BAKE_WIDTH});
  gl_Position = vec4((cell + 0.5) / vec2(${BAKE_WIDTH}.0, ${rows}.0) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vec3 p = position + normal * 0.16;
  p.y += 0.04;
  vAt = (uFrom * vec4(p, 1.0)).xyz;
  vWeight = max(dot(normal, uDir), 0.0);
}`,
      fragmentShader: `${PRECISION}
uniform sampler2DShadow uDepth;
in vec3 vAt;
in float vWeight;
out vec4 pixel;
void main() { pixel = vec4(vWeight * texture(uDepth, vAt - vec3(0.0, 0.0, 0.0008)), 0.0, 0.0, 0.0); }`,
    });
    // One point per corner. The geometry's own index would draw shared corners several times.
    const cloud = new BufferGeometry();
    for (const key of ["position", "normal"]) cloud.setAttribute(key, geometry.attributes[key]);
    this.points = new Points(cloud, this.material);
    this.points.frustumCulled = false;
    this.scene = new Scene();
    this.scene.add(this.points);
    uniforms.uBake.value = this.sum.texture;
    renderer.setRenderTarget(this.sum);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.setRenderTarget(null);
  }

  // Look from a few more directions. Returns true once all of them are in.
  step(count) {
    const { renderer, material } = this;
    const auto = renderer.autoClear;
    for (let i = 0; i < count && this.done < this.total; i++, this.done++) {
      const y = (this.done + 0.5) / this.total;
      const a = this.done * 2.399963;
      const flat = Math.sqrt(1 - y * y);
      const dir = material.uniforms.uDir.value.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
      material.uniforms.uFrom.value.copy(aim(this.camera, dir, this.center, this.radius));
      renderer.setRenderTarget(this.depth);
      renderer.clear();
      renderer.render(this.casters, this.camera);
      renderer.autoClear = false;
      renderer.setRenderTarget(this.sum);
      renderer.render(this.scene, this.camera);
      renderer.autoClear = auto;
    }
    renderer.setRenderTarget(null);
    // All directions point up, and an open floor should come out as exactly 1.
    this.uniforms.uBakeScale.value = 2 / Math.max(1, this.done);
    if (this.done === this.total) {
      this.depth.dispose();
      this.material.dispose();
      return true;
    }
    return false;
  }
}

