// Puts the town together and draws it.

import {
  CatmullRomCurve3,
  Color,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "./vendor/three.js";
import { Kit } from "./kit.js";
import { toGeometry } from "./mesh.js";
import { Hero } from "./hero.js";
import { makeTextures } from "./textures.js";
import { HeroShadow, SkyBake, castMaterial, drawSunShadow, makeUniforms, worldMaterial } from "./light.js";
import { setClock } from "./clock.js";
import { makeMountains, makePetals, makeSky, makeWater } from "./backdrop.js";
import { Garden } from "./plants.js";
import { SHORE, buildGround, buildName, buildTrees } from "./map.js";
import { CIRCUIT, SITES, TRACK, buildPlaces, lampList } from "./places.js";
import { Life } from "./life.js";

const tint = new Color();
const CENTER = new Vector3(0, 6, -2);
const RADIUS = 82;

export class Town {
  // `rest` is awaited between the heavy steps, so building the town never holds the page up.
  static async build(canvas, font, { base = "/", rest = () => {}, ...options } = {}) {
    const town = new Town(canvas, base, options);
    for (const _ of town.raise(font)) await rest();
    await Promise.all([[town.scene, town.camera], [town.actors, town.camera], [town.casters, town.camera]].map((pair) => town.renderer.compileAsync(...pair)));
    return town;
  }

  constructor(canvas, base, { shadow = 4096, looks = 96 } = {}) {
    this.canvas = canvas;
    this.base = base;
    this.options = { shadow, looks };
    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", alpha: false });
    this.renderer = renderer;
    renderer.info.autoReset = false;
    this.uniforms = makeUniforms();
    this.lamps = lampList();
    this.lamps.forEach((lamp, i) => this.uniforms.uLampAt.value[i].set(lamp.x, lamp.y, lamp.z, lamp.reach));
    this.lit = Object.fromEntries(Object.keys(SITES).map((id) => [id, 0]));
    this.setClock(0);
    this.scene = new Scene();
    this.actors = new Scene();
    this.casters = new Scene();
    this.camera = new PerspectiveCamera(32, 1, 0.1, 1800);
  }

  *raise(font) {
    const { renderer, uniforms, options } = this;
    uniforms.uTex.value = yield* makeTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    yield;

    const kit = (this.kit = new Kit(font));
    const garden = new Garden();
    buildGround(kit, garden);
    yield;
    buildName(kit);
    yield;
    this.track = new CatmullRomCurve3(TRACK.map((p) => new Vector3(...p)), true, "centripetal");
    yield* buildPlaces(kit, garden, this.track);
    buildTrees(kit, garden);
    yield;

    const geometry = toGeometry(kit);
    this.world = new Mesh(geometry, worldMaterial(uniforms, { BAKED: "" }));
    this.world.frustumCulled = false;
    this.world.matrixAutoUpdate = false;
    const plants = garden.build(uniforms);
    yield;
    this.life = new Life(uniforms, this.track, this.base);
    yield;

    this.castPlain = castMaterial();
    for (const shape of [geometry, this.life.receipt.geometry]) {
      const shell = new Mesh(shape, castMaterial());
      shell.frustumCulled = false;
      this.casters.add(shell);
    }
    this.casters.add(plants.caster);

    this.petals = makePetals(uniforms, 420);
    this.scene.add(this.world, plants.mesh, ...this.life.groups, makeSky(uniforms), makeMountains(uniforms), makeWater(uniforms, SHORE), this.petals);
    this.hero = new Hero(uniforms);
    this.actors.add(this.hero.group, this.hero.cloak);
    this.shade = new HeroShadow(uniforms, this.actors);
    yield;

    drawSunShadow(renderer, uniforms, this.casters, CENTER, RADIUS, Math.min(options.shadow, renderer.capabilities.maxTextureSize));
    this.bake = new SkyBake(renderer, uniforms, this.casters, geometry, CENTER, RADIUS, { directions: options.looks, size: 1024 });
    this.stats = { vertices: geometry.attributes.position.count, triangles: geometry.index.count / 3, cards: garden.cards.length };
  }

  resize(width, height, ratio) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(time, dt = 1 / 60, looks = 8) {
    if (this.bake && this.bake.step(looks)) this.bake = null;
    this.uniforms.uTime.value = time;
    this.life.update(time, dt);
    this.petals.material.uniforms.uAround.value = [this.camera.position.x * 0.5, 0, this.camera.position.z * 0.5];
    const { renderer, scene, actors, camera, hero } = this;
    renderer.info.reset();
    actors.overrideMaterial = this.castPlain;
    this.shade.draw(renderer, hero.group.position.x, hero.group.position.y, hero.group.position.z);
    actors.overrideMaterial = null;
    renderer.setRenderTarget(null);
    renderer.autoClear = true;
    renderer.render(actors, camera);
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = true;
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
    uGlow.value[CIRCUIT.name] = street * 0.2;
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
