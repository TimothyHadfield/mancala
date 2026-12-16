// Search tests: the search against a plain full search with no shortcuts, and against the published table.
import test from "node:test";
import assert from "node:assert/strict";
import { newGame, play, legalMoves, margin } from "../js/rules.mjs";
import { makeSearcher, chooseMove, LEVELS } from "../js/ai.mjs";

// plain minimax with the rules module: no pruning, no depth limit, only a memo of finished positions
function exact(s, memo) {
  const key = s.b.join(",") + "|" + s.turn;
  if (memo.has(key)) return memo.get(key);
  let best = -999;
  for (const i of legalMoves(s)) {
    const r = play(s, i).s;
    const v = r.over ? (s.turn ? 0 - margin(r) : margin(r)) : r.turn === s.turn ? exact(r, memo) : 0 - exact(r, memo);
    if (v > best) best = v;
  }
  memo.set(key, best);
  return best;
}
function exactMoves(s, memo) {
  return legalMoves(s).map((i) => { const r = play(s, i).s; return { move: i, value: r.over ? (s.turn ? 0 - margin(r) : margin(r)) : r.turn === s.turn ? exact(r, memo) : 0 - exact(r, memo) }; });
}
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test("small boards: the search proves the same value as a plain full search, under every rule option", () => {
  const sizes = [[2, 2], [2, 3], [3, 1], [3, 2], [3, 3], [4, 1], [4, 2]];
  for (const [pits, stones] of sizes) for (const emptyCapture of [false, true]) for (const leftover of ["owner", "empty"]) {
    const opt = { pits, stones, emptyCapture, leftover }, s = newGame(opt), want = exact(s, new Map());
    const r = makeSearcher(opt, 16).think(s, {});
    assert.equal(r.proven, true, JSON.stringify(opt));
    assert.equal(r.value, want, JSON.stringify(opt));
  }
});

test("every move's value: the analysis matches the plain full search on positions from random games", () => {
  const r = rng(3);
  for (let g = 0; g < 40; g++) {
    const opt = { pits: 3 + (g % 2), stones: 2, emptyCapture: g % 4 >= 2, leftover: "owner" }, memo = new Map(), S = makeSearcher(opt, 16);
    let s = newGame(opt, g % 2);
    for (let k = 0; k < 3 && !s.over; k++) { const mv = legalMoves(s); s = play(s, mv[Math.floor(r() * mv.length)]).s; }
    if (s.over) continue;
    const a = S.analyse(s, {});
    assert.equal(a.done, true);
    assert.deepEqual(a.moves.map((e) => ({ move: e.move, value: e.value })), exactMoves(s, memo));
    const t = S.think(s, {});
    assert.equal(t.value, Math.max(...a.moves.map((e) => e.value)));
    assert.equal(a.moves.find((e) => e.move === t.move).value, t.value);
  }
});

// Irving, Donkers and Uiterwijk, "Solving Kalah", ICGA Journal 23(3), 2000, table of game values.
// Their rules: a capture is made even when the opposite pit is empty; the game ends as soon as a side is empty;
// the other player takes what is left. W / D / L is for the player who moves first; a number is the winning margin.
const IRVING = {
  1: ["D", "L", "W", "L", "W", "D"],
  2: ["W", "L", "L", "L", "W", "W"],
  3: ["D", "W", "W", "W", "W", "L"],
  4: ["W2", "W6", "W8", "W2", "W2", "D"],
  5: ["D", "D", "W8", "W12", "W2", "W2"],
};
const letter = (v) => (v > 0 ? "W" : v < 0 ? "L" : "D");
test("reproduces the published values for the small boards (Irving, Donkers and Uiterwijk 2000)", () => {
  const cases = [[1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [2, 6], [3, 1], [3, 2], [3, 3], [3, 4], [4, 1], [4, 2], [4, 3], [5, 1], [5, 2]];
  for (const [pits, stones] of cases) {
    const opt = { pits, stones, emptyCapture: true, leftover: "owner" };
    const r = makeSearcher(opt, 20).think(newGame(opt), {});
    const want = IRVING[pits][stones - 1];
    assert.equal(r.proven, true, `Kalah(${pits},${stones}) proven`);
    assert.equal(letter(r.value), want[0], `Kalah(${pits},${stones})`);
    if (want.length > 1) assert.equal(r.value, +want.slice(1), `Kalah(${pits},${stones}) margin`);
  }
});

test("a depth-limited search says so, and its value is the store lead it can see", () => {
  const S = makeSearcher({ stones: 4 }, 16), s = newGame({ stones: 4 });
  const r = S.think(s, { maxDepth: 1 });
  assert.equal(r.proven, false);
  assert.equal(r.depth, 1);
  assert.equal(r.value, 1);                       // one stone in the store is the most a first move can bank
  const a = S.analyse(s, { maxDepth: 1 });
  assert.equal(a.done, false);
  assert.deepEqual(a.moves.map((e) => e.value), [0, 0, 1, 1, 1, 1]);
});

test("a value is called exact only when it is: cut-short searches that reuse remembered positions never claim it wrongly", () => {
  let claimed = 0;
  for (const [pits, stones] of [[4, 2], [3, 3]]) {
    const opt = { pits, stones, emptyCapture: false, leftover: "owner" }, memo = new Map(), S = makeSearcher(opt, 16), r = rng(11 + pits * 7 + stones);
    for (let g = 0; g < 8; g++) {
      let s = newGame(opt, g % 2);
      for (let k = 0; k < g % 4 && !s.over; k++) { const mv = legalMoves(s); s = play(s, mv[Math.floor(r() * mv.length)]).s; }
      if (s.over) continue;
      const want = exactMoves(s, memo), top = Math.max(...want.map((x) => x.value));
      for (let d = 1; d <= 10; d++) {
        // the same searcher is used again and again, as on the site, so estimates from earlier searches are in its memory
        for (const e of S.analyse(s, { maxDepth: d }).moves) if (e.proven) { claimed++; assert.equal(e.value, want.find((x) => x.move === e.move).value, `${pits},${stones} game ${g} depth ${d} pit ${e.move}`); }
        const t = S.think(s, { maxDepth: d });
        if (t.proven) { claimed++; assert.equal(t.value, top, `${pits},${stones} game ${g} depth ${d}`); }
      }
    }
  }
  assert.ok(claimed > 0);
});

test("end of the game: a 6-pit position with few stones is proven, and matches the plain full search", () => {
  const opt = { pits: 6, stones: 4, emptyCapture: false, leftover: "owner" };
  const s = { v: 1, opt, b: [0, 2, 0, 1, 0, 3, 19, 1, 0, 2, 0, 0, 1, 19], turn: 0, over: false };
  const memo = new Map(), want = exactMoves(s, memo), a = makeSearcher(opt, 16).analyse(s, {});
  assert.equal(a.done, true);
  assert.deepEqual(a.moves.map((e) => ({ move: e.move, value: e.value })), want);
});

test("a node budget stops the search and still returns a legal move", () => {
  const S = makeSearcher({ stones: 4 }, 16), s = newGame({ stones: 4 });
  const r = S.think(s, { maxNodes: 5000 });
  assert.ok(legalMoves(s).includes(r.move));
  assert.ok(r.nodes < 5000 + 4096);
  assert.equal(r.proven, false);
});

test("every level always returns a legal move, to the end of the game", () => {
  const r = rng(5), opt = { stones: 4 }, S = makeSearcher(opt, 16);
  for (const a of LEVELS) {
    let s = newGame(opt), n = 0;
    while (!s.over) {
      const mv = chooseMove(S, s, a.id, r, { maxNodes: 3000 });
      assert.ok(legalMoves(s).includes(mv.move), a.id);
      s = play(s, mv.move).s;
      assert.ok(++n < 500);
    }
  }
});
