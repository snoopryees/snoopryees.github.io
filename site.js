// Everything on the page that needs script. All of it is extra: with JavaScript off the
// page still shows every project, picture and link.

const root = document.documentElement;
const asked = matchMedia("(prefers-reduced-motion: reduce)");
const still = { get matches() { return asked.matches && root.dataset.motion !== "on"; } };
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* Signs start as one uncut bar and get their letters cut the first time they come into view */
if (!still.matches) {
  const cut = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      cut.unobserve(target);
      target.classList.replace("whole", "cutting");
      // Once the last letter is cut, drop the extra layer the animation ran on
      Promise.allSettled(target.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => target.classList.remove("cutting"));
    }
  }, { rootMargin: "0px 0px -12% 0px" });
  for (const sign of $$(".lot > h2.sign")) {
    if (sign.getBoundingClientRect().top < innerHeight) continue;
    sign.setAttribute("aria-label", sign.textContent.trim().replace(/\s+/g, " "));
    let n = 0;
    for (const line of $$(".line", sign)) {
      line.innerHTML = [...line.textContent].map((ch) => `<i aria-hidden="true" style="--i:${n++}">${ch}</i>`).join("");
    }
    sign.classList.add("whole");
    cut.observe(sign);
  }
}

/* The town. Its still is swapped for the live one where that's cheap: a mouse, room to show
   it, a real graphics card, and nobody asking for less motion or less data. Everywhere else
   it loads when the button is pressed. */
const stage = document.querySelector("[data-stage]"), walks = $$("[data-walk]");
if (window.WebGL2RenderingContext && window.HTMLDialogElement) {
  let town;
  const load = () => (town ??= import("./town/index.js?v=20").then((m) => m.mount(stage, { calm: still.matches })));
  const walk = async (button) => {
    const label = button?.textContent;
    if (button) { button.disabled = true; button.textContent = "Building the town"; }
    try { (await load()).play(); }
    catch (e) { console.error(e); if (button) button.after(Object.assign(document.createElement("span"), { textContent: "This browser couldn’t draw it. Everything in it is on this page too." })); }
    if (button) { button.disabled = false; button.textContent = label; }
  };
  for (const button of walks) { button.hidden = false; button.addEventListener("click", () => walk(button)); }
  if (location.hash === "#town") walk(walks[0]);

  const roomy = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 60rem) and (min-aspect-ratio: 1/1)").matches;
  if (roomy && !still.matches && !navigator.connection?.saveData) {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    const soon = () => (window.requestIdleCallback ?? setTimeout)(() => load().then((t) => t.live()).catch((e) => console.error(e)), { timeout: 1500 });
    if (gl) document.readyState === "complete" ? soon() : addEventListener("load", soon);
  }
}

/* The interactive pieces load when their section is about a screen away */
const toys = { race: "[data-race]", receipt: "[data-receipt]", abalone: "[data-board]", dodge: "[data-arena]", waits: "[data-waits]", scan: "[data-scan]" };
const near = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    near.unobserve(target);
    const { name, box } = target.toy;
    import(`./toys/${name}.js?v=20`).then((toy) => toy.default(box)).catch((e) => console.error(e));
  }
}, { rootMargin: "900px 0px" });
for (const [name, selector] of Object.entries(toys)) {
  const box = document.querySelector(selector);
  if (!box) continue;
  // An empty box takes no room until its toy fills it, so watch a marker at the top of its parent
  const marker = document.createElement("i");
  marker.style.position = "absolute"; // out of any grid it lands in
  marker.toy = { name, box };
  box.parentElement.prepend(marker);
  near.observe(marker);
}

/* Someone whose system asks for less motion can still turn it on for this site */
for (const button of $$("[data-motion-switch]")) {
  button.hidden = !asked.matches;
  button.textContent = still.matches ? "Turn animation on" : "Turn animation off";
  button.addEventListener("click", () => {
    try { if (still.matches) localStorage.setItem("motion", "on"); else localStorage.removeItem("motion"); } catch { /* private mode */ }
    location.reload();
  });
}

/* The finer print folds away on phones */
if (matchMedia("(max-width: 40rem)").matches) for (const more of $$(".more")) more.open = false;

/* Muted clips play while they are on screen, and each has its own pause button */
for (const box of $$("[data-clip]")) {
  const video = box.querySelector("video"), button = document.createElement("button");
  let wanted = !still.matches, seen = false;
  button.type = "button";
  button.className = "clip-toggle";
  box.append(button);
  const sync = () => {
    button.textContent = wanted ? "Pause" : "Play clip";
    button.setAttribute("aria-label", `${wanted ? "Pause" : "Play"} the ${box.dataset.clip} clip`);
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
