// Headless arena: the computer levels against each other, both seats, from the same random openings.
//   node tests/arena.mjs [openings per pair = 50] [expert nodes per move = 50000] [stones = 4]
// Each opening is two random moves (one by each side); every opening is played twice with the seats swapped.
// Expert gets a fixed number of positions per move here, so the result does not depend on how busy the machine is.
// On the site Expert gets one second, which is many times more. Writes js/strength-data.mjs.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { newGame, play, legalMoves, margin } from "../js/rules.mjs";
import { makeSearcher, chooseMove, LEVELS, EXPERT_MS } from "../js/ai.mjs";

const OPENINGS = +process.argv[2] || 50, NODES = +process.argv[3] || 50000, STONES = +process.argv[4] || 4;
const opt = { pits: 6, stones: STONES, emptyCapture: false, leftover: "owner" };
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r = rng(20261215), S = [makeSearcher(opt, 20), makeSearcher(opt, 20)], t0 = Date.now();
const samples = new Map();                    // stones still on the board -> positions seen, for the "exact from" check

function opening() {
  let s = newGame(opt);
  for (let k = 0; k < 2 && !s.over; k++) { const mv = legalMoves(s); s = play(s, mv[Math.floor(r() * mv.length)]).s; }
  return s;
}
function game(start, south, north) {
  let s = start, moves = 0;
  while (!s.over) {
    const left = 12 * STONES - s.b[6] - s.b[13];
    if (r() < 0.15) { if (!samples.has(left)) samples.set(left, []); samples.get(left).push(s); }
    const lvl = s.turn ? north : south, mv = chooseMove(S[s.turn], s, lvl, r, { maxNodes: NODES });
    s = play(s, mv.move).s; moves++;
  }
  return { m: margin(s), moves };
}
const ids = LEVELS.map((l) => l.id), pairs = {};
for (let a = 1; a < ids.length; a++) for (let b = 0; b < a; b++) {
  const A = ids[a], B = ids[b], t = Date.now();
  let w = 0, d = 0, l = 0, sum = 0, moves = 0;
  for (let g = 0; g < OPENINGS; g++) {
    const start = opening();
    for (const seat of [0, 1]) {
      S[0].clear(); S[1].clear();
      const res = seat === 0 ? game(start, A, B) : game(start, B, A), m = seat === 0 ? res.m : -res.m;
      if (m > 0) w++; else if (m < 0) l++; else d++;
      sum += m; moves += res.moves;
    }
  }
  const n = 2 * OPENINGS, score = (w + d / 2) / n;
  pairs[A + ">" + B] = { games: n, w, d, l, score: +score.toFixed(4), margin: +(sum / n).toFixed(2), moves: +(moves / n).toFixed(1) };
  console.log(`${A} vs ${B}: ${w} won, ${d} tied, ${l} lost of ${n} = ${(score * 100).toFixed(1)}%, average margin ${(sum / n).toFixed(2)} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
}
// ratings for the profile kit: a chain of neighbours, Easy fixed at 1000; a score is capped at 97% so one clean sweep is not infinite
const gap = (p) => { p = Math.min(0.97, Math.max(0.03, p)); return Math.round(400 * Math.log10(p / (1 - p))); };
const ratings = { easy: 1000 };
for (let a = 1; a < ids.length; a++) ratings[ids[a]] = ratings[ids[a - 1]] + gap(pairs[ids[a] + ">" + ids[a - 1]].score);

// how deep Expert gets from the first move in the site's thinking time, on this machine
const B = makeSearcher(opt, 20), tb = Date.now(), first = B.think(newGame(opt), { ms: EXPERT_MS });
const bench = { ms: EXPERT_MS, depth: first.depth, nodes: first.nodes, perSecond: Math.round(first.nodes / (Date.now() - tb) * 1000) };
console.log(`first move in ${EXPERT_MS} ms: ${first.depth} moves ahead, ${first.nodes} positions`);

// from how many stones left is Expert exact in the site's thinking time? Up to 6 arena positions per stone count, fresh table each.
const exact = [];
for (let left = 6; left <= 12 * STONES - 4; left += 2) {
  const list = samples.get(left) || [], take = [];
  while (take.length < 6 && list.length) take.push(list.splice(Math.floor(r() * list.length), 1)[0]);
  if (!take.length) continue;
  let proven = 0, depth = 0;
  for (const s of take) { B.clear(); const x = B.think(s, { ms: EXPERT_MS }); if (x.proven) proven++; depth += x.depth; }
  exact.push({ left, n: take.length, proven, depth: +(depth / take.length).toFixed(1) });
  console.log(`${left} stones left: ${proven}/${take.length} exact within ${EXPERT_MS} ms`);
  if (proven === 0 && exact.length > 3 && exact[exact.length - 2].proven === 0) break;
}
let exactFrom = 0;
for (const e of exact) { if (e.proven === e.n) exactFrom = e.left; else break; }

const out = { date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), stones: STONES, openings: OPENINGS, expertNodes: NODES, pairs, ratings, bench, exact, exactFrom, seconds: Math.round((Date.now() - t0) / 1000) };
const file = join(dirname(fileURLToPath(import.meta.url)), "..", "js", "strength-data.mjs");
writeFileSync(file, "// Written by tests/arena.mjs. Never edit by hand.\nexport const STRENGTH = " + JSON.stringify(out, null, 1) + ";\n");
console.log("ratings", JSON.stringify(ratings), "exact from", exactFrom, "stones left;", out.seconds, "s");
