# How strong the computers are, and what "perfect" means here

Written 2026-12-15. Numbers come from `tests/arena.mjs` and `tools/solve.mjs`, run in node on Tim's laptop while other work was running on it. Nothing here was measured on a phone.

## What perfect means for this game

Kalah has no hidden information and no luck, so every position has one true result with best play by both sides: a final margin in stones (for example "the player to move wins by 8"). A perfect player always picks a move that keeps that margin. There is nothing to estimate and no opponent to model: perfect play is the same against everyone.

Two limits follow.
- A computer is perfect **from a position** if its search reaches the end of the game on every line from there. Before that it is guessing with a rule of thumb (here: the lead in the stores at the point the search stops).
- The true result depends on the rules in use. "Capture even when the pit opposite is empty" and "capture needs stones opposite" give different answers for the same board.

## Sources, and what each one says

Read at the source:
- **Irving, Donkers and Uiterwijk, "Solving Kalah", ICGA Journal 23(3), 2000** (https://naml.us/paper/irving2000_kalah.pdf, read in full). They solved every board from 1 to 6 pits a side and 1 to 6 stones a pit except 6 pits with 6 stones. Their table gives the first player's result: 6 pits with 4 stones is a win by 10, 6 pits with 5 stones a win by 12. Method: full tables for the small boards; for the big ones a deepening search with a table of positions already seen, move ordering, and endgame tables of every position with up to 30 stones left. 6 pits with 4 stones took them 35 seconds; 6 with 5 took 4.7 hours. **Their rules capture even when the pit opposite is empty**, which is the opposite of this site's default.
- **Carstensen, 2011** (http://kalaha.krus.dk/, project page only; the thesis itself was not found). Says the first player wins 6 pits with 6 stones under the standard rules and under two variations. No margin given.

Only seen second hand:
- **Rawlings, 2015**: reported on Wikipedia's Kalah article and its talk page; no paper or page by the author was found. With "capture needs stones opposite" (this site's default): 6 pits with 4 stones is a first-player win by 8, with 5 stones a win by 10, with 6 stones at least a win by 4 (unfinished). With "capture even when empty": by 10, by 12 and by 2. The first two of those agree with the Irving table.

Trap for the next reader: "standard rules" means the empty capture in the Irving paper and the opposite on Wikipedia.

## What this site reproduces and what it only cites

Reproduced here (`node tools/solve.mjs 30`, searching from the first move to the end, no endgame table):
- **28 boards finished under the paper's rules, and all 28 match the published table**: every board with 1, 2 or 3 pits a side (1 to 6 stones), 4 pits with 1 to 4 stones, 5 pits with 1 to 3 stones, and 6 pits with 1, 2 and 3 stones (wins by 2, 10 and 2). Where the paper gives a margin, the margin matches too.
- The same boards under this site's default rule, where they finished. Several differ from the paper's rule: 2 pits with 4 stones is a loss by 10 (paper's rule: 12), 3 pits with 6 stones a loss by 8 (10), 4 pits with 3 stones a win by 6 (8), 5 pits with 2 stones a win by 2 (a draw), 5 pits with 3 stones a win by 6 (8), 6 pits with 2 stones a win by 6 (10). Nothing published was found to check these against. They rest on this site's own search, which is checked against a brute-force solver on small positions in `tests/ai.test.mjs`.
- The Computers tab shows this table from `js/solved-data.mjs`.

Only cited, not reproduced:
- **6 pits with 4 stones (the default game): win by 10 with the empty capture (Irving), win by 8 without (Rawlings, second hand).** The search here did not finish it in 30 seconds either way (it reached depth 22 to 25; the estimate at that depth was +8 or +9, which is not a proof).
- 6 pits with 5 and with 6 stones, 4 pits with 5 and 6 stones, 5 pits with 4, 5 and 6 stones.

## How the computers work

All four use the same search (`js/ai.mjs`): look ahead move by move, assume both sides play their best, cut off lines that cannot change the answer, remember positions already seen, and try the likely best moves first (the remembered best move, then moves that give another turn). A move that earns another turn keeps the same side to move. When the search stops before the end of the game it scores the position by the lead in the stores.

| Level | What it does |
|---|---|
| Easy | A random move half the time, otherwise the best after looking 1 move ahead |
| Medium | Looks 3 moves ahead |
| Hard | Looks 7 moves ahead |
| Expert | Deepens the search for 1 second a move (in a background worker, so the page stays responsive) and reports whether it reached the end |

The live numbers on the board are the same search run for up to 2.5 seconds on each of your moves. A number is marked exact only when every line under that move reached the end of the game.

Checks on the search itself (`tests/ai.test.mjs`, 8 tests): its values against a plain full search with no shortcuts on small boards under every rule option, every move's value on positions from random games, the published table, and that a cut-short search never calls an estimate exact. `node tools/mutation-check.mjs ai` breaks the search in 7 ways one at a time and expects a test to fail: 2026-12-15, 7 of 7 caught. (The first run caught 6: "a remembered estimate passed off as exact" slipped through until a test for it was added.)

## Results

Measured with `node tests/arena.mjs 50 50000 4`: 4 stones a pit, default rules, 50 openings (2 random moves each) played from both seats, so **100 games per pairing**. Expert was given a fixed 50,000 positions a move so the result does not depend on how busy the machine is. That is well under what it gets on the site (about 1.2 to 1.8 million in a second on the laptop), so Expert's lines below are a floor.

| Pairing | Won | Tied | Lost | Score | Average margin |
|---|---|---|---|---|---|
| Medium against Easy | 100 | 0 | 0 | 100% | +20.8 |
| Hard against Easy | 99 | 1 | 0 | 99.5% | +23.0 |
| Hard against Medium | 77 | 3 | 20 | 78.5% | +10.2 |
| Expert against Easy | 99 | 0 | 1 | 99% | +24.8 |
| Expert against Medium | 87 | 2 | 11 | 88% | +13.5 |
| Expert against Hard | 76 | 5 | 19 | 78.5% | +10.0 |

With 100 games a score near 78% is good to about plus or minus 8 points. The order of the levels is clear; the exact gaps are not. The ratings on the site (Easy 1000, Medium 1604, Hard 1829, Expert 2054) are fitted to these six results with Easy pinned at 1000; the gap from Easy is soft because Easy almost never won.

Search depth in 1 second from the first move (laptop, node): **18 to 19 moves ahead** with 4 stones a pit, about 14 with 6 stones.

How early Expert is exact: 6 positions were sampled at each count of stones still in the pits and searched for 1 second each. All 6 were solved to the end at every count from 6 to 22. At 24 it was 4 of 6, at 26 5 of 6, at 28 4 of 6, and at 30 or more it was rare (0 to 2 of 6). So **Expert plays exactly from about 22 stones left in the pits**, and often a little earlier. A game starts with 48.

## Not measured

- **Phone speed.** Every number above is from a laptop. A phone will search fewer positions in its second, so expect a move or two less depth and a slightly later exact point. Not measured on any phone.
- The levels against people.
- The default game's true result (win by 8) was not proved here.
- Only 6 positions per stone count went into the "exact from" figure.

## Next step

Make Expert exact from the first move of the default game. Two ways, both free:
1. Run the solver for longer on the laptop, once, with an endgame table (the paper needed 35 seconds on year-2000 hardware with one), and ship the result as an opening book: the best move for every position reachable in the first several moves. From where the book ends, the 1-second search already reaches the end.
2. Before that, simply give `tools/solve.mjs` several minutes on the 6-pit, 4-stone board to see whether it proves "win by 8" without a table. That would turn the one cited result that matters most into a reproduced one.
