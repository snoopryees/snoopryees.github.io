// Keyboard, mouse, finger and gamepad, boiled down to four numbers and three buttons.
//
//   x, y          which way to walk, seen from the camera; length up to 1
//   lookX, lookY  how far to turn the camera since last asked
//   jump          held down (hold it in the air to glide)
//   use, leave    pressed since last asked

const KEYS = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down",
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "jump", KeyE: "use", Enter: "use", KeyQ: "turnLeft", KeyR: "turnRight",
};
const STICK = 52; // how far a thumb travels for full speed
const dead = (v) => (Math.abs(v) < 0.16 ? 0 : v);

export class Input {
  // `view` takes the pointer, `scope` takes the keys. onUsed(what) reports each control the
  // first time and every time it is used, so the on-screen list can tick itself off.
  constructor(scope, view, { onUsed = () => {} } = {}) {
    this.scope = scope;
    this.view = view;
    this.used = onUsed;
    this.held = new Set();
    this.stick = null;
    this.drag = null;
    this.pinch = 0;
    this.x = this.y = this.lookX = this.lookY = this.zoom = 0;
    this.thumbs = { jump: false };
    this.pressed = { use: false, leave: false };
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
    on(view, "wheel", (e) => {
      e.preventDefault();
      this.zoom += Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100);
    }, { passive: false });
  }

  key(e, isDown) {
    const what = KEYS[e.code];
    if (!what || e.ctrlKey || e.metaKey || e.altKey) return;
    // Space and Enter belong to whatever button or link has the focus
    const press = e.code === "Space" || e.code === "Enter";
    if (isDown && press && e.target.closest?.("button, a, input")) return;
    if (isDown) e.preventDefault();
    if (isDown && !e.repeat) {
      this.held.add(what);
      if (what === "use") this.pressed.use = true;
      this.used(what === "jump" || what === "use" ? what : what.startsWith("turn") ? "look" : "walk");
    }
    if (!isDown) this.held.delete(what);
  }

  release() {
    this.held.clear();
    this.stick = this.drag = null;
    this.thumbs.jump = false;
  }

  // On a touch screen the left half is a stick that starts wherever the thumb lands and
  // the rest turns the camera. A mouse only ever turns the camera.
  down(e) {
    if (e.button > 0) return;
    this.view.setPointerCapture(e.pointerId);
    const box = this.view.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    if (this.walks && e.pointerType === "touch" && !this.stick && x < box.width * 0.5 && y > box.height * 0.35) {
      this.stick = { id: e.pointerId, x, y, dx: 0, dy: 0 };
    } else if (!this.drag) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, touch: e.pointerType === "touch", at: { x, y } };
  }

  move(e) {
    const { stick, drag } = this;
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
    if (this.drag?.id === e.pointerId) {
      if (this.drag.far < 8 && e.type === "pointerup") this.tap = this.drag.at;
      this.drag = null;
    }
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
      if ((down(2) && !this.wasPad.use) || (down(3) && !this.wasPad.use)) this.pressed.use = true;
      if (down(9) && !this.wasPad.leave) this.pressed.leave = true;
      this.wasPad = { use: down(2) || down(3), leave: down(9) };
      if (ax || ay) this.used("walk");
      if (bx || by) this.used("look");
      if (down(0)) this.used("jump");
    }
    const long = Math.hypot(x, y);
    if (long > 1) x /= long, y /= long;
    const out = { x, y, jump, turn, tilt, lookX: this.lookX, lookY: this.lookY, zoom: this.zoom, tap: this.tap, ...this.pressed };
    this.lookX = this.lookY = this.zoom = 0;
    this.tap = null;
    this.pressed = { use: false, leave: false };
    return out;
  }

  end() {
    this.stop.abort();
  }
}
