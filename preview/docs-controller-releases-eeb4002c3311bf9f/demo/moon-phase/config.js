import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { num } from '../league/numbers.js';
import { TYPOGRAPHY, DISPLAY_OPTIONS, COLOURS, loadDrums, signRow, signLayout, view } from '../signs/board.js';

// Two rows: the moon picture, phase name and percentage lit; then an arrow, RISES or SETS (the event drum),
// and the time.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons,
  drums: [['moon', 'moon', 'Moon'], ['phase', 'phase', 'Phase'], ['event', 'event', 'Event'], ['digit', 'digit', 'Digit']] });
export const layout = signLayout([signRow('1', { icon: 'moon', phrase: 'phase' }), signRow('2', { icon: 'digit', phrase: 'event' })]);

// Invented sample evening for each phase: [picture, name, percent lit, bottom row].
const at = (h, m) => [String(h), ':' + String(m).padStart(2, '0')];
const PHASES = [
  ['new', 'NEW MOON', 0, ['', 'NOT UP TONIGHT', '', '']],
  ['waxing-crescent', 'WAXING CRESCENT', 24, ['↓', 'SETS', ...at(9, 30)]],
  ['first-quarter', 'FIRST QUARTER', 50, ['↓', 'SETS', ...at(12, 15)]],
  ['waxing-gibbous', 'WAXING GIBBOUS', 78, ['↓', 'SETS', ...at(3, 0)]],
  ['full', 'FULL MOON', 100, ['↑', 'RISES', ...at(6, 45)]],
  ['waning-gibbous', 'WANING GIBBOUS', 81, ['↑', 'RISES', ...at(9, 15)]],
  ['last-quarter', 'LAST QUARTER', 50, ['↑', 'RISES', ...at(12, 30)]],
  ['waning-crescent', 'WANING CRESCENT', 22, ['↑', 'RISES', ...at(3, 45)]],
];
const top = ([picture, name, lit]) => ['#moon-' + picture, name, ...num(lit)];
const frame = phase => [top(phase), phase[3]];

function createViews() {
  const views = Object.fromEntries(PHASES.map((phase, i) => [phase[0], view(i < 4 ? 'wax' : 'wane',
    phase[1].charAt(0) + phase[1].slice(1).toLowerCase(), phase[1].charAt(0) + phase[1].slice(1).toLowerCase(), [frame(phase)],
    'The picture, the phase and the percentage lit, then when it rises or sets tonight (12-hour local time). Waxing evenings show when the moon sets; waning ones when it rises.')]));
  return {
    ...views,
    month: view('pat', 'A month', 'A lunar month', PHASES.map(frame),
      'Eight phases, one after another. The moon only moves forward, and so do the drums: each new phase is the next flap on the picture and name drums, and the bottom row steps NOT UP TONIGHT → SETS → RISES. Every sixth month the picture and name drums turn 5 flaps past their spares and the blank.', { ms: 2200 }),
    night: view('pat', 'Up all night', 'Full moon, up all night', [[top(PHASES[4]), ['', 'UP ALL NIGHT', '', '']]],
      'A full moon rises at sunset and sets at sunrise, so the bottom row can simply say so.'),
    super: view('pat', 'Supermoon', 'Supermoon', [[top(PHASES[4]), ['↑', 'RISES', ...at(6, 30)]], [top(PHASES[4]), ['', 'SUPERMOON', '', '']]],
      'A special evening alternates the rise time with SUPERMOON.', { ms: 2600 }),
    eclipse: view('pat', 'Eclipse', 'Lunar eclipse', [[top(PHASES[4]), ['', 'ECLIPSE TONIGHT', '', '']], [top(PHASES[4]), ['', 'c:red', '', '']]],
      'ECLIPSE TONIGHT, then the bottom phrase turns red. The colour flaps are on the event drum only.', { ms: 2600 }),
  };
}

export const app = {
  id: 'moon-phase',
  description: 'Two rows of a 33 mm picture or arrow, a 200 mm phrase and two 33 mm digits, at the real modules’ proportions. Times are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'first-quarter', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['wax', 'Waxing'], ['wane', 'Full and waning'], ['pat', 'Sequences']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: 'The eight moon pictures and the eight phase names each repeat six times round their drums, so a phase change is one flap forward, apart from a 5-flap turn past the spares and the blank every 48 changes. The event drum repeats NOT UP TONIGHT, SETS, RISES twelve times, then the special phrases and the colours. The digit drum carries 0–12, quarter-hour minutes and the rise and set arrows. Pictures are drawn for the northern hemisphere. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
