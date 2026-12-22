// Photographs the live room for the first screen and the link preview:
//
//   node room/render/stills.mjs
//
// Writes still.webp, still-1600.webp, still-tall.webp and card.jpg into room/, in a few seconds.
// Run it after changing how anything in the room looks: the live room takes over from the still
// on the page, and any difference between them shows as a flash.

import path from "node:path";
import { inChrome } from "./chrome.mjs";

// Runs in the browser
async function photograph() {
  const { Room } = await import("/room/build.js");
  const { DUSK, MOMENT, TITLES } = await import("/room/index.js");
  const { START } = await import("/room/bedroom.js");
  const face = new FontFace("Minoru", "url(/type/minoru.woff2)");
  document.fonts.add(face);
  const [letters] = await Promise.all([fetch("/type/name.json").then((r) => r.json()), face.load()]);
  const canvas = document.body.appendChild(document.createElement("canvas"));
  const room = await Room.build(canvas, letters, { base: "/" });
  room.setClock(DUSK);
  for (const id in room.lit) room.light(id, 1);
  const hero = { ...START, speed: 0, vy: 0, grounded: true, lean: 0, look: 0 };
  room.hero.settle(hero);
  room.hero.update(hero, 1e-4);

  const take = async (wide, high, { at, to, fov }, files) => {
    room.resize(wide, high, 1);
    room.camera.near = 4;
    room.camera.fov = fov;
    room.camera.updateProjectionMatrix();
    room.camera.position.set(...at);
    room.camera.lookAt(...to);
    do room.render(MOMENT, 0); while (room.bake);
    room.render(MOMENT, 0);
    const shot = await createImageBitmap(canvas);
    for (const [name, width, quality] of files) {
      const copy = Object.assign(document.createElement("canvas"), { width, height: Math.round((width * high) / wide) });
      const c = copy.getContext("2d");
      c.imageSmoothingQuality = "high";
      c.drawImage(shot, 0, 0, copy.width, copy.height);
      const body = await new Promise((done) => copy.toBlob(done, name.endsWith("jpg") ? "image/jpeg" : "image/webp", quality));
      await fetch(`/save/${name}`, { method: "POST", body });
    }
  };
  await take(2400, 1350, TITLES.wide, [["still.webp", 2400, 0.86], ["still-1600.webp", 1600, 0.86]]);
  await take(2160, 2480, TITLES.tall, [["still-tall.webp", 1080, 0.84]]);
  await take(2400, 1260, { at: [-8, 24.6, 62], to: [-10, 16, -30], fov: 37 }, [["card.jpg", 1200, 0.86]]);
}

inChrome(photograph, path.resolve(import.meta.dirname, ".."));
