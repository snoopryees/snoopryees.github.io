// Step 1 of rendering the room's pictures (step 2 is shoot.py, which says how to run both).
//
//   node room/render/export.mjs [folder]
//
// Builds the room in Chrome with the same build.js the page uses, and saves every mesh,
// texture and position for Blender to light. No packages: this file is its own little web
// server, and the page it serves posts everything back to it.

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "room-render"));
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const TYPES = { ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };

// Runs in the browser
async function collect() {
  const save = (name, body) => fetch(`/save/${name}`, { method: "POST", body });
  const png = (canvas) => new Promise((done) => canvas.toBlob(done));
  const { Room } = await import("/room/build.js");
  const { LAYER } = await import("/room/textures.js");
  const face = new FontFace("Minoru", "url(/type/minoru.woff2)");
  document.fonts.add(face);
  const [letters] = await Promise.all([fetch("/type/name.json").then((r) => r.json()), face.load()]);
  const canvas = document.body.appendChild(document.createElement("canvas"));
  const room = await Room.build(canvas, letters, { base: "/" });
  room.resize(640, 360, 1);

  const pose = (hero) => {
    const at = { speed: 0, vy: 0, grounded: true, gliding: false, sitting: false, lean: 0, ...hero };
    room.hero.settle(at);
    for (let i = 0; i < 90; i++) room.hero.update(at, 1 / 60);
    room.render(3);
  };
  room.setClock(0);
  // A few seconds in, so the steam has risen and the marbles are on the move
  for (let i = 0; i < 90; i++) {
    room.life.update(i / 30, 1 / 30);
    if (i % 30 === 0) await new Promise((done) => setTimeout(done, 30));
  }
  pose({ x: -5.4, y: 18.6, z: 45.6, yaw: 3.06 });

  const parts = [];
  const take = async (name, mesh) => {
    const { attributes: a, index, drawRange } = mesh.geometry;
    if (!mesh.visible || !a.surface || !a.position) return;
    mesh.updateWorldMatrix(true, false);
    const count = Number.isFinite(drawRange.count) ? drawRange.count : null;
    const part = { name, matrix: [...mesh.matrixWorld.elements], defines: Object.keys(mesh.material.defines ?? {}), range: [drawRange.start, count] };
    const arrays = { position: a.position.array, normal: a.normal.array, color: a.color.array, surface: a.surface.array, index: index.array };
    if (mesh.isInstancedMesh) {
      part.count = mesh.count;
      arrays.instances = mesh.instanceMatrix.array;
      if (mesh.instanceColor) arrays.tints = mesh.instanceColor.array;
    }
    if (a.tint) arrays.tints = a.tint.array;
    for (const [key, array] of Object.entries(arrays)) {
      part[key] = array.constructor.name;
      await save(`${name}.${key}`, array);
    }
    const uniforms = mesh.material.uniforms;
    const map = uniforms?.uMap?.value?.image;
    if (map) {
      const copy = document.createElement("canvas");
      copy.width = map.videoWidth || map.naturalWidth || map.width;
      copy.height = map.videoHeight || map.naturalHeight || map.height;
      copy.getContext("2d").drawImage(map, 0, 0);
      part.map = `${name}.png`;
      part.bright = uniforms.uBright?.value ?? 0;
      await save(part.map, await png(copy));
    }
    parts.push(part);
  };
  const walk = async (name, root) => {
    const found = [];
    root.traverse((o) => o.isMesh && found.push(o));
    for (const mesh of found) await take(`${name}.${parts.length}`, mesh);
  };

  await take("world", room.world);
  await walk("piper", room.piper.group);
  await walk("hero", room.hero.group);
  await walk("cloak", room.hero.cloak);
  for (const child of room.scene.children) if (child !== room.world && child !== room.piper.group) await walk("life", child);
  // The hero again with their feet on the origin, so Blender can stand or sit them anywhere
  for (const [name, sitting] of [["stand", false], ["sit", true]]) {
    pose({ x: 0, y: 0, z: 0, yaw: 0, sitting });
    await walk(name, room.hero.group);
    await walk(name, room.hero.cloak);
  }

  const { uTex, uRug, uLogos } = room.uniforms;
  const { data, width: w, height: h, depth: n } = uTex.value.image;
  await save("tiles.rgba", data);
  await save("rug.png", await png(uRug.value.image));
  await save("logos.png", await png(uLogos.value.image));
  await save("meta.json", JSON.stringify({ layers: LAYER, parts, tiles: { w, h, n } }, null, 1));
}

fs.mkdirSync(OUT, { recursive: true });
let chrome;
const finish = (code, message) => {
  console.log(message);
  chrome.kill();
  process.exit(code);
};

const server = http.createServer(async (request, response) => {
  const url = decodeURIComponent(request.url.split("?")[0]);
  if (request.method === "POST") {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (url.startsWith("/save/")) fs.writeFileSync(path.join(OUT, path.basename(url)), body);
    response.end();
    if (url === "/done") finish(0, `room saved to ${OUT}`);
    if (url === "/failed") finish(1, body.toString());
  } else if (url === "/") {
    response.setHeader("content-type", "text/html");
    response.end(`<!doctype html><meta charset=utf8><link rel=icon href="data:,"><body><script type=module>
      (${collect})().then(() => fetch("/done", { method: "POST" }), (e) => fetch("/failed", { method: "POST", body: e.stack }));
    </script>`);
  } else {
    const file = path.join(ROOT, url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return response.writeHead(404).end();
    response.setHeader("content-type", TYPES[path.extname(file)] ?? "application/octet-stream");
    fs.createReadStream(file).pipe(response);
  }
});

server.listen(0, "127.0.0.1", () => {
  const profile = path.join(os.tmpdir(), "room-render-chrome");
  chrome = spawn(CHROME, ["--headless=new", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--no-first-run", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
  setTimeout(() => finish(1, "the room never finished building"), 90000);
});
