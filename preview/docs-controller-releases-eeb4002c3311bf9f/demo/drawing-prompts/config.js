import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, view } from '../signs/board.js';

// Two 200 mm modules stacked: a subject, then a constraint. Each turns on its own.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons: {},
  drums: [['subject', 'subject', 'Subject'], ['constraint', 'constraint', 'Constraint']] });
export const layout = signLayout([
  { label: '1', modules: [{ type: 'name', drum: 'subject' }] },
  { label: '2', modules: [{ type: 'name', drum: 'constraint' }] },
]);
const subjects = drums.subject.flaps.filter((f) => f && !f.startsWith('@') && !f.startsWith('c:'));
const constraints = drums.constraint.flaps.filter((f) => f && !f.startsWith('@') && !f.startsWith('c:'));
const pair = (s, c) => [[subjects[s]], [constraints[c]]];

function createViews() {
  return {
    pair: view('draw', 'A prompt', 'A prompt', [pair(0, 0)],
      'A subject and a constraint. Draw it for ten minutes.'),
    keep: view('draw', 'Keep the subject', 'Keep the subject, change the rule', [pair(0, 0), pair(0, 1), pair(0, 4), pair(0, 12)],
      'The subject stays and only the constraint drum turns: the same house drawn four ways.', { ms: 2600 }),
    keep2: view('draw', 'Keep the rule', 'Keep the rule, change the subject', [pair(2, 1), pair(5, 1), pair(16, 1), pair(23, 1)],
      'One continuous line for every subject; only the top drum turns.', { ms: 2600 }),
    shuffle: view('draw', 'Shuffle', 'New prompts', [pair(1, 2), pair(9, 6), pair(13, 10), pair(20, 17), pair(6, 21)],
      'Both drums turn to a new pair. The drums only turn forward, so a pick further back turns most of the way round: part of the reveal.', { ms: 2400 }),
    class: view('draw', 'Class warm-up', 'A class warm-up', [pair(10, 3), pair(10, 14), pair(10, 18)],
      'A warm-up with one subject: two minutes, then stamp sized, then from memory.', { ms: 3000 }),
    long: view('other', 'Longest phrases', 'The longest phrases', [pair(11, 9), pair(12, 23)],
      'The longest subjects and constraints, squeezed sideways to fit the 200 mm face. The flap checks list each squeeze.', { ms: 3000 }),
  };
}

export const app = {
  id: 'drawing-prompts',
  description: 'Two 200 mm modules stacked: a subject on top, a constraint below, at the real modules’ proportions. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons: {}, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'keep', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['draw', 'Prompts'], ['other', 'Fit']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: '24 subjects and 24 constraints, written for this project, so every one of the 576 pairs is a usable prompt. 21 open slots on each drum leave room for a builder\'s own. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
