// Mancala (Kalah): the search and the computer levels. Shared by node (tests, arena) and the page's workers.
// Alpha-beta with a transposition table and iterative deepening. A value is "proven" when the search under it
// reached the end of the game on every line it needed: then it is the exact final margin, not an estimate.
import { cleanOptions } from "./rules.mjs";

const INF = 1000;
export const LEVELS = [
  { id: "easy", name: "Easy" },
  { id: "medium", name: "Medium" },
  { id: "hard", name: "Hard" },
  { id: "expert", name: "Expert" },
];
export const LEVEL_NAME = Object.fromEntries(LEVELS.map((l) => [l.id, l.name]));
export const LEVEL_DEPTH = { medium: 3, hard: 7 };          // moves looked ahead by the fixed-depth levels
export const EXPERT_MS = 1000;                               // thinking time per move on the site

export function makeSearcher(options, ttBits = 20) {
  const opt = cleanOptions(options), m = opt.pits, L = 2 * m + 2, S0 = m, S1 = 2 * m + 1, total = 2 * m * opt.stones;
  const emptyCap = opt.emptyCapture, toEmpty = opt.leftover === "empty", LAP = 2 * m + 1;
  const MAXPLY = 256, stack = new Int8Array((MAXPLY + 2) * L);
  const size = 1 << ttBits, mask = size - 1;
  const tk1 = new Int32Array(size), tk2 = new Int32Array(size), tv = new Int16Array(size);
  const td = new Uint8Array(size), tf = new Uint8Array(size), tm = new Int8Array(size);   // tf: 0 empty, 1 exact, 2 lower, 3 upper; +4 proven
  let nodes = 0, inexact = false, abort = false, deadline = Infinity, nodeLimit = Infinity, h1 = 0, h2 = 0;

  function hash(o, side) {
    let a = side ? 0x2f0b4c11 : 0x811c9dc5, c = side ? 0x1b873593 : 0x9747b28c;
    for (let i = 0; i < L; i++) { const x = stack[o + i]; a = Math.imul(a ^ x, 16777619); c = Math.imul(c + x + 1, 0x5bd1e995); c ^= c >>> 13; }
    h1 = a; h2 = c;
  }
  // Make move i for `side` from the board at offset o into the board at o + L. Returns 0 turn passes, 1 extra turn, 2 game over.
  function doMove(o, side, i) {
    const n = o + L, base = side ? m + 1 : 0, mine = side ? S1 : S0, skip = side ? S0 : S1;
    for (let k = 0; k < L; k++) stack[n + k] = stack[o + k];
    let pos = base + i, cnt = stack[n + pos];
    stack[n + pos] = 0;
    while (cnt > 0) { pos++; if (pos === L) pos = 0; if (pos === skip) { pos++; if (pos === L) pos = 0; } stack[n + pos]++; cnt--; }
    const extra = pos === mine;
    if (!extra && pos >= base && pos < base + m && stack[n + pos] === 1) {
      const opp = 2 * m - pos, c = stack[n + opp];
      if (c > 0 || emptyCap) { stack[n + mine] += c + 1; stack[n + opp] = 0; stack[n + pos] = 0; }
    }
    let a = 0, b = 0;
    for (let k = 0; k < m; k++) { a += stack[n + k]; b += stack[n + m + 1 + k]; }
    if (a === 0 || b === 0) {
      if (toEmpty) { stack[n + S0] += b; stack[n + S1] += a; } else { stack[n + S0] += a; stack[n + S1] += b; }
      for (let k = 0; k < m; k++) { stack[n + k] = 0; stack[n + m + 1 + k] = 0; }
      return 2;
    }
    return extra ? 1 : 0;
  }
  // The value of the board at `ply` for the side to move: its final lead in stones (store lead at the horizon).
  function search(ply, side, depth, alpha, beta) {
    const o = ply * L;
    nodes++;
    if ((nodes & 2047) === 0 && (nodes >= nodeLimit || Date.now() > deadline)) abort = true;
    if (abort) return 0;
    const s0 = stack[o + S0], s1 = stack[o + S1], d = side ? s1 - s0 : s0 - s1, R = total - s0 - s1;
    const hi = d + R, lo = d - R;                  // the final lead cannot leave this range
    if (hi <= alpha) return hi;
    if (lo >= beta) return lo;
    if (depth <= 0 || ply >= MAXPLY) { inexact = true; return d; }
    if (hi < beta) beta = hi;
    if (lo > alpha) alpha = lo;
    hash(o, side);
    const k1 = h1, k2 = h2, idx = (k1 ^ (k1 >>> 15)) & mask;
    let ttMove = -1;
    if (tf[idx] !== 0 && tk1[idx] === k1 && tk2[idx] === k2) {
      const f = tf[idx], proven = (f & 4) !== 0;
      ttMove = tm[idx];
      if (proven || td[idx] >= depth) {
        const v = tv[idx], t = f & 3;
        if (t === 1 || (t === 2 && v >= beta) || (t === 3 && v <= alpha)) { if (!proven) inexact = true; return v; }
      }
    }
    const outer = inexact, a0 = alpha, base = side ? m + 1 : 0;
    inexact = false;
    let best = -INF, bestMove = -1;
    // order: the remembered best move, then moves that end in the store, then the rest from the store end back
    search: for (let phase = 0; phase < 3; phase++) {
      for (let i = m - 1; i >= 0; i--) {
        const c = stack[o + base + i];
        if (c === 0) continue;
        if (phase === 0) { if (i !== ttMove) continue; }
        else { if (i === ttMove) continue; if ((c % LAP === m - i) !== (phase === 1)) continue; }
        const r = doMove(o, side, i);
        let v;
        if (r === 2) { const e0 = stack[o + L + S0], e1 = stack[o + L + S1]; v = side ? e1 - e0 : e0 - e1; }
        else if (r === 1) v = search(ply + 1, side, depth - 1, alpha, beta);
        else v = 0 - search(ply + 1, 1 - side, depth - 1, -beta, -alpha);
        if (abort) return 0;
        if (v > best) { best = v; bestMove = i; if (v > alpha) { alpha = v; if (v >= beta) break search; } }
      }
    }
    const proven = !inexact;
    inexact = outer || inexact;
    const same = tf[idx] !== 0 && tk1[idx] === k1 && tk2[idx] === k2, dS = depth > 255 ? 255 : depth;
    if (!same || proven || ((tf[idx] & 4) === 0 && td[idx] <= dS)) {
      tk1[idx] = k1; tk2[idx] = k2; tv[idx] = best; td[idx] = dS; tm[idx] = bestMove;
      tf[idx] = (best <= a0 ? 3 : best >= beta ? 2 : 1) | (proven ? 4 : 0);
    }
    return best;
  }
  function load(state) {
    if (state.b.length !== L) throw new Error("board size does not match the searcher");
    for (let k = 0; k < L; k++) stack[k] = state.b[k];
  }
  function limits(b) {
    b = b || {};
    deadline = b.ms ? Date.now() + b.ms : Infinity;
    nodeLimit = b.maxNodes ? nodes + b.maxNodes : Infinity;
    abort = false;
  }
  function legal(side) { const out = []; for (let i = m - 1; i >= 0; i--) if (stack[(side ? m + 1 : 0) + i] > 0) out.push(i); return out; }
  // one root move with the window (alpha, beta) from the mover's side
  function rootMove(side, i, depth, alpha, beta) {
    const r = doMove(0, side, i);
    if (r === 2) { const e0 = stack[L + S0], e1 = stack[L + S1]; return side ? e1 - e0 : e0 - e1; }
    if (r === 1) return search(1, side, depth - 1, alpha, beta);
    return 0 - search(1, 1 - side, depth - 1, -beta, -alpha);
  }
  // The best move by iterative deepening. budget = { ms, maxNodes, maxDepth }.
  // Returns { move, value, depth, proven, nodes }: proven = the value is the exact final lead with best play.
  function think(state, budget) {
    load(state); limits(budget);
    const side = state.turn, moves = legal(side), start = nodes, maxDepth = (budget && budget.maxDepth) || 200;
    let res = { move: moves[0], value: 0, depth: 0, proven: false };
    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -INF, best = -INF, bestMove = -1;
      inexact = false;
      const order = [res.move].concat(moves.filter((x) => x !== res.move));
      for (const i of order) {
        const v = rootMove(side, i, depth, alpha, INF);
        if (abort) break;
        if (v > best) { best = v; bestMove = i; if (v > alpha) alpha = v; }
      }
      if (abort) break;
      res = { move: bestMove, value: best, depth, proven: !inexact };
      if (!inexact) break;
    }
    res.nodes = nodes - start;
    return res;
  }
  // Every legal move's own value (a full window for each). onDepth(result) is called after each finished depth.
  // Returns { moves: [{ move, value, proven, depth }], depth, done, nodes }; done = every move is proven.
  function analyse(state, budget, onDepth) {
    load(state); limits(budget);
    const side = state.turn, start = nodes, maxDepth = (budget && budget.maxDepth) || 200;
    const out = legal(side).sort((a, b) => a - b).map((i) => ({ move: i, value: null, proven: false, depth: 0 }));
    let done = 0;
    const snap = () => ({ moves: out.map((e) => Object.assign({}, e)), depth: done, done: out.every((e) => e.proven), nodes: nodes - start });
    for (let depth = 1; depth <= maxDepth; depth++) {
      const got = [];
      for (const e of out) {
        if (e.proven) continue;
        inexact = false;
        const v = rootMove(side, e.move, depth, -INF, INF);
        if (abort) break;
        if (!inexact) { e.value = v; e.proven = true; e.depth = depth; } else got.push([e, v]);
      }
      if (abort) break;
      for (const [e, v] of got) { e.value = v; e.depth = depth; }
      done = depth;
      if (onDepth) onDepth(snap());
      if (out.every((e) => e.proven)) break;
    }
    return snap();
  }
  // test hook: the fast move maker, for checking it against rules.mjs
  function tryMove(state, i) { load(state); const r = doMove(0, state.turn, i); return { b: Array.from(stack.subarray(L, 2 * L)), code: r }; }
  function clear() { tf.fill(0); }
  return { opt, think, analyse, tryMove, clear, get nodes() { return nodes; } };
}

// A level's move. rng is Math.random on the site and a seeded one in the arena. budget is for Expert only.
// Returns { move, value, depth, proven, nodes }.
export function chooseMove(S, state, level, rng = Math.random, budget) {
  if (level === "expert") return S.think(state, budget || { ms: EXPERT_MS });
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const depth = level === "easy" ? 1 : LEVEL_DEPTH[level] || 3;
  const a = S.analyse(state, { maxDepth: depth });
  // Easy plays any legal move half the time, and otherwise takes the most stones it can see this move
  if (level === "easy" && rng() < 0.5) { const e = pick(a.moves); return { move: e.move, value: e.value, depth: 0, proven: false, nodes: a.nodes }; }
  const top = Math.max(...a.moves.map((e) => e.value)), e = pick(a.moves.filter((x) => x.value === top));
  return { move: e.move, value: e.value, depth: a.depth, proven: e.proven, nodes: a.nodes };
}
