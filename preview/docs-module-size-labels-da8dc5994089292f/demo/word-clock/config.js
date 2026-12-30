import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, view } from '../signs/board.js';
import { wrap, drums as boardDrums, ROWS as BOARD_ROWS, COLS as BOARD_COLS } from '../message-board/config.js';

// Three 200 mm word modules read top to bottom as one sentence: TWENTY-FIVE TO / SIX / IN THE EVENING.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons: {},
  drums: [['minutes', 'minutes', 'Minutes'], ['hour', 'hour', 'Hour'], ['time_of_day', 'when', 'Time of day']] });
export const layout = signLayout([
  { label: '1', modules: [{ type: 'name', drum: 'minutes' }] },
  { label: '2', modules: [{ type: 'name', drum: 'hour' }] },
  { label: '3', modules: [{ type: 'name', drum: 'when' }] },
]);

const PHRASES = ['IT IS', 'FIVE PAST', 'TEN PAST', 'QUARTER PAST', 'TWENTY PAST', 'TWENTY-FIVE PAST', 'HALF PAST',
  'TWENTY-FIVE TO', 'TWENTY TO', 'QUARTER TO', 'TEN TO', 'FIVE TO'];
const HOURS = ['TWELVE', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN'];
const period = (h) => (h < 5 ? 'AT NIGHT' : h < 12 ? 'IN THE MORNING' : h < 18 ? 'IN THE AFTERNOON' : 'IN THE EVENING');

/** The three words for a time of day, to the five minutes below it. From twenty-five to, the hour is the next one. */
export function words(h, m) {
  const step = Math.floor(m / 5);
  return [[PHRASES[step]], [HOURS[(h + (step >= 7 ? 1 : 0)) % 12]], [step === 0 ? "O'CLOCK" : period(h)]];
}
const at = (text) => { const [h, m] = text.split(':').map(Number); return words(h, m); };
const clock = (h, m) => h + ':' + String(m).padStart(2, '0');
/** Every five minutes from one time to another, inclusive (24-hour "H:MM"). */
const span = (from, to) => {
  const minutes = (text) => { const [h, m] = text.split(':').map(Number); return h * 60 + m; };
  return Array.from({ length: (minutes(to) - minutes(from)) / 5 + 1 }, (_, i) => {
    const t = minutes(from) + i * 5;
    return words(Math.floor(t / 60) % 24, t % 60);
  });
};

/** A typed time: "17:35", "5:35", "5:35 pm", "0535". Returns [h, m] on the 24-hour clock, or null. */
export function parseTime(text) {
  const match = String(text).trim().toLowerCase().match(/^(\d{1,2})[:.h]?(\d{2})\s*(am|pm|a|p)?$/);
  if (!match) return null;
  let [h, m] = [Number(match[1]), Number(match[2])];
  if (m > 59 || h > 23 || (match[3] && (h < 1 || h > 12))) return null;
  if (match[3]?.startsWith('p') && h < 12) h += 12;
  if (match[3]?.startsWith('a') && h === 12) h = 0;
  return [h, m];
}

// A day in five-minute steps (288), as the drums turn on this board and spelled on the message board's 45
// character modules. Counted over the second of two days, so no module is still leaving home.
const DAY = Array.from({ length: 288 }, (_, i) => words(Math.floor(i / 12), (i % 12) * 5));
function travel(frames, flapsFor) {
  const cells = frames[0].flat().length;
  let total = 0;
  for (let cell = 0; cell < cells; cell++) {
    const flaps = flapsFor(cell);
    let position = 0;
    frames.forEach((frame, i) => {
      const target = frame.flat()[cell];
      let turn = 0;
      while (flaps[(position + turn) % flaps.length] !== target) turn++;
      position = (position + turn) % flaps.length;
      if (i >= frames.length / 2) total += turn;
    });
  }
  return total;
}
const TWO_DAYS = [...DAY, ...DAY];
const rowDrums = ['minutes', 'hour', 'when'];
const sentence = (frame) => frame.flat().join(' ');
export const COMPARE = [
  ['This word clock (3 modules)', travel(TWO_DAYS, (cell) => drums[rowDrums[cell]].flaps)],
  ['Spelled on the message board (45 modules)', travel(TWO_DAYS.map((frame) => wrap(sentence(frame)).grid), () => boardDrums.char.flaps)],
];
export const BOARD_SIZE = BOARD_ROWS * BOARD_COLS;

function createViews(state) {
  const typed = () => parseTime(state.time ?? '');
  return {
    pick: { g: 'time', label: 'Your time', title: 'Your time',
      build() {
        const t = typed();
        if (!t) return { frames: [[[''], [''], ['']]], caption: 'Type a time in the box above, such as 17:35 or 5:35 pm.' };
        const [h, m] = t;
        const shown = clock(h, m - (m % 5));
        return { frames: [words(h, m)], caption: clock(h, m) + (m % 5 ? ' shows as ' + shown + ': the clock reads to the five minutes below.' : '.') +
          (m % 60 >= 35 ? ' From twenty-five to, the hour module shows the next hour.' : '') };
      } },
    now: { g: 'time', label: 'Now', title: 'The time now',
      build() {
        const d = new Date();
        return { frames: [words(d.getHours(), d.getMinutes())], caption: 'Your clock at ' + clock(d.getHours(), d.getMinutes()) + ' when this view opened, to the five minutes below. Open it again to update.' };
      } },
    oclock: view('ex', "O'clock", "Nine o'clock", [at('9:00')], "On the hour the top module shows IT IS and the bottom one O'CLOCK."),
    quarter: view('ex', 'Quarter past', 'Quarter past nine', [at('9:15')], 'Past the hour, the bottom module gives the time of day.'),
    half: view('ex', 'Half past', 'Half past nine', [at('9:30')], 'HALF PAST, still counting from nine.'),
    to: view('ex', 'Twenty-five to', 'Twenty-five to ten', [at('9:35')], 'From twenty-five to, the phrase counts to the next hour, so the hour module has already turned to TEN.'),
    evening: view('ex', 'Evening', 'Twenty to eight in the evening', [at('19:40')], 'Evening runs from six to eleven.'),

    hour: view('seq', 'An hour', 'Nine to ten', span('9:00', '10:00'),
      'An hour in five-minute steps. The top module turns one flap every step; the hour module once, at twenty-five to; the bottom module twice, after the hour and on it.', { ms: 1300 }),
    dawn: view('seq', 'Night to morning', 'Night into morning', span('4:45', '5:10'),
      "At five o'clock the bottom module goes from AT NIGHT to O'CLOCK, then IN THE MORNING: still one flap at a time, because the drum holds O'CLOCK and a time of day for every hour in order.", { ms: 1500 }),
    seam: view('seq', 'Seam', 'The top drum comes round', span('3:45', '4:10'),
      "The minutes drum holds the twelve phrases four times, so it goes round once every four hours. Going from FIVE TO to IT IS at 4:00 turns 5 flaps instead of 1, past three open slots and the blank.", { ms: 1500 }),
  };
}

export const app = {
  id: 'word-clock',
  description: 'Three 200 mm modules, one above the other, at the real modules’ proportions. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons: {}, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'pick', time: '17:35', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['time', 'Your time'], ['ex', 'Examples'], ['seq', 'Over time']],
  options: [
    { id: 'time', type: 'text', label: 'Time', rows: 1, maxLength: 8, placeholder: '17:35', view: 'pick' },
    ...DISPLAY_OPTIONS,
  ],
  createViews,
  notes: [
    {
      title: 'Why words on whole modules',
      text: 'Each drum holds its words in the order the clock needs them, so almost every change is a single flap: quiet, quick, and easy on the motors. The same sentences spelled letter by letter on the message board\'s 45 character modules turn far more. Flaps turned in one day, every five minutes:',
      table: { columns: ['Board', 'Flaps turned per day'], rows: COMPARE },
    },
    {
      title: 'Planned flap sets',
      text: 'Minutes: the twelve five-minute phrases four times round. Hour: TWELVE to ELEVEN four times round. Time of day: O\'CLOCK and the time of day for each of the 24 hours, in order. Three open slots on each drum. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
