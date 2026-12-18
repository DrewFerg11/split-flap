import { rowsLayout } from "./board.js";
import { BLANK, fill, team } from "./views.js";
import { score } from "./numbers.js";
// Single-game boards: two team rows, optionally under a status row (the full board's 3-rows-per-game
// block), on the full board's main name and digit drums. A league supplies its own game views.
// `id` is the app id without the row count; `teams` names the two rows ("home and away", "away and home");
// `fmt` places a score on the digit modules (`score`, right module only, or `bigScore`).

export function createMatchApp({ full, statusRow, id, describe, createViews, defaults, groups, notes,
  teams = "home and away", fmt = score }) {
  const rowCount = statusRow ? 3 : 2;
  const { colours, icons, typography, stepMs } = full;
  const drums = { name: full.drums.name, digit: full.drums.digit };
  // Pick the 2-row or 3-row version of frames or captions.
  const by = (two, three) => statusRow ? three : two;
  const kit = {
    rowCount, statusRow, by, BLANK, fill, team,
    // The two teams with their scores, in row order.
    sc: (first, fs, second, ss) => [[first, ...fmt(fs)], [second, ...fmt(ss)]],
    // A state with its score: on 3 rows the status row and score show together;
    // on 2 rows the score alternates with the status on the first team's row.
    live: (status, digits, body) => by([body, [[status, ...digits], BLANK]], [[[status, ...digits], ...body]]),
  };
  const rowsText = teams.charAt(0).toUpperCase() + teams.slice(1);
  return {
    id: id + "-" + rowCount,
    description: (statusRow ? "A status row plus " + teams + " rows" : rowsText + " rows only") + ": " + describe,
    drums, layout: rowsLayout(rowCount), colours, icons, stepMs, typography,
    defaults, groups, options: full.options,
    createViews: state => createViews(state, kit),
    notes: notes(kit),
  };
}
