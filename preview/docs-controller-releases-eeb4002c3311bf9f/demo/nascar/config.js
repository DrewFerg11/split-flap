import { icons } from '../racing/icons.js';
import flapSets from './flap-sets.generated.js';
import { CARS, GRID, MID, MID_TO_GO, FINAL, ONE_OFF } from './data.js';
import { finishViews, fill } from '../league/views.js';
import { num } from '../league/numbers.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, RACE_DRUMS, loadDrums, raceLayout, raceViews, rows, car, pass } from '../racing/race.js';

// A header plus 10 rows: stage points go to the top ten, and a 40-car field is four pages of 10.
export const bodyRows = 10;
export const drums = loadDrums(flapSets, { colours: COLOURS, icons, drums: RACE_DRUMS });
export const layout = raceLayout(bodyRows);

function createViews() {
  const order = (names) => rows(names, CARS, bodyRows);
  const stage = MID.slice(0, bodyRows);
  const late = pass(FINAL, 2);
  const top = order(FINAL); top[0] = [FINAL[0], '', '#trophy'];
  const Y = fill('c:yellow');
  return finishViews({
    ...raceViews({ bodyRows, layout, drums, cars: CARS, grid: GRID, mid: MID, toGo: MID_TO_GO, final: FINAL, pitWord: 'PIT ROAD', pitStop: 2 }),
    stage: { g: 'race', label: 'End of stage', title: 'End of stage: stage points',
      build: () => ({ header: ['END OF STAGE', '', '2'], frames: [order(stage), stage.map((name, i) => [name, ...num(bodyRows - i)])], still: 1, ms: 2600,
        caption: 'At the end of a stage the top ten score stage points, 10 for the leader down to 1 for tenth: the car numbers turn to the points, so the board is exactly the scoring places.' }) },
    oneoff: { g: 'field', label: 'One-off entry', title: 'An entry not on the drum',
      build: () => {
        const r = rows(MID.slice(0, bodyRows - 1), CARS, bodyRows - 1);
        r.splice(ONE_OFF.position - 1, 0, ['', ...car(ONE_OFF.car)]);
        return { header: ['RUNNING ORDER', '', ''], rows: r,
          caption: 'The driver drum holds 44 names: the regular field and a few part-time entries. A one-off entry who isn\'t printed shows a blank name with their car number, here in seventh.' };
      } },
    overtime: { g: 'flags', label: 'Overtime', title: 'Overtime finish',
      build: () => ({ header: Y, hframes: [Y, ['OVERTIME', ...num(2)], ['WHITE FLAG', ...num(1)], ['CHECKERED FLAG', '', ''], ['WINNER', '', '']],
        frames: [order(late), order(late), order(late), order(FINAL), top], still: 4, ms: 2000,
        caption: 'A late caution sends the race past its distance: OVERTIME with two laps to go, the white flag, a pass for the lead on the last lap, the checkered flag and the winner.' }) },
  });
}

export const app = {
  id: 'nascar',
  description: 'A header plus ' + bodyRows + ' position rows, at the real modules’ proportions. All drivers, car numbers and results are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'order', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['race', 'Race'], ['field', 'Field'], ['flags', 'Flags']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [
    {
      title: 'Why 10 rows',
      text: 'A field of about 40 cars won\'t fit a wall, so the board shows the top ten: the places that score stage points. The whole field pages four times.',
    },
    {
      title: 'Planned flap sets',
      text: 'The driver drum holds 44 surnames, alphabetical. The digit drum prints 0–9 twice so car numbers turn about half as far, plus squeezed 10–19 for laps to go and stage points, arrows, and pit, checkered-flag and trophy symbols. Flags, stages and titles are on the header drum. The names here are invented placeholders. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
