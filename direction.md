# Direction (Tim's words rule over everything else here)

## Tim's words (verbatim, 2026-12-15)
- "I have a huge amount of usage left and only 3 hours to use it. What Ideas do you think we should do with it on either existing projects or new ones. quickly."
- "I already have another agent working on the Board and card games AI right now so I don't want to do anything related to that right now."
- "I think expanding our work on board and card games (just nothing with catan, ticket to ride, or skull king) would be cool. Things like expanding our game catelog and also having like score calculators for in-person games of various sorts that just help and aren't used as the game themselves might be good."
- About his game computers, earlier: "I eventually want to make them all basically perfect".

Tim did not pick this game. The manager picked it (2026-12-15) because it is a small game where a very strong or exact computer is realistic.

## What this site is
Mancala (the Kalah rule set, 6 pits a side): play a friend on one screen or a computer whose strength is measured, and see the top computer's numbers for each of your six pits while you play. When the search reaches the end of the game, the number is the exact final margin.

## Prior art (5 lines)
- Kalah is a solved game for many sizes: Irving, Donkers and Uiterwijk, "Solving Kalah" (ICGA Journal, 2000) solved every size up to 6 pits and 5 stones; later work covers 6 pits and 6 stones.
- Borrowed as ideas only: alpha-beta search with a transposition table and iterative deepening, searching to the end of the game when few stones are left.
- Most Mancala apps give a computer with a name like "Hard" and no numbers. This one measures its levels against each other and shows the numbers.
- Most do not show what each pit is worth. This one shows the value of every pit, and says when that value is exact.
- Not copied: any commercial product's name, board art, wording or look. The board is drawn here in the house style.

## Scope decisions made without Tim (flagged in progress.md)
- Default rules: 4 stones a pit, a capture needs stones in the opposite pit, each player keeps the stones left on their own side.
