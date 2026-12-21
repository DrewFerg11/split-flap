import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, view } from '../signs/board.js';

// Two rows: the aircraft card (silhouette and type) on the 200 mm module; then the operator on a proposed
// 132 mm module and where to look on a proposed 66 mm module.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons,
  drums: [['aircraft', 'aircraft', 'Aircraft'], ['operator', 'operator', 'Operator'], ['direction', 'direction', 'Direction']] });
export const layout = signLayout([
  { label: '1', modules: [{ type: 'name', drum: 'aircraft' }] },
  { label: '2', modules: [{ type: 'w132', drum: 'operator' }, { type: 'w66', drum: 'direction' }] },
]);

const plane = (shape, type) => '#' + shape + '-' + type.toLowerCase().replace(/ /g, '-');
const sight = (shape, type, operator, direction) => [[plane(shape, type)], [operator, direction]];

function createViews() {
  return {
    over: view('sky', 'Overhead', 'Overhead now', [sight('narrowbody', 'B738', 'DELTA', 'NE')],
      'A 737-800 to the north-east: the card answers "what is that?", the bottom row says whose it is and where to look. Invented sample.'),
    pass: view('sky', 'Passing', 'Passing over', ['NE', 'E', 'SE', 'S'].map(d => sight('narrowbody', 'A321', 'AMERICAN', d)),
      'The same aircraft as it crosses the sky: only the direction module turns, one flap per step, because the eight points repeat six times round its drum (every 48th step turns 5 flaps, past the open slots and the blank).', { ms: 2200 }),
    heavy: view('sky', 'Widebody', 'A widebody, high up', [sight('widebody', 'B77W', 'UNITED', 'E')], 'A long-haul twin at cruise.'),
    cargo: view('sky', 'Night cargo', 'Night cargo', [sight('widebody', 'B763', 'FEDEX', 'W'), sight('four-engine', 'B748', 'ATLAS AIR', 'NW')],
      'Late-night freighters, one after the other.', { ms: 3000 }),
    regional: view('sky', 'Regional jet', 'A regional jet', [sight('regional-jet', 'E175', 'SKYWEST', 'SW')], 'Rear engines and a T-tail: a different silhouette from the airliners.'),
    small: view('low', 'Light aircraft', 'A light aircraft', [sight('light-aircraft', 'C172', 'FLIGHT SCHOOL', 'S')], 'Low and slow.'),
    heli: view('low', 'Helicopter', 'A helicopter', [sight('helicopter', 'EC35', 'MEDICAL', 'N')], 'An air ambulance heading north.'),
    jet: view('low', 'Business jet', 'A business jet', [sight('business-jet', 'C680', 'PRIVATE', 'NW')], 'PRIVATE stands in for the many small operators.'),
    unknown: view('state', 'Unknown', 'Something unidentified', [sight('unknown', 'UNKNOWN', 'UNKNOWN', 'E')],
      'Something is there but its type isn\'t known: the card says so rather than guessing.'),
    clear: view('state', 'Clear sky', 'Nothing overhead', [[[plane('clear-sky', 'CLEAR SKY')], ['', '']]],
      'Nothing within range: the card shows CLEAR SKY and the bottom row goes blank.'),
  };
}

export const app = {
  id: 'flight-tracker',
  description: 'An aircraft card on a 200 mm module over the operator and direction on proposed 132 mm and 66 mm modules, at the real proportions. All sightings are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'over', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['sky', 'Airliners'], ['low', 'Low and small'], ['state', 'Unknown, clear']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: '132 mm and 66 mm are proposed module widths; the 200 mm module exists. 25 aircraft cards (23 types grouped by shape, plus UNKNOWN and CLEAR SKY), 28 operators as plain text (21 airlines and cargo carriers, plus PRIVATE, MILITARY, MEDICAL, POLICE, NEWS, FLIGHT SCHOOL and UNKNOWN), and the eight compass points six times round. The silhouettes are generic shapes drawn for this project. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
