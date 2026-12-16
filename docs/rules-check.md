# Rules check

The game is Kalah, the traditional sowing game most people in the US call Mancala. Public domain. Board: 6 pits a side, one store each.

## Sources (opened 2026-12-15)
- Wikipedia, "Kalah": https://en.wikipedia.org/wiki/Kalah (the standard rules list).
- Irving, Donkers and Uiterwijk, "Solving Kalah", ICGA Journal 23(3), 2000, pp. 139-147: https://naml.us/paper/irving2000_kalah.pdf (rules section, read in full).

## Each rule, where it comes from, and the test that pins it
All tests are in `tests/rules.test.mjs`. Every position in them was worked out by hand from the rule beside it.

| Rule as built | Source | Test |
|---|---|---|
| 4 stones in each of the 12 pits at the start (3, 5, 6 as options); South moves first unless set otherwise | Wikipedia's rules list (4 is the usual count); Irving: South starts | "the start" |
| Sow one stone per hole going round to the right (counter-clockwise), into your own store, skipping the other player's store | Wikipedia's rules list (not quoted here: the exact wording was not copied down) | "a long sowing skips the other player's store" |
| The pit you lifted is not skipped on a long sowing | Irving: the origin hole is not skipped | "13 stones go all the way round" |
| Last stone in your own store: move again | Wikipedia's rules list; Irving | "opening with the third pit" |
| Last stone in an empty pit on your own side, with stones opposite: that stone and the opposite stones go to your store | Wikipedia rule 4 ("If the last sown seed lands in an empty house owned by the player", and the opposite house contains seeds) | "capture" and "no capture when…" |
| Opposite pit empty: no capture (default). Option: the single stone is captured anyway | Default = Wikipedia. Option = the rule in Irving's paper, which Wikipedia calls the "empty capture" variant | "opposite pit empty" |
| The game ends as soon as either side has no stones | Wikipedia rule 6 ("When one player no longer has any seeds in any of their houses, the game ends"); Irving ("The game ends whenever a move leaves no counters on one player's side") | "the game ends when a side is empty", "the game also ends when the mover empties the other side" |
| Stones left go to the player whose side they are on (default). Option: they go to the player whose side ran out | Default = Wikipedia rule 6 and Irving. The option is a common house rule; Carstensen's (6,6) page lists it as "variation 1" (http://kalaha.krus.dk/) | same test, second half |
| Most stones wins; equal is a tie | Wikipedia's rules list | "a tie is a tie" |

## Things two sources say differently
- "Standard" capture rule: Wikipedia's standard needs stones opposite; Irving's paper captures even opposite an empty pit. The site's default follows Wikipedia (and the usual printed rules in the US). The paper's rule is the switch in Settings.

## Checks that the tests can fail
`node tools/mutation-check.mjs rules` breaks each rule one at a time in a scratch copy and expects a test to fail. 2026-12-15: 15 breaks, 15 caught.
