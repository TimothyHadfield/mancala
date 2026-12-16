// Solve the small boards from the first move and compare them with the published table.
//   node tools/solve.mjs [seconds allowed per board = 10]
// Published: Irving, Donkers and Uiterwijk, "Solving Kalah", ICGA Journal 23(3), 2000. Their rules take a capture
// even when the opposite pit is empty, so the comparison uses that rule. The site's default rule (a capture needs
// stones opposite) is solved too where the time allows; nothing published was found to check most of those against.
// Writes js/solved-data.mjs.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { newGame } from "../js/rules.mjs";
import { makeSearcher } from "../js/ai.mjs";

const SECONDS = +process.argv[2] || 10;
const IRVING = {
  1: ["D", "L", "W", "L", "W", "D"], 2: ["W", "L", "L", "L", "W", "W"], 3: ["D", "W", "W", "W", "W", "L"],
  4: ["W2", "W6", "W8", "W2", "W2", "D"], 5: ["D", "D", "W8", "W12", "W2", "W2"], 6: ["W2", "W10", "W2", "W10", "W12", ""],
};
const letter = (v) => (v > 0 ? "W" : v < 0 ? "L" : "D");
const rows = [];
for (let pits = 1; pits <= 6; pits++) for (let stones = 1; stones <= 6; stones++) {
  const row = { pits, stones, published: IRVING[pits][stones - 1] };
  for (const emptyCapture of [true, false]) {
    const opt = { pits, stones, emptyCapture, leftover: "owner" }, t = Date.now();
    const r = makeSearcher(opt, 22).think(newGame(opt), { ms: SECONDS * 1000 });
    row[emptyCapture ? "paper" : "usual"] = r.proven ? { value: r.value, nodes: r.nodes, ms: Date.now() - t } : { value: null, depth: r.depth, estimate: r.value, nodes: r.nodes };
  }
  const p = row.paper, want = row.published;
  row.match = p.value == null || !want ? null : letter(p.value) === want[0] && (want.length === 1 || p.value === +want.slice(1));
  rows.push(row);
  console.log(`Kalah(${pits},${stones}) published ${want || "none"}; paper's rules: ${p.value == null ? `not finished (depth ${p.depth})` : letter(p.value) + Math.abs(p.value)} ${row.match == null ? "" : row.match ? "MATCH" : "DIFFERENT"}; usual rules: ${row.usual.value == null ? `not finished (depth ${row.usual.depth})` : letter(row.usual.value) + Math.abs(row.usual.value)}`);
}
const out = { date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), seconds: SECONDS, rows };
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "js", "solved-data.mjs"), "// Written by tools/solve.mjs. Never edit by hand.\nexport const SOLVED = " + JSON.stringify(out) + ";\n");
const done = rows.filter((x) => x.match != null);
console.log(`${done.filter((x) => x.match).length} of ${done.length} finished boards match the published table; ${rows.length - done.length} not finished in ${SECONDS} s`);
