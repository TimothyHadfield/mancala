// Rules tests on real positions, each worked out by hand from the rules in docs/rules-check.md.
// Boards are written the way the code stores them: South's six pits, South's store, North's six pits, North's store.
import test from "node:test";
import assert from "node:assert/strict";
import { newGame, play, legalMoves, sowPath, preview, margin, winner, scores, totalStones } from "../js/rules.mjs";
import { makeSearcher } from "../js/ai.mjs";

const pos = (b, turn = 0, opt = {}) => ({ v: 1, opt: Object.assign({ pits: 6, stones: 4, emptyCapture: false, leftover: "owner" }, opt), b: b.slice(), turn, over: false });

test("the start: 4 stones in each of the 12 pits, empty stores, South to move", () => {
  const s = newGame({ stones: 4 });
  assert.deepEqual(s.b, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(s.turn, 0);
  assert.deepEqual(legalMoves(s), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(newGame({ stones: 6 }).b, [6, 6, 6, 6, 6, 6, 0, 6, 6, 6, 6, 6, 6, 0]);
  assert.equal(newGame({ stones: 3 }, 1).turn, 1);
});

test("opening with the third pit: the fourth stone lands in the store, so South moves again", () => {
  const r = play(newGame({ stones: 4 }), 2);
  assert.deepEqual(r.s.b, [4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(r.info.extra, true);
  assert.equal(r.s.turn, 0);
  // then the sixth pit (5 stones): one in the store, four on North's side, and the turn passes
  const r2 = play(r.s, 5);
  assert.deepEqual(r2.s.b, [4, 4, 0, 5, 5, 0, 2, 5, 5, 5, 5, 4, 4, 0]);
  assert.equal(r2.info.extra, false);
  assert.equal(r2.s.turn, 1);
});

test("North sows the same way from North's seat and scores in North's store", () => {
  const r = play(newGame({ stones: 4 }, 1), 2);
  assert.deepEqual(r.s.b, [4, 4, 4, 4, 4, 4, 0, 4, 4, 0, 5, 5, 5, 1]);
  assert.equal(r.s.turn, 1);
  const r2 = play(r.s, 5);                               // 5 stones: store, then four of South's pits
  assert.deepEqual(r2.s.b, [5, 5, 5, 5, 4, 4, 0, 4, 4, 0, 5, 5, 0, 2]);
  assert.equal(r2.s.turn, 0);
});

test("a long sowing skips the other player's store and comes round to the mover's own side", () => {
  // South's sixth pit holds 8: store, six North pits, NOT North's store, then South's first pit
  const r = play(pos([1, 0, 0, 0, 0, 8, 0, 4, 4, 4, 4, 4, 4, 3]), 5);
  assert.deepEqual(r.s.b, [2, 0, 0, 0, 0, 0, 1, 5, 5, 5, 5, 5, 5, 3]);
  assert.deepEqual(sowPath(pos([1, 0, 0, 0, 0, 8, 0, 4, 4, 4, 4, 4, 4, 3]), 5), [6, 7, 8, 9, 10, 11, 12, 0]);
  // North's sixth pit holds 8: North's store, six South pits, NOT South's store, then North's first pit
  const n = play(pos([4, 4, 4, 4, 4, 4, 3, 1, 0, 0, 0, 0, 8, 0], 1), 5);
  assert.deepEqual(n.s.b, [5, 5, 5, 5, 5, 5, 3, 2, 0, 0, 0, 0, 0, 1]);
});

test("capture: last stone in your own empty pit takes it and the stones opposite", () => {
  // South's fourth pit (1 stone) moves into the empty fifth pit; opposite the fifth pit is North's second pit (5 stones)
  const r = play(pos([0, 0, 2, 1, 0, 3, 10, 2, 5, 0, 0, 0, 1, 24]), 3);
  assert.deepEqual(r.s.b, [0, 0, 2, 0, 0, 3, 16, 2, 0, 0, 0, 0, 1, 24]);
  assert.deepEqual(r.info.capture, { at: 4, opp: 8, n: 6 });
  assert.equal(r.s.turn, 1);
  assert.deepEqual(preview(pos([0, 0, 2, 1, 0, 3, 10, 2, 5, 0, 0, 0, 1, 24]), 3), { extra: false, capture: 6 });
  // North: second pit (1 stone) into the empty third pit, opposite South's fourth pit (7 stones)
  const n = play(pos([1, 0, 0, 7, 0, 2, 5, 2, 1, 0, 0, 3, 0, 27], 1), 1);
  assert.deepEqual(n.s.b, [1, 0, 0, 0, 0, 2, 5, 2, 0, 0, 0, 3, 0, 35]);
});

test("no capture when the last stone lands in a pit that already had stones, or on the other side", () => {
  const r = play(pos([0, 0, 2, 1, 2, 3, 10, 2, 5, 0, 0, 0, 1, 22]), 3);      // fifth pit had 2
  assert.deepEqual(r.s.b, [0, 0, 2, 0, 3, 3, 10, 2, 5, 0, 0, 0, 1, 22]);
  assert.equal(r.info.capture, null);
  const r2 = play(pos([3, 0, 0, 0, 0, 2, 10, 0, 5, 0, 0, 0, 4, 24]), 5);     // ends in North's empty first pit
  assert.deepEqual(r2.s.b, [3, 0, 0, 0, 0, 0, 11, 1, 5, 0, 0, 0, 4, 24]);
  assert.equal(r2.info.capture, null);
});

test("opposite pit empty: nothing is taken by default; the option takes the single stone", () => {
  const b = [0, 0, 2, 1, 0, 3, 10, 2, 0, 5, 0, 0, 1, 24];
  const usual = play(pos(b), 3);
  assert.deepEqual(usual.s.b, [0, 0, 2, 0, 1, 3, 10, 2, 0, 5, 0, 0, 1, 24]);
  assert.equal(usual.info.capture, null);
  const always = play(pos(b, 0, { emptyCapture: true }), 3);
  assert.deepEqual(always.s.b, [0, 0, 2, 0, 0, 3, 11, 2, 0, 5, 0, 0, 1, 24]);
  assert.deepEqual(always.info.capture, { at: 4, opp: 8, n: 1 });
});

test("13 stones go all the way round, land in the pit they left, and capture", () => {
  // South's first pit holds 13: one each in pits 2-6, the store, six North pits, and the last in the first pit again.
  // It is empty (just lifted), so it captures with North's sixth pit opposite: 1 + (2 + 1) = 4 more.
  const r = play(pos([13, 1, 1, 1, 1, 1, 5, 2, 2, 2, 2, 2, 2, 13]), 0);
  assert.deepEqual(r.s.b, [0, 2, 2, 2, 2, 2, 10, 3, 3, 3, 3, 3, 0, 13]);
  assert.deepEqual(r.info.capture, { at: 0, opp: 12, n: 4 });
});

test("the game ends when a side is empty; the stones left go to the player whose side they are on", () => {
  // South's last stone goes into the store: South's side is empty, North keeps the 5 on North's side
  const r = play(pos([0, 0, 0, 0, 0, 1, 20, 2, 0, 0, 0, 3, 0, 22]), 5);
  assert.equal(r.s.over, true);
  assert.deepEqual(r.s.b, [0, 0, 0, 0, 0, 0, 21, 0, 0, 0, 0, 0, 0, 27]);
  assert.deepEqual(r.info.sweep, { to: [0, 5] });
  assert.deepEqual(scores(r.s), [21, 27]);
  assert.equal(margin(r.s), -6);
  assert.equal(winner(r.s), 1);
  assert.deepEqual(legalMoves(r.s), []);
  assert.throws(() => play(r.s, 0));
  // the house rule: the stones left go to the player whose side ran out
  const h = play(pos([0, 0, 0, 0, 0, 1, 20, 2, 0, 0, 0, 3, 0, 22], 0, { leftover: "empty" }), 5);
  assert.deepEqual(h.s.b, [0, 0, 0, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 22]);
  assert.equal(winner(h.s), 0);
});

test("the game also ends when the mover empties the other side with a capture", () => {
  // South's fifth pit (1) lands in the empty sixth pit and takes North's only stones (first pit, 3). North's side is empty.
  const r = play(pos([2, 0, 0, 0, 1, 0, 20, 3, 0, 0, 0, 0, 0, 22]), 4);
  assert.equal(r.s.over, true);
  assert.deepEqual(r.s.b, [0, 0, 0, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 22]);     // 20 + 4 captured + 2 left on South's side
  assert.equal(winner(r.s), 0);
});

test("a tie is a tie", () => {
  const r = play(pos([0, 0, 0, 0, 0, 1, 23, 0, 0, 0, 0, 2, 0, 22]), 5);
  assert.deepEqual(scores(r.s), [24, 24]);
  assert.equal(winner(r.s), -1);
});

test("illegal moves are refused", () => {
  const s = pos([0, 4, 4, 4, 4, 4, 2, 4, 4, 4, 4, 4, 4, 2]);
  assert.deepEqual(legalMoves(s), [1, 2, 3, 4, 5]);
  assert.throws(() => play(s, 0));
  assert.throws(() => play(s, 6));
  assert.throws(() => play(s, -1));
});

// a small seeded generator so the random games are the same every run
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test("400 random games: stones are never lost or made, every game ends, the old position is never changed", () => {
  const r = rng(7);
  for (let g = 0; g < 400; g++) {
    const stones = 3 + (g % 4), opt = { stones, emptyCapture: g % 8 >= 4, leftover: g % 16 >= 8 ? "empty" : "owner" };
    let s = newGame(opt, g % 2), n = 0;
    while (!s.over) {
      const mv = legalMoves(s), before = s.b.slice();
      assert.ok(mv.length > 0, "a position that is not over has a move");
      const out = play(s, mv[Math.floor(r() * mv.length)]);
      assert.deepEqual(s.b, before);
      s = out.s;
      assert.equal(totalStones(s), 12 * stones);
      assert.ok(s.b.every((x) => x >= 0));
      assert.ok(++n < 2000);
    }
    assert.equal(s.b[6] + s.b[13], 12 * stones);
  }
});

test("the search's own fast move maker agrees with the rules on 300 random games", () => {
  const r = rng(11);
  for (let g = 0; g < 300; g++) {
    const opt = { pits: 3 + (g % 4), stones: 2 + (g % 5), emptyCapture: g % 2 === 1, leftover: g % 4 >= 2 ? "empty" : "owner" };
    const S = makeSearcher(opt, 4);
    let s = newGame(opt, g % 2);
    while (!s.over) {
      const mv = legalMoves(s), i = mv[Math.floor(r() * mv.length)], out = play(s, i), fast = S.tryMove(s, i);
      assert.deepEqual(fast.b, out.s.b);
      assert.equal(fast.code, out.s.over ? 2 : out.info.extra ? 1 : 0);
      s = out.s;
    }
  }
});
