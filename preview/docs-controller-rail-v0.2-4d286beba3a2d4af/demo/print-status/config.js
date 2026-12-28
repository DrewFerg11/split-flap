import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { num } from '../league/numbers.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signRow, signLayout, sign, colourRow, view } from '../signs/board.js';

// Two rows on the same drums: the printer's state with the percentage done, then the detail.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons,
  drums: [['icon', 'icon', 'Icon'], ['phrase', 'phrase', 'Phrase'], ['digit', 'digit', 'Digit']] });
export const layout = signLayout([signRow('1'), signRow('2')]);

// A finish time on the 12-hour clock in quarter hours: [hour flap, minute flap].
const at = (h, m) => [String(h), ':' + String(m).padStart(2, '0')];
const pct = n => num(n);

function createViews() {
  return {
    idle: view('print', 'Idle', 'Idle', [[sign('printer', 'IDLE'), sign('', 'NOTHING QUEUED')]],
      'Nothing printing and nothing queued.'),
    heat: view('print', 'Heating', 'Heating', [[sign('thermometer', 'HEATING'), sign('clock', 'DONE AT', at(3, 45))]],
      'Warming up; the bottom row already shows the estimated finish time.'),
    printing: view('print', 'Printing', 'Printing', [
      [sign('nozzle', 'PRINTING', pct(12)), sign('clock', 'DONE AT', at(3, 45))],
      [sign('nozzle', 'PRINTING', pct(13)), sign('clock', 'DONE AT', at(3, 45))],
      [sign('nozzle', 'PRINTING', pct(14)), sign('hourglass', 'HOURS LEFT', ['', '2'])],
    ], 'The percentage on the top row\'s digits, ticking up one flap at a time. The bottom row alternates the finish time with the hours left.', { ms: 2200 }),
    done: view('after', 'Print done', 'Print done', [[colourRow('green'), colourRow('green')], [sign('check', 'PRINT DONE', ['10', '0']), sign('hand', 'REMOVE PART')]],
      'The board turns green, then asks for the next human step: the print is at 100% and the part is waiting.', { still: 1, ms: 2200 }),
    cool: view('after', 'Cooling down', 'Cooling down', [[sign('snowflake', 'COOLING DOWN'), sign('hourglass', 'WAITING FOR YOU')]],
      'Finished but not ready to touch. Turning green waits until the bed has cooled.'),
    inspect: view('after', 'Inspect part', 'Inspect part', [[sign('magnifier', 'INSPECT PART'), sign('', 'NEXT IN QUEUE')]],
      'After removal, the next human step, with another job waiting.'),
    supports: view('after', 'Clean supports', 'Clean supports', [[sign('hand', 'CLEAN SUPPORTS'), sign('', 'READY')]],
      'A reminder for the part that just came off.'),

    filament: view('problem', 'Filament out', 'Filament out', [[colourRow('orange'), colourRow('orange')], [sign('pause', 'FILAMENT OUT', pct(63)), sign('hand', 'WAITING FOR YOU')]],
      'Paused at 63% for a filament swap: the board flashes orange, then says what it needs.', { still: 1, ms: 2200 }),
    failed: view('problem', 'Print failed', 'Print failed', [[colourRow('red'), colourRow('red')], [sign('cross', 'PRINT FAILED', pct(31)), sign('warning', 'CHECK PRINTER')]],
      'The printer reported a failure at 31%: red, then the problem and what to do.', { still: 1, ms: 2200 }),
    paused: view('problem', 'Paused', 'Paused', [[sign('pause', 'PAUSED', pct(47)), sign('clock', 'DONE AT', ['?', ''])]],
      'Paused by hand: the finish time is unknown until the print resumes, so it shows ?.'),

    whole: view('pat', 'A whole print', 'A whole print', [
      [sign('printer', 'IDLE'), sign('', 'NEXT IN QUEUE')],
      [sign('thermometer', 'HEATING'), sign('clock', 'DONE AT', at(3, 45))],
      [sign('nozzle', 'PRINTING', pct(8)), sign('clock', 'DONE AT', at(3, 45))],
      [sign('nozzle', 'PRINTING', pct(52)), sign('hourglass', 'HOURS LEFT', ['', '1'])],
      [sign('nozzle', 'PRINTING', pct(97)), sign('clock', 'DONE AT', at(3, 45))],
      [sign('snowflake', 'COOLING DOWN'), sign('hourglass', 'WAITING FOR YOU')],
      [sign('check', 'PRINT DONE', ['10', '0']), sign('hand', 'REMOVE PART')],
      [sign('magnifier', 'INSPECT PART'), sign('', 'NOTHING QUEUED')],
    ], 'One print from the queue to inspection. The states are in drum order, so the whole run only turns forward; starting the next print is the one long turn.', { ms: 2400 }),
  };
}

export const app = {
  id: 'print-status',
  description: 'Two rows of a 33 mm icon, a 200 mm phrase and two 33 mm digits, at the real modules’ proportions. All states and times are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'printing', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['print', 'Printing'], ['after', 'After the print'], ['problem', 'Problems'], ['pat', 'Sequences']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: 'Both rows share three drums. The phrase drum lists the states in the order a print goes through them, then the problems and the detail phrases; the digit drum carries 0–19 for the percentage and the finish hour, and quarter-hour minutes. Every drum ends with the six colours. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
