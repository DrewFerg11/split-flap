import { rowsLayout } from "./board.js";
import { BLANK, fill, team } from "./views.js";
// Single-game boards: home and away rows, optionally under a status row (the full board's 3-rows-per-game
// block), on the full board's main name and digit drums. A league supplies its own match views.

export function createMatchApp({ full, statusRow, id, describe, createViews, defaults, groups, notes }) {
  const rowCount = statusRow ? 3 : 2;
  const { colours, icons, typography, stepMs } = full;
  const drums = { name: full.drums.name, digit: full.drums.digit };
  // Pick the 2-row or 3-row version of frames or captions.
  const by = (two, three) => statusRow ? three : two;
  const kit = {
    rowCount, statusRow, by, BLANK, fill, team,
    // Home and away with their scores.
    sc: (home, hs, away, as) => [[home, "", String(hs)], [away, "", String(as)]],
    // A state with its score: on 3 rows the status row and score show together;
    // on 2 rows the score alternates with the status on the home row.
    live: (status, digits, body) => by([body, [[status, ...digits], BLANK]], [[[status, ...digits], ...body]]),
  };
  return {
    id: id + "-match-" + rowCount,
    description: (statusRow ? "A status row plus home and away rows" : "Home and away rows only") + ": " + describe,
    drums, layout: rowsLayout(rowCount), colours, icons, stepMs, typography,
    defaults, groups, options: full.options,
    createViews: state => createViews(state, kit),
    notes: notes(kit),
  };
}
