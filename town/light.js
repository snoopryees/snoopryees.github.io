// How the town is lit.
//
//   Sun    one shadow map, drawn once, because nothing solid ever moves. The hero gets a
//          small one that follows along, plus a soft dark patch underfoot.
//   Sky    gathered per corner when the town loads: draw the town's depth from about a
//          hundred points in the sky, and count how many of them each corner can see. That
//          is what puts the soft dark under eaves and between letters.
//   Signs  real point lights, off until somebody visits.
//
// Everything in the town shares the uniforms below, so moving the clock is one write.

import {
  AddEquation,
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
  NoBlending,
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
import { LAYER } from "./textures.js";

export const LAMPS = 15;
export const GLOWS = 16;
const BAKE_WIDTH = 1024;

export function makeUniforms() {
  return {
    uTime: { value: 0 },
    uTex: { value: null },
    uSunDir: { value: new Vector3(-0.55, 0.62, 0.56).normalize() },
    uSun: { value: new Color() },
    uZenith: { value: new Color() },
    uHorizon: { value: new Color() },
    uAmbient: { value: new Color() },
    uBounce: { value: new Color() },
    uFog: { value: 0.0021 },
    uStars: { value: 0 },
    uNight: { value: 0 },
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

export const PRECISION = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
precision highp sampler2DShadow;
`;

// The sky's colour in any direction. Fog uses it too, so far things melt into the sky
// that is actually behind them.
export const SKY = `
uniform vec3 uSunDir, uSun, uZenith, uHorizon;
vec3 skyAt(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-h * 3.6));
  float s = max(dot(normalize(vec3(d.x, d.y * 0.7, d.z)), uSunDir), 0.0);
  return c + uSun * (0.05 * pow(s, 5.0) + 0.10 * pow(s, 48.0));
}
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
uniform vec3 uAmbient, uBounce;
uniform float uFog, uNight;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowMatrix;
uniform float uShadowTexel;
uniform sampler2DShadow uHeroShadow;
uniform mat4 uHeroMatrix;
uniform vec3 uHeroAt;
uniform vec4 uLampAt[${LAMPS}];
uniform vec3 uLampColor[${LAMPS}];

float sunlight(vec3 p, vec3 n) {
  vec3 c = (uShadowMatrix * vec4(p + n * 0.09, 1.0)).xyz;
  if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z >= 1.0) return 1.0;
  c.z -= 0.0006;
  float t = uShadowTexel * 1.7;
  float s = (texture(uShadow, c) * 2.0
    + texture(uShadow, c + vec3(t, t * 0.4, 0.0)) + texture(uShadow, c + vec3(-t * 0.4, t, 0.0))
    + texture(uShadow, c + vec3(-t, -t * 0.4, 0.0)) + texture(uShadow, c + vec3(t * 0.4, -t, 0.0))) / 6.0;
  // The map stops at the edge of town, so let shade run out before it does
  s = mix(s, 1.0, smoothstep(62.0, 72.0, max(abs(p.x), abs(p.z))));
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

// How much of the sky the hero hides from a point: a ball is close enough.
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
    sum += uLampColor[i] * facing * fade * fade / (1.0 + d2 * 0.055);
  }
  return sum;
}

vec3 haze(vec3 c, vec3 p) {
  vec3 ray = p - cameraPosition;
  float far = length(ray);
  float f = 1.0 - exp(-pow(far * uFog, 1.6));
  vec3 d = ray / far;
  return mix(c, skyAt(normalize(vec3(d.x, max(d.y, 0.015), d.z))), f);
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
#ifdef BAKED
uniform sampler2D uBake;
uniform float uBakeScale;
#endif
out vec3 vWorld;
out vec3 vNormal;
out vec3 vTint;
out vec3 vSurface;
out vec2 vSky;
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
  #ifdef BAKED
  float seen = texelFetch(uBake, ivec2(gl_VertexID % ${BAKE_WIDTH}, gl_VertexID / ${BAKE_WIDTH}), 0).r * uBakeScale;
  float open = clamp(seen / max(up, 0.2), 0.0, 1.0);
  vSky = vec2(seen, (1.0 - up) * mix(0.3, 1.0, open));
  #else
  vSky = vec2(up, 1.0 - up);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const WORLD_FRAGMENT = `
${PRECISION}
uniform vec3 cameraPosition;
uniform sampler2DArray uTex;
uniform float uGlow[${GLOWS}];
#ifdef PICTURE
uniform sampler2D uMap;
uniform float uBright;
#endif
${SKY}
${LIGHT}
${FINISH}
in vec3 vWorld;
in vec3 vNormal;
in vec3 vTint;
in vec3 vSurface;
in vec2 vSky;
flat in int vGlow;
out vec4 pixel;
void main() {
  #ifdef PICTURE
  vec4 grain = vec4(0.5);
  vec3 g = vec3(1.0);
  vec3 albedo = pow(texture(uMap, vSurface.xy).rgb, vec3(2.2)) * vTint;
  #else
  vec4 grain = texture(uTex, vSurface);
  vec3 g = grain.rgb * 2.0;
  vec3 albedo = vTint * g * g;
  #endif
  vec3 n = normalize(vNormal);
  #ifdef TWOSIDED
  if (!gl_FrontFacing) {
    n = -n;
    albedo = pow(INSIDE, vec3(2.2)) * g * g;
  }
  #endif
  float facing = max(dot(n, uSunDir), 0.0);
  float sun = facing > 0.0 ? facing * sunlight(vWorld, n) : 0.0;
  vec3 light = uSun * sun + uAmbient * vSky.x + uBounce * vSky.y;
  if (uNight > 0.0) light += lamps(vWorld, n) * uNight;
  light *= underfoot(vWorld, n);
  #ifdef SOFT
  light = max(light, uAmbient * 0.9 + uSun * 0.3);
  #endif
  vec3 c = albedo * light;
  #ifdef PICTURE
  c = mix(c, albedo, uBright * (0.45 + 0.4 * uNight));
  #endif
  #ifdef SHINY
  vec3 look = normalize(vWorld - cameraPosition);
  vec3 bounceDir = reflect(look, n);
  float edge = 0.05 + 0.5 * pow(1.0 - max(dot(-look, n), 0.0), 4.0);
  c = mix(c, skyAt(bounceDir), edge) + uSun * pow(max(dot(bounceDir, uSunDir), 0.0), 90.0) * 0.8 * sun;
  #endif

  int layer = int(vSurface.z + 0.5);
  if (layer == ${LAYER.glass} || layer == ${LAYER.windows}) {
    vec3 ray = normalize(vWorld - cameraPosition);
    float rim = 0.12 + 0.6 * pow(1.0 - max(dot(-ray, n), 0.0), 3.0);
    float pane = layer == ${LAYER.glass} ? 1.0 : step(grain.r, 0.45);
    c = mix(c, skyAt(reflect(ray, n)) * (0.35 + 0.65 * vSky.x * 2.0), rim * pane);
  }

  float glow = uGlow[vGlow];
  if (layer == ${LAYER.windows} || layer == ${LAYER.glass}) c += vec3(1.0, 0.62, 0.28) * grain.a * glow * (layer == ${LAYER.glass} ? 0.75 : 0.9);
  else c += vTint * g * glow;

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

// Depth only, for casting shadows. Works on the town mesh and on instanced props.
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
    this.points = new Points(geometry, this.material);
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
    // Half of all directions point up, and an open floor should come out as exactly 1.
    this.uniforms.uBakeScale.value = 2 / Math.max(1, this.done);
    if (this.done === this.total) {
      this.depth.dispose();
      this.material.dispose();
      return true;
    }
    return false;
  }
}

export { NoBlending };
