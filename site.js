// Everything on the page that needs script. All of it is extra: with JavaScript off the
// page still shows every project, picture and link.

const root = document.documentElement;
const asked = matchMedia("(prefers-reduced-motion: reduce)");
const still = { get matches() { return asked.matches && root.dataset.motion !== "on"; } };
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* A needle sews each piece of cloth to the one above it, the first time you get there */
if (!still.matches) {
  const sew = new IntersectionObserver((entries) => {
    for (const { target: seam, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      sew.unobserve(seam);
      const needle = Object.assign(new Image(), { src: "cloth/needle.svg", alt: "", className: "needle" });
      seam.after(needle);
      const wide = seam.offsetWidth;
      const timing = { duration: 900 + wide * 0.45, easing: "cubic-bezier(0.45, 0, 0.35, 1)", fill: "backwards" };
      seam.style.clipPath = "";
      seam.animate({ clipPath: ["inset(-2px 100% -2px 0)", "inset(-2px 0 -2px 0)"] }, timing);
      needle.animate({ translate: ["-92px 0", `${wide}px 0`] }, timing).finished.then(() => needle.remove());
    }
  }, { rootMargin: "0px 0px -18% 0px" });
  for (const seam of $$(".lot > .seam")) {
    if (seam.getBoundingClientRect().top < innerHeight) continue;
    seam.style.clipPath = "inset(0 0 100% 0)";
    sew.observe(seam);
  }
}

/* A copy of the introduction's sheet of stickers hangs behind the top bar, so every project is
   one press away wherever you are. "Projects" lets it down; without this it is a plain link.
   (The copy can't be a .stickers too: the room makes its list of places from that.) */
for (const link of $$("[data-projects]")) {
  const nav = link.parentElement;
  const button = Object.assign(document.createElement("button"), { type: "button", textContent: link.textContent });
  const flap = Object.assign(document.createElement("div"), { id: "sticker-sheet", className: "flap" });
  const sheet = Object.assign(document.createElement("div"), { className: "sheet" });
  sheet.append(...$$(".stickers a").map((sticker) => sticker.cloneNode(true)));
  flap.append(sheet);
  button.setAttribute("aria-controls", flap.id);
  link.replaceWith(button, flap);

  // The project across the middle of the window is the one you're at
  const mark = () => {
    for (const sticker of sheet.children) {
      const { top, bottom } = document.querySelector(sticker.hash).getBoundingClientRect();
      sticker.ariaCurrent = top < innerHeight / 2 && bottom > innerHeight / 2 ? "true" : null;
    }
  };
  let down, pinned, timer;
  const hang = (on, pin = false) => {
    clearTimeout(timer);
    [down, pinned] = [on, pin];
    if (on) mark();
    flap.classList.toggle("down", on);
    button.setAttribute("aria-expanded", on);
  };
  hang(false);
  addEventListener("scrollend", () => down && mark());

  // A mouse resting on the word is enough. It stays down while the mouse is anywhere on the
  // tag or the sheet, and for a moment after, so the way there can be a slanted one.
  const mouse = (act) => (e) => e.pointerType === "mouse" && act();
  const soon = (on, wait) => { clearTimeout(timer); timer = setTimeout(hang, wait, on); };
  button.addEventListener("pointerenter", mouse(() => down || soon(true, 130)));
  button.addEventListener("pointerleave", mouse(() => down || clearTimeout(timer)));
  nav.addEventListener("pointerenter", mouse(() => down && clearTimeout(timer)));
  nav.addEventListener("pointerleave", mouse(() => down && !pinned && soon(false, 350)));

  // A press keeps it down until something puts it away
  button.addEventListener("click", () => hang(!pinned, !pinned));
  addEventListener("pointerdown", (e) => down && !nav.contains(e.target) && hang(false));
  addEventListener("keydown", (e) => { if (down && e.key === "Escape") { hang(false); button.focus(); } });
  nav.addEventListener("focusout", ({ relatedTarget: to }) => down && to && to !== button && !flap.contains(to) && hang(false));
  nav.addEventListener("click", (e) => e.target.closest("a") && hang(false));
}

/* Links to somewhere on this page glide there, and take the keyboard's place with them. Only
   links do: everything else that scrolls is left to the browser. */
let bound, late;
const free = () => { clearTimeout(late); bound = null; root.style.scrollBehavior = ""; };
for (const hand of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(hand, free, { passive: true });
document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="#"]');
  const to = link && document.getElementById(link.hash.slice(1));
  if (!to || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  free();
  if (!still.matches && !link.matches(".skip")) {
    bound = to;
    root.style.scrollBehavior = "smooth";
    late = setTimeout(free, 4000);
  }
  setTimeout(() => {
    to.tabIndex = -1;
    to.focus({ preventScroll: true });
    to.addEventListener("blur", () => to.removeAttribute("tabindex"), { once: true });
  });
});

/* The interactive pieces fill their boxes as you get near, which pushes everything below them
   down. So a glide goes on to wherever its place has got to, and a place you went to (by a
   link, from the room or by its address) stays at the top of the window until you move. */
let parked, rest;
const park = () => {
  if (scrollY === rest) return;
  const place = document.getElementById(location.hash.slice(1));
  const off = place?.getBoundingClientRect().top - parseFloat(getComputedStyle(root).scrollPaddingTop);
  [parked, rest] = [Math.abs(off) < 2 && place, scrollY];
};
addEventListener("load", park);
addEventListener("scrollend", () => {
  const to = bound;
  free();
  to?.scrollIntoView({ behavior: "smooth" });
  park();
});
new ResizeObserver(() => {
  if (!parked || rest !== scrollY) return;
  parked.scrollIntoView({ behavior: "instant" });
  rest = scrollY;
}).observe(document.body);
// Reaching for a link is a good moment to fill them all, so there's less to be pushed by
const reach = (e) => {
  if (!e.target.closest?.('a[href^="#"], .bar button')) return;
  for (const type of ["pointerover", "focusin"]) document.removeEventListener(type, reach);
  (window.requestIdleCallback ?? setTimeout)(() => markers.forEach(fill));
};
for (const type of ["pointerover", "focusin"]) document.addEventListener(type, reach);

/* The room. Its picture is swapped for the live one where that's cheap: a mouse, space to show
   it, a real graphics card, and nobody asking for less motion or less data. Everywhere else
   it loads when the button is pressed. */
const stage = document.querySelector("[data-stage]"), plays = $$("[data-walk]");
if (window.HTMLDialogElement) {
  let room, drawn, busy, sorry;
  // What would draw it: the graphics "card", "software" if the processor has to stand in for
  // one, or "none"
  const draws = () => {
    if (drawn) return drawn;
    const ask = (more) => window.WebGL2RenderingContext && document.createElement("canvas").getContext("webgl2", more);
    const good = ask({ failIfMajorPerformanceCaveat: true }), gl = good || ask();
    if (!gl) return (drawn = "none");
    // Chrome and Safari only tell this extension the real name, and Firefox objects to it
    let name = gl.getParameter(gl.RENDERER);
    const more = /^WebKit/.test(name) && gl.getExtension("WEBGL_debug_renderer_info");
    if (more) name = gl.getParameter(more.UNMASKED_RENDERER_WEBGL);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return (drawn = good && !/swiftshader|llvmpipe|softpipe|software|basic render|\bwarp\b/i.test(name) ? "card" : "software");
  };
  const help = () => import("./room/slow.js?v=28");
  const load = () => (room ??= import("./room/index.js?v=28").then((m) => m.mount(stage, { calm: still.matches, weak: draws() !== "card", help: draws() === "card" ? help : null })));

  // Without a graphics card it crawls, or won't start at all. Say so first, and where the
  // switch usually is. Somebody who played anyway isn't asked again this visit.
  const ready = async () => {
    if (draws() === "card") return true;
    try { if (draws() === "software" && sessionStorage.getItem("slow") === "fine") return true; } catch { /* private mode */ }
    const anyway = await (await help()).help(draws());
    try { if (anyway) sessionStorage.setItem("slow", "fine"); } catch { /* asked again next time */ }
    return anyway;
  };
  const play = async (button) => {
    if (busy) return;
    busy = true;
    const label = button?.textContent;
    try {
      if (!(await ready())) return button?.focus({ preventScroll: true });
      if (button) { button.disabled = true; button.textContent = "Setting it up"; }
      const show = await load();
      // The dialog hands focus back to whatever had it, so give it to the button first
      if (button) { button.disabled = false; button.focus({ preventScroll: true }); }
      show.play();
    } catch (e) {
      console.error(e);
      button?.after((sorry ??= Object.assign(document.createElement("span"), { textContent: "This browser couldn’t draw it. Everything in it is on this page too." })));
    } finally {
      busy = false;
      if (button) { button.disabled = false; button.textContent = label; }
    }
  };
  for (const button of plays) { button.hidden = false; button.addEventListener("click", () => play(button)); }
  if (location.hash === "#room") play(plays[0]);

  const roomy = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 60rem) and (min-aspect-ratio: 1/1)").matches;
  if (roomy && !still.matches && !navigator.connection?.saveData) {
    const soon = () => (window.requestIdleCallback ?? setTimeout)(() => load().then((r) => r.live()).catch((e) => console.error(e)), { timeout: 1500 });
    if (draws() === "card") document.readyState === "complete" ? soon() : addEventListener("load", soon);
  }
}

/* The interactive pieces load when their section is about a screen away */
const toys = { race: "[data-race]", receipt: "[data-receipt]", abalone: "[data-board]", dodge: "[data-arena]", waits: "[data-waits]", scan: "[data-scan]" };
const markers = [];
const fill = (marker) => {
  near.unobserve(marker);
  if (!marker.toy) return;
  const { name, box } = marker.toy;
  marker.toy = null;
  import(`./toys/${name}.js?v=28`).then((toy) => toy.default(box)).catch((e) => console.error(e));
};
const near = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) if (isIntersecting) fill(target);
}, { rootMargin: "900px 0px" });
for (const [name, selector] of Object.entries(toys)) {
  const box = document.querySelector(selector);
  if (!box) continue;
  // An empty box takes no room until its toy fills it, so watch a marker at the top of its parent
  const marker = document.createElement("i");
  marker.style.position = "absolute"; // out of any grid it lands in
  marker.toy = { name, box };
  markers.push(marker);
  box.parentElement.prepend(marker);
  near.observe(marker);
}

/* Someone whose system asks for less motion can still turn it on for this site */
for (const button of $$("[data-motion-switch]")) {
  // The one on the first screen is only there to offer it
  button.hidden = !asked.matches || (button.dataset.motionSwitch === "on" && !still.matches);
  button.textContent = still.matches ? "Turn animation on" : "Turn animation off";
  button.addEventListener("click", () => {
    try { if (still.matches) localStorage.setItem("motion", "on"); else localStorage.removeItem("motion"); } catch { /* private mode */ }
    location.reload();
  });
}

/* The finer print folds away on phones */
if (matchMedia("(max-width: 40rem)").matches) for (const more of $$(".more")) more.open = false;

/* Strips of pictures that only fit by scrolling sideways can be reached with the keyboard */
const strips = new ResizeObserver((entries) => {
  for (const { target } of entries) target.tabIndex = target.scrollWidth > target.clientWidth + 1 ? 0 : -1;
});
for (const strip of $$(".phones, .hotpot-shots")) strips.observe(strip);

/* Muted clips play while they are on screen, and each has its own pause button */
for (const box of $$("[data-clip]")) {
  const video = box.querySelector("video"), button = document.createElement("button");
  let wanted = !still.matches, seen = false;
  button.type = "button";
  button.className = "clip-toggle";
  box.append(button);
  const sync = () => {
    button.textContent = wanted ? "Pause" : "Play clip";
    button.setAttribute("aria-label", `${button.textContent}: ${box.dataset.clip}`);
    if (wanted && seen) video.play().catch(() => {}); else video.pause();
  };
  button.addEventListener("click", () => { wanted = !wanted; sync(); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }, { threshold: 0.25 }).observe(box);
  sync();
}

/* The Pantry Pilot walkthrough is 18 MB, so it only loads when asked for */
for (const box of $$("[data-talk]")) {
  const video = box.querySelector("video"), button = box.querySelector("button");
  button.hidden = false;
  video.controls = false;
  button.addEventListener("click", () => { button.hidden = true; video.controls = true; video.play(); video.focus(); });
}

for (const button of $$("[data-copy]")) {
  const said = document.querySelector("[data-copied]"), label = button.textContent;
  button.hidden = !navigator.clipboard;
  button.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(button.dataset.copy); button.textContent = said.textContent = "Copied"; }
    catch { button.textContent = said.textContent = "Couldn’t copy"; }
    setTimeout(() => { button.textContent = label; said.textContent = ""; }, 2400);
  });
}
