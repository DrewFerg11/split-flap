import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, view } from '../signs/board.js';

// One 200 mm module with an illustrated drum: twelve scenes from seed to city and back, printed four times.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons, drums: [['scene', 'scene', 'Scene']] });
export const layout = signLayout([{ label: '1', modules: [{ type: 'name', drum: 'scene' }] }]);

const SCENES = ['seed', 'sprout', 'roots', 'stem-stairs', 'ladder-tree', 'window-tree', 'tree-house', 'roof-garden',
  'branch-towers', 'tree-city', 'falling-city', 'seed-fall'];
const TITLES = ['A seed', 'A sprout', 'Roots', 'Stairs on the stem', 'A ladder tree', 'Windows in the leaves', 'A tree house',
  'A roof garden', 'Towers on the branches', 'The tree city', 'The city falls', 'A new seed'];
const frame = i => [['#scene-' + SCENES[i]]];

function createViews() {
  return {
    grow: view('story', 'Grow', 'Press GROW', SCENES.map((_, i) => frame(i)),
      'Each press of GROW turns the drum one flap to the next scene. Twelve scenes from seed to city and back to a seed: the drum only turns forward, and so does the story.', { ms: 1800 }),
    slow: view('story', 'Slow growth', 'One scene a day', SCENES.map((_, i) => frame(i)),
      'Left on its own, the sculpture could grow one scene a day, so the city rises and falls over twelve days. Here a day is three seconds.', { ms: 3000 }),
    ...Object.fromEntries(SCENES.map((s, i) => [s, view(i < 6 ? 'scene1' : 'scene2', TITLES[i], 'Scene ' + (i + 1) + ': ' + TITLES[i].toLowerCase(), [frame(i)],
      'Scene ' + (i + 1) + ' of 12. The cycle is printed four times round the drum, so the next scene is one flap away (every 48th press turns 5 flaps, past the open slots and the blank).')])),
  };
}

export const app = {
  id: 'seed-city',
  description: 'One 200 mm module with an illustrated drum, at the real module’s proportions. The drawings are stand-ins for the final artwork. The module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'grow', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['story', 'Story'], ['scene1', 'Growing'], ['scene2', 'The city']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap set',
    text: 'Twelve scenes printed four times (48 flaps) plus the blank and three open slots. Each flap carries the top half of its scene and the bottom half of the next, so the artwork is drawn at flap size and split on the hinge line. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
