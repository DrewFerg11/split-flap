import { icons } from './icons.js';
import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signRow, signLayout, sign, colourRow, view } from '../signs/board.js';

// One row: icon, phrase, and hour and minute for BACK AT.
export const drums = loadDrums(flapSets, { colours: COLOURS, icons,
  drums: [['icon', 'icon', 'Icon'], ['phrase', 'phrase', 'Phrase'], ['digit', 'digit', 'Digit']] });
export const layout = signLayout([signRow('1')]);

function createViews() {
  const one = (icon, phrase, digits) => [[sign(icon, phrase, digits)]];
  return {
    in: view('work', 'Come in', 'Come in', one('check', 'COME IN'),
      'The door is open. Icon and phrase turn together; the digits stay blank.'),
    knock: view('work', 'Knock first', 'Knock first', one('hand', 'KNOCK FIRST'),
      'Busy but interruptible: the hand asks visitors to knock.'),
    call: view('work', 'On a call', 'On a call', one('phone', 'ON A CALL'),
      'On a call. Turning to this state makes a few seconds of flap noise, so set it before the call starts.'),
    rec: view('work', 'Recording', 'Recording', one('mic', 'RECORDING'),
      'Recording: the board should already be still before the microphone is live.'),
    meet: view('work', 'In a meeting', 'In a meeting', one('people', 'IN A MEETING'), 'In a meeting.'),
    focus: view('work', 'Focus time', 'Focus time', one('headphones', 'FOCUS TIME'), 'Heads down.'),
    back: view('away', 'Back at 2:30', 'Back at a time', one('clock', 'BACK AT', ['2', ':30']),
      'BACK AT with the hour on the left digit and the minutes on the right, in quarter hours.'),
    soon: view('away', 'Back soon', 'Back soon', one('clock', 'BACK SOON'), 'Stepped out, no time given.'),
    lunch: view('away', 'At lunch', 'At lunch', one('coffee', 'AT LUNCH'), 'At lunch.'),
    out: view('away', 'Out today', 'Out today', one('sun', 'OUT TODAY'), 'Out for the day.'),
    home: view('away', 'Working from home', 'Working from home', one('house', 'WORKING FROM HOME'),
      'The longest phrase on the drum, squeezed to fit the 200 mm face.'),
    asleep: view('home', 'Asleep', 'Asleep', one('moon', 'ASLEEP'), 'A bedroom door at night.'),
    quiet: view('home', 'Quiet please', 'Quiet please', one('', 'QUIET PLEASE'), 'A phrase without an icon: the icon module stays blank.'),
    glue: view('home', 'Deep in glue', 'Deep in glue', one('hand', 'DEEP IN GLUE'),
      'A workshop door: room for a builder\'s own phrases in the open slots.'),

    day: view('pat', 'A day', 'A working day', [
      [sign('check', 'COME IN')], [sign('phone', 'ON A CALL')], [sign('check', 'COME IN')], [sign('coffee', 'AT LUNCH')],
      [sign('clock', 'BACK AT', ['1', ':30'])], [sign('headphones', 'FOCUS TIME')], [sign('sun', 'OUT TODAY')],
    ], 'A day on the door, one state every few seconds. The drums only turn forward, so going back to an earlier state turns most of the way round.', { ms: 2600 }),
    free: view('pat', 'Free / busy', 'Free and busy colours', [[colourRow('green', { digits: false })], [sign('check', 'COME IN')], [colourRow('red', { digits: false })], [sign('hand', 'KNOCK FIRST')]],
      'The whole row turns green or red, readable from down a corridor, then shows the phrase.', { ms: 2200 }),
  };
}

export const app = {
  id: 'room-sign',
  description: 'One row: a 33 mm icon, a 200 mm phrase and two 33 mm digits, at the real modules’ proportions. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'knock', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['work', 'Working'], ['away', 'Away'], ['home', 'At home'], ['pat', 'Sequences']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: 'The icon and phrase drums list the states in the same order, with colour flaps for a green or red row and open slots for a builder\'s own states. The digit drum repeats the hours and quarter-hour minutes three times round. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
