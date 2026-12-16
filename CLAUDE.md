# Mancala (Kalah, 6 pits a side, with a measured computer)

Live: https://timothyhadfield.github.io/mancala/ (repo TimothyHadfield/mancala, Pages from main / root).
Read progress.md first. Tim's global rules and Code Projects/CLAUDE.md apply.

- Plain static site, no build step. `npm test` runs the rules and search tests (node --test). `node tests/arena.mjs` measures the computer levels and writes `js/strength-data.mjs`. `node tools/solve.mjs` solves the small board sizes and compares them with the published table.
- `js/rules.mjs` the rules (pure, shared by node and the page). `js/ai.mjs` the search and the levels. `js/worker.mjs` runs the search off the main thread. `js/app.mjs` the page.
- `js/strength-data.mjs` and `js/solved-data.mjs` are written only by the tools above. Never edit by hand.
- Shared kit copies are UNCHANGED copies: js/fx.js, js/profile.js, js/pwa.js, sw.js, css/profile.css, tools/make-icons.mjs, tools/pwa-check.mjs, tools/challenge-check.mjs. Don't edit them here; update from the kit. (The table kit is not used: no js/table.js or css/table.css.)
- Rules accuracy first: change a rule only with a source in `docs/rules-check.md` and a test seen failing first. A change to the search means re-running the arena. `docs/ai-strength.md` says what the computers can and cannot do.
- `node tools/mutation-check.mjs [rules|ai|all]` breaks the rules and the search on purpose in a scratch copy and checks that the tests notice. Run it after adding tests.
- `node tests/challenge-ui.mjs <url> <shots folder>` is the headless check of challenge games and the game log (needs a local server and a browser slot).
- Traditional public-domain game only. No commercial product's name, board art, wording or look, anywhere.
- Bump `data-version` on the pwa.js script tag in index.html (and the ?v= on css/js) on every deploy that changes files.
