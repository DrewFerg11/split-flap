import { icons } from '../racing/icons.js';
import flapSets from './flap-sets.generated.js';
import { CARS, GRID, MID, MID_TO_GO, FINAL } from './data.js';
import { finishViews } from '../league/views.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, RACE_DRUMS, loadDrums, raceLayout, raceViews, pages } from '../racing/race.js';

// A header plus 11 rows: a 33-car Indianapolis 500 is three pages of 11, eleven rows of three on the grid.
export const bodyRows = 11;
export const drums = loadDrums(flapSets, { colours: COLOURS, icons, drums: RACE_DRUMS });
export const layout = raceLayout(bodyRows);

function createViews() {
  const grid = pages(GRID, CARS, bodyRows, 'STARTING GRID');
  return finishViews({
    ...raceViews({ bodyRows, layout, drums, cars: CARS, grid: GRID, mid: MID, toGo: MID_TO_GO, final: FINAL, pitWord: 'PIT STOPS', pitStop: 3 }),
    grid: { g: 'field', label: 'Starting grid', title: 'Indy 500: the starting grid',
      build: () => ({ header: grid[0].header, hframes: grid.map((page) => page.header), frames: grid.map((page) => page.rows), ms: 4000,
        caption: 'Thirty-three cars start in eleven rows of three, so the grid is exactly three pages of this board: positions 1–11, 12–22 and 23–33.' }) },
    title: { g: 'field', label: 'Race title', title: 'Indy 500',
      build: () => ({ header: ['INDY 500', '', ''], rows: grid[0].rows,
        caption: 'The race name over the front of the grid before the start.' }) },
  });
}

export const app = {
  id: 'indycar',
  description: 'A header plus ' + bodyRows + ' position rows, at the real modules’ proportions. All drivers, car numbers and results are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'order', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['race', 'Race'], ['field', 'Indy 500 field'], ['flags', 'Flags']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [
    {
      title: 'Why 11 rows',
      text: 'The Indianapolis 500 starts 33 cars in eleven rows of three, so 11 rows show the grid, or the running order, in exactly three pages. A regular race has fewer cars and pages the same way.',
    },
    {
      title: 'Planned flap sets',
      text: 'The driver drum holds 44 surnames, alphabetical: room for the full-time drivers and the one-off 500 entries. The digit drum prints 0–9 twice so car numbers turn about half as far, plus squeezed 10–19 for laps to go, arrows, and pit, checkered-flag and trophy symbols. Flags, titles and the race name are on the header drum. The names here are invented placeholders. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
