import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, travel, sum, view } from '../signs/board.js';

// A 33 mm icon and the event on a 200 mm module; then the count on three 33 mm modules and what it counts
// on a proposed 132 mm module.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons,
  drums: [['icon', 'icon', 'Icon'], ['event', 'event', 'Event'], ['digit', 'digit', 'Digit'], ['unit', 'unit', 'Unit']] });
export const layout = signLayout([
  { label: '1', modules: [{ type: 'digit', drum: 'icon' }, { type: 'name', drum: 'event' }] },
  { label: '2', modules: [{ type: 'digit', drum: 'digit' }, { type: 'digit', drum: 'digit' }, { type: 'digit', drum: 'digit' }, { type: 'w132', drum: 'unit' }] },
]);
// Module indexes in layout order: icon 0, event 1, hundreds 2, tens 3, units 4, unit 5.
export const HUNDREDS = 2, TENS = 3, UNITS = 4;

/** A count on the three digit modules, leading positions blank (or `0` down to `width` digits). */
export const count = (n, width = 1) => {
  const digits = String(n).padStart(width, '0');
  return [...Array(3 - digits.length).fill(''), ...digits];
};
const frame = (icon, event, n, unit, width) => [['#' + icon, event], [...count(n, width), unit]];
const run = (icon, event, from, to, unit, width) =>
  Array.from({ length: from - to + 1 }, (_, i) => frame(icon, event, from - i, unit, width));
const colourRow = (c) => [['#' + 'bell', "TIME'S UP"], ['c:' + c, 'c:' + c, 'c:' + c, 'c:' + c]];
// Flaps one module turns at each step after the first frame.
const steps = (frames, module) => travel(layout, drums, frames).slice(1).map((turns) => turns[module]);

const TRIP = run('plane', 'SUMMER TRIP', 12, 9, 'DAYS TO GO');
const HUNDRED = run('calendar', 'LAUNCH DAY', 102, 98, 'DAYS TO GO');
const SECONDS_BLANK = run('headphones', 'FOCUS', 12, 8, 'SEC LEFT');
const SECONDS_ZERO = run('headphones', 'FOCUS', 12, 8, 'SEC LEFT', 2);
const SINCE = Array.from({ length: 4 }, (_, i) => frame('house', 'WE MOVED IN', 412 + i, 'DAYS AGO'));
export const FOCUS = [...run('headphones', 'FOCUS', 3, 1, 'MIN LEFT'), ...run('headphones', 'FOCUS', 59, 57, 'SEC LEFT'),
  ...run('headphones', 'FOCUS', 3, 1, 'SEC LEFT'), colourRow('green'), frame('bell', "TIME'S UP", 0, 'SEC LEFT'),
  [['#coffee', 'SHORT BREAK'], [...count(5), 'MIN LEFT']]];
export const NEW_YEAR = [...run('star', 'NEW YEAR', 3, 1, 'DAYS TO GO'),
  ...['yellow', 'blue', 'orange', 'green', 'red', 'white'].map((c) => [['#star', 'HAPPY NEW YEAR'], ['c:' + c, 'c:' + c, 'c:' + c, 'c:' + c]])];

export const TURNS = {
  tripUnits: steps(TRIP, UNITS), tripTens: steps(TRIP, TENS),
  hundred: steps(HUNDRED, HUNDREDS), sinceUnits: steps(SINCE, UNITS),
  blankTens: steps(SECONDS_BLANK, TENS), zeroTens: steps(SECONDS_ZERO, TENS),
  focusEvent: steps(FOCUS, 1), party: steps(NEW_YEAR, UNITS).slice(3),
};
const last = (turns) => turns.at(-1);

function createViews() {
  return {
    trip: view('days', 'Days to go', 'Days to a trip', TRIP,
      'One frame a day. The digits are printed counting down (9 to 0, four times round), so each day turns the units module one flap. At 10 → 9 the tens module turns home to blank, ' +
      TURNS.tripTens[2] + ' flaps: the longest move of the countdown.', { ms: 1800 }),
    hundred: view('days', 'Under 100', 'Crossing 100', HUNDRED,
      '102 days down to 98. At 100 → 99 the hundreds module goes home to blank, ' + Math.max(...TURNS.hundred) + ' flaps, while the tens and units each step one.', { ms: 1800 }),
    newyear: view('days', 'New year', 'New year', NEW_YEAR,
      'The last three days, then the count row celebrates: every drum ends with the six colours in a row, so it steps through them one flap at a time.', { ms: 1400 }),

    focus: view('timer', 'Focus timer', 'A focus timer', FOCUS,
      'Minutes while there are minutes, then seconds (skipping ahead in the middle). The event drum repeats FOCUS, TIME\'S UP, SHORT BREAK and BREAK OVER three times round, so the timer\'s cycle turns it one flap at a time; the icons follow the same order.', { ms: 1000 }),
    blank: view('timer', 'Blank tens', 'Seconds with a blank tens', SECONDS_BLANK,
      '12 seconds down to 8 with the tens left blank below 10: at 10 → 9 the tens module turns home, ' + Math.max(...TURNS.blankTens) + ' flaps where every other tick is one, so that second takes much longer to show.', { ms: 1000 }),
    zero: view('timer', 'Leading zero', 'Seconds with a leading zero', SECONDS_ZERO,
      'The same seconds showing 09: 1 → 0 is the next flap on a drum printed counting down, so every tick, including 10 → 09, is one flap per module. A leading zero keeps a fast count on time.', { ms: 1000 }),

    since: view('up', 'Days since', 'Counting up', SINCE,
      'Days since a move, counting up on the same drum. Each day turns the units module ' + last(TURNS.sinceUnits) + ' flaps, because the next digit up is nearly a full cycle ahead. A count-up board would print its digits the other way.', { ms: 1800 }),
  };
}

export const app = {
  id: 'countdown',
  description: 'An icon and the event over a count on three 33 mm modules and what it counts on a proposed 132 mm module, at the real proportions. All events are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'trip', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['days', 'Days to go'], ['timer', 'Timer'], ['up', 'Counting up']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: '132 mm is a proposed module width; the 33 mm and 200 mm modules exist. The digit drum is printed counting down, 9 to 0 four times round, so a countdown is one flap a tick; once every 40 ticks it turns 13 flaps, past the open slots, the colours and the blank. Counting up on it costs nine flaps a step. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
