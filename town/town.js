// Puts the town together and draws it.

import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "./vendor/three.js";
import { Kit } from "./kit.js";
import { makeTextures } from "./textures.js";
import { SkyBake, castMaterial, drawSunShadow, makeUniforms, worldMaterial } from "./light.js";
import { setClock } from "./clock.js";
import { makeMountains, makePetals, makeSky, makeWater } from "./backdrop.js";
import { Garden } from "./plants.js";
import { SHORE, buildGround, buildName, buildTrees } from "./map.js";
import { CIRCUIT, SITES, TRACK, buildPlaces, lampList } from "./places.js";

const tint = new Color();
const CENTER = new Vector3(0, 6, -2);
const RADIUS = 82;

export function toGeometry(kit) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(kit.position), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(kit.normal), 3));
  geometry.setAttribute("color", new BufferAttribute(new Uint8Array(kit.color), 4, true));
  geometry.setAttribute("surface", new BufferAttribute(new Float32Array(kit.surface), 3));
  geometry.setIndex(new BufferAttribute(new Uint32Array(kit.index), 1));
  return geometry;
}

export class Town {
  constructor(canvas, font) {
    this.canvas = canvas;
    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", alpha: false });
    this.renderer = renderer;
    renderer.info.autoReset = false;
    this.uniforms = makeUniforms();
    this.uniforms.uTex.value = makeTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    this.lamps = lampList();
    this.lamps.forEach((lamp, i) => this.uniforms.uLampAt.value[i].set(lamp.x, lamp.y, lamp.z, lamp.reach));
    this.lit = Object.fromEntries(Object.keys(SITES).map((id) => [id, 0]));
    this.setClock(0);

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(32, 1, 0.1, 1800);

    const kit = new Kit(font);
    const garden = new Garden();
    buildGround(kit, garden);
    buildName(kit);
    this.track = new CatmullRomCurve3(TRACK.map((p) => new Vector3(...p)), true, "centripetal");
    buildPlaces(kit, garden, this.track);
    buildTrees(kit, garden);
    this.kit = kit;

    const geometry = toGeometry(kit);
    this.world = new Mesh(geometry, worldMaterial(this.uniforms, { BAKED: "" }));
    this.world.frustumCulled = false;
    this.world.matrixAutoUpdate = false;
    this.scene.add(this.world);

    const plants = garden.build(this.uniforms);
    this.scene.add(plants.mesh);

    this.casters = new Scene();
    const shell = new Mesh(geometry, castMaterial());
    shell.frustumCulled = false;
    this.casters.add(shell, plants.caster);

    this.scene.add(makeSky(this.uniforms), makeMountains(this.uniforms), makeWater(this.uniforms, SHORE));
    this.petals = makePetals(this.uniforms, 420);
    this.scene.add(this.petals);

    drawSunShadow(renderer, this.uniforms, this.casters, CENTER, RADIUS, Math.min(4096, renderer.capabilities.maxTextureSize));
    this.bake = new SkyBake(renderer, this.uniforms, this.casters, geometry, CENTER, RADIUS, { directions: 96, size: 1024 });
    this.stats = { vertices: geometry.attributes.position.count, triangles: geometry.index.count / 3, cards: garden.cards.length };
  }

  resize(width, height, ratio) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(time) {
    if (this.bake && this.bake.step(8)) this.bake = null;
    this.uniforms.uTime.value = time;
    this.petals.material.uniforms.uAround.value = [this.camera.position.x * 0.5, 0, this.camera.position.z * 0.5];
    this.renderer.info.reset();
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  setClock(t) {
    setClock(this.uniforms, t);
    this.wire();
  }

  // Signs glow in daylight too, just less; street lamps come on by themselves at dusk.
  wire() {
    const { uGlow, uLampColor, uNight } = this.uniforms;
    const night = uNight.value;
    const street = Math.max(0, Math.min(1, (night - 0.2) / 0.4));
    for (const [id, on] of Object.entries(this.lit)) uGlow.value[CIRCUIT[id]] = on * (0.34 + 0.5 * night);
    uGlow.value[CIRCUIT.street] = street;
    uGlow.value[CIRCUIT.cap] = street * 0.6;
    this.lamps.forEach((lamp, i) => {
      const on = lamp.id === "street" ? street : this.lit[lamp.id];
      const c = tint.set(lamp.color).multiplyScalar(lamp.power * on);
      uLampColor.value[i].set(c.r, c.g, c.b);
    });
  }

  light(id, on) {
    this.lit[id] = on;
    this.wire();
  }
}
