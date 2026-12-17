import { CLUBS } from './data.js';
import { createViews } from './views.js';
import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { loadDrums } from './flaps.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, boardLayout, liveLayoutsNote } from '../league/board.js';

const colours = COLOURS;
export const bodyRows = CLUBS.length;

// Artwork for any `wildcard` symbols in the application JSON, per drum (none at present).
export const wildcards = {};
export const drums = loadDrums(flapSets, { colours, icons, wildcards });
export const layout = boardLayout(bodyRows);

export const app = {
  id: 'premier-league',
  description: 'A header plus ' + bodyRows + ' club rows, at the mockup’s physical proportions. All numbers are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours, icons, stepMs: 35,
  typography: TYPOGRAPHY,
  defaults: { view: 'pts', season: 'early', clock: '24', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['stand', 'Standings'], ['live', 'Matchday'], ['cups', 'Cups, Europe'], ['other', 'Other'], ['pat', 'Colour patterns']],
  options: [
    { id: 'season', label: 'Samples', values: [['early', 'Early season'], ['end', 'End of season']] },
    { id: 'clock', label: 'Kick-off times', values: [['24', '24-hour UK'], ['12', '12-hour Eastern']] },
    ...DISPLAY_OPTIONS,
  ],
  createViews: (state) => createViews(state, bodyRows),
  notes: [
    liveLayoutsNote(bodyRows),
    {
      title: 'Planned flap sets',
      text: 'The shared application flap sets put the main-name, main-digit, and header-name divider at flap 45 (table slot 46), before the six colours. Header digits have three repeated number blocks and seven spare slots. LION is a text placeholder. The main digit drum carries the football boot (flap 41), ball (flap 42), goal net (flap 43) and the star, the my-team flap (flap 44). Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
