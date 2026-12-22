// Abalone rules and evaluation, ported from the Python project (board.py, game.py,
// minimax_agent.py). The search at the bottom is new and much smaller than the original.

export const EMPTY = 0, BLACK = 1, WHITE = 2, DRAW = 3;
export const WIN_CAPTURES = 6;
export const LAYOUTS = ['standard', 'belgian_daisy', 'german_daisy'];

// ---------------------------------------------------------------- board geometry

const VECTORS = [[1, -1, 0], [1, 0, -1], [0, 1, -1], [-1, 1, 0], [-1, 0, 1], [0, -1, 1]];
const HALF_ROOT3 = Math.sqrt(3) / 2;

// px/py are screen offsets in cell spacings (y down), oriented like the project's
// web app: row A at the bottom, column 1 on the left.
export const DIRECTIONS = VECTORS.map(([x, y, z], index) =>
  ({ index, x, y, z, px: -(x + z / 2), py: -z * HALF_ROOT3 }));

export const cells = [];
for (let z = -4; z <= 4; z++) {
  for (let x = Math.min(4, 4 - z); x >= Math.max(-4, -4 - z); x--) {
    const y = -x - z, row = 'ABCDEFGHI'[z + 4], col = 5 - x;
    cells.push({
      index: cells.length, name: row + col, row, col, x, y, z,
      px: -(x + z / 2), py: -z * HALF_ROOT3,
      ring: Math.max(Math.abs(x), Math.abs(y), Math.abs(z)),
    });
  }
}

const NB = new Int8Array(61 * 6).fill(-1);      // neighbour of cell c in direction d
const RING = Int8Array.from(cells, (c) => c.ring);
const cellAt = new Map(cells.map((c) => [`${c.x},${c.z}`, c.index]));
for (const c of cells) {
  c.neighbors = VECTORS.map(([dx, , dz], d) => {
    const n = cellAt.get(`${c.x + dx},${c.z + dz}`) ?? -1;
    NB[c.index * 6 + d] = n;
    return n;
  });
}

// For each rim cell, one ray per off-board direction, running back inwards.
const RAYS = cells.map((c) => {
  const rays = [];
  for (let d = 0; d < 6; d++) {
    if (c.neighbors[d] >= 0) continue;
    const ray = [];
    for (let at = c.index; at >= 0; at = NB[at * 6 + (d + 3) % 6]) ray.push(at);
    rays.push(ray);
  }
  return rays;
});

// ---------------------------------------------------------------- state

// Rows run A..I, each listed from the highest column down, exactly as board.py
// writes them (2 = black, 3 = white).
const SETUPS = {
  standard: '22222 222222 1122211 11111111 111111111 11111111 1133311 333333 33333',
  belgian_daisy: '33122 333222 1331221 11111111 111111111 11111111 1221331 222333 22133',
  german_daisy: '11111 331122 3331222 13311221 111111111 12211331 2221333 221133 11111',
};

export function newGame(layout = 'standard', { maxPlies = 200 } = {}) {
  if (!LAYOUTS.includes(layout)) throw new Error(`unknown layout: ${layout}`);
  const board = new Uint8Array(61);
  let i = 0;
  for (const row of SETUPS[layout].split(' ')) {
    // board.py lists x ascending; our indices run x descending within a row.
    for (let k = row.length - 1; k >= 0; k--) board[i++] = Number(row[k]) - 1;
  }
  return { board, turn: BLACK, captures: [0, 0, 0], ply: 0, maxPlies, winner: EMPTY };
}

// Zobrist keys from a fixed xorshift stream; two 32-bit halves make collisions negligible.
let seed = 0x2545f491;
const random32 = () => {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return seed | 0;
};
const Z1 = Int32Array.from({ length: 61 * 3 }, (_, i) => (i % 3 ? random32() : 0));
const Z2 = Int32Array.from({ length: 61 * 3 }, (_, i) => (i % 3 ? random32() : 0));
const TURN1 = random32(), TURN2 = random32();

// A private mutable copy with a running hash, for make/undo.
function workingCopy(state) {
  const pos = { ...state, board: state.board.slice(), captures: state.captures.slice(), h1: 0, h2: 0 };
  for (let c = 0; c < 61; c++) {
    pos.h1 ^= Z1[c * 3 + pos.board[c]];
    pos.h2 ^= Z2[c * 3 + pos.board[c]];
  }
  return pos;
}

function put(pos, cell, value) {
  const old = cell * 3 + pos.board[cell], now = cell * 3 + value;
  pos.h1 ^= Z1[old] ^ Z1[now];
  pos.h2 ^= Z2[old] ^ Z2[now];
  pos.board[cell] = value;
}

// ---------------------------------------------------------------- moves

// A move is one int: first cell (rear marble if inline) | length | direction |
// line axis (side steps) | side flag | marbles pushed | capture flag.
const SIDE = 1 << 13, CAPTURE = 1 << 16;
const MAX_MOVES = 512;

// Writes every legal move for the side to move into out[at...] and returns the end.
function generate(pos, out, at, capturesOnly = false) {
  const b = pos.board, me = pos.turn;
  for (let c = 0; c < 61; c++) {
    if (b[c] !== me) continue;
    for (let d = 0; d < 6; d++) {
      let front = c;
      for (let n = 1; n <= 3; n++) {
        let p = NB[front * 6 + d];
        if (p < 0) break;                      // own marbles cannot leave the board
        if (b[p] === me) { front = p; continue; }
        let push = 0;
        while (p >= 0 && b[p] === 3 - me) { push++; p = NB[p * 6 + d]; }
        // Sumito: outnumber the opponent, and the cell behind them is free or off board.
        if (push >= n || push >= 3 || (p >= 0 && b[p] !== EMPTY)) break;
        const capture = push > 0 && p < 0;
        if (capture || !capturesOnly) {
          out[at++] = c | (n << 6) | (d << 8) | (push << 14) | (capture ? CAPTURE : 0);
        }
        break;                                 // a longer line needs own marble ahead
      }
    }
    if (capturesOnly) continue;
    for (let axis = 0; axis < 3; axis++) {     // each line is found once, from one end
      const second = NB[c * 6 + axis];
      if (second < 0 || b[second] !== me) continue;
      const third = NB[second * 6 + axis];
      const longest = third >= 0 && b[third] === me ? 3 : 2;
      for (let d = 0; d < 6; d++) {
        if (d % 3 === axis) continue;          // along the line would be inline
        let cell = c;
        for (let n = 1; n <= longest; n++) {
          const target = NB[cell * 6 + d];
          if (target < 0 || b[target] !== EMPTY) break;
          if (n > 1) out[at++] = c | (n << 6) | (d << 8) | (axis << 11) | SIDE;
          cell = n === 1 ? second : third;
        }
      }
    }
  }
  return at;
}

function make(pos, m) {
  const me = pos.turn, n = (m >> 6) & 3, d = (m >> 8) & 7;
  let c = m & 63;
  if (m & SIDE) {
    const axis = (m >> 11) & 3;
    for (let i = 0; i < n; i++, c = NB[c * 6 + axis]) {
      put(pos, NB[c * 6 + d], me);
      put(pos, c, EMPTY);
    }
  } else {
    // Sliding a line only changes its two ends, plus the far end of any pushed group.
    let ahead = c;
    for (let i = 0; i < n; i++) ahead = NB[ahead * 6 + d];
    const push = (m >> 14) & 3;
    if (m & CAPTURE) pos.captures[me]++;
    else if (push) {
      let end = ahead;
      for (let i = 0; i < push; i++) end = NB[end * 6 + d];
      put(pos, end, 3 - me);
    }
    put(pos, ahead, me);
    put(pos, c, EMPTY);
  }
  pos.ply++;
  const [, black, white] = pos.captures;
  // As in game.py, the turn does not pass once the game is over.
  if (pos.captures[me] >= WIN_CAPTURES) pos.winner = me;
  else if (pos.ply >= pos.maxPlies) pos.winner = black > white ? BLACK : white > black ? WHITE : DRAW;
  else pos.turn = 3 - me;
}

function undo(pos, m, me) {
  const n = (m >> 6) & 3, d = (m >> 8) & 7;
  let c = m & 63;
  if (m & SIDE) {
    const axis = (m >> 11) & 3;
    for (let i = 0; i < n; i++, c = NB[c * 6 + axis]) {
      put(pos, c, me);
      put(pos, NB[c * 6 + d], EMPTY);
    }
  } else {
    let ahead = c;
    for (let i = 0; i < n; i++) ahead = NB[ahead * 6 + d];
    const push = (m >> 14) & 3;
    put(pos, c, me);
    put(pos, ahead, push ? 3 - me : EMPTY);
    if (m & CAPTURE) pos.captures[me]--;
    else if (push) {
      let end = ahead;
      for (let i = 0; i < push; i++) end = NB[end * 6 + d];
      put(pos, end, EMPTY);
    }
  }
  pos.ply--;
  pos.turn = me;
  pos.winner = EMPTY;
}

function describe(m) {
  const n = (m >> 6) & 3, dir = (m >> 8) & 7, side = (m & SIDE) !== 0, pushes = (m >> 14) & 3;
  const line = [], pushed = [];
  let c = m & 63;
  for (let i = 0; i < n; i++, c = NB[c * 6 + (side ? (m >> 11) & 3 : dir)]) line.push(c);
  for (let i = 0; i < pushes; i++, c = NB[c * 6 + dir]) pushed.push(c);
  return { cells: line, dir, kind: side ? 'side' : 'inline', pushes, pushed, captures: m & CAPTURE ? 1 : 0 };
}

function codes(pos) {
  if (pos.winner) return [];
  const out = new Int32Array(MAX_MOVES);
  return Array.from(out.subarray(0, generate(pos, out, 0)));
}

export function legalMoves(state) {
  return codes(state).map(describe);
}

// Accepts any object with `cells` (in any order) and `dir`; throws if that is not legal.
export function applyMove(state, move) {
  const code = codes(state).find((m) => {
    if (((m >> 8) & 7) !== move.dir) return false;
    const line = describe(m).cells;
    return line.length === move.cells.length && line.every((c) => move.cells.includes(c));
  });
  if (code === undefined) throw new Error('illegal move');
  const next = workingCopy(state);
  make(next, code);
  delete next.h1;
  delete next.h2;
  return next;
}

// ---------------------------------------------------------------- evaluation

const BASE = { w1: 100000, w2: 51, w3: 39, w4: 132, w5: 129, w6: 76, w7: 53, w9: 42, w10: 28 };
const OPENING = 0, MIDGAME = 1, ENDGAME = 2;
const TERMS = ['material', 'centre', 'cohesion', 'threats', 'edge',
  'isolation', 'fragmentation', 'stability', 'conversion'];
const WIN_SCORE = 1_000_000;

// The original gives Black and White different opening multipliers, so
// evaluate(s, BLACK) is not always -evaluate(s, WHITE).
function phaseWeights(color, phase, conversion) {
  const w = { ...BASE };
  if (phase === OPENING) {
    if (color === BLACK) { w.w2 *= 1.20; w.w3 *= 1.05; w.w5 *= 1.10; }
    else { w.w2 *= 1.10; w.w4 *= 1.08; w.w5 *= 1.05; }
  } else if (phase === MIDGAME) {
    w.w4 *= 1.80; w.w2 *= 1.05; w.w5 *= 1.25;
  } else {
    w.w4 *= 2.00; w.w2 *= 0.95; w.w5 *= 1.10;
  }
  if (conversion) { w.w2 *= 0.82; w.w3 *= 0.88; w.w4 *= 1.12; w.w5 *= 1.12; w.w10 *= 1.32; }
  return w;
}
const WEIGHTS = [BLACK, WHITE].flatMap((color) => [OPENING, MIDGAME, ENDGAME].flatMap(
  (phase) => [false, true].map((conversion) => phaseWeights(color, phase, conversion))));

// Per-colour accumulators, reused to keep the search free of garbage.
const COUNT = 0, CENTRE = 1, COHESION = 2, THREATS = 3, FRONT = 4, EDGE = 5, SHELL = 6,
  ISOLATED = 7, CORE = 8, STABILITY = 9, CONVERSION = 10, FIELDS = 11;
const sums = new Float64Array(3 * FIELDS);
const terms = new Float64Array(TERMS.length);
const CENTRE_SCORE = [3, 2, 1, -2, -3];
const seen = new Uint8Array(61);
const stack = new Int8Array(61);

function fragmentation(b, color) {
  seen.fill(0);
  let groups = 0, isolated = 0, small = 0, smallOnRim = 0;
  for (let start = 0; start < 61; start++) {
    if (b[start] !== color || seen[start]) continue;
    seen[start] = 1;
    stack[0] = start;
    let top = 1, size = 0, rim = false;
    while (top) {
      const cell = stack[--top];
      size++;
      if (RING[cell] === 4) rim = true;
      for (let d = 0; d < 6; d++) {
        const n = NB[cell * 6 + d];
        if (n >= 0 && b[n] === color && !seen[n]) { seen[n] = 1; stack[top++] = n; }
      }
    }
    groups++;
    if (size === 1) isolated++;
    if (size <= 2) { small++; if (rim) smallOnRim++; }
  }
  if (!groups) return 0;
  return 1.9 * (groups - 1) + 1.25 * isolated + 0.8 * small + 0.65 * smallOnRim;
}

// Fills `terms` with the weighted, non-terminal evaluation from `color`'s side.
function measure(pos, color) {
  const b = pos.board;
  sums.fill(0);
  let contact = false;
  for (let c = 0; c < 61; c++) {
    const v = b[c];
    if (!v) continue;
    let friends = 0, enemies = 0;
    for (let d = 0; d < 6; d++) {
      const n = NB[c * 6 + d];
      if (n < 0 || !b[n]) continue;
      if (b[n] === v) friends++; else enemies++;
    }
    const s = v * FIELDS, ring = RING[c];
    sums[s + COUNT]++;
    sums[s + CENTRE] += CENTRE_SCORE[ring];
    sums[s + COHESION] += friends;
    if (friends === 0) sums[s + ISOLATED]++;
    if (enemies > 0) {
      contact = true;
      sums[s + FRONT] += 0.6 + 0.2 * Math.min(friends, 3);
      if (ring <= 2) sums[s + FRONT] += 0.15;
      if (friends === 0) sums[s + FRONT] -= 0.35;
    }
    // "Stability" and "conversion" really measure exposure: the other side's total counts for us.
    if (ring >= 4) sums[s + STABILITY] += 1.4;
    else if (ring === 3 && friends <= 2) sums[s + STABILITY] += 0.55;
    if (friends <= 1 && enemies > 0) sums[s + STABILITY] += 0.8 + 0.25 * enemies;
    else if (friends === 0) sums[s + STABILITY] += 0.45;
    if (ring >= 4 && friends <= 1) sums[s + CONVERSION] += 1.0;
    else if (ring === 3 && friends === 0) sums[s + CONVERSION] += 0.5;

    if (ring <= 2) {
      sums[s + CORE] += 1.0;
      if (friends >= 2) sums[s + CORE] += 0.35;
      if (enemies > 0) sums[s + CORE] += 0.15;
    } else if (ring === 3) {
      if (friends <= 1 && enemies === 0) sums[s + SHELL] += 0.25;
    } else {
      // Ported as written: a supported rim marble is penalised more than a lonely one.
      sums[s + SHELL] += 1.0;
      if (friends >= 2 && enemies === 0) sums[s + SHELL] += 0.75;
      else if (enemies === 0) sums[s + SHELL] += 0.35;

      sums[s + EDGE]++;
      for (const ray of RAYS[c]) {
        let i = 0, own = 0, other = 0;
        while (i < ray.length && b[ray[i]] === v) { own++; i++; }
        while (i < ray.length && b[ray[i]] === 3 - v) { other++; i++; }
        // A column of four or more attackers is not counted, as in the original.
        if (own < other && other <= 3) sums[(3 - v) * FIELDS + THREATS]++;
      }
    }
  }

  const phase = !contact && pos.ply < 25 ? OPENING
    : sums[BLACK * FIELDS] + sums[WHITE * FIELDS] <= 22 ? ENDGAME : MIDGAME;
  const conversion = pos.captures[BLACK] >= 5 || pos.captures[WHITE] >= 5;
  const w = WEIGHTS[(color - 1) * 6 + phase * 2 + (conversion ? 1 : 0)];
  const me = color * FIELDS, opp = (3 - color) * FIELDS;
  const lead = (field) => sums[me + field] - sums[opp + field];

  terms[0] = w.w1 * lead(COUNT);
  terms[1] = w.w2 * lead(CENTRE) + 0.35 * w.w2 * lead(CORE);
  terms[2] = w.w3 * lead(COHESION);
  terms[3] = w.w4 * lead(THREATS) + 0.18 * w.w4 * lead(FRONT);
  terms[4] = -w.w5 * lead(EDGE) - 0.30 * w.w5 * lead(SHELL);
  terms[5] = w.w6 * -lead(ISOLATED);
  terms[6] = w.w7 * (fragmentation(b, 3 - color) - fragmentation(b, color));
  terms[7] = w.w9 * -lead(STABILITY);
  terms[8] = w.w10 * -lead(CONVERSION);
}

const terminalScore = (winner, color) =>
  (winner === DRAW ? 0 : winner === color ? WIN_SCORE : -WIN_SCORE);

export function evaluate(state, color) {
  if (state.winner) return terminalScore(state.winner, color);
  measure(state, color);
  let total = 0;
  for (const t of terms) total += t;
  return total;
}

// Weighted contribution of each term; the values always add up to evaluate().
export function explain(state, color) {
  if (!state.winner) measure(state, color);
  const out = {};
  TERMS.forEach((name, i) => { out[name] = state.winner ? 0 : terms[i] + 0; });
  out.terminal = state.winner ? terminalScore(state.winner, color) : 0;
  return out;
}

// ---------------------------------------------------------------- search

const MAX_PLY = 64, QUIESCE_PLIES = 4;
const TT_SIZE = 1 << 18, EXACT = 0, LOWER = 1, UPPER = 2;
const ttCheck = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE), ttFlag = new Uint8Array(TT_SIZE);
const ttScore = new Float64Array(TT_SIZE);
const moveStack = new Int32Array((MAX_PLY + QUIESCE_PLIES + 1) * MAX_MOVES);
const orderStack = new Float64Array(moveStack.length);
const killers = new Int32Array((MAX_PLY + 1) * 2);
const history = new Int32Array(1 << 14);
const TIMEOUT = Symbol('timeout');

// Returns the chosen move (as from legalMoves, plus `stats`), or null if the game is over.
// onDepth({ depth, score, nodes, ms, move }) is called after each completed depth.
export function bestMove(state, { timeMs = 1000, maxDepth = MAX_PLY, onDepth } = {}) {
  if (state.winner) return null;
  const started = performance.now();
  // Stop a little early so the caller still gets its answer inside the limit.
  const deadline = started + timeMs - Math.min(10, 1 + timeMs * 0.05);
  const pos = workingCopy(state);
  const root = pos.turn;
  let nodes = 0;
  ttDepth.fill(0);
  killers.fill(0);
  history.fill(0);

  const tick = () => {
    if ((++nodes & 127) === 0 && performance.now() > deadline) throw TIMEOUT;
  };
  // Always score from the root player's side: the evaluation is not symmetric.
  const staticScore = (ply) => (ply & 1 ? -evaluate(pos, root) : evaluate(pos, root));
  // Score of a finished game for the player who just moved; sooner wins rank higher.
  const finished = (mover, ply) =>
    (pos.winner === DRAW ? 0 : pos.winner === mover ? WIN_SCORE - ply : ply - WIN_SCORE);

  // Follow captures past the horizon so a trade is never judged half way through.
  function quiesce(ply, alpha, beta, left) {
    tick();
    let best = staticScore(ply);
    if (best >= beta || !left) return best;
    if (best > alpha) alpha = best;
    const base = ply * MAX_MOVES, end = generate(pos, moveStack, base, true);
    for (let i = base; i < end; i++) {
      const m = moveStack[i], mover = pos.turn;
      make(pos, m);
      const score = pos.winner ? finished(mover, ply + 1) : -quiesce(ply + 1, -beta, -alpha, left - 1);
      undo(pos, m, mover);
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  // Captures, then pushes, then moves that caused cutoffs elsewhere, then towards the centre.
  function priority(m, ply, first) {
    if (m === first) return 1e12;
    if (m & CAPTURE) return 1e11;
    const push = (m >> 14) & 3;
    if (push) return 1e10 + push;
    if (m === killers[ply * 2] || m === killers[ply * 2 + 1]) return 1e9;
    const from = m & 63, to = NB[from * 6 + ((m >> 8) & 7)];
    return history[m & 0x3fff] * 100 + (RING[from] - RING[to]) * 4 + ((m >> 6) & 3);
  }

  // The move is played on `pos`; alpha/beta and the result are the mover's.
  function child(m, depth, ply, alpha, beta, first) {
    const mover = pos.turn;
    make(pos, m);
    let score;
    if (pos.winner) score = finished(mover, ply + 1);
    else if (depth <= 1) score = -quiesce(ply + 1, -beta, -alpha, QUIESCE_PLIES);
    else {
      // Principal variation search: prove later moves are worse with a null window first.
      if (!first) score = -search(depth - 1, ply + 1, -alpha - 0.01, -alpha);
      if (first || (score > alpha && score < beta)) score = -search(depth - 1, ply + 1, -beta, -alpha);
    }
    undo(pos, m, mover);
    return score;
  }

  function search(depth, ply, alpha, beta) {
    tick();
    const key = pos.turn === WHITE ? pos.h1 ^ TURN1 : pos.h1;
    const check = pos.turn === WHITE ? pos.h2 ^ TURN2 : pos.h2;
    const slot = key & (TT_SIZE - 1);
    let remembered = 0;
    if (ttDepth[slot] && ttCheck[slot] === check) {
      remembered = ttMove[slot];
      if (ttDepth[slot] >= depth) {
        const score = ttScore[slot], flag = ttFlag[slot];
        if (flag === EXACT || (flag === LOWER && score >= beta) || (flag === UPPER && score <= alpha)) {
          return score;
        }
      }
    }

    const base = ply * MAX_MOVES, end = generate(pos, moveStack, base);
    for (let i = base; i < end; i++) orderStack[i] = priority(moveStack[i], ply, remembered);

    const alpha0 = alpha;
    let best = -Infinity, bestCode = 0;
    for (let i = base; i < end; i++) {
      // Sort lazily: a cutoff usually arrives within the first few moves.
      let top = i;
      for (let j = i + 1; j < end; j++) if (orderStack[j] > orderStack[top]) top = j;
      const m = moveStack[top];
      moveStack[top] = moveStack[i];
      orderStack[top] = orderStack[i];
      moveStack[i] = m;

      const score = child(m, depth, ply, alpha, beta, i === base);
      if (score > best) { best = score; bestCode = m; }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (!(m & CAPTURE) && killers[ply * 2] !== m) {
          killers[ply * 2 + 1] = killers[ply * 2];
          killers[ply * 2] = m;
        }
        history[m & 0x3fff] += depth * depth;
        break;
      }
    }

    ttCheck[slot] = check;
    ttMove[slot] = bestCode;
    ttDepth[slot] = depth;
    ttScore[slot] = best;
    ttFlag[slot] = best <= alpha0 ? UPPER : best >= beta ? LOWER : EXACT;
    return best;
  }

  const rootMoves = codes(pos).sort((a, b) => priority(b, 0, 0) - priority(a, 0, 0));
  if (!rootMoves.length) return null;
  let chosen = rootMoves[0], score = staticScore(0), depthDone = 0;
  const stats = () => ({ depth: depthDone, score, nodes, ms: performance.now() - started });

  try {
    for (let depth = 1; depth <= Math.min(maxDepth, MAX_PLY) && rootMoves.length > 1; depth++) {
      let alpha = -Infinity;
      for (let i = 0; i < rootMoves.length; i++) {
        const value = child(rootMoves[i], depth, 0, alpha, Infinity, i === 0);
        if (value > alpha) {
          // The previous best is searched first, so a later improvement is safe to keep
          // even if time runs out before this depth finishes.
          alpha = score = value;
          chosen = rootMoves[i];
        }
      }
      depthDone = depth;
      rootMoves.splice(rootMoves.indexOf(chosen), 1);
      rootMoves.unshift(chosen);
      onDepth?.({ ...stats(), move: describe(chosen) });
      if (Math.abs(score) > WIN_SCORE - MAX_PLY) break;     // forced result found
    }
  } catch (error) {
    if (error !== TIMEOUT) throw error;
  }
  return { ...describe(chosen), stats: stats() };
}
