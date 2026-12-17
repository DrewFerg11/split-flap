// The league board: a header row plus one row per team, each a 200 mm name module and two 33 mm digit
// modules, at the real modules' proportions. Every league demo on this board shares it.
export const COLOURS = { yellow: '#f2c230', blue: '#1f5fbf', orange: '#ee7a1f', green: '#23a05a', red: '#c8231f', white: '#eeeeea' };

export const TYPES = {
  name: { width: 211, flapWidth: 200, flapHeight: 42, faceWidth: 187.7, showSqueeze: true },
  digit: { width: 43, flapWidth: 33, flapHeight: 42, faceWidth: 30, multiFaceWidth: 26.6 },
};

export const TYPOGRAPHY = {
  family: 'League Gothic',
  reference: { text: 'CRYSTAL PALACE', width: 187.7, squeeze: 0.93 },
  description: 'League Gothic measured at the real flap height, squeezed sideways to fit the face. CRYSTAL PALACE is calibrated to 93% on the 187.7 mm name face.',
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
