// Runs a function in Chrome on a page that can import the site's modules. What the function
// posts to /save/<name> lands in `out`. No packages: this is its own little web server.

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const TYPES = { ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };

export function inChrome(work, out) {
  fs.mkdirSync(out, { recursive: true });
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
      if (url.startsWith("/save/")) fs.writeFileSync(path.join(out, path.basename(url)), body);
      response.end();
      if (url === "/done") finish(0, `saved to ${out}`);
      if (url === "/failed") finish(1, body.toString());
    } else if (url === "/") {
      response.setHeader("content-type", "text/html");
      response.end(`<!doctype html><meta charset=utf8><link rel=icon href="data:,"><body><script type=module>
        (${work})().then(() => fetch("/done", { method: "POST" }), (e) => fetch("/failed", { method: "POST", body: e.stack }));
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
}
