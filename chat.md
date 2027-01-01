# Mancala: chat log (one entry per session)

## 2026-12-15, builder in the new-games wave (about 1 hour)
- Tim's ask, through the manager: "expanding our game catelog"; every catalog game has computers whose strength is measured and shows the real numbers while playing.
- Built from nothing and shipped: repo, Pages, the rules (`js/rules.mjs`), the search and four levels (`js/ai.mjs`, `js/worker.mjs`), the page (`js/app.mjs`), live numbers per pit, the after-game review, game log and challenge games through the profile kit, the arena, the small-board solver, the mutation check, `docs/rules-check.md`, `docs/ai-strength.md`.
- First version live at 20:33 (build 1), second at the end of the session (build 2: removed a dead stylesheet link that gave a 404, bigger board on the laptop, measured numbers refreshed).
- Found on the way: negating a zero score gave "-0", which made three search tests fail; the search now subtracts from 0 instead. The arena and solver stamped a UTC date (a day ahead in the evening); both use the local date now.
- Research (a helper agent opened the sources): the 2000 paper's rules capture even when the pit opposite is empty, the opposite of the usual written rule; the "win by 8" figure for the default game is only recorded second hand. Details in `docs/ai-strength.md`.
- Cut for time: online friend rooms, undo, name entry for two players, a longer solver run to prove the default game's result.
- Decisions left for Tim are listed in `progress.md`.

## 2027-01-01, kit rollout, build 8 (builder): profile 2.5.2 and fx 1.0.4 swapped in; 22 unit tests pass, page and My stats open without errors at 393 and 1440 (headless).
