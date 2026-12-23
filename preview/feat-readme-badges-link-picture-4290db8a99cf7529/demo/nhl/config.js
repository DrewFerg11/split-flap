import { createViews } from './views.js';
import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { loadDrums } from '../league/flaps.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, boardLayout, liveLayoutsNote } from '../league/board.js';

// A header plus 18 rows: one conference is two divisions of eight plus a row naming each, and
// six games at 3 rows each also fill 18.
export const bodyRows = 18;
export const drums = loadDrums(flapSets, { colours: COLOURS, icons });

export const app = {
  id: 'nhl',
  description: 'A header plus ' + bodyRows + ' team rows, at the real modules’ proportions. All points and scores are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout: boardLayout(bodyRows), colours: COLOURS, icons, stepMs: 35,
  typography: TYPOGRAPHY,
  defaults: { view: 'west', season: 'mid', zone: 'et', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['stand', 'Standings'], ['live', 'Game night'], ['other', 'Playoffs, season'], ['pat', 'Colour patterns']],
  options: [
    { id: 'season', label: 'Samples', values: [['mid', 'Midseason'], ['end', 'End of season']] },
    { id: 'zone', label: 'Face-off times', values: [['et', 'Eastern'], ['ct', 'Central']] },
    ...DISPLAY_OPTIONS,
  ],
  createViews: (state) => createViews(state, bodyRows),
  notes: [
    liveLayoutsNote(bodyRows, 'Period, away, home'),
    {
      title: 'Planned flap sets',
      text: 'The main name drum holds the 32 team nicknames, ATLANTIC, METROPOLITAN, CENTRAL and PACIFIC for the division rows, and FACEOFF, PERIOD, INT, PERIOD, OT, SO and FINAL in game order, with one slot open. The digit drum carries 0–19, face-off minutes, OT and SO, arrows, and puck, trophy and star symbols; the star marks the followed team. Conferences, divisions, days, playoff rounds and GOAL are on the header name drum. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
