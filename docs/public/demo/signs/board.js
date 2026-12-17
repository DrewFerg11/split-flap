import { TYPES } from '../league/board.js';
export { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS } from '../league/board.js';
export { loadDrums } from '../league/flaps.js';
// Sign boards: rows of a 33 mm icon module, a 200 mm phrase module and two 33 mm digit modules (a number
// or a time). The home, sky and maker demos share this row; each app names its own drums.

/** One sign row: the icon drum, the phrase drum, and the digit drum on both digit modules. */
export const signRow = (label, { icon = 'icon', phrase = 'phrase', digit = 'digit' } = {}) => ({
  label, modules: [{ type: 'digit', drum: icon }, { type: 'name', drum: phrase }, { type: 'digit', drum: digit }, { type: 'digit', drum: digit }],
});

// Module types by face width: the built 33 mm (digit) and 200 mm (name), and the proposed 66 mm and 132 mm
// (not yet built; same flap height, the face scaled from the 200 mm module's proportions).
export const MODULE_TYPES = {
  ...TYPES,
  w66: { width: 74, flapWidth: 66, flapHeight: 42, faceWidth: 61.9, showSqueeze: true },
  w132: { width: 140, flapWidth: 132, flapHeight: 42, faceWidth: 123.9, showSqueeze: true },
};

export const signLayout = rows => ({ rowHeight: 74, padding: 12, types: MODULE_TYPES, rows });

/** A row's four flaps: icon, phrase, and the two digits (blank when omitted). */
export const sign = (icon, phrase, digits = ['', '']) => [icon ? '#' + icon : '', phrase, ...digits];

/** A row in one colour; `digits: false` leaves the digit modules blank when their drum has no colours. */
export const colourRow = (c, { digits = true } = {}) => ['c:' + c, 'c:' + c, ...(digits ? ['c:' + c, 'c:' + c] : ['', ''])];

/**
 * Flaps each module turns, frame by frame, starting from home: forward to the nearest copy of its target, the
 * way the firmware moves. Returns one array per frame with a count per module, in layout order. Captions that
 * quote travel compute it here; the tests check it against an independent walk.
 */
export function travel(layout, drums, frames) {
  const modules = layout.rows.flatMap((row) => row.modules);
  const position = modules.map(() => 0);
  return frames.map((frame) => frame.flat().map((target, i) => {
    const flaps = drums[modules[i].drum].flaps;
    for (let turn = 0; turn < flaps.length; turn++) {
      const at = (position[i] + turn) % flaps.length;
      if (flaps[at] === target) { position[i] = at; return turn; }
    }
    throw new Error('Not on the drum: ' + target);
  }));
}
export const sum = (values) => values.reduce((a, b) => a + b, 0);

/** A view: one frame holds still, several cycle (`model` sets still, ms). `frames` may be a function. */
export const view = (g, label, title, frames, caption, model = {}) => ({ g, label, title,
  build: () => ({ frames: typeof frames === 'function' ? frames() : frames, caption, ...model }) });
