# Golf

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/golf/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

A tournament leaderboard: a header row plus 10 rows of sixteen 33 mm modules (176 in all). Each row is
the position (two modules, `T` for tied), the surname spelled on ten character modules, the score to par
(two) and the holes played or `F` for finished (two). The four groups sit 12 mm apart on the frame so they
read separately.

| Mode | Layout |
|---|---|
| Leaderboard | Round 3 in progress: positions with ties, scores to par, holes played. |
| Moving day | Three holes of changing scores and places, with the flaps each step turns. |
| Final round | Everyone finished, two players tied for the lead. |
| Birdie | A row flashes red, then shows the new score and climbs. |
| Playoff | The board clears to the two tied players and the playoff hole, then the champion with the trophy. |

**Why spell the names.** A 200 mm name module holds 44 names, and a tournament field is about 150
players, different every week. Ten character modules spell anyone, for 16 modules a row instead of 3.
The cost is motion: a new name changes most of its ten characters, so a reshuffle turns far more flaps
than on a name drum. Surnames longer than ten characters are cut; the controller would abbreviate them.

**Scores to par** run from −39 to +19 on two modules (squeezed `−1` `−2` `−3` and `+1` on the left), and
positions to T19. Under-par scores are often shown in red; these flaps print one colour.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). Two drums: characters and digits.
The players and scores in the demo are invented samples.
