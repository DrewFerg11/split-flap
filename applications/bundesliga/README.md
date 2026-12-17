# Bundesliga

**Status: future.** A flap plan and a [browser demo](https://drewferg11.github.io/split-flap/demo/bundesliga/);
no flaps printed and no firmware yet. Vote for it on the demo page to move it up the queue.

## What it shows

Germany's top flight on the same board as the Premier League display: a header row plus 18 club
rows, each a 200 mm name module and two 33 mm digit modules. Only the flaps differ.

| Mode | Layout |
|---|---|
| Standings | One club per row with points, goal difference, goals for or against, or movement; the header names the stat, or shows the matchday on the points and movement pages. Zone colours: 1–4 blue, 5 orange, 6 green, 16 white, 17–18 red. |
| Matchday | 3 rows per game (status and minute, home, away) for 6 games, 4 rows with dividers, or all 9 games at 2 rows; results; fixtures with local kick-off times or 12-hour US Eastern. |
| Cups, Europe | The DFB-Pokal live and its final; the Champions League league phase and knockout ties with aggregates. |
| Other | International break and off-season countdown; colour patterns (zone flash, champions, goal wave, rainbow, checker, the German flag). |

The single-game boards (2 or 3 rows on the main drums) are tabs on the demo, as for the Premier League.

## Flap sets

[`flap-sets/flap-sets.md`](flap-sets/flap-sets.md) is the plan, flap by flap;
[`flap-sets/flap-sets.json`](flap-sets/flap-sets.json) is generated from it by
[`tools/flap-sets/build_json.py`](../../tools/flap-sets/build_json.py). The layout follows the Premier
League sets so the firmware, patterns and demo code are shared; the clubs, header words and zones are
Bundesliga's. Club names are the 2025–26 season's; check them before printing.

## Data

Not chosen. The Premier League app's [data sources](../premier-league/data-sources.md) cover the same
providers, most of which include Bundesliga.
