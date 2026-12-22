// Everything beyond the edge of town, laid out the way it sits from Richmond: the North
// Shore mountains across the water, the Lions left of centre, Mount Baker behind you.

import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  DoubleSide,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  RawShaderMaterial,
  RepeatWrapping,
} from "./vendor/three.js";
import { dice } from "./kit.js";
import { FINISH, PRECISION, SKY } from "./light.js";

const shader = (options) => new RawShaderMaterial({ glslVersion: GLSL3, ...options });

// Clouds are painted once onto a strip that wraps the horizon: red is how lit a puff is,
// alpha is where the cloud is. The sky shader gives them the hour's colours.
const STRIP = { w: 4096, h: 768, top: 0.62 };

function paintClouds() {
  const { w, h } = STRIP;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rnd = dice(41);
  // Everything is sized in degrees of sky, then stretched to the strip.
  const dx = w / 360;
  const dy = h / ((STRIP.top * 180) / Math.PI);
  const banks = [];
  for (let i = 0; i < 17; i++) banks.push({ at: ((i + rnd() * 0.7) / 17) * 360, base: 5.2 + rnd() * 2.6, wide: 9 + rnd() * 11, tall: 3.4 + rnd() * 3.4 });
  for (let i = 0; i < 12; i++) banks.push({ at: ((i + rnd() * 0.8) / 12) * 360, base: 14 + rnd() * 11, wide: 5 + rnd() * 9, tall: 1.8 + rnd() * 2.4 });
  for (const bank of banks) {
    const puffs = [];
    // A few humps, each a heap of puffs: big at the bottom, small on top
    const humps = 2 + Math.floor(rnd() * 3);
    for (let m = 0; m < humps; m++) {
      const mid = (m / Math.max(1, humps - 1) - 0.5) * 1.25 * bank.wide + (rnd() - 0.5) * 2;
      const peak = bank.tall * (0.55 + 0.6 * rnd()) * (1 - Math.abs(mid / bank.wide) * 0.6);
      for (let i = 0; i < 26; i++) {
        const t = Math.pow(rnd(), 1.4);
        const r = peak * (0.46 - 0.26 * t) * (0.8 + rnd() * 0.5);
        puffs.push({ x: mid + (rnd() - 0.5) * peak * 2.5 * (1 - t * 0.75), up: t * (peak - r * 0.6), r });
      }
    }
    puffs.sort((p, q) => q.up - p.up);
    const most = Math.max(...puffs.map((p) => p.up + p.r));
    for (const shift of [-360, 0, 360]) {
      const x0 = (bank.at + shift) * dx;
      const base = h - bank.base * dy;
      if (x0 < -bank.wide * 2 * dx || x0 > w + bank.wide * 2 * dx) continue;
      for (const p of puffs) {
        const cx = x0 + p.x * dx;
        const cy = base - p.up * dy;
        const tone = 0.52 + 0.4 * ((p.up + p.r * 0.5) / most);
        const g = ctx.createLinearGradient(0, cy - p.r * dy, 0, cy + p.r * dy);
        g.addColorStop(0, `rgb(${Math.round(255 * Math.min(1, tone + 0.13))},0,0)`);
        g.addColorStop(0.5, `rgb(${Math.round(255 * tone)},0,0)`);
        g.addColorStop(1, `rgb(${Math.round(255 * (tone - 0.13))},0,0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, p.r * dx, p.r * dy, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Undersides thin out instead of ending in a row of circles
      const fade = ctx.createLinearGradient(0, base - bank.tall * 0.2 * dy, 0, base + bank.tall * 0.42 * dy);
      fade.addColorStop(0, "rgba(0,0,0,0)");
      fade.addColorStop(1, "rgba(0,0,0,1)");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = fade;
      ctx.fillRect(x0 - bank.wide * 1.6 * dx, base - bank.tall * 0.2 * dy, bank.wide * 3.2 * dx, bank.tall * 1.4 * dy);
      ctx.globalCompositeOperation = "source-over";
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

export function makeSky(uniforms) {
  const geometry = new BufferGeometry();
  const c = [-1, 1];
  const points = [];
  for (const x of c) for (const y of c) for (const z of c) points.push(x, y, z);
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  geometry.setIndex([0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]);
  const mesh = new Mesh(
    geometry,
    shader({
      side: DoubleSide,
      depthWrite: false,
      uniforms: { ...uniforms, uClouds: { value: paintClouds() } },
      vertexShader: `${PRECISION}
uniform mat4 viewMatrix, projectionMatrix;
in vec3 position;
out vec3 vRay;
void main() {
  vRay = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`,
      fragmentShader: `${PRECISION}
uniform sampler2D uClouds;
uniform vec3 uAmbient;
uniform float uStars, uTime, uNight;
${SKY}
${FINISH}
in vec3 vRay;
out vec4 pixel;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
void main() {
  vec3 d = normalize(vRay);
  vec3 c = skyAt(d);
  if (uStars > 0.0) {
    vec3 cell = floor(d * 130.0);
    float pick = hash(cell);
    float spark = smoothstep(0.42, 0.0, length(fract(d * 130.0) - 0.5));
    float twinkle = 0.75 + 0.25 * sin(uTime * 2.0 + pick * 900.0);
    c += step(0.988, pick) * spark * twinkle * uStars * smoothstep(0.02, 0.25, d.y) * vec3(0.85, 0.9, 1.0);
    float moon = dot(d, uSunDir);
    c = mix(c, vec3(1.0, 0.97, 0.88), smoothstep(0.9992, 0.9994, moon) * uStars);
    c += vec3(0.35, 0.42, 0.7) * pow(max(moon, 0.0), 260.0) * uStars * 0.6;
  }
  vec2 at = vec2(atan(d.x, -d.z) / 6.2831853 + 0.5 + uTime * 0.00035, clamp(asin(clamp(d.y, 0.0, 1.0)) / ${STRIP.top}, 0.0, 1.0));
  vec4 cloud = textureLod(uClouds, at, 0.0);
  float lit = cloud.r;
  vec3 bright = uSun * 0.56 + uAmbient * 0.5;
  vec3 dark = uAmbient * 0.62 + uHorizon * 0.26;
  vec3 body = mix(dark, bright, smoothstep(0.42, 0.98, lit));
  float show = cloud.a * mix(0.94, 0.45, uStars);
  c = mix(c, mix(body, skyAt(d), 0.12), show);
  pixel = vec4(finish(c), 1.0);
}`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 10; // after everything solid, so hidden sky is never shaded
  return mesh;
}

// A ridge line is a base height plus named peaks: [degrees from north, height, spread].
const RIDGES = [
  {
    // Behind: the Lions, Crown and Cathedral
    far: 820, base: 40, haze: 0.44, snow: 58, seed: 5,
    peaks: [[-58, 40, 9], [-44, 52, 6], [-30, 46, 7], [-15.6, 74, 1.15], [-12.7, 70, 1.05], [-14, 40, 6], [-3, 62, 3.4], [1.5, 54, 2.2], [13, 58, 5], [25, 72, 4], [30, 58, 4], [44, 66, 7], [60, 52, 9], [78, 44, 10]],
  },
  {
    // In front: Cypress, Hollyburn, Grouse, Fromme, Seymour
    far: 640, base: 16, haze: 0.27, snow: 46, seed: 9,
    peaks: [[-70, 22, 12], [-47, 40, 7], [-33, 44, 7], [-22, 36, 6], [3, 46, 6.5], [10, 40, 5], [19, 37, 5], [35, 47, 7], [47, 34, 8], [66, 28, 12], [88, 20, 14]],
  },
  {
    // The treed shore
    far: 500, base: 6, haze: 0.16, snow: 999, seed: 13,
    peaks: [[-75, 8, 16], [-52, 10, 9], [-30, 8, 10], [-8, 9, 8], [14, 11, 10], [34, 8, 9], [55, 12, 12], [80, 8, 12]],
  },
];

export function makeMountains(uniforms) {
  const position = [];
  const tone = [];
  const index = [];
  const rows = 9;
  for (const ridge of RIDGES) {
    const rnd = dice(ridge.seed);
    const wobble = Array.from({ length: 720 }, () => rnd() - 0.5);
    const rough = (deg, k) => {
      const x = (deg + 180) * k;
      const i = Math.floor(x);
      const f = x - i;
      const s = f * f * (3 - 2 * f);
      return wobble[((i % 720) + 720) % 720] * (1 - s) + wobble[(((i + 1) % 720) + 720) % 720] * s;
    };
    const height = (deg) => {
      let h = 0;
      for (const [at, tall, spread] of ridge.peaks) {
        const d = Math.abs(deg - at) / spread;
        h = Math.max(h, tall * Math.exp(-Math.pow(d, 1.5) * 0.8));
      }
      return ridge.base + h + rough(deg, 0.9) * 7 + rough(deg, 2.3) * 4;
    };
    const from = -118;
    const to = 118;
    const steps = 170;
    const start = position.length / 3;
    for (let i = 0; i <= steps; i++) {
      const deg = from + ((to - from) * i) / steps;
      const tall = height(deg) * Math.min(1, (118 - Math.abs(deg)) / 14);
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        const gully = rough(deg + t * 3, 1.7) * 46 * Math.sin(t * Math.PI);
        const r = ridge.far - 120 * (1 - t) + gully;
        const y = -3 + (tall + 3) * Math.pow(t, 0.92) + (j === rows ? 0 : rough(deg * 1.3 + j * 31, 1.9) * 7 * t);
        const a = (deg * Math.PI) / 180;
        position.push(Math.sin(a) * r, y, -Math.cos(a) * r);
        tone.push(ridge.haze, ridge.snow + rough(deg * 2 + j * 17, 2.7) * 16, ridge.seed);
      }
    }
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < rows; j++) {
        const o = start + i * (rows + 1) + j;
        index.push(o, o + rows + 1, o + rows + 2, o, o + rows + 2, o + 1);
      }
    }
  }
  // Mount Baker, alone to the south-east
  const baker = position.length / 3;
  const a0 = (138 * Math.PI) / 180;
  const cx = Math.sin(a0) * 860;
  const cz = -Math.cos(a0) * 860;
  position.push(cx, 92, cz);
  tone.push(0.66, 26, 1);
  const rnd = dice(3);
  for (const [r, y] of [[24, 74], [70, 44], [150, 14], [260, -3]]) {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      const rr = r * (0.88 + rnd() * 0.24);
      position.push(cx + Math.sin(a) * rr, y + (rnd() - 0.5) * r * 0.05, cz + Math.cos(a) * rr);
      tone.push(0.66, 24 + rnd() * 10, 1);
    }
  }
  for (let k = 0; k < 14; k++) {
    index.push(baker, baker + 1 + k, baker + 1 + ((k + 1) % 14));
    for (let j = 0; j < 3; j++) {
      const o = baker + 1 + j * 14;
      const n = (k + 1) % 14;
      index.push(o + k, o + 14 + k, o + 14 + n, o + k, o + 14 + n, o + n);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("tone", new BufferAttribute(new Float32Array(tone), 3));
  geometry.setIndex(index);
  const mesh = new Mesh(
    geometry,
    shader({
      side: DoubleSide,
      uniforms,
      vertexShader: `${PRECISION}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
in vec3 position;
in vec3 tone;
out vec3 vWorld;
out vec3 vTone;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vTone = tone;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`,
      fragmentShader: `${PRECISION}
uniform vec3 cameraPosition, uAmbient;
uniform float uNight;
${SKY}
${FINISH}
in vec3 vWorld;
in vec3 vTone;
out vec4 pixel;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 ray = vWorld - cameraPosition;
  if (dot(n, ray) > 0.0) n = -n;
  float trees = smoothstep(14.0, 40.0, vWorld.y);
  vec3 rock = mix(vec3(0.050, 0.120, 0.115), vec3(0.120, 0.165, 0.235), trees);
  float snow = smoothstep(vTone.y - 1.5, vTone.y + 2.5, vWorld.y + n.y * 12.0 - 5.0);
  vec3 base = mix(rock, vec3(0.80, 0.86, 0.94), snow);
  vec3 c = base * (uSun * (max(dot(n, uSunDir), 0.0) * 0.95 + 0.03) + uAmbient * (0.52 + 0.35 * n.y));
  vec3 d = normalize(ray);
  c = mix(c, mix(uHorizon, uZenith, 0.42), vTone.x * mix(1.0, 0.82, uNight));
  // After dark, house lights along the shore.
  if (uNight > 0.3 && vTone.z > 8.0) {
    float deg = degrees(atan(vWorld.x, -vWorld.z));
    vec2 cell = floor(vec2(deg * 6.0, vWorld.y * 1.1));
    vec2 f = fract(vec2(deg * 6.0, vWorld.y * 1.1)) - 0.5;
    float low = smoothstep(17.0, 3.0, vWorld.y);
    float homes = step(1.0 - 0.34 * low, hash(cell)) * smoothstep(0.42, 0.1, length(f));
    c += vec3(1.0, 0.72, 0.4) * homes * 0.7 * smoothstep(0.3, 1.0, uNight);
  }
  pixel = vec4(finish(c), 1.0);
}`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

export function makeWater(uniforms, shoreZ) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([-900, -0.5, shoreZ, 900, -0.5, shoreZ, 900, -0.5, -640, -900, -0.5, -640]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return new Mesh(
    geometry,
    shader({
      uniforms,
      vertexShader: `${PRECISION}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
in vec3 position;
out vec3 vWorld;
void main() { vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${PRECISION}
uniform vec3 cameraPosition, uAmbient;
uniform float uTime, uNight;
uniform sampler2DArray uTex;
${SKY}
${FINISH}
in vec3 vWorld;
out vec4 pixel;
void main() {
  vec3 ray = normalize(vWorld - cameraPosition);
  float far = length(vWorld - cameraPosition);
  vec2 p = vWorld.xz * vec2(0.034, 0.074);
  float a = texture(uTex, vec3(mat2(0.83, 0.55, -0.55, 0.83) * p + uTime * vec2(0.010, 0.016), 0.0)).r;
  float b = texture(uTex, vec3(mat2(0.62, -0.78, 0.78, 0.62) * p * 1.9 - uTime * vec2(0.013, 0.009), 0.0)).r;
  float swell = texture(uTex, vec3(p * 0.13 + uTime * 0.002, 0.0)).r;
  float w = ((a + b - 1.0) * 6.5 + (swell - 0.5) * 3.0) * exp(-far * 0.006);
  vec3 n = normalize(vec3(w * 0.5, 1.0, w));
  vec3 up = reflect(ray, n);
  up.y = abs(up.y);
  float rim = 0.18 + 0.82 * pow(1.0 - max(dot(-ray, n), 0.0), 4.0);
  vec3 deep = vec3(0.045, 0.13, 0.17) * (uAmbient + uSun * 0.35);
  vec3 c = mix(deep, skyAt(up) * 0.92, clamp(rim, 0.0, 1.0));
  c += uSun * smoothstep(0.62, 0.95, w * 0.5 + 0.5) * 0.10 * exp(-far * 0.006);
  pixel = vec4(finish(c), 1.0);
}`,
    }),
  );
}

// Loose petals. Nothing is simulated: each one's path is a formula of its own number and
// the time, wrapped to a box that travels with the camera.
export function makePetals(uniforms, count) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([0, -0.55, 0, 0.3, -0.12, 0, 0.36, 0.22, 0, 0.17, 0.5, 0, 0, 0.36, 0, -0.17, 0.5, 0, -0.36, 0.22, 0, -0.3, -0.12, 0]), 3));
  geometry.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 4, 5, 6, 4, 6, 7, 4, 7, 0]);
  const rnd = dice(17);
  geometry.setAttribute("seed", new InstancedBufferAttribute(new Float32Array(Array.from({ length: count * 4 }, () => rnd())), 4));
  geometry.instanceCount = count;
  const mesh = new Mesh(
    geometry,
    shader({
      side: DoubleSide,
      uniforms: { ...uniforms, uAround: { value: [0, 0, 0] } },
      vertexShader: `${PRECISION}
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 uAround, cameraPosition;
uniform float uTime;
in vec3 position;
in vec4 seed;
out float vShade;
void main() {
  vec3 box = vec3(76.0, 21.0, 76.0);
  float fall = uTime * (0.55 + seed.w * 0.5);
  vec3 p = seed.xyz * box + vec3(uTime * (0.7 + seed.y * 0.5), -fall, uTime * 0.22);
  p.x += sin(uTime * 0.9 + seed.w * 40.0) * 0.8;
  p.z += cos(uTime * 0.7 + seed.x * 40.0) * 0.8;
  vec3 low = vec3(uAround.x - box.x * 0.5, 0.0, uAround.z - box.z * 0.5);
  p = low + mod(p - low, box);
  float a = uTime * (1.2 + seed.x * 2.0) + seed.y * 6.28;
  float b = uTime * (0.9 + seed.z * 1.6) + seed.w * 6.28;
  // One drifting past the lens would fill the screen, so they shrink away as they get close
  vec3 q = position * (0.15 + 0.08 * seed.w) * smoothstep(1.5, 7.0, distance(p, cameraPosition));
  q = vec3(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a), 0.0);
  q = vec3(q.x, q.y * cos(b), q.y * sin(b));
  vShade = 0.72 + 0.28 * abs(cos(b));
  gl_Position = projectionMatrix * viewMatrix * vec4(p + q, 1.0);
}`,
      fragmentShader: `${PRECISION}
uniform vec3 uSun, uAmbient;
${FINISH}
in float vShade;
out vec4 pixel;
void main() { pixel = vec4(finish(vec3(0.92, 0.47, 0.64) * vShade * max(uSun * 0.42 + uAmbient * 0.6, vec3(0.42))), 1.0); }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

export { BackSide };
