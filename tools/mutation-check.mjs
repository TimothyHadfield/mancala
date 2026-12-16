// Confirms the tests can fail: breaks one rule (or one part of the search) at a time in a scratch copy and expects a test to catch it.
//   node tools/mutation-check.mjs [rules|ai|all = rules]
// Nothing in the project is changed: the copy lives in the system temp folder and is removed at the end.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), which = process.argv[2] || "rules";
const RULES = [
  ["sows into the other player's store", "if (pos === skip) pos = (pos + 1) % L; path.push(pos);", "path.push(pos);"],
  ["no extra turn", "extra: last === mine,", "extra: false,"],
  ["captures from a pit that had stones", "if (onMySide && b[last] === 1) {", "if (onMySide && b[last] >= 1) {"],
  ["captures on the other side too", "if (onMySide && b[last] === 1) {", "if (b[last] === 1) {"],
  ["always captures, even opposite an empty pit", "if (b[opp] > 0 || s.opt.emptyCapture) {", "if (true) {"],
  ["the empty-pit option does nothing", "if (b[opp] > 0 || s.opt.emptyCapture) {", "if (b[opp] > 0) {"],
  ["the capturing stone is not taken", "b[mine] += b[opp] + 1;", "b[mine] += b[opp];"],
  ["the capturing pit is not emptied", "b[opp] = 0; b[last] = 0;", "b[opp] = 0;"],
  ["wrong opposite pit", "export const oppositeOf = (m, idx) => 2 * m - idx;", "export const oppositeOf = (m, idx) => 2 * m + 1 - idx > 2 * m ? 0 : 2 * m + 1 - idx;"],
  ["the game ends only when the mover's side is empty", "if (left[0] === 0 || left[1] === 0) {", "if (left[side] === 0) {"],
  ["leftovers always go to the side they are on", 'const to = s.opt.leftover === "empty" ? [left[1], left[0]] : [left[0], left[1]];', "const to = [left[0], left[1]];"],
  ["leftovers always go to the player who ran out", 'const to = s.opt.leftover === "empty" ? [left[1], left[0]] : [left[0], left[1]];', "const to = [left[1], left[0]];"],
  ["the turn always passes", "turn: over || info.extra ? side : 1 - side,", "turn: 1 - side,"],
  ["the pit played keeps its stones", "  b[from] = 0;\n", "\n"],
  ["North starts", "turn: first ? 1 : 0, over: false };", "turn: first ? 0 : 1, over: false };"],
].map((m) => ["js/rules.mjs", "tests/rules.test.mjs", ...m]);
const AI = [
  ["fast mover sows into the other store", "if (pos === skip) { pos++; if (pos === L) pos = 0; } stack[n + pos]++;", "stack[n + pos]++;", "tests/rules.test.mjs"],
  ["fast mover never captures", "if (c > 0 || emptyCap) {", "if (false) {", "tests/rules.test.mjs"],
  ["the horizon is not reported", "{ inexact = true; return d; }", "{ return d; }"],
  ["an extra turn is searched as the other side's", "else if (r === 1) v = search(ply + 1, side, depth - 1, alpha, beta);", "else if (r === 1) v = 0 - search(ply + 1, side, depth - 1, -beta, -alpha);"],
  ["the range of possible results is too tight", "const hi = d + R, lo = d - R;", "const hi = d + R - 2, lo = d - R + 2;"],
  ["the end of the game is scored for the wrong side", "v = side ? e1 - e0 : e0 - e1; }\n        else if (r === 1)", "v = side ? e0 - e1 : e1 - e0; }\n        else if (r === 1)"],
  ["a stored estimate is passed off as proven", "if (!proven) inexact = true; return v;", "return v;"],
].map(([name, a, b, t]) => ["js/ai.mjs", t || "tests/ai.test.mjs", name, a, b]);

const list = which === "all" ? RULES.concat(AI) : which === "ai" ? AI : RULES;
const dir = mkdtempSync(join(tmpdir(), "mancala-mut-"));
cpSync(join(ROOT, "js"), join(dir, "js"), { recursive: true });
cpSync(join(ROOT, "tests"), join(dir, "tests"), { recursive: true });
writeFileSync(join(dir, "package.json"), '{ "type": "module" }');
let caught = 0, missed = [];
for (const [file, testFile, name, find, replace] of list) {
  const p = join(dir, file), src = readFileSync(join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
  if (!src.includes(find)) { console.log(`NOT FOUND  ${name}`); missed.push(name + " (text not found)"); continue; }
  writeFileSync(p, src.replace(find, replace));
  const r = spawnSync(process.execPath, ["--test", testFile], { cwd: dir, encoding: "utf8", timeout: 240000 });
  writeFileSync(p, src);
  if (r.status !== 0) { caught++; console.log(`caught     ${name}`); } else { missed.push(name); console.log(`MISSED     ${name}`); }
}
rmSync(dir, { recursive: true, force: true });
console.log(`${caught} of ${list.length} breaks caught` + (missed.length ? `; not caught: ${missed.join("; ")}` : ""));
process.exit(missed.length ? 1 : 0);
