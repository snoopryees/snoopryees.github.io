// Everything drawn over the room: the row of sewing buttons, the card for the place you're
// at, the controls and the touch buttons. The words all come from the page, so a project is
// only ever described in one place.

const el = (tag, name = "", text = "") => {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (text) node.textContent = text;
  return node;
};
const button = (text, act, name = "") => {
  const node = el("button", name, text);
  node.type = "button";
  node.addEventListener("click", act);
  return node;
};

export class Hud {
  // act: { go(id), leave(hash), sound(on), jump(down), use() }
  constructor(act) {
    this.act = act;
    this.touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
    this.dialog = el("dialog", "walk");
    this.dialog.setAttribute("aria-label", "Walk around the room");
    this.view = el("div", "walk-view");
    this.view.tabIndex = 0;
    this.view.setAttribute("role", "application");
    this.view.setAttribute("aria-label", "The room. Arrow keys or W A S D to walk, Space to jump, E to use what is in front of you, F to read the full story of a place, Alt to free the mouse, Escape to leave. Tab goes to the list of places.");
    this.said = el("p", "unseen");
    this.said.setAttribute("role", "status");
    this.over = el("div", "walk-over");
    this.dialog.append(this.view, this.over);
    this.build();
    // A mouse click shouldn't leave Space and Enter stuck on the button that was clicked
    this.dialog.addEventListener("click", (e) => e.detail && !e.target.closest(".walk-card") && this.grab());
  }

  build() {
    // Seven sewing buttons, one for each place: empty holes until its sign is lit
    this.places = {};
    const row = el("span", "walk-buttons");
    const list = el("nav", "walk-list");
    list.setAttribute("aria-label", "Go to a place");
    for (const link of document.querySelectorAll('.stickers a[href^="#"]')) {
      const section = document.querySelector(link.hash);
      const id = section.dataset.place;
      const logo = link.querySelector("img");
      const sewn = el("i");
      sewn.style.setProperty("--face", `var(--${id})`);
      row.append(sewn);
      const sticker = button("", () => {
        this.list(false);
        this.grab();
        this.act.go(id);
      });
      sticker.append(logo.cloneNode());
      sticker.setAttribute("aria-label", `Go to ${logo.alt}`);
      list.append(sticker);
      this.places[id] = { sewn, sticker, section, hash: link.hash, name: logo.alt };
    }
    this.goal = el("span", "walk-goal", "Light all seven signs");
    this.tally = button("", () => this.list(!list.classList.contains("open")), "walk-tally");
    this.tally.append(row, this.goal, el("span", "walk-short", "Places"));
    this.tally.setAttribute("aria-expanded", "false");
    this.nav = list;
    const corner = el("div", "walk-corner");
    corner.append(this.tally, list);

    const tools = el("div", "walk-tools");
    let loud = false;
    const sound = button("Turn sound on", () => {
      loud = !loud;
      sound.textContent = loud ? "Turn sound off" : "Turn sound on";
      this.act.sound(loud);
    });
    tools.append(sound, button("Leave the room", () => this.act.leave()));

    this.place = el("div", "walk-place");
    this.end = el("div", "walk-end");
    this.end.hidden = true;
    this.end.append(el("p", "", "All seven signs are lit."), button("Say hello", () => this.act.leave("#contact"), "walk-hello"));
    this.hint = button("", () => {
      this.grab();
      this.act.use();
    }, "walk-hint");
    this.hint.hidden = true;

    // Controls cross themselves off as they get used
    this.keys = el("ul", "walk-keys");
    const lines = this.touch
      ? [["walk", "Drag on the left to walk"], ["jump", "Jump, and hold it to glide"], ["look", "Drag on the right to look"]]
      : [["walk", "walk", "W A S D", "arrows"], ["jump", "jump, hold to glide", "Space"], ["look", "look around", "Mouse"], ["cursor", "show the cursor", "Alt"]];
    this.lines = {};
    for (const [what, text, ...caps] of lines) {
      const line = el("li");
      for (const cap of caps) line.append(el("kbd", "", cap));
      line.append(el("span", "", text));
      this.lines[what] = line;
      this.keys.append(line);
    }

    this.over.append(corner, tools, this.place, this.end, this.hint, this.keys, this.said);
    if (this.touch) {
      this.jump = el("button", "walk-jump", "Jump");
      this.jump.type = "button";
      const hold = (down) => (e) => {
        e.preventDefault();
        if (down) this.jump.setPointerCapture(e.pointerId);
        this.act.jump(down);
      };
      this.jump.addEventListener("pointerdown", hold(true));
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) this.jump.addEventListener(type, hold(false));
      this.jump.addEventListener("contextmenu", (e) => e.preventDefault());
      this.stick = el("i", "walk-stick");
      this.stick.append(el("b"));
      this.stick.hidden = true;
      this.over.append(this.jump, this.stick);
    }
  }

  // Keys go to the room again, for when the thing that had the focus has gone
  grab() {
    this.view.focus({ preventScroll: true });
  }

  list(open) {
    this.nav.classList.toggle("open", open);
    this.tally.setAttribute("aria-expanded", String(open));
  }

  open(canvas) {
    this.view.append(canvas);
    document.body.append(this.dialog);
    this.dialog.showModal();
    this.grab();
  }

  close() {
    this.list(false);
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
  }

  show(on) {
    this.over.classList.toggle("on", on);
    this.over.inert = !on;
  }

  light(id, count, total) {
    const { sewn, sticker, name } = this.places[id];
    sewn.classList.add("lit");
    sticker.classList.add("lit");
    this.goal.textContent = count < total ? `${count} of ${total} signs lit` : "All seven signs lit";
    this.said.textContent = `${name} sign lit, ${count} of ${total}.`;
  }

  finale() {
    this.end.hidden = false;
    this.said.textContent = "All seven signs are lit.";
  }

  // The card for one place, or none
  card(id) {
    const was = this.place.firstElementChild;
    if (was) {
      if (was.contains(document.activeElement)) this.grab();
      was.classList.add("going");
      was.inert = true;
      setTimeout(() => was.remove(), 220);
    }
    for (const [key, { sticker }] of Object.entries(this.places)) sticker.toggleAttribute("aria-current", key === id);
    this.shown = id ? this.makeCard(id) : null;
    if (id) this.place.append(this.shown);
    this.dialog.classList.toggle("reading", !!id);
  }

  // How much of the window the card takes up: from the side, or from the foot
  covers() {
    const card = this.shown;
    const size = { side: 0, sheet: 0 };
    if (card) {
      const wide = this.dialog.clientWidth;
      if (card.offsetWidth > wide * 0.7) size.sheet = card.offsetHeight;
      else size.side = card.offsetWidth;
    }
    // The buttons move out of the card's way
    if (size.side !== this.side || size.sheet !== this.sheet) {
      this.side = size.side;
      this.sheet = size.sheet;
      this.dialog.style.setProperty("--side", `${size.side}px`);
      this.dialog.style.setProperty("--sheet", `${size.sheet}px`);
    }
    return size;
  }

  makeCard(id) {
    const { section, hash } = this.places[id];
    const card = el("article", "walk-card");
    const title = el("h2");
    title.append(section.querySelector("h2 img").cloneNode());
    card.append(title);

    const copy = (a) => {
      const link = a.cloneNode(true);
      link.className = "";
      link.target = "_blank";
      link.rel = "noopener";
      return link;
    };
    for (const bit of section.querySelectorAll("[data-card]")) {
      // A game in the arcade keeps its name and its own links with what is said about it
      const part = bit.closest("article");
      const game = part !== section ? part?.querySelector("h3") : null;
      const p = el("p");
      if (game) p.append(el("strong", "", `${game.textContent}.`), " ");
      p.append(...bit.cloneNode(true).childNodes);
      card.append(p);
      if (game) {
        const own = el("p", "walk-links");
        for (const a of part.querySelectorAll(".actions a")) own.append(copy(a));
        card.append(own);
      }
    }

    const actions = el("p", "walk-links walk-actions");
    const more = el("a", "walk-story", "Read the full story");
    if (!this.touch) {
      const cap = el("kbd", "", "F");
      cap.setAttribute("aria-hidden", "true");
      more.prepend(cap);
      more.setAttribute("aria-keyshortcuts", "F");
    }
    more.href = hash;
    more.addEventListener("click", (e) => {
      e.preventDefault();
      this.act.leave(hash);
    });
    actions.append(more);
    for (const a of section.querySelectorAll(".facts a")) actions.append(copy(a));
    actions.append(button("Close", () => this.card(null), "walk-shut"));
    card.append(actions);
    return card;
  }

  // What E would do right now
  offer(label) {
    if (label === this.offered) return;
    this.offered = label;
    this.hint.hidden = !label;
    if (!label) return;
    const riding = label.includes("hop off");
    this.hint.replaceChildren(...(this.touch || riding ? [] : [el("kbd", "", "E")]), el("span", "", label));
  }

  used(what) {
    const line = this.lines[what];
    if (!line || line.classList.contains("done")) return;
    line.classList.add("done");
    if (Object.values(this.lines).every((l) => l.classList.contains("done"))) setTimeout(() => this.keys.classList.add("done"), 1600);
  }

  thumb(stick) {
    if (!this.stick) return;
    this.stick.hidden = !stick;
    if (!stick) return;
    this.stick.style.translate = `${stick.x}px ${stick.y}px`;
    this.stick.firstElementChild.style.translate = `${stick.dx * 52}px ${stick.dy * 52}px`;
  }

  say(text) {
    this.said.textContent = text;
  }
}
