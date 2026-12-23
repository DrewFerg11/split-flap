import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, view } from '../signs/board.js';

// Three rows of fifteen 33 mm modules, one character each, all on the same drum.
export const ROWS = 3, COLS = 15;
export const drums = loadDrums(flapSets, { colours: COLOURS, icons: {}, drums: [['character', 'char', 'Character']] });
export const layout = signLayout(Array.from({ length: ROWS }, (_, r) => ({
  label: String(r + 1), modules: Array.from({ length: COLS }, () => ({ type: 'digit', drum: 'char' })),
})));
const FLAPS = drums.char.flaps;

/** Word-wrap text onto the board: capitals, words kept whole where they fit, each line centred. */
export function wrap(text, rows = ROWS, cols = COLS) {
  const lines = [];
  for (const paragraph of String(text).toUpperCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      while (word.length > cols) {
        if (line) { lines.push(line); line = ''; }
        lines.push(word.slice(0, cols));
        word = word.slice(cols);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= cols) line += ' ' + word;
      else { lines.push(line); line = word; }
    }
    lines.push(line);
  }
  while (lines.length && !lines.at(-1)) lines.pop();
  const shown = lines.slice(0, rows);
  const top = Math.floor((rows - shown.length) / 2);
  const grid = Array.from({ length: rows }, () => Array(cols).fill(''));
  shown.forEach((line, i) => {
    const left = Math.floor((cols - line.length) / 2);
    [...line].forEach((ch, j) => { grid[top + i][left + j] = ch === ' ' ? '' : ch; });
  });
  return { grid, overflow: lines.length > rows };
}

// Flaps each module turns, going forward from one grid to the next on a drum.
const forward = (flaps, from, to) => {
  const a = flaps.indexOf(from), b = flaps.indexOf(to);
  return a < 0 || b < 0 ? 0 : (b - a + flaps.length) % flaps.length;
};
const turns = (flaps, from, to) => to.flatMap((row, r) => row.map((cell, c) => forward(flaps, from[r][c], cell)));
const BLANK = Array.from({ length: ROWS }, () => Array(COLS).fill(''));

// A module's colour by how far it turns from home: green short, yellow, orange, red long.
const heat = (grid) => grid.map((row) => row.map((cell) => {
  const d = forward(FLAPS, '', cell);
  return d === 0 ? '' : d <= 13 ? 'c:green' : d <= 26 ? 'c:yellow' : d <= 39 ? 'c:orange' : 'c:red';
}));

// Reveal orders: the same message turned to column by column, from the centre out, or scattered.
const reveal = (grid, rank, steps) => Array.from({ length: steps }, (_, s) =>
  grid.map((row, r) => row.map((cell, c) => (rank(r, c) <= (s + 1) / steps ? cell : ''))));
const scatter = (r, c) => ((r * 7 + c * 11) % 17) / 16;

export const SAMPLES = {
  welcome: ['Welcome home', 'WELCOME HOME!'],
  note: ['Fridge note', 'BACK AT 6\nPIZZA IN FRIDGE'],
  countdown: ['Countdown', 'DAYS TO GO: 12\nSUMMER TRIP'],
  meeting: ['Meeting', 'STANDUP 9:30\nROOM 4 / ALL'],
  quote: ['Quote', 'MAKE SOMETHING\nEVERY DAY'],
  weather: ['Weather', 'TODAY: SUNNY 72\nRAIN AFTER 5'],
};

// Drum order: the same samples, one after another, on this alphabetical drum and on one ordered by how
// often letters appear in English.
const byFrequency = ['', ...'ETAOINSHRDLCUMWFGYPBVKJXQZ', ...'0123456789', ...".,!?'-:/&", ...FLAPS.slice(46)];
// [flaps turned going from each sample to the next, flaps turned showing each sample straight from home].
function orderCost(flaps) {
  const sum = (t) => t.reduce((a, b) => a + b, 0);
  let from = BLANK, between = 0, fromHome = 0;
  for (const [, text] of Object.values(SAMPLES)) {
    const to = wrap(text).grid;
    between += sum(turns(flaps, from, to));
    fromHome += sum(turns(flaps, BLANK, to));
    from = to;
  }
  return [between, fromHome];
}
export const ORDERS = [['Alphabetical (this plan)', ...orderCost(FLAPS)], ['By letter frequency', ...orderCost(byFrequency)]];

function createViews(state) {
  const message = () => wrap(state.message ?? '');
  const sampleView = ([label, text]) => view('samples', label, label, () => [wrap(text).grid],
    'A sample message, word-wrapped and centred on the three rows.');
  return {
    type: { g: 'type', label: 'Your message', title: 'Your message',
      build() {
        const { grid, overflow } = message();
        const cells = grid.flat().filter(Boolean);
        const missing = [...new Set(cells.filter((cell) => !FLAPS.includes(cell)))];
        const t = turns(FLAPS, BLANK, grid);
        return { frames: [grid], caption: (cells.length ? cells.length + ' characters. ' : 'Type a message in the box above. ') +
          (overflow ? 'Only the first three rows fit. ' : '') +
          (missing.length ? 'Not on the drum: ' + missing.join(' ') + '; those modules stay on their last flap (listed under Flaps this view needs). ' : '') +
          (cells.length ? 'From home, the longest module turns ' + Math.max(...t) + ' flaps and the board ' + t.reduce((a, b) => a + b, 0) + ' in all.' : '') };
      } },
    heat: { g: 'type', label: 'Travel heat map', title: 'Your message: how far each module turns',
      build() {
        const { grid } = message();
        return { frames: [grid, heat(grid)], ms: 2600,
          caption: 'The message, then each module turns to a colour for how far it travelled from home: green up to 13 flaps, yellow to 26, orange to 39, red beyond. The red ones set how long the board takes to settle.' };
      } },

    ltr: { g: 'reveal', label: 'Left to right', title: 'Reveal: left to right',
      build() { const { grid } = message(); return { frames: reveal(grid, (r, c) => (c + 1) / COLS, 5), ms: 500,
        caption: 'Modules start one column after another, so the message reads in as it settles. The firmware chooses when each module starts.' }; } },
    centre: { g: 'reveal', label: 'From the centre', title: 'Reveal: from the centre',
      build() { const { grid } = message(); return { frames: reveal(grid, (r, c) => (Math.abs(c - 7) + 1) / 8, 4), ms: 500,
        caption: 'A ripple outwards from the middle column.' }; } },
    scatter: { g: 'reveal', label: 'Scattered', title: 'Reveal: scattered',
      build() { const { grid } = message(); return { frames: reveal(grid, scatter, 4), ms: 500,
        caption: 'Modules start in a fixed scattered order, so letters appear all over the board.' }; } },

    ...Object.fromEntries(Object.entries(SAMPLES).map(([id, sample]) => [id, sampleView(sample)])),

    wave: view('pat', 'Colour wave', 'Pattern: colour wave', () => {
      const P = FLAPS.filter((flap) => flap.startsWith('c:')); // drum order, so each step is one flap
      return P.map((_, f) => BLANK.map((row) => row.map((_, c) => P[(c + f) % P.length])));
    }, 'Every module turns to a colour, shifted one step per column, and the band moves across the board. The colours run in drum order, so each step is a single flap (and one full turn back to the start).', { ms: 900 }),
    sunrise: view('pat', 'Sunrise', 'Pattern: sunrise', () => [
      BLANK,
      [Array(COLS).fill(''), Array(COLS).fill(''), Array(COLS).fill('c:red')],
      [Array(COLS).fill(''), Array(COLS).fill('c:orange'), Array(COLS).fill('c:orange')],
      [Array(COLS).fill('c:blue'), Array(COLS).fill('c:yellow'), Array(COLS).fill('c:green')],
      wrap('GOOD MORNING').grid,
    ], 'Rows fill from the bottom like a sunrise, then turn to a greeting.', { ms: 1400 }),
    heart: view('pat', 'Heart', 'Pattern: a heart', () => {
      const art = ['  RR RR  ', ' RRRRRRR ', '   RRR   '];
      const pic = art.map((line) => { const row = Array(COLS).fill(''); [...line].forEach((ch, i) => { if (ch === 'R') row[3 + i] = 'c:red'; }); return row; });
      return [pic, wrap('LOVE YOU').grid];
    }, 'A fifteen-by-three picture in colour flaps, then the words. Pictures are coarse at this size, but read across a room.', { ms: 2200 }),
    marquee: view('pat', 'Scrolling', 'Pattern: scrolling text', () => {
      const text = '   HELLO THERE   ';
      return Array.from({ length: text.length - COLS + 1 }, (_, s) =>
        [Array(COLS).fill(''), [...text.slice(s, s + COLS)].map((ch) => (ch === ' ' ? '' : ch)), Array(COLS).fill('')]);
    }, 'Text sliding one column per step. Every letter changes on every step, so a split-flap board scrolls slowly and loudly: it suits a single pass, not a ticker.', { ms: 900 }),
  };
}

export const app = {
  id: 'message-board',
  description: 'Three rows of fifteen 33 mm modules, one character each, at the real modules’ proportions. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons: {}, stepMs: 25, typography: TYPOGRAPHY,
  defaults: { view: 'type', message: 'HELLO FROM THE\nMESSAGE BOARD', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['type', 'Your message'], ['reveal', 'Reveal styles'], ['samples', 'Messages'], ['pat', 'Colour and pictures']],
  options: [
    { id: 'message', type: 'text', label: 'Message', rows: 3, maxLength: 90, placeholder: 'Type a message', view: 'type' },
    ...DISPLAY_OPTIONS,
  ],
  createViews,
  notes: [
    {
      title: 'Does drum order matter?',
      text: 'Less than you might think. Going from one message to the next, a module turns from its old character to its new one, which averages about half a turn whatever the order, so both drums below come out close. Order matters when modules start from home (the blank): a drum with the common letters just after the blank shows a fresh message with less turning. The six sample messages, in flaps turned by all 45 modules:',
      table: { columns: ['Drum order', 'One message to the next', 'Each straight from home'], rows: ORDERS },
    },
    {
      title: 'Planned flap set',
      text: 'One drum for all 45 modules: blank, A–Z, 0–9, nine marks (. , ! ? \' - : / &) and the six colour flaps. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
