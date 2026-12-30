// Mancala: the page. Setup, the board, the computers (in workers), the live numbers, results, measured strength, settings.
import { newGame, play, legalMoves, preview, scores, margin, cleanOptions, pitIndex, storeOf } from "./rules.mjs";
import { makeSearcher, chooseMove, LEVELS, LEVEL_NAME, LEVEL_DEPTH, EXPERT_MS } from "./ai.mjs";
import { STRENGTH } from "./strength-data.mjs";
import { SOLVED } from "./solved-data.mjs";

const FX = window.FX, Profile = window.Profile;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BUILD = (document.querySelector("script[data-version]") || { dataset: {} }).dataset.version || "0";
const M = 6, ANALYSE_MS = 2500;
const signed = (v) => (v > 0 ? "+" + v : v < 0 ? "−" + -v : "0");
const pct = (x) => (x == null ? "" : (x * 100).toFixed(x > 0.995 || x < 0.005 ? 0 : 1) + "%");

// ------------------------------------------------------------------ storage (always try/catch)
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};
const SET_DEF = { mode: "computer", level: "expert", stones: 4, first: "you", emptyCapture: false, leftover: "owner", numbers: true, speed: "normal" };
const settings = Object.assign({}, SET_DEF, store.get("mancala:settings", {}));
if (!LEVEL_NAME[settings.level]) settings.level = "expert";
if (![3, 4, 5, 6].includes(settings.stones)) settings.stones = 4;
if (settings.mode !== "friends") settings.mode = "computer";
const saveSettings = () => store.set("mancala:settings", settings);

// ------------------------------------------------------------------ the two search workers (a plain fallback if workers are missing)
let playerW = null, coachW = null, coachBusy = false, reqId = 0, localS = null, localKey = "";
const mkWorker = () => { try { return new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" }); } catch (e) { return null; } };
function local(opt) { const k = JSON.stringify(opt); if (k !== localKey) { localS = makeSearcher(opt, 16); localKey = k; } return localS; }
function askMove(state, level) {
  return new Promise((res) => {
    const slow = () => setTimeout(() => res(chooseMove(local(state.opt), state, level, Math.random, { ms: 250 })), 20);
    if (!playerW) playerW = mkWorker();
    if (!playerW) return slow();
    const id = ++reqId;
    playerW.onmessage = (e) => { if (e.data.id === id) res(e.data); };
    playerW.onerror = () => { playerW = null; slow(); };
    playerW.postMessage({ id, type: "move", state, level, budget: { ms: EXPERT_MS } });
  });
}
// the live numbers: every legal pit's value for the side to move, refined while the player thinks
let ana = null;
const posKey = (s) => s.b.join(",") + "|" + s.turn;
function startAnalysis() {
  if (!G || G.s.over || busy || !humanTurn()) return;
  const key = G.gid + ":" + posKey(G.s);
  if (ana && ana.key === key) return;
  if (coachW && coachBusy) { coachW.terminate(); coachW = null; coachBusy = false; }
  if (!coachW) coachW = mkWorker();
  const id = ++reqId, state = G.s;
  ana = { key, id, moves: null, depth: 0, done: false, finished: false };
  const slow = () => { const r = local(state.opt).analyse(state, { ms: 120 }); if (ana && ana.id === id) { Object.assign(ana, { moves: r.moves, depth: r.depth, done: r.done, finished: true }); paintLive(); } };
  if (!coachW) { setTimeout(slow, 30); return; }
  coachBusy = true;
  coachW.onmessage = (e) => {
    const d = e.data;
    if (d.type === "done") coachBusy = false;
    if (!ana || d.id !== ana.id) return;
    ana.moves = d.moves; ana.depth = d.depth; ana.done = d.done; ana.finished = d.type === "done";
    paintLive();
  };
  coachW.onerror = () => { coachW = null; coachBusy = false; slow(); };
  coachW.postMessage({ id, type: "analyse", state, budget: { ms: ANALYSE_MS } });
}
function paintLive() { if (G && !busy && tab === "play" && $(".board")) { paintBoard(); paintUnder(); } }

// ------------------------------------------------------------------ game holder
// G.s = the position; G.kind = computer | friends; South (the bottom row) is the person in a game against the computer
let G = null, busy = false, thinking = false, gen = 0, tab = "play", finishedShown = "";
let disp = null, flash = -1, fromPit = -1, skip = false, skipNow = null;
function saveGame() { if (G) store.set("mancala:game", G); }
const isChal = () => !!(Profile && G && Profile.isChallenge("g"));
const humanTurn = () => !!G && !G.s.over && (G.kind === "friends" || G.s.turn === 0);
const numbersOn = () => settings.numbers && !isChal();
const speed = (ms) => (settings.speed === "fast" || (FX && FX.settings && FX.settings.animSpeed === "fast") ? Math.round(ms * 0.4) : ms);
function variantOf(g) { const o = g.s.opt; return o.stones + " stones" + (o.emptyCapture ? ", empty pit captures" : "") + (o.leftover === "empty" ? ", leftovers to who ran out" : ""); }

function startGame() {
  const vsComputer = settings.mode === "computer", first = vsComputer && settings.first === "computer" ? 1 : 0;
  const opt = cleanOptions({ pits: M, stones: settings.stones, emptyCapture: settings.emptyCapture, leftover: settings.leftover });
  gen++; busy = false; thinking = false; finishedShown = ""; ana = null; disp = null;
  G = { v: 1, s: newGame(opt, first), gid: Date.now().toString(36), kind: vsComputer ? "computer" : "friends", level: settings.level, first,
    names: vsComputer ? [(Profile && Profile.name) || "You", LEVEL_NAME[settings.level]] : ["Player 1", "Player 2"], hist: [], last: null, recorded: false, fresh: true, big: 0 };
  saveGame(); renderPlay(); schedule();
}
function quitGame() {
  gen++; busy = false; thinking = false; ana = null; disp = null;
  if (Profile && G && !G.s.over) { try { Profile.abandon("g"); } catch (e) { /* ignore */ } }
  G = null; store.del("mancala:game"); closeSheet(); setTab("play");
}

// ------------------------------------------------------------------ game log + challenge games (profile kit 2.0)
const LOG = { scoreName: "Stones", othersName: "Opponent", roundsName: "Moves", seatTitle: "First move", seats: { 1: "You moved first", 2: "You moved second" },
  note: "The numbers are off in a challenge game. Quitting is a loss.", x: { lost: { name: "Stones given up", dp: 1 } } };
function logSync() {
  if (!Profile) return;
  try {
    if (!G) { Profile.settle(false); return; }
    if (G.s.over || G.recorded) return;
    const comp = G.kind === "computer";
    Profile.begin({ key: String(G.gid), mode: G.kind, level: comp ? G.level : null, players: 2, seat: comp ? (G.first === 0 ? 1 : 2) : null, variant: variantOf(G),
      opp: comp ? [G.level] : [], challenge: G.fresh && comp ? undefined : false });
  } catch (e) { /* stats never break the game */ }
}
// what a player's moves cost, by the numbers that were on hand when each move was made
function review(side) {
  let lost = 0, exact = true, missed = 0, n = 0;
  const list = [];
  for (const h of G.hist) {
    if (h.p !== side) continue;
    n++;
    const me = h.a && h.a.find((x) => x[0] === h.m);
    if (!me || h.a.some((x) => x[1] == null)) { if (G.kind === "friends" || side === 0) missed++; continue; }
    const best = h.a.reduce((a, x) => (x[1] > a[1] ? x : a), h.a[0]), cost = best[1] - me[1], sure = h.a.every((x) => x[2]);
    if (cost > 0) { lost += cost; if (!sure) exact = false; list.push({ n, m: h.m, v: me[1], bm: best[0], bv: best[1], cost, sure, d: h.d }); }
  }
  return { lost, exact, missed, moves: n, worst: list.sort((a, b) => b.cost - a.cost).slice(0, 3) };
}

// ------------------------------------------------------------------ moves
const pause = (ms) => (skip ? Promise.resolve() : new Promise((r) => { skipNow = r; setTimeout(r, ms); }));
async function animate(before, out) {
  const info = out.info, step = speed(150), mine = storeOf(M, info.side);
  disp = before.b.slice(); skip = false;
  disp[info.from] = 0; fromPit = info.from; flash = -1; paintBoard(); FX && FX.play("chips");
  await pause(step);
  for (const p of info.path) { disp[p]++; flash = p; paintBoard(); await pause(step); }
  if (info.capture) {
    await pause(step);
    disp[mine] += info.capture.n; disp[info.capture.at] = 0; disp[info.capture.opp] = 0; flash = mine; paintBoard(); FX && FX.play("coins");
    await pause(step * 3);
  }
  if (info.sweep) { await pause(step * 2); disp = out.s.b.slice(); flash = -1; paintBoard(); FX && FX.play("coins"); await pause(step * 3); }
  disp = null; flash = -1; fromPit = -1;
}
async function doMove(i, rec) {
  const before = G.s, out = play(before, i), token = gen, who = G.names[before.turn], info = out.info;
  let text = `${esc(who)} played pit ${i + 1}`;
  if (info.capture) text += ` and took ${info.capture.n}`;
  if (info.extra && !out.s.over) text += ", and goes again";
  if (rec.bot && G.level === "expert") text += rec.e ? " · saw to the end" : ` · saw ${rec.d} moves ahead`;
  if (info.capture && (G.kind === "friends" || before.turn === 0)) G.big = Math.max(G.big || 0, info.capture.n);
  G.s = out.s; G.hist.push(rec); G.fresh = false; G.last = { text, from: info.from }; saveGame();
  busy = true; paintUnder(); paintPhase();
  await animate(before, out);
  if (token !== gen) return;
  busy = false; renderGame(); schedule();
}
function humanMove(side, i) {
  if (busy || !G || G.s.over || !humanTurn() || G.s.turn !== side || !legalMoves(G.s).includes(i)) return;
  const rec = { p: side, m: i };
  if (ana && ana.key === G.gid + ":" + posKey(G.s) && ana.moves) { rec.a = ana.moves.map((e) => [e.move, e.value, e.proven ? 1 : 0]); rec.d = ana.depth; }
  doMove(i, rec);
}
function schedule() {
  if (!G || busy) return;
  if (G.s.over) { finish(); return; }
  if (!humanTurn()) botTurn();
}
async function botTurn() {
  if (thinking) return;
  const token = gen, s = G.s, t0 = Date.now();
  thinking = true; paintPhase(); paintUnder();
  const r = await askMove(s, G.level), left = speed(700) - (Date.now() - t0);
  if (left > 0) await wait(left);
  if (token !== gen) return;
  thinking = false;
  if (!G || G.s !== s) return;
  doMove(legalMoves(s).includes(r.move) ? r.move : legalMoves(s)[0], { p: s.turn, m: r.move, bot: 1, d: r.depth, e: r.proven ? 1 : 0 });
}

// ------------------------------------------------------------------ the end
function resultLine() {
  const [a, b] = scores(G.s), d = a - b;
  if (d === 0) return `A tie, ${a} each`;
  const w = d > 0 ? 0 : 1, hi = Math.max(a, b), lo = Math.min(a, b);
  return `${G.kind === "computer" && w === 0 ? "You win" : esc(G.names[w]) + " wins"} ${hi} to ${lo}`;
}
function finish() {
  const key = G.gid + ":" + G.hist.length;
  if (finishedShown === key) return;
  finishedShown = key;
  const comp = G.kind === "computer", d = margin(G.s), sc = scores(G.s);
  if (!G.recorded && Profile) {
    G.recorded = true; saveGame();
    try {
      const rv = comp ? review(0) : null;
      Profile.recordResult({
        mode: G.kind, level: comp ? G.level : undefined, won: comp ? d > 0 : null, draw: comp && d === 0, score: comp ? sc[0] : undefined,
        extra: { margin: d, big: G.big || 0, lost: rv && !rv.missed ? rv.lost : null, level: comp ? G.level : null, won: comp && d > 0 },
        log: { slot: "g", players: 2, rounds: G.hist.filter((h) => h.p === 0).length, variant: variantOf(G), score: comp ? sc[0] : undefined, others: comp ? [sc[1]] : undefined,
          seat: comp ? (G.first === 0 ? 1 : 2) : undefined, opp: comp ? [G.level] : [], x: rv ? { lost: rv.missed ? null : rv.lost } : undefined },
      });
    } catch (e) { /* stats must never break the game */ }
  }
  renderGame();
  setTimeout(() => { FX && FX.celebrate && FX.celebrate({ kind: !comp || d >= 0 ? "win" : "lose" }); }, 300);
  setTimeout(() => { if (G && G.s.over && finishedShown === key && !$(".sheet-back")) showResults(); }, speed(1400));
}
function showResults() {
  if (!G || !G.s.over) return;
  const sides = G.kind === "computer" ? [0] : [0, 1];
  const reviews = sides.map((p) => {
    const r = review(p);
    if (!r.moves || r.missed === r.moves) return "";
    const head = `<div class="big">${sides.length > 1 ? esc(G.names[p]) + ": " : ""}${r.exact ? "" : sides.length > 1 ? "about " : "About "}${r.lost} stone${r.lost === 1 ? "" : "s"} given up <button class="q" data-pop="For each of your moves: the value of the best pit minus the value of the pit you played, added up. Values are the top computer's, from the time you moved. 'Exact' means it had searched to the end of the game." aria-label="What is this?">?</button></div>`;
    const worst = r.worst.map((x) => `<div class="w"><span>Move ${x.n}: pit ${x.m + 1} (${signed(x.v)}). Best was pit ${x.bm + 1} (${signed(x.bv)}). <span class="muted">${x.sure ? "Exact" : "Estimate, " + x.d + " ahead"}</span></span><i class="cost">−${x.cost}</i></div>`).join("");
    const miss = r.missed ? `<div class="muted">${r.missed} move${r.missed === 1 ? "" : "s"} not checked (played before the numbers were ready).</div>` : "";
    return `<div class="given">${head}${worst || '<div class="muted">No move cost anything.</div>'}${miss}</div>`;
  }).join("");
  openSheet(`<h3>${resultLine()}</h3>
    ${reviews}
    <p class="small muted">Pits are counted 1 to 6 from the mover's left.</p>
    <div class="row"><button class="btn grow" data-act="close">See the board</button><button class="btn warm grow" data-act="again">New game</button></div>`);
}

// ------------------------------------------------------------------ setup screen
function levelBlurb() {
  const how = `Easy plays any pit half the time. Medium looks ${LEVEL_DEPTH.medium} moves ahead, Hard ${LEVEL_DEPTH.hard}. Expert thinks for a second and plays the end of the game exactly.`;
  const m = STRENGTH; if (!m) return how;
  const p = m.pairs;
  return `${how} Measured over ${p["expert>hard"].games} games a pair: Expert beat Hard ${pct(p["expert>hard"].score)}, Hard beat Medium ${pct(p["hard>medium"].score)}, Medium beat Easy ${pct(p["medium>easy"].score)}.`;
}
function renderSetup() {
  const comp = settings.mode === "computer";
  $("#v-play").innerHTML = `<div class="setup">
    <div class="hero"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><img src="icon.svg" alt=""><h1>Mancala</h1></div>
    <div class="seg"><button data-set="mode" data-v="computer" aria-pressed="${comp}">Vs computer</button><button data-set="mode" data-v="friends" aria-pressed="${!comp}">2 players</button></div>
    ${comp ? `<div class="lbl-row"><span class="label">Computer plays</span><button class="q" data-pop="${esc(levelBlurb())}" aria-label="How strong are they?">?</button></div>
    <div class="seg">${LEVELS.map((l) => `<button data-set="level" data-v="${l.id}" aria-pressed="${settings.level === l.id}">${l.name}</button>`).join("")}</div>
    <div class="lbl-row"><span class="label">First move</span><button class="q" data-pop="Moving first is an advantage: with 4 stones a pit, perfect play wins by 8 for the player who starts (a published result; see Computers)." aria-label="Why it matters">?</button></div>
    <div class="seg"><button data-set="first" data-v="you" aria-pressed="${settings.first !== "computer"}">You</button><button data-set="first" data-v="computer" aria-pressed="${settings.first === "computer"}">Computer</button></div>` : ""}
    <div class="lbl-row"><span class="label">Stones in each pit</span></div>
    <div class="seg">${[3, 4, 5, 6].map((n) => `<button data-set="stones" data-v="${n}" aria-pressed="${settings.stones === n}">${n}</button>`).join("")}</div>
    ${Profile && comp ? Profile.challengeHTML() : ""}
    <button class="btn big warm" data-act="play">Play<span class="sub">${comp ? "vs " + LEVEL_NAME[settings.level] : "one screen, take turns"}</span></button>
    <div class="links"><button class="btn small ghost" data-act="rules">Rules</button><button class="btn small ghost pf-open" data-act="stats">${Profile ? Profile.avatarSVG(Profile.avatar, 22) : ""}My stats</button></div>
  </div>`;
}

// ------------------------------------------------------------------ the board
const BEAD = ["#6ea8fe", "#f0b354", "#6ee7a8", "#f08c8c", "#c9a0ff"];
const beads = (n, seed, max) => { let h = ""; for (let k = 0; k < Math.min(n, max); k++) h += `<span class="bead" style="--c:${BEAD[(seed * 3 + k * 2 + (k >> 2)) % 5]}"></span>`; return `<span class="beads">${h}</span>`; };
function boardHTML() {
  const s = G.s, b = disp || s.b, live = !busy && !thinking && humanTurn(), nums = numbersOn(), legal = live ? legalMoves(s) : [];
  const vals = live && nums && ana && ana.key === G.gid + ":" + posKey(s) && ana.moves && ana.moves.every((e) => e.value != null) ? ana.moves : null;
  const best = vals ? Math.max(...vals.map((e) => e.value)) : null;
  const cell = (side, i) => {
    const idx = pitIndex(M, side, i), n = b[idx], can = live && s.turn === side && legal.includes(i);
    let tag = "", chip = "";
    if (can && nums) { const p = preview(s, i); tag = p.extra ? "again" : p.capture ? "take " + p.capture : ""; }
    if (nums && (G.kind === "friends" || side === 0)) {
      const e = can && vals ? vals.find((x) => x.move === i) : null;
      chip = e ? `<span class="chip ${e.proven ? (e.value > 0 ? "win" : e.value < 0 ? "lose" : "draw") : "est"}${e.value === best ? " best" : ""}">${signed(e.value)}</span>` : `<span class="chip none">${can && !vals ? "·" : ""}</span>`;
    }
    const pit = `<button class="pit${can ? " can" : ""}${n ? "" : " zero"}${flash === idx ? " hit" : ""}${fromPit === idx ? " from" : ""}${!disp && G.last && G.last.from === idx && !s.over ? " lastmv" : ""}" data-pit="${i}" data-side="${side}" aria-disabled="${!can}" aria-label="${side ? "North" : "South"} pit ${i + 1}, ${n} stone${n === 1 ? "" : "s"}${tag ? ", " + tag : ""}">${beads(n, idx, 16)}<b class="cnt">${n}</b><i class="tag ${tag === "again" ? "again" : "take"}">${tag}</i></button>`;
    return `<div class="cell">${side ? chip + pit : pit + chip}</div>`;
  };
  const st = (side) => { const idx = storeOf(M, side); return `<div class="store ${side ? "st-n" : "st-s"}${!s.over && s.turn === side ? " turn" : ""}${flash === idx ? " hit" : ""}" aria-label="${esc(G.names[side])}'s store, ${b[idx]} stones"><b class="num">${b[idx]}</b>${beads(b[idx], idx, 36)}<span class="nm">${esc(G.names[side])}</span></div>`; };
  return st(1) + `<div class="prow n">${[5, 4, 3, 2, 1, 0].map((i) => cell(1, i)).join("")}</div><div class="prow s">${[0, 1, 2, 3, 4, 5].map((i) => cell(0, i)).join("")}</div>` + st(0);
}
function paintBoard() { const el = $(".board"); if (el) el.innerHTML = boardHTML(); }
function phaseText() {
  const s = G.s;
  if (s.over) return "Game over";
  if (thinking || !humanTurn()) return `${esc(G.names[s.turn])} is thinking…`;
  const again = G.hist.length && G.hist[G.hist.length - 1].p === s.turn;
  return G.kind === "computer" ? (again ? "Your move again" : "Your move") : `${esc(G.names[s.turn])}${again ? " again" : ""} (${s.turn ? "top" : "bottom"} row)`;
}
function paintPhase() { const el = $(".phase"); if (el) { el.textContent = phaseText().replace(/&amp;/g, "&"); el.classList.toggle("me", humanTurn() && !thinking); } }
function underHTML() {
  const s = G.s;
  if (s.over) return `<div class="endbar"><span>${resultLine()}</span><button class="btn small" data-act="results">Results</button><button class="btn small warm" data-act="again">New game</button></div>`;
  const l1 = G.last ? G.last.text : "Tap one of your pits. Stones go round to the right.";
  let l2 = "";
  if (busy) l2 = "Tap the board to skip.";
  else if (isChal()) l2 = "Challenge game: the numbers are off.";
  else if (settings.numbers && humanTurn() && !thinking) {
    const a = ana && ana.key === G.gid + ":" + posKey(s) ? ana : null, q = `<button class="q" data-act="numhelp" aria-label="What the numbers mean" style="margin-left:4px">?</button>`;
    if (!a || !a.moves) l2 = "Working out the numbers…";
    else if (a.done) l2 = "Exact: your final lead with best play from each pit." + q;
    else l2 = `Estimate, looking ${a.depth} moves ahead${a.finished ? "" : "…"}${a.moves.some((e) => e.proven) ? " Coloured = exact." : ""}` + q;
  }
  return `<div class="l1">${l1}</div><div class="l2">${l2}</div>`;
}
function paintUnder() { const el = $(".under"); if (el) el.innerHTML = underHTML(); }
function renderGame() {
  const v = $("#v-play"); if (!G) return renderSetup();
  logSync();
  v.innerHTML = `<div class="game">
    <div class="topbar"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><span class="phase${humanTurn() && !thinking ? " me" : ""}">${phaseText()}</span><span id="chalMark">${isChal() ? Profile.markHTML("g") : ""}</span><button class="q" data-act="rules" aria-label="Rules">?</button></div>
    <div class="board" data-act="board">${boardHTML()}</div>
    <div class="under">${underHTML()}</div>
  </div>`;
  startAnalysis();
}
function renderPlay() { if (G) renderGame(); else { logSync(); renderSetup(); } if (Profile && Profile.refreshChallenge) Profile.refreshChallenge(); }

// ------------------------------------------------------------------ computers (measured strength, what is solved)
function renderComputers() {
  const m = STRENGTH, ids = LEVELS.map((l) => l.id);
  const how = { easy: "any pit half the time, else the most stones now", medium: `${LEVEL_DEPTH.medium} moves ahead`, hard: `${LEVEL_DEPTH.hard} moves ahead`, expert: "1 second a move, exact at the end" };
  let levels = `<div class="panel"><span class="muted">The computers are being measured.</span></div>`, depth = "";
  if (m) {
    const cell = (a, b) => { const p = m.pairs[a + ">" + b]; return p ? `<b>${pct(p.score)}</b>` : ""; };
    levels = `<div class="panel"><div class="row"><h2 class="grow">Level against level</h2><button class="q" data-act="arenahelp" aria-label="How it was measured">?</button></div>
      <table class="nums"><thead><tr><th>Level</th><th>vs Easy</th><th>vs Medium</th><th>vs Hard</th></tr></thead><tbody>
      ${ids.map((a) => `<tr><td>${LEVEL_NAME[a]}</td>${["easy", "medium", "hard"].map((b) => `<td>${cell(a, b)}</td>`).join("")}</tr>`).join("")}
      </tbody></table>
      <span class="muted small">Share of games won (a tie counts half). ${m.pairs["expert>hard"].games} games a pair, ${m.stones} stones a pit, both seats, ${m.date}.</span>
      <table class="nums"><thead><tr><th>Level</th><th>How it plays</th></tr></thead><tbody>${ids.map((a) => `<tr><td>${LEVEL_NAME[a]}</td><td style="white-space:normal">${how[a]}</td></tr>`).join("")}</tbody></table></div>`;
    depth = `<div class="panel"><div class="row"><h2 class="grow">How far Expert sees</h2><button class="q" data-pop="Measured on a laptop in one second a move, the time Expert gets on the site. A phone is slower or faster depending on the phone; it was not measured on one. 'Exact' means the search reached the end of the game, so the move is proven best." aria-label="About these numbers">?</button></div>
      <table class="nums"><tbody>
      <tr><td>First move, 1 second</td><td><b>${m.bench.depth}</b> moves ahead</td></tr>
      <tr><td>Positions looked at</td><td>${m.bench.nodes.toLocaleString()}</td></tr>
      <tr><td>Always exact from</td><td><b>${m.exactFrom || "?"}</b> stones left on the board</td></tr>
      </tbody></table>
      <table class="nums"><thead><tr><th>Stones left</th><th>Exact in 1 s</th></tr></thead><tbody>${m.exact.map((e) => `<tr><td>${e.left}</td><td class="${e.proven === e.n ? "ok" : "no"}">${e.proven} of ${e.n}</td></tr>`).join("")}</tbody></table></div>`;
  }
  let solved = "";
  if (SOLVED) {
    const done = SOLVED.rows.filter((r) => r.match != null), ok = done.filter((r) => r.match).length, val = (x) => (x.value == null ? "…" : x.value > 0 ? "first wins by " + x.value : x.value < 0 ? "second wins by " + -x.value : "tie");
    const six = SOLVED.rows.filter((r) => r.pits === 6);
    solved = `<div class="panel"><div class="row"><h2 class="grow">Is the game solved?</h2><button class="q" data-act="solvedhelp" aria-label="Sources">?</button></div>
      <p class="small">Yes, on paper. With 6 pits and 4 stones, perfect play wins by 8 for the player who starts (published; not re-proved here).</p>
      <p class="small">This site's search re-proved <b>${ok} of ${done.length}</b> smaller boards it finished and matched the published table on each.</p>
      <table class="nums"><thead><tr><th>6 pits</th><th>Proved here</th><th>Published</th></tr></thead><tbody>
      ${six.map((r) => `<tr><td>${r.stones} stone${r.stones === 1 ? "" : "s"}</td><td class="${r.usual.value == null ? "no" : "ok"}">${r.usual.value == null ? "not finished" : val(r.usual)}</td><td>${{ 4: "first wins by 8", 5: "first wins by 10", 6: "first wins" }[r.stones] || ""}</td></tr>`).join("")}
      </tbody></table><span class="muted small">Rules as played here (a capture needs stones opposite). "Not finished": ${SOLVED.seconds} seconds was not enough.</span></div>`;
  }
  $("#v-computers").innerHTML = `<div class="page wide"><div class="two">${levels}${depth}${solved}</div></div>`;
}

// ------------------------------------------------------------------ settings
function renderSettings() {
  $("#v-settings").innerHTML = `<div class="page settings">
    <span class="label">Play</span>
    <div class="set-row"><span class="grow">Show the numbers <button class="q" data-pop="Under each of your pits: what it is worth by the top computer's search, plus which pits go again or capture. Always off in a challenge game. Your moves are still checked for the results at the end." aria-label="What is this?">?</button></span><label class="switch"><input type="checkbox" id="setNumbers" ${settings.numbers ? "checked" : ""}><span></span></label></div>
    <div class="set-row"><span class="grow">Sowing speed</span><div class="seg" style="width:190px"><button data-set="speed" data-v="normal" aria-pressed="${settings.speed !== "fast"}">Normal</button><button data-set="speed" data-v="fast" aria-pressed="${settings.speed === "fast"}">Fast</button></div></div>
    <span class="label">House rules (from the next game)</span>
    <div class="set-row"><span class="grow">Capture needs stones opposite <button class="q" data-pop="On: landing in your own empty pit captures only if the pit opposite has stones. Off: you always take your last stone, and whatever is opposite." aria-label="What is this?">?</button></span><label class="switch"><input type="checkbox" id="setCapture" ${settings.emptyCapture ? "" : "checked"}><span></span></label></div>
    <div class="set-row"><span class="grow">Leftover stones go to</span><div class="seg" style="width:220px"><button data-set="leftover" data-v="owner" aria-pressed="${settings.leftover !== "empty"}">Their side</button><button data-set="leftover" data-v="empty" aria-pressed="${settings.leftover === "empty"}">Who ran out</button></div></div>
    <span class="label">Sound and motion</span><div id="fxset"></div>
    <span class="label">More</span>
    <div class="row wrap"><button class="btn small" data-act="rules">Rules</button><button class="btn small pf-open" data-act="stats">${Profile ? Profile.avatarSVG(Profile.avatar, 22) : ""}My stats</button><a class="btn small" href="../">All games</a></div>
    ${G && !G.s.over ? `<button class="btn danger" data-act="quit">Quit this game</button>` : ""}
    <span class="muted small">Build ${esc(BUILD)}</span>
  </div>`;
  if (FX && FX.renderSettings) FX.renderSettings($("#fxset"));
}

// ------------------------------------------------------------------ sheets, pop-ups
let sheetDone = null;   // the phone's Back closes the sheet (profile kit's backStep)
function openSheet(html) {
  closeSheet();
  const b = document.createElement("div"); b.className = "sheet-back"; b.innerHTML = `<div class="bsheet" role="dialog" aria-modal="true">${html}</div>`;
  b.addEventListener("click", (e) => { if (e.target === b) closeSheet(); });
  document.body.appendChild(b);
  if (Profile && Profile.backStep) sheetDone = Profile.backStep(closeSheet);
}
function closeSheet() { const b = $(".sheet-back"); if (b) b.remove(); if (sheetDone) { const d = sheetDone; sheetDone = null; d(); } }
let popEl = null;
function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
function openPop(btn, text) {
  closePop();
  popEl = document.createElement("div"); popEl.className = "pop"; popEl.textContent = text; document.body.appendChild(popEl);
  const r = btn.getBoundingClientRect(), w = popEl.offsetWidth, hh = popEl.offsetHeight;
  popEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  popEl.style.top = (r.bottom + hh + 12 > innerHeight ? Math.max(8, r.top - hh - 8) : r.bottom + 8) + "px";
}
const closeBtn = `<button class="btn small" data-act="close">Close</button>`;
function openRules() {
  const o = G ? G.s.opt : cleanOptions({ stones: settings.stones, emptyCapture: settings.emptyCapture, leftover: settings.leftover });
  openSheet(`<div class="row"><h3 class="grow">How to play</h3>${closeBtn}</div>
    <p>Each player owns the six pits on their side and the big store at their right-hand end. Most stones in your store wins.</p>
    <ul>
      <li><b>Sow:</b> pick up all the stones in one of your pits and drop them one by one in the next pits, going round to the right. You drop one in your own store and skip the other player's.</li>
      <li><b>Go again:</b> if your last stone lands in your store, you move again.</li>
      <li><b>Capture:</b> if your last stone lands in an empty pit on your side${o.emptyCapture ? "" : " and the pit opposite has stones"}, it goes to your store with everything in the pit opposite.</li>
      <li><b>The end:</b> the game stops as soon as one side has no stones. What is left goes to ${o.leftover === "empty" ? "the player whose side ran out" : "the player whose side it is on"}.</li>
    </ul>
    <h4>On the board</h4>
    <ul><li><b>again</b> and <b>take 5</b> under a count: that pit earns another move, or captures 5.</li><li>The number under a pit: your final lead if you play it. Grey is an estimate, coloured is exact.</li><li>Tap the board while stones are moving to skip ahead.</li></ul>
    <p class="small muted">This is the rule set called Kalah, with ${o.stones} stones a pit. The two house rules can be changed in Settings. Source for the rules: <a href="https://en.wikipedia.org/wiki/Kalah" target="_blank" rel="noopener">Wikipedia, Kalah</a>.</p>`);
}
function openNumHelp() {
  openSheet(`<div class="row"><h3 class="grow">The numbers</h3>${closeBtn}</div>
    <p>Under each of your pits is what that move is worth by the top computer's search: your lead in stones at the end, with both sides playing their best after it.</p>
    <ul><li><b>Grey</b> = an estimate. The search stopped some moves ahead and counted the stores at that point.</li>
    <li><b>Green, yellow, red</b> = exact. The search reached the end of the game: you win by that many, tie, or lose by that many.</li>
    <li>The outlined number is the best pit.</li></ul>
    <p class="small muted">The search runs for up to ${(ANALYSE_MS / 1000).toFixed(1)} seconds a move on your device and looks deeper the longer you wait. Turn the numbers off in Settings.</p>`);
}
function openArenaHelp() {
  const m = STRENGTH; if (!m) return;
  openSheet(`<div class="row"><h3 class="grow">How it was measured</h3>${closeBtn}</div>
    <p>Each pair of levels played ${m.pairs["expert>hard"].games} games: ${m.openings} openings of two random moves, each played twice with the seats swapped, so the first-move advantage cancels out.</p>
    <p>In these games Expert looked at ${m.expertNodes.toLocaleString()} positions a move, so the result is the same on any machine. On the site it thinks for a second, about ${Math.round(m.bench.nodes / m.expertNodes)} times more, so it is at least this strong.</p>
    <table class="nums"><thead><tr><th>Pair</th><th>Won</th><th>Tied</th><th>Lost</th><th>Avg lead</th></tr></thead><tbody>
    ${Object.keys(m.pairs).map((k) => { const p = m.pairs[k], [a, b] = k.split(">"); return `<tr><td>${LEVEL_NAME[a]} v ${LEVEL_NAME[b]}</td><td>${p.w}</td><td>${p.d}</td><td>${p.l}</td><td>${signed(p.margin)}</td></tr>`; }).join("")}
    </tbody></table>
    <p class="small muted">Not measured: any level against people, or against other programs.</p>`);
}
function openSolvedHelp() {
  openSheet(`<div class="row"><h3 class="grow">Solved, and by whom</h3>${closeBtn}</div>
    <p>Irving, Donkers and Uiterwijk (<i>Solving Kalah</i>, ICGA Journal, 2000) solved every board up to 6 pits and 5 stones. Their rules capture even when the opposite pit is empty; under those rules 6 pits and 4 stones is a win by 10 for the first player.</p>
    <p>For the rule played here (a capture needs stones opposite), later computer analysis recorded on Wikipedia's Kalah page gives a win by 8 with 4 stones and by 10 with 5. No paper for those figures was found.</p>
    <p>This site's own search proves a result only when it reaches the end of the game on every line. It re-proved the published values for the smaller boards (the list is in the project's docs) but not the full 6-pit, 4-stone game, which needs hours or a stored table of end positions.</p>
    <p class="small muted">So Expert is not perfect from the first move. It is exact from the point shown under "How far Expert sees".</p>`);
}

// ------------------------------------------------------------------ tabs + events
function setTab(t) {
  tab = t; closePop();
  document.querySelectorAll("#tabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === "v-" + t));
  if (t === "play") renderPlay(); else if (t === "computers") renderComputers(); else renderSettings();
}
document.addEventListener("click", (e) => {
  const q = e.target.closest("[data-pop]");
  if (q) { e.stopPropagation(); if (popEl && popEl._for === q) { closePop(); return; } openPop(q, q.dataset.pop); popEl._for = q; return; }
  closePop();
  const tb = e.target.closest("#tabs [data-tab]"); if (tb) { setTab(tb.dataset.tab); return; }
  const st = e.target.closest("[data-set]");
  if (st) {
    const k = st.dataset.set; settings[k] = k === "stones" ? +st.dataset.v : st.dataset.v; saveSettings();
    if (tab === "settings") renderSettings(); else { renderSetup(); if (Profile && Profile.refreshChallenge) Profile.refreshChallenge(); }
    return;
  }
  const pit = e.target.closest(".pit");
  if (pit && G && !busy) { humanMove(+pit.dataset.side, +pit.dataset.pit); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "board") { if (busy) { skip = true; if (skipNow) skipNow(); } }
  else if (a === "play") startGame();
  else if (a === "again") { closeSheet(); G = null; ana = null; store.del("mancala:game"); renderPlay(); }
  else if (a === "results") showResults();
  else if (a === "rules") openRules();
  else if (a === "numhelp") openNumHelp();
  else if (a === "arenahelp") openArenaHelp();
  else if (a === "solvedhelp") openSolvedHelp();
  else if (a === "close") closeSheet();
  else if (a === "stats") Profile && Profile.openPanel();
  else if (a === "quit") { if (Profile && G && Profile.openGame && (Profile.openGame("g") || {}).c) Profile.confirmQuit("g").then((y) => { if (y) quitGame(); }); else quitGame(); }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "setNumbers") { settings.numbers = e.target.checked; saveSettings(); }
  if (e.target.id === "setCapture") { settings.emptyCapture = !e.target.checked; saveSettings(); }
});
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea") || tab !== "play" || !G) return;
  if (e.key === "Escape") { closePop(); closeSheet(); }
  if ($(".sheet-back")) return;
  if (e.key >= "1" && e.key <= "6" && humanTurn()) humanMove(G.s.turn, +e.key - 1);
  if (e.key === " " && busy) { e.preventDefault(); skip = true; if (skipNow) skipNow(); }
});
let rz = null; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { closePop(); }, 150); });

// ------------------------------------------------------------------ boot
function boot() {
  if (FX) FX.init({ game: "mancala", accent: "#f0b354" });
  if (Profile) {
    const r = (STRENGTH && STRENGTH.ratings) || { easy: 1000, medium: 1200, hard: 1400, expert: 1600 };
    Profile.init({
      game: "mancala", log: LOG, draws: true,
      levels: LEVELS.map((l) => ({ id: l.id, name: l.name, rating: r[l.id] })),
      modes: { computer: { name: "Vs computer" }, friends: { name: "2 players" } },
      achievements: [
        { id: "first", title: "First game", desc: "Finish a game", test: (c) => c.stats.games >= 1 },
        { id: "big-take", title: "Big capture", desc: "Capture 8 or more stones in one move", test: (c) => !!c.last && c.last.extra.big >= 8 },
        { id: "by-ten", title: "By ten", desc: "Beat a computer by 10 or more", test: (c) => !!c.last && c.last.extra.won && c.last.extra.margin >= 10 },
        { id: "clean", title: "Nothing given up", desc: "Finish a game against a computer with 0 stones given up", test: (c) => !!c.last && c.last.extra.level && c.last.extra.lost === 0 },
        { id: "beat-hard", title: "Beat Hard", desc: "Win against the Hard computer", test: (c) => !!c.last && c.last.extra.won && c.last.extra.level === "hard" },
        { id: "beat-expert", title: "Beat Expert", desc: "Win against the Expert computer", test: (c) => !!c.last && c.last.extra.won && c.last.extra.level === "expert" },
      ],
    });
  }
  const saved = store.get("mancala:game", null);
  if (saved && saved.v === 1 && saved.s && saved.s.v === 1 && Array.isArray(saved.s.b) && saved.s.b.length === 2 * M + 2 && Array.isArray(saved.hist)) { G = saved; if (G.s.over) finishedShown = G.gid + ":" + G.hist.length; }
  else store.del("mancala:game");
  setTab("play"); schedule();
  if (window.PWA) PWA.safeToReload = () => !busy && !thinking && !$(".sheet-back") && (!G || G.s.over);
  window.MancalaApp = { get G() { return G; }, get busy() { return busy || thinking; }, get ana() { return ana; }, settings };
}
boot();
