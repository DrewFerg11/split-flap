import { createViews } from './views.js';
import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { loadDrums } from '../league/flaps.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, boardLayout, liveLayoutsNote } from '../league/board.js';

// A header plus 18 rows: one league is three divisions of five plus a row naming each, and
// six games at 3 rows each also fill 18.
export const bodyRows = 18;
export const drums = loadDrums(flapSets, { colours: COLOURS, icons });

export const app = {
  id: 'mlb',
  description: 'A header plus ' + bodyRows + ' team rows, at the real modules’ proportions. All records and scores are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout: boardLayout(bodyRows), colours: COLOURS, icons, stepMs: 35,
  typography: TYPOGRAPHY,
  defaults: { view: 'nl', season: 'mid', zone: 'et', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['stand', 'Standings'], ['live', 'Game day'], ['other', 'Postseason, season'], ['pat', 'Colour patterns']],
  options: [
    { id: 'season', label: 'Samples', values: [['mid', 'Midseason'], ['end', 'End of season']] },
    { id: 'zone', label: 'First-pitch times', values: [['et', 'Eastern'], ['ct', 'Central']] },
    ...DISPLAY_OPTIONS,
  ],
  createViews: (state) => createViews(state, bodyRows),
  notes: [
    liveLayoutsNote(bodyRows, 'Inning, away, home'),
    {
      title: 'Planned flap sets',
      text: 'The main name drum is full: 30 team nicknames, EAST, CENTRAL and WEST for the division rows, and FIRST PITCH, TOP MID BOT END twice (odd and even innings step forward), DELAYED and FINAL. The digit drum carries 0–19, ½ for games back, first-pitch minutes, arrows, and baseball, trophy and star symbols; the star marks the followed team. Leagues, divisions, days, postseason rounds and HOME RUN are on the header name drum. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
