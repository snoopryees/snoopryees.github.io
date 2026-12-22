// Felt confetti for the last sign: hexagons, circles and buttons that flutter down and lie
// where they land. All of them are one instanced mesh.

import { BufferAttribute, BufferGeometry, DoubleSide, GLSL3, InstancedBufferAttribute, InstancedMesh, Object3D, RawShaderMaterial } from "./vendor/three.js";
import { dice, hex } from "./kit.js";

const COUNT = 160;
const SIZE = 0.42;
const COLORS = ["#ff8fc3", "#ffcf3f", "#fffdfb", "#1f55d6", "#1f7a45", "#c5282f", "#4b2394", "#ff8a1f"];

// Every piece carries all three shapes, and each one shows only its own. `mark` darkens the
// holes and the rim of a button.
function shapes() {
  const at = [];
  const kind = [];
  const mark = [];
  const disc = (which, x, z, r, sides, y, dark) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const b = ((i + 1) / sides) * Math.PI * 2;
      at.push(x, y, z, x + Math.sin(a) * r, y, z + Math.cos(a) * r, x + Math.sin(b) * r, y, z + Math.cos(b) * r);
      for (let k = 0; k < 3; k++) kind.push(which), mark.push(dark);
    }
  };
  disc(0, 0, 0, 1, 6, 0, 0);
  disc(1, 0, 0, 0.85, 14, 0, 0);
  disc(2, 0, 0, 0.9, 14, 0, 0.22);
  disc(2, 0, 0, 0.66, 14, 0.04, 0);
  for (const s of [-1, 1]) disc(2, s * 0.22, 0, 0.14, 8, 0.08, 0.6);

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute("kind", new BufferAttribute(new Float32Array(kind), 1));
  geometry.setAttribute("mark", new BufferAttribute(new Float32Array(mark), 1));
  return geometry;
}

const VERTEX = `precision highp float;
uniform mat4 modelViewMatrix, projectionMatrix;
in vec3 position;
in float kind, mark, mine;
in vec3 tint;
in mat4 instanceMatrix;
out vec3 vColor;
void main() {
  float flat_ = abs(normalize(instanceMatrix[1].xyz).y);
  vColor = tint * (1.0 - mark) * (0.66 + 0.34 * flat_);
  gl_Position = kind == mine ? projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `precision highp float;
in vec3 vColor;
out vec4 pixel;
void main() { pixel = vec4(vColor, 1.0); }`;

export class Confetti {
  constructor() {
    const geometry = shapes();
    const mine = new Float32Array(COUNT);
    const tint = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      mine[i] = i % 3;
      tint.set(hex(COLORS[i % COLORS.length]).map((v) => v / 255), i * 3);
    }
    geometry.setAttribute("mine", new InstancedBufferAttribute(mine, 1));
    geometry.setAttribute("tint", new InstancedBufferAttribute(tint, 3));
    this.mesh = new InstancedMesh(geometry, new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide }), COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.piece = new Object3D();
    this.pieces = [];
    this.falling = 0;
  }

  // From above the hero, each onto whatever is under it
  drop(hero, ground) {
    const random = dice(7);
    this.pieces = Array.from({ length: COUNT }, () => {
      const x = hero.x + (random() - 0.5) * 26;
      const z = hero.z + (random() - 0.5) * 26;
      return {
        x, z, y: hero.y + 7 + random() * 12,
        floor: ground.floor(x, z, hero.y + 6) + 0.06 + random() * 0.05,
        fall: 3 + random() * 2.5, phase: random() * 7, spin: 2 + random() * 4, turn: random() * 7,
      };
    });
    this.falling = COUNT;
    this.mesh.visible = true;
    this.update(0);
  }

  update(dt) {
    if (!this.falling) return;
    this.falling = 0;
    this.pieces.forEach((p, i) => {
      const down = p.y <= p.floor;
      if (!down) {
        this.falling++;
        p.phase += dt * p.spin;
        p.y = Math.max(p.floor, p.y - p.fall * dt);
        p.x += Math.sin(p.phase * 0.7) * dt * 1.4;
        p.z += Math.cos(p.phase * 0.5) * dt * 1.1;
      }
      const flat = p.y <= p.floor;
      this.piece.position.set(p.x, p.y, p.z);
      this.piece.rotation.set(flat ? 0 : Math.sin(p.phase) * 1.3, p.turn, flat ? 0 : Math.cos(p.phase * 0.8));
      this.piece.scale.setScalar(SIZE);
      this.piece.updateMatrix();
      this.mesh.setMatrixAt(i, this.piece.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.falling = 0;
    this.mesh.visible = false;
  }
}
