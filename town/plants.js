// Blossom, needles and grass are flat cards cut from one small painted sheet. Each card is
// lit as if it belonged to a round canopy, which is what makes a few dozen of them read as
// one soft tree.

import {
  BufferAttribute,
  CanvasTexture,
  DoubleSide,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RawShaderMaterial,
} from "./vendor/three.js";
import { dice, hex, paint } from "./kit.js";
import { FINISH, LIGHT_CHUNK, PRECISION, SKY } from "./light.js";

const CELL = 128;
const SHEET = { blossom: 0, tuft: 1, leaf: 2, reed: 3 };

function paintSheet() {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * 4;
  canvas.height = CELL;
  const ctx = canvas.getContext("2d");
  const rnd = dice(23);
  const cell = (i, draw) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(i * CELL + 1, 1, CELL - 2, CELL - 2);
    ctx.clip();
    ctx.translate(i * CELL + CELL / 2, CELL / 2);
    draw();
    ctx.restore();
  };
  cell(SHEET.blossom, () => {
    const flowers = [];
    for (let i = 0; i < 34; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * CELL * 0.37;
      flowers.push([Math.cos(a) * r, Math.sin(a) * r, 9 + rnd() * 6, rnd() * 6, 190 + rnd() * 65]);
    }
    for (const [x, y, size, turn, tone] of flowers) {
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      for (let k = 0; k < 5; k++) {
        const a = turn + (k / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * size * 0.55, y + Math.sin(a) * size * 0.55, size * 0.58, size * 0.42, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgb(150,120,130)";
      ctx.beginPath();
      ctx.arc(x, y, size * 0.17, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  cell(SHEET.tuft, () => {
    for (let i = 0; i < 17; i++) {
      const x = (rnd() - 0.5) * CELL * 0.6;
      const lean = x * 0.55 + (rnd() - 0.5) * 26;
      const tall = CELL * (0.45 + rnd() * 0.5);
      const tone = 150 + rnd() * 105;
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      ctx.beginPath();
      ctx.moveTo(x - 4, CELL / 2);
      ctx.quadraticCurveTo(x - 2 + lean * 0.3, CELL / 2 - tall * 0.6, x + lean, CELL / 2 - tall);
      ctx.quadraticCurveTo(x + 3 + lean * 0.3, CELL / 2 - tall * 0.6, x + 4, CELL / 2);
      ctx.fill();
    }
  });
  cell(SHEET.leaf, () => {
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * CELL * 0.38;
      const tone = 160 + rnd() * 95;
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r, Math.sin(a) * r, 11, 5.5, rnd() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  cell(SHEET.reed, () => {
    for (let i = 0; i < 9; i++) {
      const x = (rnd() - 0.5) * CELL * 0.7;
      const tall = CELL * (0.6 + rnd() * 0.38);
      ctx.strokeStyle = "rgb(200,200,200)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, CELL / 2);
      ctx.lineTo(x + (rnd() - 0.5) * 18, CELL / 2 - tall);
      ctx.stroke();
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, CELL / 2 - tall + 6);
      ctx.lineTo(x, CELL / 2 - tall + 30);
      ctx.stroke();
    }
  });
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  return texture;
}

const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const norm = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};

export class Garden {
  constructor() {
    this.cards = [];
    this.random = dice(31);
  }

  // `right` and `up` carry the card's size as well as its direction.
  card(at, right, up, normal, rgb, sheet, sway) {
    this.cards.push([...at, sway, ...right, SHEET[sheet], ...up, 0, ...normal, 0, ...rgb.map((v) => v / 255), 0]);
  }

  puff(center, r, canopy, count, size, low, high, sheet = "blossom") {
    const rnd = this.random;
    for (let i = 0; i < count; i++) {
      // Even spread over the ball, thinned at the bottom where nobody looks
      const y = 1 - ((i + 0.5) / count) * 1.72;
      const a = i * 2.399963 + rnd();
      const f = Math.sqrt(Math.max(0, 1 - y * y));
      const out = [Math.cos(a) * f, y, Math.sin(a) * f];
      const at = center.map((c, k) => c + out[k] * r * (0.72 + rnd() * 0.3));
      const whole = norm([at[0] - canopy[0], (at[1] - canopy[1]) * 1.3, at[2] - canopy[2]]);
      const normal = norm(out.map((v, k) => v * 0.55 + whole[k] * 0.6 + (k === 1 ? 0.16 : 0)));
      const face = norm([out[0] + (rnd() - 0.5) * 0.9, out[1] * 0.28 + (rnd() - 0.5) * 0.45, out[2] + (rnd() - 0.5) * 0.9]);
      const side = norm([face[2], 0, -face[0]]);
      const over = [face[1] * side[2], face[2] * side[0] - face[0] * side[2], -face[1] * side[0]];
      const s = size * (0.82 + rnd() * 0.4);
      const spin = rnd() * 6.28;
      const c = Math.cos(spin) * s;
      const d = Math.sin(spin) * s;
      const height = (at[1] - (canopy[1] - r * 1.6)) / (r * 3.4);
      const tone = Math.max(0, Math.min(1, height * 0.75 + normal[1] * 0.25 + (rnd() - 0.5) * 0.22));
      this.card(at, side.map((v, k) => v * c + over[k] * d), side.map((v, k) => -v * d + over[k] * c), normal, lerp(low, high, tone), sheet, 0.05);
    }
  }

  cherry(kit, x, z, size = 1, { y = 0, lean = 0 } = {}) {
    const rnd = this.random;
    const bark = paint("#5a4348", "bark", 1.6);
    const low = hex("#d4648f");
    const high = hex("#ffd6e6");
    const turn = rnd() * 6.28;
    kit.at(x, y, z, turn, (k) => {
      const top = [lean, 2.5 * size, 0];
      k.tube([[0, -0.1, 0], [0.12 * size, 0.9 * size, 0.05], [top[0], top[1], top[2]]], 0.24 * size, 6, bark);
      k.drum(0, -0.05, 0, 0.42 * size, 0.22 * size, 0.5 * size, 6, bark, { open: true });
      const crown = [lean, 4.9 * size, 0];
      const arms = 5 + Math.floor(rnd() * 2);
      const centers = [[crown[0], crown[1] + 0.95 * size, crown[2]]];
      for (let i = 0; i < arms; i++) {
        const a = (i / arms) * 6.283 + rnd() * 0.5;
        const reach = (1.75 + rnd() * 0.65) * size;
        const end = [top[0] + Math.cos(a) * reach, (4.05 + rnd() * 1.15) * size, top[2] + Math.sin(a) * reach];
        k.tube([top, [(top[0] + end[0]) / 2, end[1] - 0.95 * size, (top[2] + end[2]) / 2], end], 0.11 * size, 5, bark);
        centers.push(end);
      }
      const world = k.world(...crown);
      for (const c of centers) this.puff(k.world(...c), (1.28 + rnd() * 0.3) * size, world, 21, 1.55 * size, low, high);
      k.post(0, 0, 0, 0.34 * size, 2.6 * size);
    });
  }

  // Grass follows the ground's own light, so its normals point straight up.
  tuft(x, z, rgb, size = 0.6, sheet = "tuft", y = 0) {
    const rnd = this.random;
    const a = rnd() * 3.14;
    const s = size * (0.75 + rnd() * 0.6);
    for (const turn of [a, a + 1.57]) {
      const k = rgb.map((v) => v * (0.86 + rnd() * 0.24));
      this.card([x, y + s * 0.42, z], [Math.cos(turn) * s, 0, Math.sin(turn) * s], [0, s * 0.92, 0], [0, 1, 0], k, sheet, 0.16);
    }
  }

  bush(x, y, z, r, low, high, count = 26) {
    this.puff([x, y + r * 0.6, z], r, [x, y, z], count, r * 1.05, hex(low), hex(high), "leaf");
  }

  build(uniforms) {
    const cards = this.cards;
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    ["aAt", "aRight", "aUp", "aNormal", "aTint"].forEach((name, n) => {
      const data = new Float32Array(cards.length * 4);
      cards.forEach((card, i) => data.set(card.slice(n * 4, n * 4 + 4), i * 4));
      geometry.setAttribute(name, new InstancedBufferAttribute(data, 4));
    });
    geometry.instanceCount = cards.length;
    const sheet = { value: paintSheet() };
    const vertex = `${PRECISION}
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime;
in vec3 position;
in vec4 aAt, aRight, aUp, aNormal, aTint;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vTint;
out vec2 vUv;
void main() {
  vec3 p = aAt.xyz + aRight.xyz * position.x + aUp.xyz * position.y;
  float gust = sin(uTime * 1.1 + aAt.x * 0.23 + aAt.z * 0.17) * 0.6 + sin(uTime * 2.3 + aAt.x * 0.9) * 0.4;
  p.xz += vec2(gust, gust * 0.4) * aAt.w * (aAt.w > 0.1 ? position.y + 0.5 : 1.0);
  vWorld = p;
  vNormal = aNormal.xyz;
  vTint = pow(aTint.rgb, vec3(2.2));
  vUv = vec2((position.x + 0.5 + aRight.w) / 4.0, position.y + 0.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
    const mesh = new Mesh(
      geometry,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        side: DoubleSide,
        alphaToCoverage: true,
        uniforms: { ...uniforms, uSheet: sheet },
        vertexShader: vertex,
        fragmentShader: `${PRECISION}
uniform vec3 cameraPosition;
uniform sampler2D uSheet;
${SKY}
${LIGHT_CHUNK}
${FINISH}
in vec3 vWorld;
in vec3 vNormal;
in vec3 vTint;
in vec2 vUv;
out vec4 pixel;
void main() {
  vec4 leaf = texture(uSheet, vUv);
  // Keep a card's coverage steady as it shrinks, or trees go bald in the distance
  float far = max(length(dFdx(vUv) * vec2(512.0, 128.0)), length(dFdy(vUv) * vec2(512.0, 128.0)));
  float a = clamp((leaf.a * (1.0 + clamp(log2(max(far, 1.0)), 0.0, 5.0) * 0.28) - 0.5) / max(fwidth(leaf.a), 0.08) + 0.5, 0.0, 1.0);
  if (a < 0.1) discard;
  // Leaves between the camera and the hero thin out to a dither, so a tree never hides them
  vec3 line = uHeroAt - cameraPosition;
  float gap = length(line);
  vec3 to = vWorld - cameraPosition;
  float along = dot(to, line) / gap;
  float aside = length(to - line * (along / gap));
  float clear = gap < 30.0 && along < gap ? 1.0 - smoothstep(0.7, 2.6, aside) : 0.0;
  clear = max(clear, 1.0 - smoothstep(1.5, 4.5, length(to))) * 0.92;
  if (clear > 0.0) {
    ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
    int order = ((cell.x ^ cell.y) & 1) * 8 + (cell.y & 1) * 4 + (((cell.x ^ cell.y) >> 1) & 1) * 2 + ((cell.y >> 1) & 1);
    if (clear > (float(order) + 0.5) / 16.0) discard;
  }
  vec3 n = normalize(vNormal);
  float facing = dot(n, uSunDir);
  float sun = sunlight(vWorld, n * 4.0);
  vec3 light = uSun * (max(facing * 0.72 + 0.28, 0.0) * mix(0.16, 1.0, sun)) + uAmbient * (0.62 + 0.38 * n.y) + uBounce * (0.3 - 0.3 * n.y);
  if (uNight > 0.0) light += lamps(vWorld, n) * uNight;
  vec3 tone = leaf.rgb / max(leaf.a, 0.01);
  pixel = vec4(finish(haze(vTint * tone * light, vWorld)), a);
}`,
      }),
    );
    mesh.frustumCulled = false;
    const caster = new Mesh(
      geometry,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        side: DoubleSide,
        uniforms: { uSheet: sheet, uTime: { value: 0 } },
        vertexShader: vertex,
        fragmentShader: `${PRECISION}
uniform sampler2D uSheet;
in vec2 vUv;
out vec4 pixel;
void main() { if (texture(uSheet, vUv).a < 0.5) discard; pixel = vec4(1.0); }`,
      }),
    );
    caster.frustumCulled = false;
    return { mesh, caster };
  }
}
