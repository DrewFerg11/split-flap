// The league board: a header row plus one row per team, each a 5U name module and two 1U digit
// modules, at the real modules' proportions. Every league demo on this board shares it.
export const COLOURS = { yellow: '#f2c230', blue: '#1f5fbf', orange: '#ee7a1f', green: '#23a05a', red: '#c8231f', white: '#eeeeea' };

// Sizes in mm. A module takes 41 mm of the row per unit (1U, 5U) and its flap is 8 mm narrower;
// `faceWidth` is the widest the lettering gets. See hardware/module-versions.md.
export const TYPES = {
  name: { width: 205, flapWidth: 197, flapHeight: 42, faceWidth: 184.7, showSqueeze: true },
  digit: { width: 41, flapWidth: 33, flapHeight: 42, faceWidth: 30, multiFaceWidth: 26.6 },
};

// Sets the letter size: the printed flaps have 38 mm letters, which squeezes CRYSTAL PALACE to 79% on a 5U.
export const TYPOGRAPHY = {
  family: 'League Gothic',
  reference: { text: 'CRYSTAL PALACE', width: 184.7, squeeze: 0.791 },
  description: 'League Gothic with 38 mm letters, as on the printed flaps, squeezed sideways where a word is too long. Lettering is up to 184.7 mm wide on a 5U flap.',
};

export const rowModules = (header = false) => [
  { type: 'name', drum: header ? 'hname' : 'name' },
  { type: 'digit', drum: header ? 'hdigit' : 'digit' },
  { type: 'digit', drum: header ? 'hdigit' : 'digit' },
];

/** The full board: header row 'H', then bodyRows numbered rows. */
export function boardLayout(bodyRows) {
  return {
    rowHeight: 74, padding: 12, types: TYPES,
    rows: [{ label: 'H', header: true, modules: rowModules(true) },
      ...Array.from({ length: bodyRows }, (_, index) => ({ label: String(index + 1), modules: rowModules() }))],
  };
}

// Options every league demo offers after its own (samples, clock).
export const DISPLAY_OPTIONS = [
  { id: 'zoom', label: 'Board size', values: [['fit', 'Fit board'], ['large', 'Large']] },
  { id: 'anim', label: 'Motion', values: [['on', 'Animate'], ['off', 'Still']] },
  { id: 'marks', label: 'Validation', values: [['on', 'Show flap checks'], ['off', 'Hide checks']] },
];

// How many games a page holds at 2, 3 or 4 rows per game.
export const liveLayoutsNote = (bodyRows, status = 'Status, home, away') => ({
  title: 'Live layouts compared',
  text: 'A status row separates games and carries the match minute. More rows per game mean fewer games fit on one page.',
  table: {
    columns: ['Rows/game', 'Games/page', 'Trade-off'],
    rows: [[2, Math.floor(bodyRows / 2), 'No individual status or minute'],
      [3, Math.floor(bodyRows / 3), status],
      [4, Math.floor((bodyRows + 1) / 4), 'A divider between games']],
  },
});

/** A small board of body rows only, on the main drums (single-game boards). */
export function rowsLayout(rowCount) {
  return { rowHeight: 74, padding: 12, types: TYPES,
    rows: Array.from({ length: rowCount }, (_, i) => ({ label: String(i + 1), modules: rowModules() })) };
}
