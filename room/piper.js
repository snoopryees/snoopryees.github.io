// Piper, asleep on the bed. She is clay first, then fur: the same skin drawn a couple of
// dozen times, each time a little further out with more of it missing, so what is left
// reads as strands.

import { DoubleSide, Group, InstancedMesh, Matrix4, Mesh, RawShaderMaterial, GLSL3 } from "./vendor/three.js";
import { Kit, paint } from "./kit.js";
import { toGeometry } from "./mesh.js";
import { FINISH, LIGHT_CHUNK, PRECISION, castMaterial, worldMaterial } from "./light.js";
import { LAYER } from "./textures.js";

const SHELLS = 22;
const HAIR = 0.95;

const ball = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
  const k = Math.hypot(a, b, c);
  const g = Math.hypot(a / rx, b / ry, c / rz) || 1e-6;
  return (k * (k - 1)) / g;
};
const pill = (x, y, z, a, b, r0, r1) => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (r0 + (r1 - r0) * t);
};
const melt = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

// She lies along x with her head to the left, resting on her paws.
const HEAD = [-6.2, 3.55, 1.7];

function body(x, y, z) {
  let d = ball(x, y, z, 1.4, 3.2, -0.7, 6.6, 3.8, 4.1);
  d = melt(d, ball(x, y, z, -3.4, 3.1, -0.2, 3.7, 3.4, 3.3), 1.6);
  d = melt(d, ball(x, y, z, 5.2, 2.9, 0.4, 3.9, 3.3, 4), 1.8);
  d = melt(d, pill(x, y, z, [4.4, 1.1, 3.6], [1.8, 0.9, 4.6], 1.25, 1.05), 0.7);
  d = melt(d, pill(x, y, z, [-3.6, 1.1, 2.2], [-6.9, 0.85, 4.5], 1.15, 1.05), 0.6);
  d = melt(d, pill(x, y, z, [-4.8, 1, 0.4], [-8.9, 0.85, 3.5], 1.1, 1.05), 0.6);
  // The tail comes up and curls over her back
  d = melt(d, pill(x, y, z, [7.8, 4.2, -1.6], [8.2, 7, -0.9], 1.25, 1.35), 0.8);
  d = melt(d, pill(x, y, z, [8.2, 7, -0.9], [6.3, 7.9, 0.3], 1.35, 0.95), 0.6);
  return Math.max(d, 0.15 - y);
}

function head(x, y, z) {
  let d = ball(x, y, z, 0, 0.35, 0, 2.75, 2.55, 2.6);
  d = melt(d, ball(x, y, z, 0, -0.55, 2, 1.45, 1.1, 1.35), 0.8);
  d = melt(d, ball(x, y, z, 0, 2.3, 0.35, 1.5, 0.95, 1.3), 0.7);
  return d;
}

const ear = (x, y, z) => ball(x, y, z, 0, -1.5, 0, 0.95, 2.1, 1.35);

const WHITE = paint("#fbf9fb", "felt", 3);
const GREY = paint("#a4a7b4", "felt", 3);
const PALE = paint("#d9d9e2", "felt", 3);

// Two grey spots, one on her left side and one by her tail. Her left ear is grey as well
// and her right one is white.
const SPOTS = [[0.4, 4.1, 2.9, 2.5, 1.9, 2.4], [7, 4.9, 2.3, 1.7, 1.5, 2.2]];
const coat = (x, y, z) => {
  const k = Math.min(...SPOTS.map(([a, b, c, rx, ry, rz]) => Math.hypot((x - a) / rx, (y - b) / ry, (z - c) / rz)));
  return k < 0.88 ? GREY : k < 1 ? PALE : WHITE;
};

// Fur has no light circuit, so that byte says how short it is cut instead. Her face is
// clipped, or nobody would see she is smiling.
const FACE = paint("#fbf9fb", "felt", 3, { glow: 190 });
const mask = (x, y, z) => (Math.hypot(x / 2.5, (y - 0.1) / 1.6) < 1 && z > 1 ? FACE : WHITE);

function clay(lo, hi, step, far, ink) {
  const kit = new Kit(null);
  kit.sculpt(lo, hi, step, far, ink);
  return toGeometry(kit);
}

function furMaterial(uniforms, defines = {}) {
  return new RawShaderMaterial({
    glslVersion: GLSL3,
    side: DoubleSide,
    uniforms: { ...uniforms },
    defines,
    vertexShader: `${PRECISION}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform float uTime;
in vec3 position;
in vec3 normal;
in vec4 color;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vTint;
out vec3 vRest;
out float vUp;
out float vHigh;
void main() {
  float t = float(gl_InstanceID) / ${(SHELLS - 1).toFixed(1)};
  vRest = position;
  vUp = t;
  vHigh = position.y;
  // Hair lies over sideways and sags the further out it gets
  vec3 comb = normalize(normal * 0.9 + vec3(0.28, -0.42, 0.12) + 0.34 * vec3(sin(position.z * 1.7 + position.y), sin(position.x * 1.3), sin(position.y * 1.9 + position.x)));
  vec3 p = position + mix(normal, comb, t * 0.75) * t * (1.0 - color.a) * ${HAIR.toFixed(2)};
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vTint = pow(color.rgb, vec3(2.2));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `${PRECISION}
uniform vec3 cameraPosition;
uniform float uTime;
uniform sampler2DArray uTex;
${LIGHT_CHUNK}
${FINISH}
in vec3 vWorld;
in vec3 vNormal;
in vec3 vTint;
in vec3 vRest;
in float vUp;
in float vHigh;
out vec4 pixel;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
void main() {
  vec3 q = vRest * 6.5;
  vec3 cell = floor(q);
  float strand = hash(cell);
  float clump = texture(uTex, vec3(vRest.xz * 0.11 + vRest.y * 0.07, ${LAYER.cloud}.0)).r;
  strand = strand * 0.6 + clump * 0.75;
  float thick = length(fract(q) - 0.5);
  if (vUp > 0.0 && (strand < vUp || thick > 0.92 - vUp * 0.62)) discard;
  vec3 n = normalize(vNormal);
  float open = 0.42 + 0.58 * smoothstep(0.0, 5.0, vHigh);
  float up = 0.5 + 0.5 * n.y;
  vec3 light = uAmbient * up * open + uBounce * (1.0 - up) * open;
  light += uSun * max(dot(n, uSunDir) * 0.75 + 0.25, 0.0) * sunlight(vWorld + n * 0.8, n);
  if (uNight > 0.0) light += lamps(vWorld, n) * uNight;
  if (uGalaxy > 0.0) light += galaxy(vWorld, n) * uGalaxy;
  // Dark at the roots
  vec3 c = vTint * light * mix(0.5, 1.12, pow(vUp, 0.7));
  pixel = vec4(finish(haze(c, vWorld)), 1.0);
}`,
  });
}

export class Piper {
  constructor(uniforms, { x, y, z, yaw = 0, size = 1 }) {
    this.group = new Group();
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.group.scale.setScalar(size);
    this.size = size;
    const fur = furMaterial(uniforms);
    const plain = worldMaterial(uniforms);
    const furry = (geometry) => {
      const mesh = new InstancedMesh(geometry, fur, SHELLS);
      const m = new Matrix4();
      for (let i = 0; i < SHELLS; i++) mesh.setMatrixAt(i, m);
      mesh.frustumCulled = false;
      return mesh;
    };
    const solid = (build) => {
      const kit = new Kit(null);
      build(kit);
      const mesh = new Mesh(toGeometry(kit), plain);
      mesh.frustumCulled = false;
      return mesh;
    };

    this.trunk = furry(clay([-11, 0, -6.5], [11, 9.6, 7], 0.52, body, coat));
    this.group.add(this.trunk);

    this.head = new Group();
    this.head.position.set(...HEAD);
    this.head.rotation.set(0.1, -0.42, 0.05, "YXZ");
    this.head.add(furry(clay([-3.4, -2.6, -3.2], [3.4, 3.8, 3.9], 0.42, head, mask)));
    this.ears = [-1, 1].map((s) => {
      const one = furry(clay([-1.6, -4, -1.9], [1.6, 1, 1.9], 0.4, ear, s > 0 ? GREY : WHITE));
      one.position.set(s * 2.5, 1.7, -0.2);
      one.rotation.set(0.1, 0, s * 0.34);
      this.head.add(one);
      return one;
    });
    const dark = paint("#2a2430", "plastic", 2);
    this.face = solid((k) => {
      k.ball(0, -0.1, 3.6, 0.72, 0.52, 0.5, dark, { rows: 9, cols: 14 });
      for (const s of [-1, 1]) {
        // Shut, and pleased about it
        k.tube(Array.from({ length: 9 }, (_, i) => {
          const a = (i / 8) * Math.PI;
          const x = s * 1.25 + Math.cos(a) * 0.62;
          return [x, 0.72 - Math.sin(a) * 0.42, 3.08 - x * x * 0.16];
        }), 0.17, 7, dark, { ends: true });
        k.ball(s * 1.95, -0.25, 2.62, 0.55, 0.38, 0.3, paint("#f7a9bd", "felt", 2), { rows: 7, cols: 11 });
        k.tube(Array.from({ length: 7 }, (_, i) => {
          const a = Math.PI + (i / 6) * Math.PI;
          return [s * 0.4 + Math.cos(a) * 0.4, -0.78 + Math.sin(a) * 0.3, 3.55];
        }), 0.12, 6, dark, { ends: true });
      }
    });
    this.head.add(this.face);
    this.group.add(this.head);
    this.group.updateMatrixWorld(true);
    this.perk = 0;
    this.next = 4;
  }

  // A plain stand-in, for the shadow and for the air light on the duvet under her
  shade() {
    const cast = castMaterial();
    return [this.trunk, ...this.head.children.filter((c) => c.isInstancedMesh)].map((m) => {
      const mesh = new Mesh(m.geometry, cast);
      mesh.matrixAutoUpdate = false;
      m.updateWorldMatrix(true, false);
      mesh.matrix.copy(m.matrixWorld);
      mesh.matrixWorldNeedsUpdate = true;
      mesh.frustumCulled = false;
      return mesh;
    });
  }

  pet() {
    this.perk = 1;
  }

  update(time, dt) {
    const breath = Math.sin(time * 1.35);
    this.trunk.scale.set(1, 1 + breath * 0.018, 1 + breath * 0.01);
    this.head.position.y = HEAD[1] + breath * 0.05 + this.perk * 0.4;
    this.head.rotation.z = 0.05 + Math.sin(time * 0.4) * 0.015 + Math.sin(time * 9) * 0.05 * this.perk;
    this.perk = Math.max(0, this.perk - dt * 0.35);
    // An ear flicks now and then
    if (time > this.next + 0.5) this.next = time + 3 + ((time * 7.3) % 5);
    const flick = Math.max(0, Math.sin(Math.max(0, Math.min(1, (time - this.next) / 0.5)) * Math.PI * 3)) * 0.35;
    this.ears[0].rotation.z = -0.34 - flick - this.perk * 0.25;
    this.ears[1].rotation.z = 0.34 + this.perk * 0.25;
  }
}
