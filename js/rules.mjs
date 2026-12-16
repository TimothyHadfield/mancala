// Mancala (Kalah): the rules. Pure, shared by node and the page.
// Board layout for m pits a side (m = 6 on the site): b[0..m-1] South's pits, left to right from South's seat;
// b[m] South's store; b[m+1..2m] North's pits, left to right from North's seat; b[2m+1] North's store.
// Sowing runs up the indices (counter-clockwise on the table) and skips the other player's store.
// A move is a pit number 0..m-1 counted from the mover's own left; pit m-1 is next to the mover's store.
export const DEFAULTS = { pits: 6, stones: 4, emptyCapture: false, leftover: "owner" };
// emptyCapture: false = a capture needs stones in the opposite pit (the usual rule in the US);
//               true  = landing in your own empty pit always takes that stone, and whatever is opposite.
// leftover: "owner" = when one side is empty the stones still on the board go to the player whose side they are on;
//           "empty" = they go to the player whose side ran out.

export function cleanOptions(o) {
  o = o || {};
  const pits = Number.isInteger(o.pits) && o.pits >= 1 && o.pits <= 6 ? o.pits : 6;
  const stones = Number.isInteger(o.stones) && o.stones >= 1 && o.stones <= 6 ? o.stones : 4;
  return { pits, stones, emptyCapture: !!o.emptyCapture, leftover: o.leftover === "empty" ? "empty" : "owner" };
}
export function newGame(options, first = 0) {
  const opt = cleanOptions(options), m = opt.pits, b = new Array(2 * m + 2).fill(opt.stones);
  b[m] = 0; b[2 * m + 1] = 0;
  return { v: 1, opt, b, turn: first ? 1 : 0, over: false };
}
export const storeOf = (m, side) => (side ? 2 * m + 1 : m);
export const pitIndex = (m, side, i) => side * (m + 1) + i;
export const oppositeOf = (m, idx) => 2 * m - idx;
export function sideStones(b, m, side) { let t = 0; for (let i = 0; i < m; i++) t += b[side * (m + 1) + i]; return t; }
export function legalMoves(s) {
  if (s.over) return [];
  const m = s.opt.pits, out = [];
  for (let i = 0; i < m; i++) if (s.b[pitIndex(m, s.turn, i)] > 0) out.push(i);
  return out;
}
// The holes a move drops a stone into, in order.
export function sowPath(s, i) {
  const m = s.opt.pits, L = 2 * m + 2, skip = storeOf(m, 1 - s.turn), path = [];
  let pos = pitIndex(m, s.turn, i);
  for (let n = s.b[pos]; n > 0; n--) { pos = (pos + 1) % L; if (pos === skip) pos = (pos + 1) % L; path.push(pos); }
  return path;
}
// What a move would do, without making it: { extra, capture } where capture is the number of stones taken (0 if none).
export function preview(s, i) {
  const r = play(s, i);
  return { extra: r.info.extra, capture: r.info.capture ? r.info.capture.n : 0 };
}
// Make a move. Returns { s: the new position, info } and leaves the old position untouched.
// info = { side, pit, from, path, extra, capture: null | { at, opp, n }, sweep: null | { to: [south gets, north gets] } }
export function play(s, i) {
  const m = s.opt.pits, side = s.turn, from = pitIndex(m, side, i);
  if (s.over) throw new Error("the game is over");
  if (!(i >= 0 && i < m) || !(s.b[from] > 0)) throw new Error("not a legal move");
  const b = s.b.slice(), path = sowPath(s, i), mine = storeOf(m, side);
  b[from] = 0;
  for (const p of path) b[p]++;
  const last = path[path.length - 1], info = { side, pit: i, from, path, extra: last === mine, capture: null, sweep: null };
  const onMySide = last >= side * (m + 1) && last < side * (m + 1) + m;
  if (onMySide && b[last] === 1) {
    const opp = oppositeOf(m, last);
    if (b[opp] > 0 || s.opt.emptyCapture) {
      info.capture = { at: last, opp, n: b[opp] + 1 };
      b[mine] += b[opp] + 1; b[opp] = 0; b[last] = 0;
    }
  }
  const left = [sideStones(b, m, 0), sideStones(b, m, 1)];
  let over = false;
  if (left[0] === 0 || left[1] === 0) {
    over = true;
    const to = s.opt.leftover === "empty" ? [left[1], left[0]] : [left[0], left[1]];
    b[storeOf(m, 0)] += to[0]; b[storeOf(m, 1)] += to[1];
    for (let k = 0; k < 2 * m + 2; k++) if (k !== m && k !== 2 * m + 1) b[k] = 0;
    info.sweep = { to };
  }
  return { s: { v: 1, opt: s.opt, b, turn: over || info.extra ? side : 1 - side, over }, info };
}
export const scores = (s) => [s.b[s.opt.pits], s.b[2 * s.opt.pits + 1]];
// South's final lead (negative when North is ahead).
export const margin = (s) => s.b[s.opt.pits] - s.b[2 * s.opt.pits + 1];
export function winner(s) { if (!s.over) return null; const d = margin(s); return d > 0 ? 0 : d < 0 ? 1 : -1; }
export function totalStones(s) { return s.b.reduce((a, x) => a + x, 0); }
