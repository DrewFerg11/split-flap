import { createViews } from './views.js';
import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { loadDrums } from '../league/flaps.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, boardLayout, liveLayoutsNote } from '../league/board.js';

// The Premier League build's board: a header plus 20 rows. One conference's standings fill it.
export const bodyRows = 20;
export const drums = loadDrums(flapSets, { colours: COLOURS, icons });

export const app = {
  id: 'nfl',
  description: 'The Premier League board with NFL flaps: a header plus ' + bodyRows + ' team rows, at the real modules’ proportions. All records and scores are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout: boardLayout(bodyRows), colours: COLOURS, icons, stepMs: 35,
  typography: TYPOGRAPHY,
  defaults: { view: 'afc', season: 'mid', zone: 'et', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['stand', 'Standings'], ['live', 'Game day'], ['other', 'Season'], ['pat', 'Colour patterns']],
  options: [
    { id: 'season', label: 'Samples', values: [['mid', 'Midseason'], ['end', 'End of season']] },
    { id: 'zone', label: 'Kick-off times', values: [['et', 'Eastern'], ['pt', 'Pacific']] },
    ...DISPLAY_OPTIONS,
  ],
  createViews: (state) => createViews(state, bodyRows),
  notes: [
    liveLayoutsNote(bodyRows, 'Quarter, away, home'),
    {
      title: 'Planned flap sets',
      text: 'The main name drum is full: 32 team nicknames, EAST, NORTH, SOUTH and WEST for the division rows, and KICKOFF, QTR, HALFTIME, QTR, OT, FINAL and FINAL OT in game order (QTR twice, so a game only ever turns forward), with one slot open. The digit drum carries 0–19, kick-off minutes, arrows, and football, trophy and star symbols. Conferences, divisions, days, playoff rounds and TOUCHDOWN are on the header name drum. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
