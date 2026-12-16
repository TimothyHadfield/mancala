// Mancala: the search, off the main thread. One of these chooses the computer's moves, another works out the live numbers.
import { makeSearcher, chooseMove } from "./ai.mjs";

let S = null, key = "";
function searcher(opt) {
  const k = JSON.stringify(opt);
  if (k !== key) { S = makeSearcher(opt, 20); key = k; }
  return S;
}
self.onmessage = (e) => {
  const q = e.data;
  if (q.type === "move") {
    const r = chooseMove(searcher(q.state.opt), q.state, q.level, Math.random, q.budget);
    self.postMessage(Object.assign({ id: q.id, type: "move" }, r));
  } else if (q.type === "analyse") {
    const r = searcher(q.state.opt).analyse(q.state, q.budget, (p) => self.postMessage(Object.assign({ id: q.id, type: "progress" }, p)));
    self.postMessage(Object.assign({ id: q.id, type: "done" }, r));
  }
};
