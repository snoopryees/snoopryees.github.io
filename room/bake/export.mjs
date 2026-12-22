// Step 1 of baking the room's light (step 2 is bake.py, which says why).
//
//   node room/bake/export.mjs [folder]
//
// Builds the room in Chrome with the same build.js the page uses, and saves what Blender
// needs: every corner of the big mesh, in order, plus whatever else stands still. No packages: this file is its
// own little web server, and the page it serves posts the arrays back to it.

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "room-bake"));
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const TYPES = { ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };

// Runs in the browser
async function collect() {
  const save = (name, body) => fetch(`/save/${name}`, { method: "POST", body });
  const { Room } = await import("/room/build.js");
  const { BOUNCE_TOP, SKY_TOP, stamp } = await import("/room/light.js");
  const { LAYER } = await import("/room/textures.js");
  const letters = await (await fetch("/type/name.json")).json();
  const room = await Room.build(document.createElement("canvas"), letters, { base: "/" });

  const { geometry } = room.world;
  for (const name of ["position", "normal", "color", "surface"]) await save(name, geometry.attributes[name].array);
  await save("index", geometry.index.array);

  // Things that stand still but are drawn on their own (Piper asleep, the phone, the receipt)
  // still shade the room, so their triangles go along, moved to where they are.
  const extra = [];
  room.casters.updateMatrixWorld(true);
  for (const mesh of room.casters.children.slice(1)) {
    const { position } = mesh.geometry.attributes;
    const m = mesh.matrixWorld.elements;
    for (const i of mesh.geometry.index.array) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      extra.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
    }
  }
  await save("extra", new Float32Array(extra));

  // The page multiplies each tint by its texture's grain, squared. A bounce only needs the average.
  const { data, width, height, depth } = room.uniforms.uTex.value.image;
  const grain = Array.from({ length: depth }, (_, layer) => {
    const sum = [0, 0, 0];
    for (let i = 0; i < width * height; i++) for (let k = 0; k < 3; k++) sum[k] += ((data[(layer * width * height + i) * 4 + k] / 255) * 2) ** 2;
    return sum.map((v) => v / (width * height));
  });
  for (const [name, map] of [["rug.png", room.uniforms.uRug], ["logos.png", room.uniforms.uLogos]]) {
    await save(name, await new Promise((done) => map.value.image.toBlob(done)));
  }
  // The walls, floor and ceiling are drawn first; the sun's shadow map starts after them
  const shell = room.casters.children[0].geometry.drawRange.start;
  await save("meta.json", JSON.stringify({ ...stamp(geometry), shell, grain, layers: LAYER, skyTop: SKY_TOP, bounceTop: BOUNCE_TOP }));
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
    response.end();
    if (url === "/done") finish(0, `room saved to ${OUT}`);
    else if (url === "/failed") finish(1, Buffer.concat(chunks).toString());
    else fs.writeFileSync(path.join(OUT, path.basename(url)), Buffer.concat(chunks));
  } else if (url === "/") {
    response.setHeader("content-type", "text/html");
    response.end(`<!doctype html><meta charset=utf8><link rel=icon href="data:,"><script type=module>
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
  const profile = path.join(os.tmpdir(), "room-bake-chrome");
  chrome = spawn(CHROME, ["--headless=new", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--no-first-run", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
  setTimeout(() => finish(1, "the room never finished building"), 90000);
});
