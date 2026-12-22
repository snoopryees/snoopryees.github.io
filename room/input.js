// Keyboard, mouse, finger and gamepad, boiled down to four numbers and three buttons.
//
//   x, y          which way to walk, seen from the camera; length up to 1
//   lookX, lookY  how far to turn the camera since last asked
//   jump          held down (hold it in the air to glide)
//   use, read, leave   pressed since last asked
//
// A mouse steers the camera the way it does in most games: it is held by the window, with no
// cursor, until Alt or Escape lets it go. A click on the room takes it back. Where a browser
// won't hold it, or while it is loose, dragging with either button turns the camera instead.

const KEYS = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down",
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "jump", KeyE: "use", Enter: "use", KeyF: "read", KeyQ: "turnLeft", KeyR: "turnRight",
};
const STICK = 52; // how far a thumb travels for full speed
const dead = (v) => (Math.abs(v) < 0.16 ? 0 : v);

export class Input {
  // `view` takes the pointer, `scope` takes the keys. onUsed(what) reports each control the
  // first time and every time it is used, so the on-screen list can tick itself off.
  constructor(scope, view, { onUsed = () => {}, onHold = () => {} } = {}) {
    this.scope = scope;
    this.view = view;
    this.used = onUsed;
    this.held = new Set();
    this.stick = null;
    this.drag = null;
    this.pinch = 0;
    this.x = this.y = this.lookX = this.lookY = this.zoom = 0;
    this.thumbs = { jump: false };
    this.pressed = { use: false, read: false, leave: false };
    this.wasPad = {};
    this.stop = new AbortController();
    const on = (target, types, act, more) => types.split(" ").forEach((type) => target.addEventListener(type, act, { signal: this.stop.signal, ...more }));

    on(scope, "keydown", (e) => this.key(e, true));
    on(window, "keyup", (e) => this.key(e, false));
    on(window, "blur", () => this.release());
    on(document, "visibilitychange", () => document.hidden && this.release());
    on(view, "pointerdown", (e) => this.down(e));
    on(view, "pointermove", (e) => this.move(e));
    on(view, "pointerup pointercancel lostpointercapture", (e) => this.up(e));
    on(view, "contextmenu", (e) => e.preventDefault());
    on(document, "pointerlockchange", () => {
      this.drag = null;
      this.freed = performance.now();
      onHold(this.holding);
    });
    on(view, "wheel", (e) => {
      e.preventDefault();
      this.zoom += Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100);
    }, { passive: false });
  }

  get holding() {
    return document.pointerLockElement === this.view;
  }

  // Needs a click or a key press behind it, and may still be refused
  hold() {
    if (this.holding || !matchMedia("(pointer: fine)").matches) return;
    try {
      this.view.requestPointerLock?.()?.catch?.(() => {});
    } catch { /* dragging still works */ }
  }

  free() {
    if (this.holding) document.exitPointerLock();
  }

  key(e, isDown) {
    if (e.key === "Alt") {
      e.preventDefault(); // or Windows opens the browser's menu
      if (!isDown || e.repeat) return;
      this.used("cursor");
      if (this.holding) this.free();
      else this.hold();
      return;
    }
    // A Mac never says when a key is let go under Cmd
    if (e.key === "Meta") return this.release();
    const what = KEYS[e.code];
    if (!what) return;
    // Letting go always counts, even with Alt down, or you would walk on for ever
    if (!isDown) return void this.held.delete(what);
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Space and Enter belong to whatever button or link has the focus
    const press = e.code === "Space" || e.code === "Enter";
    if (press && e.target.closest?.("button, a, input")) return;
    e.preventDefault();
    this.held.add(what);
    if (e.repeat) return;
    if (what in this.pressed) this.pressed[what] = true;
    else this.used(what === "jump" ? what : what.startsWith("turn") ? "look" : "walk");
  }

  release() {
    this.held.clear();
    this.stick = this.drag = null;
    this.thumbs.jump = false;
  }

  // On a touch screen the left half is a stick that starts wherever the thumb lands and
  // the rest turns the camera. A mouse only ever turns the camera.
  down(e) {
    if (this.holding || e.button === 1 || e.button > 2) return;
    this.view.setPointerCapture(e.pointerId);
    if (e.pointerType === "mouse" && e.button === 0) this.hold();
    const box = this.view.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    if (e.pointerType === "touch" && !this.stick && x < box.width * 0.5 && y > box.height * 0.35) {
      this.stick = { id: e.pointerId, x, y, dx: 0, dy: 0 };
    } else if (!this.drag) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, touch: e.pointerType === "touch" };
  }

  move(e) {
    const { stick, drag } = this;
    if (this.holding) {
      // Windows now and then reports one enormous step
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.lookX += e.movementX * 0.0026;
      this.lookY += e.movementY * 0.0022;
      this.looked = (this.looked ?? 0) + Math.hypot(e.movementX, e.movementY);
      if (this.looked > 150) this.used("look");
      return;
    }
    if (stick?.id === e.pointerId) {
      const box = this.view.getBoundingClientRect();
      stick.dx = (e.clientX - box.left - stick.x) / STICK;
      stick.dy = (e.clientY - box.top - stick.y) / STICK;
      const far = Math.hypot(stick.dx, stick.dy);
      if (far > 1) stick.dx /= far, stick.dy /= far;
      if (far > 0.4) this.used("walk");
    } else if (drag?.id === e.pointerId) {
      const speed = drag.touch ? 0.0062 : 0.0046;
      this.lookX += (e.clientX - drag.x) * speed;
      this.lookY += (e.clientY - drag.y) * speed;
      drag.far += Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.far > 40) this.used("look");
    }
  }

  up(e) {
    if (this.stick?.id === e.pointerId) this.stick = null;
    if (this.drag?.id === e.pointerId) this.drag = null;
  }

  // Once a frame.
  read() {
    const has = (k) => (this.held.has(k) ? 1 : 0);
    let x = has("right") - has("left");
    let y = has("up") - has("down");
    let jump = this.held.has("jump") || this.thumbs.jump;
    let turn = has("turnRight") - has("turnLeft");
    let tilt = 0;
    if (this.stick) {
      x += this.stick.dx;
      y -= this.stick.dy;
    }
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === "standard");
    if (pad) {
      const [ax, ay, bx, by] = pad.axes.map(dead);
      const down = (i) => !!pad.buttons[i]?.pressed;
      x += ax + down(15) - down(14);
      y += -ay + down(12) - down(13);
      turn += bx;
      tilt += by;
      jump ||= down(0);
      if (down(2) && !this.wasPad.use) this.pressed.use = true;
      if (down(3) && !this.wasPad.read) this.pressed.read = true;
      if (down(9) && !this.wasPad.leave) this.pressed.leave = true;
      this.wasPad = { use: down(2), read: down(3), leave: down(9) };
      if (ax || ay) this.used("walk");
      if (bx || by) this.used("look");
      if (down(0)) this.used("jump");
    }
    const long = Math.hypot(x, y);
    if (long > 1) x /= long, y /= long;
    const out = { x, y, jump, turn, tilt, lookX: this.lookX, lookY: this.lookY, zoom: this.zoom, ...this.pressed };
    this.lookX = this.lookY = this.zoom = 0;
    this.pressed = { use: false, read: false, leave: false };
    return out;
  }

  end() {
    this.free();
    this.stop.abort();
  }
}
