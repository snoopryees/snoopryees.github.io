// Puts the room together and draws it.

import { Color, Mesh, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "./vendor/three.js";
import { Kit } from "./kit.js";
import { toGeometry } from "./mesh.js";
import { Hero } from "./hero.js";
import { makeTextures } from "./textures.js";
import { printLogos, printRug, sheetTexture } from "./print.js";
import { CIRCUIT, HeroShadow, SkyBake, aimWindow, castMaterial, drawSunShadow, makeUniforms, worldMaterial } from "./light.js";
import { setClock } from "./clock.js";
import { BED, buildBed, buildRug, buildShell, buildStart, buildTrim, buildWalls, buildWindow } from "./bedroom.js";
import { buildBehind, buildDesk, buildNook, buildWays } from "./desk.js";
import { GALAXY, SITES, buildPlaces, curve, lampList } from "./places.js";
import { Piper } from "./piper.js";
import { Life } from "./life.js";
import { Screens } from "./screens.js";

const tint = new Color();
const CENTER = new Vector3(0, 18, 1);
const RADIUS = 86;

export class Room {
  // `rest` is awaited between the heavy steps, so building the room never holds the page up.
  static async build(canvas, letters, { base = "/", rest = () => {}, ...options } = {}) {
    const paper = Promise.all([printLogos(base), fetch(`${base}logos/standees.json`).then((r) => r.json())]);
    const room = new Room(canvas, base, options);
    for (const _ of room.raise(letters, ...(await paper))) await rest();
    // The marbles, the editor and the pictures on the screens, which the stills show too
    await Promise.all([room.life.start(), room.screens.start()]);
    await Promise.all([[room.scene, room.camera], [room.actors, room.camera], [room.casters, room.camera]].map((pair) => room.renderer.compileAsync(...pair)));
    return room;
  }

  constructor(canvas, base, { shadow = 4096, looks = 96 } = {}) {
    this.canvas = canvas;
    this.base = base;
    this.options = { shadow, looks };
    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", alpha: false });
    this.renderer = renderer;
    renderer.info.autoReset = false;
    this.uniforms = makeUniforms();
    this.uniforms.uGalaxyAt.value.set(...GALAXY);
    aimWindow(this.uniforms, -14, 13, -24, 13, 15);
    this.lamps = lampList();
    this.lamps.forEach((lamp, i) => this.uniforms.uLampAt.value[i].set(lamp.x, lamp.y, lamp.z, lamp.reach));
    this.lit = Object.fromEntries(Object.keys(SITES).map((id) => [id, 0]));
    this.setClock(0);
    this.scene = new Scene();
    this.actors = new Scene();
    this.casters = new Scene();
    // Near enough that the corners of a wide picture don't cut into what the camera brushes past
    this.camera = new PerspectiveCamera(36, 1, 0.16, 400);
  }

  *raise(letters, sheet, standees) {
    const { renderer, uniforms, options } = this;
    const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    uniforms.uTex.value = yield* makeTextures(sharp);
    yield;
    uniforms.uRug.value = sheetTexture(printRug(), sharp);
    uniforms.uLogos.value = sheetTexture(sheet, sharp);
    yield;

    const kit = (this.kit = new Kit(letters));
    kit.standees = standees;
    // The walls come first so the shadow can leave them out: the room is lit like a stage,
    // with the roof off.
    buildShell(kit);
    const walls = kit.index.length;
    buildTrim(kit);
    buildWindow(kit);
    buildRug(kit);
    yield;
    buildBed(kit);
    yield;
    buildWalls(kit);
    buildStart(kit);
    yield;
    buildDesk(kit);
    buildNook(kit);
    buildWays(kit);
    yield;
    buildBehind(kit);
    yield;
    this.track = curve();
    yield* buildPlaces(kit, this.track);
    // Piper is soft, but you can't walk through her: her body and her head
    kit.at(8.6, BED.top, -29.5, 0.12, (k) => {
      k.solid(0.5, 0, -0.5, 7, 5.5, 6);
      k.post(-5.7, 0, 1.6, 2.4, 5.5);
    });

    const geometry = toGeometry(kit);
    this.world = new Mesh(geometry, worldMaterial(uniforms, { BAKED: "" }));
    this.world.frustumCulled = false;
    this.world.matrixAutoUpdate = false;
    yield;

    const solid = geometry.clone();
    solid.index = geometry.index;
    for (const key in geometry.attributes) solid.attributes[key] = geometry.attributes[key];
    solid.setDrawRange(walls, Infinity);
    const shell = new Mesh(solid, castMaterial());
    shell.frustumCulled = false;
    this.casters.add(shell);
    this.castPlain = castMaterial();
    this.piper = new Piper(uniforms, { x: 8.6, y: BED.top + 0.05, z: -29.5, yaw: 0.12, size: 0.92 });
    this.casters.add(...this.piper.shade());
    yield;

    this.life = new Life(uniforms, this.track);
    yield;
    this.screens = new Screens(uniforms, this.base);
    // The phone on its stand and the long receipt throw shadows as well
    for (const still of [this.life.groups[0], this.screens.groups.at(-1)]) {
      const shadow = new Mesh(still.geometry, this.castPlain);
      shadow.frustumCulled = false;
      this.casters.add(shadow);
    }
    yield;

    this.scene.add(this.world, this.piper.group, ...this.life.groups, ...this.screens.groups);
    this.hero = new Hero(uniforms);
    this.actors.add(this.hero.group, this.hero.cloak);
    this.shade = new HeroShadow(uniforms, this.actors);
    yield;

    drawSunShadow(renderer, uniforms, this.casters, CENTER, RADIUS, Math.min(options.shadow, renderer.capabilities.maxTextureSize));
    this.bake = new SkyBake(renderer, uniforms, this.casters, geometry, CENTER, RADIUS, { directions: options.looks, size: 1024 });
    this.stats = { vertices: geometry.attributes.position.count, triangles: geometry.index.count / 3, solids: kit.solids.length };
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
    this.screens.update(time);
    this.piper.update(time, dt);
    const { renderer, scene, actors, camera, hero } = this;
    renderer.info.reset();
    actors.overrideMaterial = this.castPlain;
    this.shade.draw(renderer, hero.group.position.x, hero.group.position.y, hero.group.position.z);
    actors.overrideMaterial = null;
    renderer.setRenderTarget(null);
    renderer.autoClear = true;
    // Never the page: the sky's light is added up on a see-through ground, and leaves it that way
    renderer.setClearColor(0x2c2760, 1);
    renderer.render(actors, camera);
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = true;
  }

  setClock(t) {
    setClock(this.uniforms, t);
    this.wire();
  }

  // Attractions glow in daylight too, just less; the room's own lamps come on at dusk.
  wire() {
    const { uGlow, uLampColor, uNight } = this.uniforms;
    const night = uNight.value;
    const street = Math.max(0, Math.min(1, (night - 0.2) / 0.4));
    for (const [id, on] of Object.entries(this.lit)) uGlow.value[CIRCUIT[id]] = on * (0.34 + 0.5 * night);
    uGlow.value[CIRCUIT.street] = street;
    // Lime goes olive under violet light, so the felt has some light of its own
    uGlow.value[CIRCUIT.name] = street * 0.9;
    uGlow.value[CIRCUIT.cloak] = street * 0.4;
    uGlow.value[CIRCUIT.lamp] = 0.25 + 0.75 * street;
    uGlow.value[CIRCUIT.eyes] = 0.5 + 0.5 * night;
    this.lamps.forEach((lamp, i) => {
      const on = lamp.id === "street" ? street : lamp.id === "lamp" ? 1 : this.lit[lamp.id];
      const c = tint.set(lamp.color).multiplyScalar(lamp.power * on);
      uLampColor.value[i].set(c.r, c.g, c.b);
    });
  }

  light(id, on) {
    this.lit[id] = on;
    this.wire();
  }
}
