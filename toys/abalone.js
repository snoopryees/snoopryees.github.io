// Play a short game against the evaluation function. The rules, the evaluation and a small
// alpha-beta search live in play/abalone/engine.js; this draws the board and explains the
// move the search just made, term by term.

import { BLACK, WHITE, DRAW, DIRECTIONS, WIN_CAPTURES, cells, newGame, legalMoves, applyMove, explain } from "../play/abalone/engine.js";

const YOU = BLACK, AGENT = WHITE;
const TERMS = {
  material: "Marbles ahead", centre: "Holding the center", cohesion: "Staying together",
  threats: "Marbles it can push off", edge: "Kept off the edge", isolation: "None left alone",
  fragmentation: "Your groups split", stability: "Hard to dislodge", conversion: "No stragglers on the rim",
};
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const place = (el, x, y) => { el.style.transform = `translate(${x}px, ${y}px)`; };

// The board from the 3D bed: a padded yellow hexagon round a felt field, studded along its middle
const hexagon = (w, h) => `M-${w / 2} -${h}H${w / 2}L${w} 0 ${w / 2} ${h}H-${w / 2}L-${w} 0Z`;
const CORNERS = [[-2.45, -4.25], [2.45, -4.25], [4.9, 0], [2.45, 4.25], [-2.45, 4.25], [-4.9, 0]];
const STUDS = CORNERS.flatMap(([x, y], i) => {
  const [a, b] = CORNERS[(i + 1) % 6];
  return [0, 1, 2, 3].map((n) => `<circle class="stud" cx="${x + (a - x) * n / 4}" cy="${y + (b - y) * n / 4}" r=".08"/>`);
}).join("");

// A glossy marble with the bedroom window reflected in it
const marble = (who) => `
  <ellipse class="cast" cx=".07" cy=".12" rx=".43" ry=".4"/>
  <g class="ball-up">
    <circle r=".43" fill="url(#m${who})"/>
    <path class="window" transform="translate(-.15 -.17) rotate(-20)" d="M-.11-.11h.1v.1h-.1ZM.01-.11h.1v.1h-.1ZM-.11.01h.1v.1h-.1ZM.01.01h.1v.1h-.1Z"/>
  </g>`;

export default function abalone(root) {
  const panel = document.querySelector("[data-terms]");
  root.innerHTML = `
    <div class="board-top"><p class="board-says" role="status"></p><p class="board-off"></p></div>
    <svg viewBox="-5.35 -4.7 10.7 9.56" role="group" aria-label="Abalone board. You are black. Pick up to three marbles in a line, then a highlighted space.">
      <defs>
        <radialGradient id="m1" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#6b7086"/><stop offset=".45" stop-color="#23262f"/><stop offset="1" stop-color="#0b0c10"/></radialGradient>
        <radialGradient id="m2" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#ece9f1"/><stop offset="1" stop-color="#a49fb4"/></radialGradient>
      </defs>
      <path class="frame-side" transform="translate(0 .18)" d="${hexagon(5.02, 4.35)}"/>
      <path class="frame" d="${hexagon(5.02, 4.35)}"/>
      <path class="felt" d="${hexagon(4.68, 4.05)}"/>
      ${STUDS}
    </svg>
    <p class="actions"><button class="button" type="button" data-new>New game</button><button class="button button-plain" type="button" data-undo disabled>Take that back</button></p>`;
  const board = root.querySelector("svg"), says = root.querySelector(".board-says"), off = root.querySelector(".board-off");
  const undoButton = root.querySelector("[data-undo]");

  panel.innerHTML = `<h3>What it thinks of its position</h3>
    <ul>${Object.entries(TERMS).map(([key, label]) => `<li data-term="${key}"><span>${label}</span><i><b></b></i></li>`).join("")}</ul>
    <p class="fine"></p>`;
  const bars = Object.fromEntries([...panel.querySelectorAll("li")].map((li) => [li.dataset.term, li.querySelector("b")]));
  const depthNote = panel.querySelector(".fine");

  const holes = cells.map((c) => {
    const hole = svg("circle", { class: "hole", r: 0.36, cx: c.px, cy: c.py });
    const hit = svg("circle", { class: "hit", r: 0.5, cx: c.px, cy: c.py, role: "button", tabindex: "-1", "data-cell": c.index });
    board.append(hole);
    return { hole, hit };
  });
  const layer = board.appendChild(svg("g", {}));
  // Marks go over the marbles, so a push onto a white one shows too
  const marks = cells.map((c) => board.appendChild(svg("circle", { class: "mark", cx: c.px, cy: c.py })));
  holes.forEach(({ hit }) => board.append(hit));

  let state, marbles, picked, targets, past, busy, last, focused = 4;
  const worker = new Worker(new URL("../play/abalone/worker.js", import.meta.url), { type: "module" });
  let request = 0;

  function deal() {
    layer.textContent = "";
    marbles = new Map();
    state.board.forEach((who, i) => {
      if (!who) return;
      const m = svg("g", { class: who === BLACK ? "marble black" : "marble white" });
      m.innerHTML = marble(who);
      place(m, cells[i].px, cells[i].py);
      layer.append(m);
      marbles.set(i, m);
    });
  }

  function start() {
    request++;
    state = newGame("belgian_daisy");
    past = [];
    picked = [];
    last = null;
    busy = false;
    deal();
    think({});
    depthNote.textContent = "Each bar is one of the nine terms I wrote, weighted, right when it favours white.";
    refresh("Your move. Pick up to three black marbles in a line, then a highlighted space.");
  }

  // Which highlighted space means which move for the marbles in hand
  function findTargets() {
    targets = new Map();
    if (!picked.length) return;
    const moves = legalMoves(state).filter((m) => m.cells.length === picked.length && m.cells.every((c) => picked.includes(c)));
    const claims = new Map();
    for (const move of moves) {
      for (const c of move.cells) {
        const to = cells[c].neighbors[move.dir];
        if (to < 0 || picked.includes(to)) continue;
        claims.set(to, [...(claims.get(to) ?? []), move]);
      }
    }
    for (const [to, list] of claims) if (list.length === 1) targets.set(to, list[0]);
  }

  // Up to three in a straight, unbroken line
  function inLine(list) {
    if (list.length < 2) return true;
    return DIRECTIONS.some((_, d) => list.some((first) => {
      let at = first;
      for (let n = 1; n < list.length; n++) { at = cells[at].neighbors[d]; if (!list.includes(at)) return false; }
      return true;
    }));
  }

  function choose(i) {
    if (busy || state.winner || state.turn !== YOU) return;
    if (targets.has(i)) return play(targets.get(i));
    if (state.board[i] !== YOU) picked = [];
    else if (picked.includes(i)) picked = picked.filter((c) => c !== i);
    else picked = picked.length < 3 && inLine([...picked, i]) ? [...picked, i] : [i];
    refresh();
  }

  function refresh(message) {
    findTargets();
    if (message) says.textContent = message;
    holes.forEach(({ hole, hit }, i) => {
      const who = state.board[i], mine = who === YOU;
      // A target, a marble the last move brought here, or a space it left
      const target = targets.has(i), moved = last?.to.includes(i) && who;
      const from = !moved && last?.from.includes(i) && !who;
      marks[i].setAttribute("class", `mark${target ? (who ? " target push" : " target") : moved ? " moved" : from ? " from" : ""}`);
      marks[i].setAttribute("r", target ? (who ? 0.5 : 0.27) : moved ? 0.49 : 0.1);
      hit.classList.toggle("can", targets.has(i) || (mine && !busy && !state.winner));
      hit.setAttribute("aria-label", `${cells[i].name}, ${who === BLACK ? "black" : who === WHITE ? "white" : "empty"}${picked.includes(i) ? ", picked" : ""}${targets.has(i) ? ", move here" : ""}`);
      hit.setAttribute("tabindex", i === focused ? "0" : "-1");
      marbles.get(i)?.classList.toggle("picked", picked.includes(i));
    });
    if (state.winner) delete root.dataset.turn;
    else root.dataset.turn = state.turn === YOU ? "you" : "white";
    off.textContent = `Pushed off: you ${state.captures[YOU]}, white ${state.captures[AGENT]}. First to ${WIN_CAPTURES}.`;
    undoButton.disabled = busy || !past.length;
  }

  function slide(move) {
    const d = DIRECTIONS[move.dir], moving = [...move.cells, ...(move.pushed ?? [])];
    const lifted = moving.map((c) => [c, marbles.get(c)]);
    lifted.forEach(([c]) => marbles.delete(c));
    last = { from: moving, to: moving.map((c) => cells[c].neighbors[move.dir]) };
    for (const [c, m] of lifted) {
      const to = cells[c].neighbors[move.dir];
      m.classList.remove("picked");
      place(m, cells[c].px + d.px, cells[c].py + d.py);
      if (to >= 0) marbles.set(to, m);
      else { m.classList.add("gone"); setTimeout(() => m.remove(), 700); }
    }
  }

  function over() {
    if (!state.winner) return false;
    refresh(state.winner === DRAW ? "A draw." : state.winner === YOU ? "You win. It was only given half a second a move, but you win." : "White wins. Another?");
    return true;
  }

  function play(move) {
    past.push(state);
    slide(move);
    state = applyMove(state, move);
    picked = [];
    if (over()) return;
    busy = true;
    refresh("Thinking.");
    const id = ++request;
    // Let the marbles finish sliding before the answer lands
    setTimeout(() => id === request && worker.postMessage({ id, state, options: { timeMs: 550 } }), 320);
  }

  worker.onmessage = ({ data: { id, move } }) => {
    if (id !== request || !move) return;
    slide(move);
    state = applyMove(state, move);
    busy = false;
    think(explain(state, AGENT));
    depthNote.textContent = `It looked at ${move.stats.nodes.toLocaleString("en-CA")} positions, ${move.stats.depth} moves deep, in ${(move.stats.ms / 1000).toFixed(1)} s.`;
    if (!over()) refresh(move.captures ? "It pushed one of yours off. Your move." : "Your move.");
  };

  // Bars share one scale, so a long bar really does matter more than a short one
  function think(terms) {
    const most = Math.max(12, ...Object.keys(TERMS).map((k) => Math.abs(terms[k] ?? 0)));
    for (const key in TERMS) {
      const share = (terms[key] ?? 0) / most;
      bars[key].style.transform = `scaleX(${share.toFixed(3)})`;
      bars[key].parentElement.title = (terms[key] ?? 0).toFixed(1);
    }
  }

  board.addEventListener("click", (e) => { const c = e.target.dataset?.cell; if (c !== undefined) { focused = +c; choose(+c); } });
  board.addEventListener("keydown", (e) => {
    const c = e.target.dataset?.cell;
    if (c === undefined) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return choose(+c); }
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [-0.5, -1], ArrowDown: [0.5, 1] }[e.key];
    if (!way) return;
    e.preventDefault();
    // The neighbour that lies most nearly in that direction
    const near = cells[c].neighbors.filter((n) => n >= 0)
      .map((n) => [n, (cells[n].px - cells[c].px) * way[0] + (cells[n].py - cells[c].py) * way[1]])
      .sort((a, b) => b[1] - a[1])[0];
    if (!near || near[1] <= 0.2) return;
    holes[focused].hit.setAttribute("tabindex", "-1");
    focused = near[0];
    holes[focused].hit.setAttribute("tabindex", "0");
    holes[focused].hit.focus();
  });
  root.querySelector("[data-new]").addEventListener("click", start);
  undoButton.addEventListener("click", () => {
    if (busy || !past.length) return;
    request++;
    state = past.pop();
    picked = [];
    last = null;
    deal();
    think(explain(state, AGENT));
    refresh("Taken back. Your move.");
  });

  start();
}
