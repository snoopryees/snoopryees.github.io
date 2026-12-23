// For somebody the room is slow for. Usually their browser isn't using the graphics card, which
// is one switch, if you know where it is. site.js loads this only when it's needed, so its
// styles are kept in here with it.

const STYLE = `
.slow {
  width: min(32rem, 100vw - 1.25rem);
  max-width: none;
  max-height: calc(100dvh - 1.25rem);
  margin: auto;
  padding: 14px;
  border: 0;
  border-radius: 14px;
  overflow: hidden;
  background: var(--cotton);
  color: var(--navy);
  outline: 2px dashed var(--navy-soft);
  outline-offset: -8px;
  box-shadow: 0 6px 0 color-mix(in srgb, var(--wall) 65%, var(--navy)), 0 18px 40px rgb(10 5 30 / 0.45);
  font: 500 var(--size-body) / 1.5 var(--text);
  animation: slow-in 460ms var(--out) both;
}
.slow[open] { display: flex; }
.slow::backdrop { background: rgb(14 12 44 / 0.62); }
/* It's this that scrolls in a small window, so nothing slides under the stitching */
.slow-in { flex: 1; min-width: 0; padding: 1.05rem 1.05rem 0.95rem; overflow-y: auto; overscroll-behavior: contain; }
.slow-in:focus { outline: none; }
@keyframes slow-in { from { opacity: 0; translate: 0 2rem; } }
.slow h2 { font-size: clamp(1.5rem, 1.2rem + 1.2vw, 2rem); }
.slow h2 + p { margin-top: 0.8rem; }
.slow ol, .slow ul { display: grid; gap: 0.95rem; margin-top: 1.15rem; padding-left: 1.45rem; }
.slow ol { list-style: decimal; }
.slow ul { list-style: disc; }
.slow li::marker { font-weight: 800; }
.slow li p { margin-top: 0.6rem; }
/* The address to go to, and the row to look for when you're there, drawn the way it looks */
.slow-at, .slow-row { display: flex; align-items: center; gap: 0.6rem 0.8rem; margin-top: 0.5rem; }
.slow-at code { flex: 1; min-width: 0; padding: 0.6rem 0.75rem; border-radius: 10px; background: #ecebf9; font: 600 0.875rem / 1.4 var(--mono); overflow-wrap: anywhere; user-select: all; -webkit-user-select: all; }
.slow-at .button { --button: var(--wall); --deep: 3px; min-width: 6em; font-size: 1rem; }
.slow-row { padding: 0.65rem 0.75rem; border: 2px solid var(--wall); border-radius: 10px; font-size: 1rem; font-weight: 800; line-height: 1.3; }
.slow-row span { flex: 1; }
.slow-row i { position: relative; flex: none; width: 2.8rem; height: 1.6rem; border-radius: 1rem; background: var(--navy); animation: slow-track 500ms 700ms var(--in-out) backwards; }
.slow-row i::after { content: ""; position: absolute; top: 0.25rem; left: 0.25rem; width: 1.1rem; height: 1.1rem; border-radius: 50%; background: var(--lime); translate: 1.2rem; animation: slow-knob 500ms 700ms var(--in-out) backwards; }
@keyframes slow-track { from { background: var(--navy-soft); } }
@keyframes slow-knob { from { translate: 0; background: var(--cotton); } }
.slow-row i.box { width: 1.35rem; height: 1.35rem; border-radius: 5px; animation: none; }
.slow-row i.box::after { top: 0.15rem; left: 0.45rem; width: 0.42rem; height: 0.78rem; border: solid var(--lime); border-width: 0 3px 3px 0; border-radius: 0; background: none; translate: none; rotate: 42deg; animation: none; }
@media (prefers-reduced-motion: reduce) {
  html:not([data-motion="on"]) .slow-row i, html:not([data-motion="on"]) .slow-row i::after { animation: none; }
}
.slow-more { margin-top: 1.15rem; font-size: var(--size-small); line-height: 1.45; }
.slow-more + .slow-more { margin-top: 0.5rem; }
.slow-do { display: flex; flex-wrap: wrap; gap: 0.9rem 1rem; margin-top: 1.4rem; }
.slow-do .button-plain { --button: var(--wall); }
@media (max-width: 30rem) {
  .slow-in { padding: 0.6rem 0.5rem 0.7rem; }
  .slow-at { column-gap: 0.6rem; }
  .slow-at code { padding-inline: 0.55rem; }
  .slow-at .button { min-width: 5em; }
}

/* The line in the room. It stays clear of the buttons in both top corners, and of the card. */
.walk-slow {
  position: absolute;
  top: var(--near);
  left: 50%;
  translate: -50%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0 1rem;
  width: max-content;
  max-width: calc(100% - var(--near) * 2 - var(--side));
  padding: 0 1rem;
  border-radius: 12px;
  background: var(--cotton);
  color: var(--navy);
  box-shadow: 0 4px 0 color-mix(in srgb, var(--wall) 65%, var(--navy));
  font: 800 1rem / 1.25 var(--text);
  animation: slow-line 420ms var(--out);
}
@keyframes slow-line { from { opacity: 0; } }
.walk-slow button { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
.walk-slow button span { text-decoration: underline; text-underline-offset: 0.2em; }
.walk .walk-slow :focus-visible { outline-color: var(--navy); }
@media (max-width: 80rem) { .walk-slow { top: calc(var(--near) + 4rem); left: calc(50% - var(--side) / 2); } }
@media (max-width: 40rem) { .walk-slow { top: calc(var(--near) + 7.1rem); } .walk-end:not([hidden]) ~ .walk-slow { top: calc(var(--near) + 14rem); } }
@media (max-width: 23.5rem) { .walk-slow { column-gap: 0.65rem; padding: 0 0.6rem; font-size: 0.9375rem; } }
@media (max-height: 30rem) { .walk-end:not([hidden]) ~ .walk-slow { top: calc(var(--near) + 9rem); } }
`;

const el = (tag, name = "", ...inside) => {
  const node = document.createElement(tag);
  if (name) node.className = name;
  node.append(...inside);
  return node;
};
const button = (name, act, ...inside) => {
  const node = el("button", name, ...inside);
  node.type = "button";
  node.addEventListener("click", act);
  return node;
};
const dress = () => document.querySelector("#slow-style") ?? document.head.append(Object.assign(el("style", "", STYLE), { id: "slow-style" }));

// Where the switch is and what it's called, read off Chrome and Edge 159, Opera GX 142 and
// Firefox 164 in December 2026. Brave's is from its forum. An older Firefox takes that address to its General page, which
// is where it kept the same two boxes.
const LABEL = "Use graphics acceleration when available";
const SWITCHES = {
  Chrome: { at: "chrome://settings/system", last: "Press Relaunch beside it, then come back here." },
  Edge: { at: "edge://settings/system/manageSystem" },
  Brave: { at: "brave://settings/system" },
  Opera: { at: "opera://settings/system" },
  Firefox: { at: "about:preferences#tabsBrowsing", first: "Under Performance, uncheck “Use recommended performance settings”.", label: "Use hardware acceleration when available" },
};

function whose() {
  const { userAgent: ua, userAgentData, maxTouchPoints, brave } = navigator;
  // Every browser on an iPhone or iPad is Safari inside, and an iPad says it's a Mac
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) return "iPhone";
  if (/Android/.test(ua)) return "Android";
  if (brave) return "Brave";
  for (const [mark, name] of [["Edg/", "Edge"], ["OPR/", "Opera"], ["Firefox/", "Firefox"]]) if (ua.includes(mark)) return name;
  // Plenty of others call themselves Chrome, and keep their settings somewhere else
  const brands = userAgentData?.brands.map((b) => b.brand) ?? [];
  if (ua.includes("Chrome/")) return !brands.length || brands.some((b) => /Google Chrome|HeadlessChrome/.test(b)) ? "Chrome" : "";
  return /Macintosh.*Safari\//.test(ua) ? "Safari" : "";
}

// Go here, turn this on, start again
function steps(name, said) {
  const { at, first, label = LABEL, last = `Restart ${name}, then come back here.` } = SWITCHES[name] ?? {};
  if (!at) return [["Open your browser’s settings and search for “acceleration”."], ["Turn on the switch that comes up, then restart the browser and come back here."]];
  const copy = button("button", async () => {
    try {
      await navigator.clipboard.writeText(at);
      copy.textContent = "Copied";
    } catch {
      copy.textContent = "Couldn’t";
    }
    said.textContent = copy.textContent === "Copied" ? "Address copied" : "Couldn’t copy the address";
    setTimeout(() => (copy.textContent = "Copy"), 2400);
  }, "Copy");
  copy.setAttribute("aria-label", "Copy the address");
  copy.hidden = !navigator.clipboard;
  // A long one breaks between its parts
  const address = el("code", "", ...at.match(/#?[^/#]+\/*/g).flatMap((part, i) => (i ? [el("wbr"), part] : [part])));
  const box = name === "Firefox";
  const row = [el("span", "", label), el("i", box ? "box" : "")];
  return [
    ["Open a new tab and go to this address:", el("div", "slow-at", address, copy)],
    ...(first ? [[first]] : []),
    [box ? "Check this box:" : "Turn this on:", el("div", "slow-row", ...(box ? row.reverse() : row))],
    [last],
  ];
}

// What to say: a heading, a paragraph, a list (numbered if the order matters) and the small print
function text(kind, said) {
  const name = whose();
  const phone = name === "iPhone" || name === "Android";
  const theirs = !phone && name !== "Safari"; // whether it leaves this up to them at all
  const page = "Everything in the room is on this page as well.";
  if (kind === "card") {
    const list = phone
      ? [["Turn off Low Power Mode or battery saver."], ["Close your other apps and tabs."]]
      : [["Plug a laptop in, and turn off battery saver."], ["Close other games, videos and busy tabs."]];
    // The switch is most likely on already, or this would be much slower still
    if (theirs) list.push(["If it’s still slow, check that your browser is allowed to use the graphics card.", ...steps(name, said).flatMap(([text, ...what]) => [el("p", "", text), ...what])]);
    const more = /Windows/.test(navigator.userAgent) ? ["With two graphics cards, Windows picks which one a browser gets. That’s in Settings, under System, Display, Graphics."] : [];
    return { title: "Running slowly?", say: "The room is a lot to draw. These usually help:", list, more };
  }
  const slow = "so it has to draw the whole room the slow way.";
  if (kind === "software" && !theirs) {
    return { title: "This is going to be laggy", say: `This browser isn’t using the graphics card, ${slow} It may do better in another browser, or on a computer.`, more: [page] };
  }
  if (!window.WebGL2RenderingContext && theirs) {
    return { title: "This browser is too old for the room", say: "It can’t draw in 3D. Update it, or open this page in another one.", more: [page] };
  }
  if (name === "iPhone") {
    return { title: "The room can’t be drawn here", say: "It needs 3D, and Lockdown Mode turns that off. To allow it on this site:", list: [["Tap the Page Menu button by the address, then Website Settings."], ["Turn off Lockdown Mode for this website."]], order: true, more: ["Not in Lockdown Mode? Then update your software in Settings.", page] };
  }
  if (name === "Android") {
    return { title: "The room can’t be drawn here", say: "It needs 3D, and this browser can’t do that at the moment. Update it, or open this page on a computer.", more: [page] };
  }
  if (name === "Safari") {
    return { title: "The room can’t be drawn here", say: "It needs 3D, and Lockdown Mode turns that off in Safari. To allow it on this site:", list: [[`Open the Safari menu and choose Settings for ${location.hostname}.`], ["Uncheck Enable Lockdown Mode."]], order: true, more: ["Not in Lockdown Mode? Then update macOS, which updates Safari with it.", page] };
  }
  const other = `Already on${name === "Firefox" ? ", or not there" : ""}? Then it’s usually an old graphics driver, or a remote desktop.`;
  return kind === "none"
    ? { title: "The room needs your graphics card", say: "That’s the part of a computer that draws 3D, and this browser isn’t using it. One switch usually fixes it:", list: steps(name, said), order: true, more: [other, page] }
    : { title: "This is going to be laggy", say: `Your browser isn’t using this computer’s graphics card, ${slow} One switch usually fixes it:`, list: steps(name, said), order: true, more: [other] };
}

// kind: "software" when the processor is doing the drawing, "none" when nothing can, or "card"
// when it looks fine and is slow all the same. Resolves to whether they want to play anyway.
export function help(kind) {
  dress();
  const said = el("p", "unseen");
  said.setAttribute("role", "status");
  const { title, say, list = [], order, more } = text(kind, said);
  const words = el("div", "slow-in", Object.assign(el("h2", "", title), { id: "slow-title" }), Object.assign(el("p", "", say), { id: "slow-say" }));
  const box = el("dialog", "slow", words);
  box.setAttribute("aria-labelledby", "slow-title");
  box.setAttribute("aria-describedby", "slow-say");
  if (list.length) words.append(el(order ? "ol" : "ul", "", ...list.map((item) => el("li", "", ...item))));
  words.append(...more.map((text) => el("p", "slow-more", text)));

  return new Promise((done) => {
    let play = false;
    const shut = (yes) => () => {
      play = yes;
      box.close();
    };
    const does = el("p", "slow-do");
    if (kind === "software") does.append(button("button", shut(true), "Play anyway"));
    does.append(button(kind === "software" ? "button button-plain" : "button", shut(false), kind === "card" ? "Back to the room" : "Back to the page"));
    words.append(does, said);
    // The room listens to the whole window
    box.addEventListener("keydown", (e) => e.stopPropagation());
    box.addEventListener("close", () => {
      box.remove();
      done(play);
    });
    document.body.append(box);
    box.showModal();
    // The words first, not whichever button happens to come first
    words.tabIndex = -1;
    words.focus();
  });
}

// One line over the room, offering the same help. The mouse may be held, so it has keys too.
export function nudge(over, { stop, go }) {
  dress();
  const keys = new AbortController();
  const line = el("div", "walk-slow");
  const done = () => {
    keys.abort();
    line.remove();
  };
  const why = async () => {
    done();
    stop();
    await help("card");
    go();
  };
  const cap = (letter) => {
    if (matchMedia("(hover: none) and (pointer: coarse)").matches) return [];
    const key = el("kbd", "", letter);
    key.setAttribute("aria-hidden", "true");
    return [key];
  };
  const [ask, hide] = [button("", why, ...cap("H"), el("span", "", "Find out why")), button("", done, ...cap("X"), el("span", "", "Hide"))];
  ask.setAttribute("aria-keyshortcuts", "H");
  hide.setAttribute("aria-keyshortcuts", "X");
  line.setAttribute("role", "status");
  line.append(el("span", "", "Running slowly?"), ask, hide);
  over.append(line);
  addEventListener("keydown", (e) => {
    if (over.inert || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "KeyH") why();
    if (e.code === "KeyX") done();
  }, { signal: keys.signal });
  over.closest("dialog").addEventListener("close", done, { once: true });
}
