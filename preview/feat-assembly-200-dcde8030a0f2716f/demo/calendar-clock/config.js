import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, view } from '../signs/board.js';

// Two rows: weekday, month and date on proposed 66 mm modules; then the hour (66 mm) and the minutes on two
// 33 mm modules. A fixed colon insert sits between hour and minutes on the real build.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons: {},
  drums: [['day', 'day', 'Day'], ['month', 'month', 'Month'], ['date', 'date', 'Date'], ['hour', 'hour', 'Hour'],
    ['minute_tens', 'm10', 'Minute tens'], ['minute_units', 'm1', 'Minute units']] });
export const layout = signLayout([
  { label: '1', modules: [{ type: 'w66', drum: 'day' }, { type: 'w66', drum: 'month' }, { type: 'w66', drum: 'date' }] },
  { label: '2', modules: [{ type: 'w66', drum: 'hour' }, { type: 'digit', drum: 'm10' }, { type: 'digit', drum: 'm1' }] },
]);

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// One frame for a moment: [[day, month, date], [hour, minute tens, minute units]]. Invented dates.
export function moment(date) {
  const m = date.getUTCMinutes();
  return [[DAYS[date.getUTCDay()], MONTHS[date.getUTCMonth()], String(date.getUTCDate())],
    [String(date.getUTCHours()).padStart(2, '0'), String(Math.floor(m / 10)), String(m % 10)]];
}
const run = (start, minutes) => Array.from({ length: minutes }, (_, i) => moment(new Date(Date.parse(start) + i * 60000)));

function createViews() {
  return {
    now: view('time', 'Now', 'An evening', run('2026-11-09T19:42:00Z', 4),
      'Monday, November 9, 19:42, then a minute at a time. Each minute turns only the units drum one flap; the tens drum steps at :50.', { ms: 2000 }),
    hour: view('time', 'On the hour', 'On the hour', run('2026-11-09T19:58:00Z', 4),
      '19:58 to 20:01: at the hour three drums step together, each usually by one flap, because every drum repeats its cycle. Once per round a drum turns further, past its spares and the blank (the flap plan lists each drum\'s seam).', { ms: 2000 }),
    midnight: view('time', 'Midnight', 'Midnight', run('2026-11-09T23:58:00Z', 4),
      'At midnight the weekday and date step with the time: MON 9 becomes TUE 10.', { ms: 2000 }),
    month: view('date', 'End of a month', 'End of a short month', run('2026-11-30T23:59:00Z', 2),
      'November has 30 days, so 30 → 1 turns 23 flaps, past 31, the open slots and the blank: the date drum\'s long move, once a month at midnight (22–25 flaps, depending on the month).', { ms: 3000 }),
    year: view('date', 'New year', 'New year', run('2026-12-31T23:59:00Z', 2),
      'Every drum moves at once: THU DEC 31 23:59 becomes FRI JAN 1 00:00, with the date drum\'s month-end turn.', { ms: 3000 }),
    leap: view('date', 'Leap day', 'Leap day', run('2028-02-28T23:59:00Z', 2),
      'February 28 to 29 in a leap year is an ordinary one-flap step; the long move comes the next night.', { ms: 3000 }),
  };
}

export const app = {
  id: 'calendar-clock',
  description: 'Weekday, month and date over the time, on proposed 66 mm modules and existing 33 mm modules, at the real proportions. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons: {}, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'now', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['time', 'Time'], ['date', 'Date changes']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: '66 mm is a proposed module width; the 33 mm minute modules exist. Every drum repeats its cycle so the next value is one flap ahead: minute units five times, minute tens eight times, hours twice, weekdays seven times, months four times. Once per round each turns further, past its open slots and the blank (minute units 3 flaps every 50 minutes; tens, hour and month 5 flaps; weekday 4). The date drum prints 1–31 once, so its month-end wrap is 22–25 flaps. A fixed colon insert sits between the hour and the minutes. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
