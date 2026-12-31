import flapSets from '../word-clock/flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, MODULE_TYPES, loadDrums, signLayout, travel, sum, view } from '../signs/board.js';
import { parseTime } from '../word-clock/config.js';
import { wrap, drums as boardDrums, layout as boardLayout } from '../message-board/config.js';

// One row, read as a line: IT'S FOUR / TWENTY / SIX. Sixty minutes don't fit on a 52-flap drum, so the
// minutes are split over two modules the way they are said.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons: {},
  drums: [['row_hour', 'hour', 'Hour'], ['row_tens', 'tens', 'Tens'], ['row_ones', 'ones', 'Ones']] });
// The hour sits against the right margin and the ones against the left, so the words stay close together.
const types = { ...MODULE_TYPES, hour: { ...MODULE_TYPES.u4, align: 'right' }, ones: { ...MODULE_TYPES.u3, align: 'left' } };
export const layout = { ...signLayout([
  { label: '1', modules: [{ type: 'hour', drum: 'hour' }, { type: 'u4', drum: 'tens' }, { type: 'ones', drum: 'ones' }] },
]), types };

const ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
const TEENS = ['TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
const TENS = ['OH', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY'];
const HOURS = ['TWELVE', ...ONES.slice(1), 'TEN', 'ELEVEN'];

/** The row for a time of day: hour, tens, ones. */
export function words(h, m) {
  const hour = "IT'S " + HOURS[h % 12];
  if (m === 0) return [[hour, "O'CLOCK", '']];
  if (m >= 10 && m < 20) return [[hour, TEENS[m - 10], '']];
  return [[hour, TENS[Math.floor(m / 10)], ONES[m % 10]]];
}
const clock = (h, m) => h + ':' + String(m).padStart(2, '0');
const at = (h, m) => [words(h, m)];
/** Minute by minute from h:m, for `count` minutes. */
const run = (h, m, count) => Array.from({ length: count }, (_, i) => words(Math.floor((h * 60 + m + i) / 60) % 24, (m + i) % 60));

// A day, minute by minute, on this board and spelled on the message board's 45 character modules. Counted
// over the second of two days, so no module is still leaving home.
const TWO_DAYS = run(0, 0, 2880);
const secondDay = (turns) => sum(turns.slice(1440).flat());
export const COMPARE = [
  ['This word clock (3 modules)', secondDay(travel(layout, drums, TWO_DAYS))],
  ['Spelled on the message board (45 modules)', secondDay(travel(boardLayout, boardDrums,
    TWO_DAYS.map((frame) => wrap(frame[0].filter(Boolean).join(' ')).grid)))],
];

function createViews(state) {
  return {
    pick: { g: 'time', label: 'Your time', title: 'Your time',
      build() {
        const t = parseTime(state.time ?? '');
        if (!t) return { frames: [[['', '', '']]], caption: 'Type a time in the box above, such as 16:26 or 4:26 pm.' };
        return { frames: at(...t), caption: clock(...t) + ', on a 12-hour clock.' };
      } },
    now: { g: 'time', label: 'Now', title: 'The time now',
      build() {
        const d = new Date();
        return { frames: at(d.getHours(), d.getMinutes()), caption: 'Your clock at ' + clock(d.getHours(), d.getMinutes()) + ' when this view opened. Open it again to update.' };
      } },
    oclock: view('ex', "O'clock", "Four o'clock", at(16, 0), "On the hour the middle module shows O'CLOCK and the last one is blank."),
    oh: view('ex', 'Oh six', 'Four oh six', at(16, 6), 'The first nine minutes start with OH.'),
    teen: view('ex', 'Thirteen', 'Four thirteen', at(16, 13), 'TEN to NINETEEN are whole words on the middle module, so the last one stays blank.'),
    long: view('ex', 'The longest', 'Twelve seventeen', at(12, 17), "IT'S TWELVE and SEVENTEEN are the widest words: they are squeezed a little to fit a 4U."),

    minutes: view('seq', 'Minutes', 'Minute by minute', run(16, 26, 7),
      'Most minutes turn only the last module, one flap. At half past, the middle one turns too.', { ms: 1600 }),
    teens: view('seq', 'Ten to twenty', 'Ten to twenty', run(16, 8, 14),
      'From ten to twenty the middle module does the work, one flap a minute, and the last one waits on its blank.', { ms: 1300 }),
    hour: view('seq', 'On the hour', 'Five o\'clock', run(16, 57, 6),
      'At the hour all three modules turn.', { ms: 1800 }),
  };
}

export const app = {
  id: 'word-clock-minute',
  description: 'The time to the minute on one row, two 4U modules and a 3U, at the real proportions. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons: {}, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'pick', time: '16:26', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['time', 'Your time'], ['ex', 'Examples'], ['seq', 'Over time']],
  options: [
    { id: 'time', type: 'text', label: 'Time', rows: 1, maxLength: 8, placeholder: '16:26', view: 'pick' },
    ...DISPLAY_OPTIONS,
  ],
  createViews,
  notes: [
    {
      title: 'Why three modules',
      text: 'A drum has 52 flaps, so sixty minutes don\'t fit on one. Split the way they are said, the minutes fit on two drums, and almost every change is a single flap. The same words spelled letter by letter on the message board\'s 45 character modules turn far more. Flaps turned in one day, every minute:',
      table: { columns: ['Board', 'Flaps turned per day'], rows: COMPARE },
    },
    {
      title: 'Planned flap sets',
      text: "Hour: IT'S TWELVE to IT'S ELEVEN four times round. Tens: O'CLOCK, OH, TEN to NINETEEN, TWENTY, THIRTY, FORTY and FIFTY, three times round. Ones: blank and ONE to NINE, five times round, once an hour. Once per round each drum turns further, past its open slots and the blank: the ones 3 flaps every hour, the tens 5 every three hours, the hour 5 every two days. The 3U and 4U are in test. Motion is illustrative, not a calibrated motor-speed simulation.",
    },
  ],
};
