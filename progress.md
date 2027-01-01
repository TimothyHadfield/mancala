# Mancala: progress

## START HERE
Kalah (6 pits a side) against four measured computers, with every pit's value shown while you play. Built in one session on 2026-12-15 by one builder in the new-games wave.

- **Live:** https://timothyhadfield.github.io/mancala/ (repo TimothyHadfield/mancala, Pages from main / root)
- **2027-01-01, build 8:** kits only, files swapped: profile 2.5.2, fx 1.0.4. Nothing in the game changed.
- **First live code commit:** 51904b9, build 2 (`data-version="2"` in index.html). A handoff-files commit follows it.
- Tim's intent: `direction.md`. Rules and sources: `docs/rules-check.md`. Computer strength and sources: `docs/ai-strength.md`.
- Not on the Hub yet: the manager adds the card.

## What is built
- **Rules** (`js/rules.mjs`): sowing, skipping the other store, another turn, capture, the end sweep. Options: 3, 4, 5 or 6 stones a pit (default 4); capture needs stones opposite (default) or not; leftovers go to the side they are on (default) or to who ran out.
- **Play** (`js/app.mjs`): against a computer or two players on one screen; sowing shown stone by stone, tap to skip; a count on every pit; keys 1 to 6 on a laptop; a game in progress is saved and resumed.
- **Computers** (`js/ai.mjs`, `js/worker.mjs`): Easy, Medium (3 moves ahead), Hard (7), Expert (1 second a move, in a background worker). Computers tab shows the measured table, ratings and the solved small boards.
- **Live numbers** (Settings switch, on by default, off in challenge games): each pit's value from a 2.5 second search, coloured win / draw / lose when exact and marked as an estimate when not; tags for "again" and "take N".
- **After a game**: the moves that cost the most stones, with what the best move was.
- **Game log and challenge games** through the profile kit (`js/profile.js`), with 6 achievements.
- Installable (manifest, icons, service worker from the kit).

## Measured numbers (2026-12-15, laptop, node)
- Arena, `node tests/arena.mjs 50 50000 4`, 100 games a pairing (50 openings, both seats), Expert at 50,000 positions a move: Medium beat Easy 100 of 100; Hard beat Easy 99 with 1 tie; Hard against Medium 77 won, 3 tied, 20 lost; Expert against Easy 99 won, 1 lost; Expert against Medium 87, 2, 11; Expert against Hard 76, 5, 19. Ratings: 1000, 1604, 1829, 2054.
- Expert sees 18 to 19 moves ahead in 1 second from the first move and is exact from about 22 stones left in the pits (6 of 6 sampled positions at every count up to 22).
- `node tools/solve.mjs 30`: 28 small boards finished under the 2000 paper's rules and all 28 match its table. The default game (6 pits, 4 stones) did not finish: its result is cited, not reproduced.

## Checks run
- `npm test` (same as `node --test tests/rules.test.mjs tests/ai.test.mjs`): 22 of 22 pass (14 rules, 8 search), about 26 seconds.
- `node tools/mutation-check.mjs all`: 15 of 15 rule breaks and 7 of 7 search breaks caught.
- `node tests/challenge-ui.mjs` against a local server: phone-size WebKit and 1280 Chromium, all ok (build 1 code plus the laptop layout change).
- Screenshots looked at, phone 393 wide and laptop 1440 wide: setup, game with numbers, two-player game, Computers tab, Settings (phone), results sheet. No sideways scroll, no page scroll on the game screen.

## NOT verified
- A real iPhone. Only the headless phone-size browser.
- Search speed on a phone: depth and the "exact from 22 stones" figure are laptop numbers.
- **2026-12-30: profile kit 2.4.2** (build 5): the phone's Back closes My stats and Rules instead of leaving the site (`Profile.backStep` in `openSheet`/`closeSheet`). Games between friends aren't wired here, so that part of the kit stays off.
- **2026-12-30: game-pwa kit 1.5.0** (build 3): the "New version" check no longer fires on a deploy that didn't happen. A newer server date is only a hint now; the live files must really differ (`js/pwa.js`, `sw.js`, `tools/pwa-check.mjs` copied unchanged).
- `tools/pwa-check.mjs` was not run: offline use and the update prompt are untested.
- Sound and haptics.
- The levels against people.
- The default game's true result (win by 8 with the default rule) is cited second hand, not proved here.
- The "exact from" figure rests on 6 positions per stone count.

## Decisions waiting for Tim (default built first)
1. Name: "Mancala" (the game played is Kalah). Keep, or call it Kalah?
2. Top level is called "Expert", not "Perfect", because it is exact only from about 22 stones left. Keep until an opening book makes it exact from move 1?
3. Default rules: 4 stones, capture needs stones opposite, leftovers to the side they are on. OK?
4. Numbers are on by default and off in challenge games. OK?
5. Phone layout: stores are bars above and below the two rows of pits (the laptop has them at the ends). OK?
6. Tab names: Play, Computers, Settings. OK?
7. Icon and board colours (dark wood, the house orange). OK?

## Cut, in the order to add
1. Opening book or endgame table so Expert is exact from the first move (plan in `docs/ai-strength.md`, Next step).
2. Online friend rooms through the `_online` kit.
3. Undo against the computer; names for two players.
4. Run `tools/pwa-check.mjs` and fix what it finds.

## Standing instructions
- Traditional public-domain game only. No commercial product's name, board art, wording or look.
- Shared kit files are unchanged copies (list in `CLAUDE.md`).
- Rules change only with a source in `docs/rules-check.md` and a test seen failing first. After a search change, re-run the arena and the mutation check.
- `js/strength-data.mjs` and `js/solved-data.mjs` are written by the tools only.

## Traps
- The parent folder is not a repo: run git only inside `Mancala` (or its worktree).
- "Standard rules" means opposite things in the 2000 paper (capture even opposite an empty pit) and in the usual written rules (capture needs stones). The site's default is the second; the paper's table can only be compared with the first.
- In the search, negate with `0 - x`, never `-x`: a "-0" breaks exact comparisons in the tests.
- A new search test must cover reused memory: the one break the tests first missed was a remembered estimate passed off as exact, which only shows when the same searcher is used twice.
- `node --test tests/` fails (the folder also holds the arena and the browser check). Use `npm test`.
- The arena and solver are heavy: one at a time, check free memory first.

## Rejected
- (none yet)
