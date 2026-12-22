// Everything drawn over the town: the list of signs, the card for the place you're at, the
// controls and the touch buttons. The words all come from the page, so a project is only
// ever described in one place.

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
    this.dialog.setAttribute("aria-label", "Walk around town");
    this.view = el("div", "walk-view");
    this.view.tabIndex = 0;
    this.view.setAttribute("role", "application");
    this.view.setAttribute("aria-label", "The town. Arrow keys or W A S D to walk, Space to jump, E to use what is in front of you, Escape to leave. Tab goes to the list of places.");
    this.said = el("p", "unseen");
    this.said.setAttribute("role", "status");
    this.over = el("div", "walk-over");
    this.dialog.append(this.view, this.over);
    this.build();
    // A mouse click shouldn't leave Space and Enter stuck on the button that was clicked
    this.dialog.addEventListener("click", (e) => e.detail && !e.target.closest(".walk-card") && this.view.focus({ preventScroll: true }));
  }

  build() {
    // The signs, copied from the directory on the page
    this.chips = {};
    const list = el("nav", "walk-list");
    list.setAttribute("aria-label", "Go to a place");
    this.goal = el("p", "walk-goal");
    list.append(this.goal);
    const row = el("div", "walk-chips");
    for (const link of document.querySelectorAll(".directory a")) {
      const lot = document.querySelector(link.hash);
      const id = lot.dataset.place;
      const chip = button("", () => this.act.go(id), "chip");
      chip.style.cssText = link.style.cssText;
      chip.append(link.querySelector(".sign").cloneNode(true));
      chip.setAttribute("aria-label", `Go to ${link.querySelector(".sign").textContent.trim()}`);
      row.append(chip);
      this.chips[id] = { chip, link, lot };
    }
    list.append(row);

    const tools = el("div", "walk-tools");
    this.sound = button("Sound on", () => {
      const on = this.sound.getAttribute("aria-pressed") !== "true";
      this.sound.setAttribute("aria-pressed", String(on));
      this.sound.textContent = on ? "Sound off" : "Sound on";
      this.act.sound(on);
    });
    this.signs = button("Signs", () => {
      const open = list.classList.toggle("open");
      this.signs.setAttribute("aria-expanded", String(open));
    }, "walk-signs");
    this.signs.setAttribute("aria-expanded", "false");
    tools.append(this.signs, this.sound, button("Leave town", () => this.act.leave(), "walk-leave"));

    this.place = el("div", "walk-place");
    this.hint = button("", () => this.act.use(), "walk-hint");
    this.hint.hidden = true;

    // Controls cross themselves off as they get used
    this.keys = el("ul", "walk-keys");
    const lines = this.touch
      ? [["walk", "Drag on the left to walk"], ["jump", "Jump, and hold it to glide"], ["look", "Drag on the right to look"]]
      : [["walk", "to walk", "W A S D", "or arrows"], ["jump", "to jump, hold it to glide", "Space"], ["look", "to look around", "", "Drag"]];
    this.lines = {};
    for (const [what, text, key, plain] of lines) {
      const line = el("li");
      if (key) line.append(el("kbd", "", key), " ");
      if (plain) line.append(`${plain} `);
      line.append(text);
      this.lines[what] = line;
      this.keys.append(line);
    }

    this.over.append(list, tools, this.place, this.hint, this.keys, this.said);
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

  open(canvas) {
    this.view.append(canvas);
    document.body.append(this.dialog);
    this.dialog.showModal();
    this.view.focus({ preventScroll: true });
  }

  close() {
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
  }

  show(on) {
    this.over.classList.toggle("on", on);
    this.over.inert = !on;
  }

  progress(count, total) {
    this.goal.textContent = count === 0 ? "Light all seven signs" : count < total ? `${count} of ${total} signs lit` : "All seven signs lit";
  }

  light(id, count, total) {
    const { chip, link } = this.chips[id];
    chip.classList.add("lit");
    this.progress(count, total);
    this.said.textContent = `${link.querySelector(".sign").textContent.trim()} sign lit, ${count} of ${total}.`;
  }

  // The card for one place, or none
  card(id) {
    const was = this.place.firstElementChild;
    if (was) {
      was.classList.add("going");
      was.inert = true;
      setTimeout(() => was.remove(), 220);
    }
    this.at = id;
    for (const [key, { chip }] of Object.entries(this.chips)) chip.toggleAttribute("aria-current", key === id);
    if (id) this.place.append(this.makeCard(id));
  }

  makeCard(id) {
    const { link, lot } = this.chips[id];
    const card = el("article", "walk-card");
    card.style.cssText = `--face:var(--${id});--ink:var(--${id}-ink)`;
    const name = el("h2");
    name.append(link.querySelector(".sign").cloneNode(true));
    const shut = button("Close", () => {
      this.card(null);
      this.view.focus({ preventScroll: true });
    }, "walk-shut");
    card.append(name);

    const facts = [...lot.querySelectorAll(".facts > div")].filter((d) => /Role|Team|When/.test(d.firstElementChild.textContent));
    if (facts.length) card.append(el("p", "walk-when", facts.slice(0, 2).map((d) => d.lastElementChild.textContent.trim()).join(". ")));
    for (const bit of lot.querySelectorAll("[data-card]")) {
      const p = el("p");
      const game = bit.closest(".cabinet")?.querySelector("h3");
      if (game) p.append(el("strong", "", `${game.textContent}.`), " ");
      p.append(...[...bit.cloneNode(true).childNodes]);
      card.append(p);
    }

    const actions = el("p", "actions");
    const more = el("a", "button", "Read the full story");
    more.href = link.hash;
    more.addEventListener("click", (e) => {
      e.preventDefault();
      this.act.leave(link.hash);
    });
    actions.append(more);
    const links = [...lot.querySelectorAll(".facts a, .cabinet .actions a.button, .cabinet .actions a.needs-keys")];
    for (const a of new Set(links)) {
      if (this.touch && a.classList.contains("needs-keys")) continue;
      const copy = a.cloneNode(true);
      copy.className = "";
      copy.target = "_blank";
      copy.rel = "noopener";
      if (!/\.\w/.test(copy.textContent)) copy.textContent = copy.textContent.replace(/^./, (c) => c.toUpperCase());
      actions.append(copy);
    }
    card.append(actions, shut);
    return card;
  }

  // What E would do right now
  offer(label) {
    if (label === this.offered) return;
    this.offered = label;
    this.hint.hidden = !label;
    if (!label) return;
    this.hint.replaceChildren(...(this.touch ? [] : [el("kbd", "", "E")]), el("span", "", label));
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
