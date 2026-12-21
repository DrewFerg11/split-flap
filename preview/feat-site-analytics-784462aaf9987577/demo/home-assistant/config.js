import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signRow, signLayout, sign, colourRow, travel, sum, view } from '../signs/board.js';

// Four rows, each a 33 mm icon, a 200 mm phrase and two 33 mm digits, all on the same three drums.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons,
  drums: [['icon', 'icon', 'Icon'], ['phrase', 'phrase', 'Phrase'], ['digit', 'digit', 'Digit']] });
export const layout = signLayout(['1', '2', '3', '4'].map((label) => signRow(label)));

/** A number on the two digit modules: blank tens below 10, `-` for -1 to -9. */
export const two = (n) => (n < 0 ? ['-', String(-n)] : n < 10 ? ['', String(n)] : [String(Math.floor(n / 10)), String(n % 10)]);
const EMPTY = sign('', '');

export const EVENING = [sign('lock', 'ALL LOCKED'), sign('washer', 'WASHER DONE'), sign('sun', 'SOLAR TODAY', two(18)), sign('thermometer', 'INSIDE', two(71))];
const MORNING = [sign('unlock', 'FRONT UNLOCKED'), sign('dishes', 'DISHES RUNNING'), sign('battery', 'BATTERY', two(85)), sign('thermometer', 'OUTSIDE', two(34))];
const swap = (rows, r, values) => rows.map((cells, i) => (i === r ? values : cells));

// Solar through a day on row 3, and an evening's falling outside temperature on row 4 (invented readings).
export const SOLAR = [0, 1, 2, 4, 7, 10, 13, 16, 18, 19, 20];
export const OUTSIDE = [45, 44, 43, 41, 40, 38, 37];
const solarFrames = SOLAR.map((kwh) => swap(EVENING, 2, sign('sun', 'SOLAR TODAY', two(kwh))));
const fallingFrames = OUTSIDE.map((t) => swap(EVENING, 3, sign('thermometer', 'OUTSIDE', two(t))));
const risingFrames = [...OUTSIDE].reverse().map((t) => swap(EVENING, 3, sign('thermometer', 'OUTSIDE', two(t))));
// Flaps the row's units module turns after the first frame (module 3 of row 3, module 3 of row 4).
const unitsTurns = (frames, r) => sum(travel(layout, drums, frames).slice(1).map((turns) => turns[r * 4 + 3]));
export const TURNS = { solar: unitsTurns(solarFrames, 2), falling: unitsTurns(fallingFrames, 3), rising: unitsTurns(risingFrames, 3) };

function createViews() {
  return {
    evening: view('glance', 'Evening', 'An evening at home', [EVENING],
      'Locks, chores, energy and temperature, one row each. Invented readings.'),
    morning: view('glance', 'Morning', 'A morning', [MORNING],
      'The same four rows with other states: any row can show any phrase, because all four share the same drums.'),

    door: view('alerts', 'Door left open', 'A door left open', [EVENING, swap(EVENING, 0, colourRow('orange')), swap(EVENING, 0, sign('door', 'BACK DOOR OPEN'))],
      'The back door has been open for ten minutes: row 1 turns orange to catch the eye from across the room, then says which door.', { ms: 2400 }),
    leak: view('alerts', 'Leak', 'A leak', [EVENING, EVENING.map(() => colourRow('red')), [sign('drop', 'LEAK DETECTED'), ...EVENING.slice(1).map(() => colourRow('red'))]],
      'A leak sensor trips: the whole board turns red, then the top row says why. The other rows stay red until someone deals with it.', { ms: 2400 }),
    parcel: view('alerts', 'Parcel', 'A parcel at the door', [EVENING, swap(EVENING, 1, sign('parcel', 'PARCEL ARRIVED'))],
      'A camera or doorbell sees a delivery; the chores row shows it until it is cleared.', { ms: 2400 }),

    solar: view('numbers', 'Solar today', 'Solar through the day', solarFrames,
      'Today\'s solar energy in kWh, rising through the day. The digit drum prints 0–9 four times round, so counting up turns the units module one flap a kWh: ' +
      TURNS.solar + ' flaps for 0 to 20. At 10 the tens module leaves its blank for 1, two flaps (past 0).', { ms: 1400 }),
    falling: view('numbers', 'Falling temperature', 'A cooling evening', fallingFrames,
      'Outside drops from 45 to 37 °F. The drums only turn forward, so a drop of one degree turns the units module nine flaps and a drop of two turns it eight, with twelve more once a round, past the minus sign, open slots, colours and blank: ' + TURNS.falling +
      ' flaps for these eight degrees, where the same eight rising would be ' + TURNS.rising + '. Updating every degree is fine for a slow reading like this; a jittery sensor would want smoothing.', { ms: 1400 }),

    calm: view('quiet', 'Only what matters', 'Only what needs attention', [[sign('check', 'ALL GOOD'), EMPTY, EMPTY, EMPTY], [sign('check', 'ALL GOOD'), sign('washer', 'DRYER DONE'), EMPTY, EMPTY]],
      'A board that shows only exceptions: ALL GOOD and blank rows, until something needs doing. It stays quiet most of the day, and anything that turns is worth reading.', { ms: 2600 }),
    night: view('quiet', 'Good night', 'Good night', [EVENING, [sign('moon', 'GOOD NIGHT'), EMPTY, EMPTY, EMPTY]],
      'At bedtime the lower rows turn home to blank and the board holds still: no flaps turn overnight unless an alert needs them.', { ms: 2600 }),
  };
}

export const app = {
  id: 'home-assistant',
  description: 'Four rows of a 33 mm icon, a 200 mm phrase and two 33 mm digits, at the real modules’ proportions. All readings are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'evening', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['glance', 'At a glance'], ['alerts', 'Alerts'], ['numbers', 'Numbers'], ['quiet', 'Quiet modes']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: 'All four rows share three drums: 17 icons, 25 phrases grouped by row, and digits 0–9 four times round with a minus sign. Every drum ends with the six colours. Temperatures from -9 to 99 fit the two digit modules. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
