import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, travel, sum, view } from '../signs/board.js';

// Now: a 33 mm icon, the condition on a 200 mm module and the temperature on two 33 mm modules. Then three
// forecast rows: the day on a proposed 66 mm module, a 33 mm icon, and the high and low on two 33 mm modules each.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons,
  drums: [['icon', 'icon', 'Icon'], ['condition', 'cond', 'Condition'], ['tens', 'tens', 'Tens'], ['units', 'units', 'Units'], ['day', 'day', 'Day']] });
const forecastRow = (label) => ({ label, modules: [{ type: 'w66', drum: 'day' }, { type: 'digit', drum: 'icon' },
  { type: 'digit', drum: 'tens' }, { type: 'digit', drum: 'units' }, { type: 'digit', drum: 'tens' }, { type: 'digit', drum: 'units' }] });
export const layout = signLayout([
  { label: 'Now', modules: [{ type: 'digit', drum: 'icon' }, { type: 'name', drum: 'cond' }, { type: 'digit', drum: 'tens' }, { type: 'digit', drum: 'units' }] },
  forecastRow('1'), forecastRow('2'), forecastRow('3'),
]);

/** A temperature in °F on the tens and units modules: blank tens for 0–9, `-`, `-1`, `-2` below zero, `10` from 100. */
export function temp(n) {
  const units = String(Math.abs(n) % 10);
  if (n >= 100) return ['10', units];
  if (n >= 10) return [String(Math.floor(n / 10)), units];
  if (n >= 0) return ['', units];
  return [['-', '-1', '-2'][Math.floor(-n / 10)], units];
}
const now = (icon, condition, t) => ['#' + icon, condition, ...temp(t)];
const day = (name, icon, high, low) => [name, '#' + icon, ...temp(high), ...temp(low)];

const SUNNY = [now('sun', 'SUNNY', 72), day('TODAY', 'sun', 78, 55), day('WED', 'partly-cloudy', 74, 58), day('THU', 'rain', 66, 52)];
const AFTER_MIDNIGHT = [now('moon', 'CLEAR', 57), day('TODAY', 'partly-cloudy', 74, 58), day('THU', 'rain', 66, 52), day('FRI', 'sun', 70, 49)];

// An invented spring day, hour by hour from 6 am to 11 pm.
export const HOURLY = [54, 55, 57, 60, 64, 68, 71, 74, 76, 78, 78, 77, 75, 72, 69, 66, 63, 61];
const PEAK = HOURLY.indexOf(Math.max(...HOURLY));
const dayFrames = HOURLY.map((t, h) => [now(h < 13 ? 'sun' : 'moon', h < 13 ? 'SUNNY' : 'CLEAR', t), ...SUNNY.slice(1)]);
const dayTurns = travel(layout, drums, dayFrames).slice(1).map((turns) => turns[3]);
export const DAY_TURNS = { rising: sum(dayTurns.slice(0, PEAK)), falling: sum(dayTurns.slice(PEAK)) };

const fill = (colour) => ['c:' + colour, 'c:' + colour];

function createViews() {
  return {
    sunny: view('now', 'Sunny', 'A sunny afternoon', [SUNNY],
      'Now on the top row, then today and the next two days. Invented forecasts throughout.'),
    rain: view('now', 'Rain coming', 'Rain on the way', [[now('cloud', 'SHOWERS', 61), day('TODAY', 'rain', 64, 50), day('SAT', 'storm', 70, 55), day('SUN', 'cloud', 63, 48)]],
      'Showers now and storms tomorrow.'),
    snow: view('now', 'Snow day', 'A snow day', [[now('snow', 'HEAVY SNOW', 18), day('TODAY', 'snow', 22, 5), day('MON', 'cloud', 15, -3), day('TUE', 'sun', 12, -8)]],
      'Below zero the tens module shows a minus sign; from 0 to 9 °F it stays blank.'),
    heat: view('now', 'Heat', 'A heat wave', [[now('hot', 'HOT', 101), day('TODAY', 'hot', 104, 79), day('FRI', 'sun', 99, 77), day('SAT', 'storm', 93, 72)]],
      'From 100 °F the tens module shows 10, squeezed onto the 33 mm flap.'),

    warning: view('alert', 'Storm warning', 'A storm warning', [SUNNY, [[...fill('orange'), ...temp(84)], ...SUNNY.slice(1)], [now('warning', 'STORM WARNING', 84), ...SUNNY.slice(1)]],
      'A warning is issued: the icon and condition turn orange, then say what is coming.', { ms: 2400 }),

    hours: view('day', 'A day', 'A day, hour by hour', dayFrames,
      'From 6 am to 11 pm the temperature climbs from ' + HOURLY[0] + ' to ' + HOURLY[PEAK] + ' °F and falls back to ' + HOURLY.at(-1) +
      '. The drums only turn forward: climbing ' + (HOURLY[PEAK] - HOURLY[0]) + ' degrees, the units module turned ' + DAY_TURNS.rising + ' flaps, one a degree; falling ' +
      (HOURLY[PEAK] - HOURLY.at(-1)) + ' degrees, it turned ' + DAY_TURNS.falling + '. A drop of d degrees turns it 10 − d flaps forward (two more once a round, past the open slot and the blank), so small drops cost the most.', { ms: 1200 }),
    midnight: view('day', 'Midnight', 'Midnight', [SUNNY, AFTER_MIDNIGHT],
      'At midnight the forecast moves up a row. The day drum prints the weekdays seven times round after TODAY, so each day module steps one flap; the icons and numbers turn as far as their new values need.', { ms: 3000 }),
  };
}

export const app = {
  id: 'weather',
  description: 'The weather now over a three-day forecast: 33 mm icon and temperature modules, a 200 mm condition module and the day on proposed 66 mm modules, at the real proportions. All forecasts are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'sunny', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['now', 'Conditions'], ['alert', 'Warnings'], ['day', 'Through the day']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: '66 mm is a proposed module width; the 33 mm and 200 mm modules exist. Tens and units repeat their digits five times round, so a temperature going up is a short turn; going down turns the units module most of the way round. Temperatures run from -29 to 109 °F. The day drum holds TODAY and the weekdays seven times round, so midnight is one flap (four once every seven weeks, past the open slot, the blank and TODAY). Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
