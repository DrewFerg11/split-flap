// "Assemble a module": the steps, as data, and what the scene looks like at any moment of a step.
// No three.js here: the player (assembly-player.js) draws whatever evaluate() returns, and the tests check
// the data in Node. Positions are module coordinates (see module-data.js); "on: 'drum'" means coordinates
// on the drum, which turn with it.
//
// Adding a step: give it a title, the instruction text, what it needs, a camera (or `cameras`, a list of
// { at, ...camera } the view moves through), the parts already in place (`placed`), the parts it adds
// (`adds`, highlighted while it plays), parts lying beside the module (`aside`: id → offset), the wires
// (`wires`: plugs' starting distance out of their housings, how much the cable sags, and `loop`, the slack
// looped through the board bay), how long it runs
// and a timeline of actions:
//   move     a part (or the magnet) from an offset to another, along a straight line or `path` of points;
//            a part can have several, one after another: each starts once the last has finished, from
//            where it ended (the tests check this, so a part never jumps)
//   turn     the drum forward to an angle (drum angles in flap steps from rest)
//   flaps    flaps going in one by one at a station, the drum turning a step between them
//   glue     drops of glue appearing at points
//   clamp    clamps coming in, closing, holding, opening and going away
//   screw    screws turning as they drive in along their axis
//   plug     a cable's plug pushed into its connector on the board
//   slack    the cables' slack looped through the board bay, growing or tucked away (mm)
//   arrow    an arrow showing which way something goes
//   callout  a label with a leader line
import { FLAPS, STEP, REST, PIN_R, HALL, MAGNET_AT_REST, MARK_AT, BOARD, CONNECTORS, UNIT, flapDirection, boardYZ, ringedDrum, unitFaces, WIDE_KEY_AT } from './module-data.js';

const deg = (d) => (d * Math.PI) / 180;
const polar = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z];

// Parts the guide can show (the module model's part ids, plus the magnet inside the drum-flange), and
// the props it adds.
export const PART_IDS = ['enclosure', 'plate', 'retainer', 'retainerScrews', 'nuts', 'tabScrews', 'tabScrewBottom', 'boardScrew',
  'motor', 'hall', 'board', 'cap', 'drumFlange', 'rotor', 'wires', 'drum', 'flaps', 'magnet',
  // the 5U's own parts
  'drumRing', 'endCap', 'endCapScrews', 'endCapScrewBottom'];
export const PROP_IDS = ['glueDrum', 'glueMagnet', 'glueCap', 'clamp'];

// The guide's flaps are numbered 1–52 in drum order (unitFaces); flap 1 goes in at the marks.
export const ITEMS = unitFaces(1);

// Flaps go in at the top of the drum. Turning the drum forward one step brings the next pin hole there.
// At the start the blank's hole (the marks) is at the station: the drum is 13 steps back from rest.
export const STATION = MARK_AT + 13 * STEP; // just past straight up
const START_STEPS = -13;

// Drum marks and the magnet, on the drum, at rest.
const MARK_FLANGE = polar(18.25, MARK_AT, 7.1);
const MARK_DRUM = polar(18.25, MARK_AT, 40.7);
const MAGNET = polar(HALL.r, MAGNET_AT_REST, 7.39);

// The board, motor and hall sensor lie to the right of the module, off the motor side, while they are
// wired up (step 5): each the same distance out from where it goes, so all three come straight in along
// the axis, and the board lines up with the bay it slides into (step 7).
const ASIDE = [0, 0, -60];
// The drum goes in from the far side. The motor shaft's tip meets the hub's bore (from z 36.87 on the 1U)
// with the drum this far out; it turns forward to line the D-bore up with the shaft's flat, then goes home.
export const SHAFT_TIP = 41.1;
const SHAFT_MEETS_HUB = SHAFT_TIP - 36.87 + 0.2;
const DRUM_IN_TURN = 9; // flap steps, about 62°
const add3 = (a, b) => a.map((v, i) => v + b[i]);
/** The middle of a seated plug in J3 or J5, with the board aside (module coordinates). */
function plugAt(ref) {
  const c = CONNECTORS[ref];
  const [y, z0] = boardYZ(c.pins[0].bx, c.pins[0].by), z1 = boardYZ(c.pins.at(-1).bx, c.pins[0].by)[1];
  return add3([BOARD.x + c.height - 2 + c.plug, y, (z0 + z1) / 2], ASIDE);
}

// The first two flaps go in slowly, at the pace to follow; from the third the flaps speed up, and from
// the fifth on they all go in the same way at full speed.
export const SLOW_FLAPS = 2, FULL_SPEED_AT = 4;
/**
 * How long flap k takes, from `slow` (the first two) to `quick` (the fifth on), in even ratios between.
 * Optionally quicker still (`fast`) from flap `fastFrom` (0-based), and slowing again over the last
 * flaps (`last`, their times in order).
 */
export function flapDuration(k, slow, quick, { first = slow, fast = quick, fastFrom = FLAPS, last = [] } = {}) {
  if (k >= FLAPS - last.length) return last[k - (FLAPS - last.length)];
  if (k === 0) return first;
  if (k < SLOW_FLAPS) return slow;
  if (k >= fastFrom) return fast;
  if (k >= FULL_SPEED_AT) return quick;
  return slow * (quick / slow) ** ((k - SLOW_FLAPS + 1) / (FULL_SPEED_AT - SLOW_FLAPS + 1));
}
/** A flap step's schedule: each flap's start, its time going in, and the drum's turn after it. */
function flapTimes(slow, quick, insertShare, more) {
  let t = 0.8;
  return Array.from({ length: FLAPS }, (_, k) => {
    const dur = flapDuration(k, slow, quick, more);
    const slot = { start: t, insert: dur * insertShare, turn: dur * (1 - insertShare) };
    t += dur;
    return slot;
  });
}
// Schedule for step 3: the first two flaps slowly, speeding up to full speed by the fifth.
const FLAP_TIMES = flapTimes(4.5, 0.18, 0.7);
const FLAPS_END = FLAP_TIMES.at(-1).start + FLAP_TIMES.at(-1).insert + FLAP_TIMES.at(-1).turn;

// When every flap is in: the drum turns once round and on to rest with the flaps hanging as they fell in,
// then (the drum still) they fall into place to show flap 1 at the front, as on the finished module.
const FILLED = { turn: 6, settle: 1.6, done: 2, get duration() { return 0.4 + this.turn + 0.2 + this.settle + this.done; } };
function filled(end, start, done, anchor) {
  const settleAt = end + 0.4 + FILLED.turn + 0.2;
  return [
    { type: 'turn', from: start + FLAPS, to: 2 * FLAPS, start: end + 0.4, dur: FILLED.turn },
    { type: 'settle', start: settleAt, dur: FILLED.settle },
    { type: 'callout', text: done, anchor, on: 'drum', start: settleAt + FILLED.settle, dur: FILLED.done },
  ];
}
// The stages a 1U flap goes in by, as fractions of its time (see flapPose).
export const FLAP_STAGES = { approach: 0, release: 0.42, forward: 0.66 };

// ---- the 1U -----------------------------------------------------------------------------------------
export const STEPS = [
  {
    id: 'drum',
    title: 'Glue the drum-flange to the drum',
    text: 'The drum is printed in two parts: the drum and the drum-flange. Put a few small drops of superglue on the drum’s near end, round the key. Press the drum-flange on: the key fits it one way only, and the marks on the two parts line up. Clamp it until the glue has set, then take the clamps off.',
    parts: ['Drum', 'Drum-flange'],
    tools: ['2 small spring clamps'],
    consumables: ['Superglue (cyanoacrylate)'],
    camera: { dir: [0.5, 0.42, 0.76], target: [0, 2, 8], distance: 185 },
    drum: START_STEPS,
    placed: ['drum'],
    adds: ['drumFlange'],
    duration: 10.5,
    timeline: [
      { type: 'glue', id: 'glueDrum', start: 0.3, dur: 1.4, hideAt: 4.4,
        points: [0, 1, 2, 3, 4].map((i) => polar(14.6, MARK_AT + deg(36 + 72 * i), 8.85)), on: 'drum' },
      { type: 'move', part: 'drumFlange', from: [0, 0, -34], to: [0, 0, 0], start: 1.8, dur: 2.6 },
      { type: 'arrow', from: [0, 26, -28], to: [0, 26, -6], start: 1.8, dur: 2.6 },
      { type: 'callout', text: 'Line up the marks', anchor: MARK_FLANGE, on: 'drum', start: 2.2, dur: 3.4 },
      { type: 'clamp', id: 'clamp', start: 5.0, dur: 4.6 },
      { type: 'callout', text: 'Clamp until the glue sets', anchor: [0, -26, 24], start: 6.0, dur: 2.6 },
    ],
  },
  {
    id: 'magnet',
    title: 'Glue the magnet into the drum-flange',
    text: 'Put a drop of superglue in the round pocket on the drum-flange’s outer face and press the Ø3 × 1 mm magnet in, flush or just below the face. Per the A3144 datasheet, the hall sensor switches when a south pole faces it, so the magnet goes in south pole out, toward the motor wall and the hall sensor. Tip: a simple jig that holds a magnet with its south face marked makes the orientation quick to check and repeatable.',
    parts: ['Drum with drum-flange', 'Ø3 × 1 mm magnet'],
    tools: [],
    consumables: ['Superglue (cyanoacrylate)'],
    camera: { dir: [0.92, 0.32, 0.22], target: [0, 10, 8], distance: 95 },
    drum: START_STEPS,
    placed: ['drum', 'drumFlange'],
    adds: ['magnet'],
    duration: 7,
    timeline: [
      { type: 'glue', id: 'glueMagnet', start: 0.3, dur: 1.0, hideAt: 3.6, points: [polar(HALL.r, MAGNET_AT_REST, 7.6)], on: 'drum' },
      { type: 'move', part: 'magnet', from: [0, 0, -16], to: [0, 0, 0], start: 1.4, dur: 2.2 },
      { type: 'arrow', from: polar(HALL.r + 6, MAGNET_AT_REST, -14), to: polar(HALL.r + 6, MAGNET_AT_REST, 4), on: 'drum', start: 1.4, dur: 2.2 },
      { type: 'callout', text: 'South pole faces out, toward the hall sensor', anchor: MAGNET, on: 'drum', start: 1.6, dur: 5.4 },
    ],
  },
  {
    id: 'flaps',
    title: 'Add the flaps in order',
    text: 'Start with flap 1 at the marks on the drum and the drum-flange (on a real drum, that is the blank). Hold it straight out from the drum and bow it a little, so both its tabs draw in between the drum’s end walls; line them up with the marked holes and let the bow out, and the tabs spring into the holes. Lay the flap forward, out of the way. Turn the drum forward one hole and add flap 2, then 3, 4 and so on round the drum, in drum order. Keep them in order: the firmware counts flaps from the blank, so one flap out of place shifts every character after it.',
    parts: ['Drum assembly', '52 flaps, in drum order'],
    tools: [],
    consumables: [],
    camera: { dir: [-0.42, 0.56, 0.72], target: [0, 6, 24], distance: 175 },
    drum: START_STEPS,
    placed: ['drum', 'drumFlange', 'magnet'],
    adds: ['flaps'],
    duration: FLAPS_END + FILLED.duration,
    timeline: [
      { type: 'flaps', schedule: FLAP_TIMES, arrows: 3,
        callouts: [0, 1, 2].map((k) => `Flap ${ITEMS[k]}`), // flap 0's are its stages, below
        stages: [
          { from: FLAP_STAGES.approach, text: 'Flap 1, straight out, bowed: both tabs draw in', z: 24 },
          { from: FLAP_STAGES.release, text: 'Let the bow out: the tabs spring into the marked holes', z: 24 },
          { from: FLAP_STAGES.forward, text: 'Lay it forward, out of the way of the next', z: 24 },
        ] },
      { type: 'callout', text: 'In order: the firmware counts from the blank', anchor: [0, -24, 24], start: FLAP_TIMES[FULL_SPEED_AT].start, dur: 5 },
      ...filled(FLAPS_END, START_STEPS, 'Done: flap 1 at the front', polar(18.25, MARK_AT, 40.7)),
    ],
  },
  {
    id: 'cap',
    title: 'Glue the socket cap onto the motor boss',
    text: 'Set the finished drum aside. Inside the enclosure, put a few small drops of superglue on the end of the motor boss, between its two slots, and press the socket cap on from the open side. Its two keys are different widths, so it only fits one way.',
    parts: ['Enclosure', 'Socket cap'],
    tools: [],
    consumables: ['Superglue (cyanoacrylate)'],
    camera: { dir: [-0.72, 0.45, 0.53], target: [0, 2, 26], distance: 175 },
    drum: 0,
    placed: ['enclosure'],
    adds: ['cap'],
    duration: 7,
    timeline: [
      { type: 'glue', id: 'glueCap', start: 0.3, dur: 1.2, hideAt: 4.2, points: [40, 140, 220, 320].map((a) => polar(8.6, deg(a), 30.95)) },
      { type: 'move', part: 'cap', from: [0, 0, 30], to: [0, 0, 0], start: 1.6, dur: 2.6 },
      { type: 'arrow', from: [0, 16, 64], to: [0, 16, 40], start: 1.6, dur: 2.6 },
      { type: 'callout', text: 'Two keys: it fits one way', anchor: [-7.3, 0, 30.2], start: 2.0, dur: 5.0 },
    ],
  },
  {
    id: 'wire',
    title: 'Wire the motor and the hall sensor to the board',
    text: 'With the board beside the module, plug the motor’s six-wire lead into J3 (a 6-way JST ZH) and the hall sensor’s three wires into J5 (a 3-way JST PH). Each plug fits one way: pin 1 to pin 1. J3 carries the motor and its encoder (motor out 1, ground, encoder A and B, 3.3 V, motor out 2); J5 the hall sensor (output, ground, 12 V).',
    parts: ['Module board', 'N20 motor with its 6-wire lead', 'A3144 hall sensor with its 3 wires'],
    tools: [],
    consumables: [],
    camera: { dir: [0.5, 0.42, 0.76], target: [-20, -12, -32], distance: 200 },
    drum: 0,
    placed: ['enclosure', 'cap'],
    adds: ['wires'],
    aside: { board: ASIDE, motor: ASIDE, hall: ASIDE },
    wires: { plugOut: { J3: 12, J5: 12 }, sag: 3 },
    duration: 8,
    timeline: [
      { type: 'plug', connector: 'J3', from: 12, to: 0, start: 0.8, dur: 2.2 },
      { type: 'arrow', from: add3(plugAt('J3'), [26, 4, 0]), to: add3(plugAt('J3'), [8, 4, 0]), start: 0.8, dur: 2.2 },
      { type: 'callout', text: 'J3: motor and encoder, 6-way ZH', anchor: add3(plugAt('J3'), [4, 0, 0]), start: 1.0, dur: 7 },
      { type: 'plug', connector: 'J5', from: 12, to: 0, start: 3.6, dur: 2.2 },
      { type: 'arrow', from: add3(plugAt('J5'), [26, 4, 0]), to: add3(plugAt('J5'), [8, 4, 0]), start: 3.6, dur: 2.2 },
      { type: 'callout', text: 'J5: hall sensor, 3-way PH', anchor: add3(plugAt('J5'), [4, 0, 0]), start: 3.8, dur: 4.2 },
    ],
  },
  {
    id: 'motor',
    title: 'Fit the motor and the hall sensor',
    text: 'Let the socket cap’s glue set first. Then slide the motor into its pocket from the motor side, gearbox first, until its encoder board sits in the wall and the shaft comes out through the socket cap. Press the hall sensor into its pocket in the wall, its flat face toward the drum. Leave the board where it is for now.',
    parts: ['Motor and hall sensor, wired to the board'],
    tools: [],
    consumables: [],
    camera: { dir: [0.86, 0.34, 0.38], target: [12, -4, 2], distance: 240 },
    drum: 0,
    placed: ['enclosure', 'cap', 'wires'],
    adds: ['motor', 'hall'],
    aside: { board: ASIDE },
    wires: { sag: 2 },
    duration: 9,
    timeline: [
      { type: 'move', part: 'motor', from: ASIDE, to: [0, 0, 0], start: 0.3, dur: 5.2 },
      { type: 'arrow', from: [0, 0, -46], to: [0, 0, -14], start: 3.8, dur: 1.7 },
      { type: 'callout', text: 'Gearbox first, from the motor side', anchor: [0, 6, -6], start: 4.0, dur: 2.2 },
      { type: 'move', part: 'hall', from: ASIDE, to: [0, 0, 0], start: 4.6, dur: 4.0 },
      { type: 'callout', text: 'Hall sensor: flat face toward the drum', anchor: [-1.4, -12.9, 5.4], start: 7.2, dur: 1.8 },
    ],
  },
  {
    id: 'board',
    title: 'Slide the board in',
    text: 'The board is still behind the motor wall, in line with the board bay, its parts toward the flaps. Push the wires’ slack through the bay so it sticks out of the far side. Slide the board into its slots from the motor side, laying the wires into their channels in the motor wall as it goes in. Drive the M3 × 8 countersunk screw through the back wall to hold the board in its slots. Then turn the module round and, from the far side, push the slack into the open space above or below the board in the bay. Each wire behaves a little differently, so take it slowly.',
    parts: ['Module board, wired to the motor and the hall sensor', 'M3 × 8 countersunk screw'],
    tools: ['Phillips screwdriver, size 1 (PH1)'],
    consumables: [],
    cameras: [
      { at: 0, dir: [-0.82, 0.34, -0.46], target: [-30, -14, 40], distance: 190 },
      { at: 4.2, dir: [0.7, 0.36, -0.62], target: [-36, -10, -14], distance: 200 },
      { at: 9.4, dir: [0.3, 0.45, -0.84], target: [-46, 10, 18], distance: 150 },
      { at: 14.2, dir: [-0.82, 0.34, -0.46], target: [-30, -14, 40], distance: 170 },
    ],
    drum: 0,
    placed: ['enclosure', 'cap', 'wires', 'motor', 'hall'],
    adds: ['board', 'boardScrew'],
    aside: { board: ASIDE },
    wires: { loop: 1 },
    duration: 19,
    timeline: [
      { type: 'slack', from: 1, to: 44, start: 0.8, dur: 2.8 },
      { type: 'arrow', from: [-31.5, -35, 34], to: [-31.5, -35, 54], start: 0.8, dur: 2.8 },
      { type: 'callout', text: 'Slack through the bay, out of the far side', anchor: [-30, -32, 50], start: 1.6, dur: 2.6 },
      { type: 'move', part: 'board', from: ASIDE, to: [0, 0, 0], start: 5.0, dur: 3.8 },
      { type: 'slack', from: 44, to: 58, start: 5.0, dur: 3.8 },
      { type: 'arrow', from: [-43, 24, -52], to: [-43, 24, -10], start: 5.0, dur: 3.8 },
      { type: 'callout', text: 'Board edges in the slots, from the motor side', anchor: [-42.8, 18, -2], start: 5.4, dur: 3.6 },
      { type: 'callout', text: 'Wires in their channels', anchor: [-31, -20, 0], start: 6.8, dur: 2.4 },
      { type: 'screw', part: 'boardScrew', from: [-16, 0, 0], to: [0, 0, 0], turns: 8, start: 9.9, dur: 3.8 },
      { type: 'callout', text: 'PH1: M3 × 8 through the back wall', anchor: [-47.96, 18.6, 17.6], start: 10.1, dur: 3.9 },
      { type: 'slack', from: 58, to: 0, start: 15.0, dur: 3.2 },
      { type: 'arrow', from: [-31.5, -35, 66], to: [-31.5, -35, 46], start: 15.0, dur: 3.2 },
      { type: 'callout', text: 'Tuck the slack above or below the board', anchor: [-30, -32, 41], start: 15.2, dur: 3.8 },
    ],
  },
  {
    id: 'retainer',
    title: 'Bolt on the retainer bar',
    text: 'Drop the two M3 nuts into the hex traps on the inside face of the motor wall, above and below the motor. Put the retainer bar on from the motor side: its strap goes over the motor, its arms over the wire slot and the leads’ channel, holding the wires down where step 7 laid them, and its pad behind the hall sensor. Drive the two M3 × 6 countersunk screws through it into the nuts until it is snug. It sits a little inside the wall’s face.',
    parts: ['2 × M3 hex nut', 'Retainer bar', '2 × M3 × 6 countersunk screw'],
    tools: ['Phillips screwdriver, size 1 (PH1)'],
    consumables: [],
    cameras: [
      { at: 0, dir: [-0.78, 0.36, 0.52], target: [-8, -4, 6], distance: 150 },
      { at: 3.6, dir: [0.86, 0.3, 0.42], target: [-10, -4, 0], distance: 150 },
    ],
    drum: 0,
    placed: ['enclosure', 'cap', 'wires', 'motor', 'hall', 'board', 'boardScrew'],
    adds: ['nuts', 'retainer', 'retainerScrews'],
    wires: {},
    duration: 12,
    timeline: [
      { type: 'move', part: 'nuts', from: [0, 0, 22], to: [0, 0, 0], start: 0.4, dur: 2.2 },
      { type: 'arrow', from: [-9.52, 21, 26], to: [-9.52, 21, 10], start: 0.4, dur: 2.2 },
      { type: 'callout', text: 'Nuts into the hex traps, inside', anchor: [-9.52, 12.3, 6.8], start: 0.6, dur: 3.0 },
      { type: 'move', part: 'retainer', from: [0, 0, -26], to: [0, 0, 0], start: 4.4, dur: 2.0 },
      { type: 'arrow', from: [-9.52, 22, -28], to: [-9.52, 22, -6], start: 4.4, dur: 2.0 },
      { type: 'screw', part: 'retainerScrews', from: [0, 0, -16], to: [0, 0, 0], turns: 8, start: 6.8, dur: 4.4 },
      { type: 'callout', text: 'PH1 screwdriver: M3 × 6 into the nuts', anchor: [-9.52, -23.73, 0.2], start: 7.0, dur: 5.0 },
    ],
  },
  {
    id: 'drumIn',
    title: 'Put the drum in',
    text: 'From the open far side, slide the finished drum in, drum-flange first, so its inner tube goes over the motor boss. The flaps slot in round it. When the hub at the far end meets the motor shaft, turn the drum forward until its D-shaped bore lines up with the flat on the shaft, then push it home. It is a push fit: the drum stays on by itself. The flaps rest against the flap wall and ride it as the drum turns; the wall keeps them lined up. Which flap shows now depends on where the motor shaft stopped, which you can’t set: don’t try to turn the drum or the shaft by hand once it is on.',
    parts: ['Drum with its flaps'],
    tools: [],
    consumables: [],
    cameras: [
      { at: 0, dir: [-0.62, 0.42, 0.66], target: [0, 0, 36], distance: 250 },
      { at: 4.4, dir: [-0.9, 0.3, 0.3], target: [0, 12, 41], distance: 120 }, // above the hub, so labels clear it
    ],
    drum: -DRUM_IN_TURN,
    placed: ['enclosure', 'cap', 'wires', 'motor', 'hall', 'board', 'boardScrew', 'nuts', 'retainer', 'retainerScrews'],
    adds: ['drum', 'drumFlange', 'magnet', 'flaps'],
    wires: {},
    duration: 11,
    timeline: [
      { type: 'move', part: 'rotor', from: [0, 0, 80], to: [0, 0, SHAFT_MEETS_HUB], start: 0.5, dur: 3.4 },
      { type: 'move', part: 'drumFlange', from: [0, 0, 80], to: [0, 0, SHAFT_MEETS_HUB], start: 0.5, dur: 3.4 },
      { type: 'arrow', from: [0, 0, 112], to: [0, 0, 90], start: 0.5, dur: 3.4 },
      { type: 'callout', text: 'Drum-flange first, over the motor boss', anchor: [0, -24, 46], start: 1.0, dur: 3.0 },
      { type: 'turn', from: -DRUM_IN_TURN, to: 0, start: 4.8, dur: 2.8 },
      { type: 'arrow', from: polar(27, deg(110), 48), to: polar(27, deg(70), 48), start: 4.8, dur: 2.8 },
      { type: 'callout', text: 'Turn it forward until the D-bore meets the shaft’s flat', anchor: [0, 0, 41.1], start: 5.0, dur: 2.8 },
      { type: 'move', part: 'rotor', from: [0, 0, SHAFT_MEETS_HUB], to: [0, 0, 0], start: 8.0, dur: 1.4 },
      { type: 'move', part: 'drumFlange', from: [0, 0, SHAFT_MEETS_HUB], to: [0, 0, 0], start: 8.0, dur: 1.4 },
      { type: 'callout', text: 'Push it home: a push fit', anchor: [0, 0, 40.7], start: 8.2, dur: 2.8 },
    ],
  },
];

// ---- the 5U -----------------------------------------------------------------------------------------
// Its own drum steps (the two halves glued with the drum-ring between them, the magnet, the flaps in stages),
// the 1U's enclosure steps, then the drum goes in and the end cap goes on. The drum's part ids follow the 1U's:
// drumFlange is drum-near (the half with the magnet) and drum is drum-far; drumRing and the end cap are its own.
const W = ringedDrum(5), WIDE_FAR = 5 * UNIT, WIDE_MIDDLE = W.ring[0];
// The stages a wide flap goes in by, as fractions of its time (see wideFlapPose).
export const WIDE_STAGES = { tab: 0, middle: 0.16, turn: 0.32, bow: 0.46, lower: 0.56, slot: 0.64, flip: 0.74 };
const WIDE_START = START_STEPS;
const wideName = (k) => unitFaces(5)[k];
// The first two flaps slowly, each in its stages, speeding up to full speed by the fifth.
// From the tenth flap quicker still, and the last two slowing again so the drum filling up shows.
// The first flap takes its time: each stage moves, then holds with its label up (see holdStages).
export const WIDE_PACE = { first: 34, slow: 10, quick: 0.5, fast: 0.22, fastFrom: 9, last: [2, 5] };
export const STAGE_MOTION = 0.5; // share of each of the first flap's stages spent moving; the rest holds
const WIDE_FLAP_TIMES = flapTimes(WIDE_PACE.slow, WIDE_PACE.quick, 0.82, WIDE_PACE);
/** When the first flap reaches a stage (seconds into the step). */
const WIDE_STAGE_ORDER = ['tab', 'middle', 'turn', 'bow', 'lower', 'slot', 'flip'];
const WIDE_STAGE_AT = (stage) => WIDE_FLAP_TIMES[0].start + (WIDE_FLAP_TIMES[0].insert * WIDE_STAGE_ORDER.indexOf(stage)) / WIDE_STAGE_ORDER.length;
const WIDE_FLAPS_END = WIDE_FLAP_TIMES.at(-1).start + WIDE_FLAP_TIMES.at(-1).insert + WIDE_FLAP_TIMES.at(-1).turn;
const WIDE_MAGNET = polar(HALL.r, MAGNET_AT_REST, W.nearDisc[0] + 0.29);
// The drum goes in from the far side and stops where the motor shaft's tip meets drum-near's hub.
const WIDE_MEETS_HUB = SHAFT_TIP - W.hub + 0.2;
const WIDE_OUT = WIDE_FAR + 10; // fully clear of the far end and its lugs, 8 long
const ENCLOSURE_STEPS = (ids) => STEPS.filter((st) => ids.includes(st.id));
/** One of the 1U's steps, by id. */
function step1U(id) {
  const found = STEPS.find((st) => st.id === id);
  if (!found) throw new Error('no step ' + id);
  return found;
}

export const WIDE_STEPS = [
  {
    id: 'wideDrum',
    title: 'Glue the drum together',
    text: 'The drum is two halves, drum-near and drum-far, with the drum-ring between them. Slide the drum-ring onto drum-far’s square plug. Put a little superglue on the end of the plug, then push it into drum-near’s square socket. One corner of the square is cut off, so it only goes together one way, and the marks on drum-near, the drum-ring and drum-far line up. Clamp it until the glue has set, then take the clamps off.',
    parts: ['Drum-near', 'Drum-ring', 'Drum-far'],
    tools: ['2 clamps'],
    consumables: ['Superglue (cyanoacrylate)'],
    cameras: [
      { at: 0, dir: [0.45, 0.5, 0.74], target: [0, 2, WIDE_MIDDLE - 15], distance: 380 },
      { at: 8.6, dir: [0.45, 0.5, 0.74], target: [0, 2, WIDE_MIDDLE], distance: 360 },
    ],
    drum: WIDE_START,
    placed: ['drum'],
    adds: ['drumRing', 'drumFlange'],
    duration: 15,
    timeline: [
      { type: 'move', part: 'drumRing', from: [0, 0, -50], to: [0, 0, 0], start: 0.4, dur: 2.4 },
      { type: 'callout', text: 'Drum-ring onto the square plug', anchor: polar(W.ringR, MARK_AT, W.ring[0]), on: 'drum', start: 0.8, dur: 2.6 },
      { type: 'glue', id: 'glueDrum', start: 3.2, dur: 1.2, hideAt: 6.6,
        points: [0, 1, 2, 3].map((i) => polar(W.plugHalf + 0.2, WIDE_KEY_AT + deg(45 + 90 * i), W.plug[0] + 3.5)), on: 'drum' },
      { type: 'move', part: 'drumFlange', from: [0, 0, -60], to: [0, 0, 0], start: 4.4, dur: 3.0 },
      { type: 'arrow', from: [0, 28, -50], to: [0, 28, -10], start: 4.4, dur: 3.0 },
      { type: 'callout', text: 'One corner cut off: one way only. Line up the three marks', anchor: polar(W.ringR, MARK_AT, W.ring[0]), on: 'drum', start: 5.0, dur: 3.6 },
      { type: 'clamp', id: 'clamp', start: 9.0, dur: 5.6 },
      { type: 'callout', text: 'Clamp until the glue sets', anchor: [0, -26, WIDE_MIDDLE], start: 10.0, dur: 3.0 },
    ],
  },
  {
    id: 'magnet',
    title: 'Glue the magnet into drum-near',
    text: 'Put a drop of superglue in the round pocket on drum-near’s outer face and press the Ø3 × 1 mm magnet in, flush or just below the face. As on the 1U, the magnet goes in south pole out, toward the motor wall and the hall sensor (per the A3144 datasheet, the sensor switches when a south pole faces it).',
    parts: ['Drum', 'Ø3 × 1 mm magnet'],
    tools: [],
    consumables: ['Superglue (cyanoacrylate)'],
    camera: { dir: [0.92, 0.32, 0.22], target: [0, 10, 8], distance: 95 },
    drum: WIDE_START,
    placed: ['drum', 'drumRing', 'drumFlange'],
    adds: ['magnet'],
    duration: 7,
    timeline: [
      { type: 'glue', id: 'glueMagnet', start: 0.3, dur: 1.0, hideAt: 3.6, points: [polar(HALL.r, MAGNET_AT_REST, W.nearDisc[0] + 0.5)], on: 'drum' },
      { type: 'move', part: 'magnet', from: [0, 0, -16], to: [0, 0, 0], start: 1.4, dur: 2.2 },
      { type: 'arrow', from: polar(HALL.r + 6, MAGNET_AT_REST, -14), to: polar(HALL.r + 6, MAGNET_AT_REST, 4), on: 'drum', start: 1.4, dur: 2.2 },
      { type: 'callout', text: 'South pole faces out, toward the hall sensor', anchor: WIDE_MAGNET, on: 'drum', start: 1.6, dur: 5.4 },
    ],
  },
  {
    id: 'flaps',
    title: 'Add the flaps in order',
    text: 'Start with flap ONE at the marks (on a real drum, that is the blank). Hold it straight out from the drum, tilted so its far end is up, and put its near tab into the marked hole in drum-near first. Then seat the middle: the knuckle goes into the drum-ring’s keyhole. Turn the flap 90° backwards: its far end now rests on drum-far’s wall. Bow the far half of the flap up a little, keeping the far tab level: the bow pulls the tab in, clear of the wall, in line with the hole. Let the bow out and the tab slides into drum-far’s hole. Then rotate the flap 180° to the front, out of the way, to make room for the next. Turn the drum forward one hole and add flap TWO, then THREE, FOUR and so on round the drum, in drum order. With every flap in, turn the drum once round and on to rest: the flaps fall into place, flap ONE at the front.',
    parts: ['Drum', '52 flaps, in drum order'],
    tools: [],
    consumables: [],
    cameras: [
      // The first flap: its near tab close up; the whole flap as the middle seats; the far end close up
      // as it turns and its tab goes in; the whole drum as it is pushed over and for the rest.
      { at: 0, dir: [-0.3, 0.6, 0.74], target: [0, 14, 24], distance: 150 },
      { at: WIDE_STAGE_AT('middle') - 0.2, dir: [-0.42, 0.56, 0.72], target: [0, 6, WIDE_MIDDLE], distance: 340 },
      { at: WIDE_STAGE_AT('turn') - 0.2, dir: [-0.55, 0.66, 0.5], target: [0, 18, WIDE_FAR - 12], distance: 140 },
      // From low at the side, the flap's edge on: the bow arching up and the far tab coming in. Aimed above
      // the flap, so the labels sit below it.
      { at: WIDE_STAGE_AT('bow') - 0.2, dir: [-0.3, 0.16, 0.94], target: [-8, 36, WIDE_FAR - 43], distance: 150 },
      { at: WIDE_STAGE_AT('flip'), dir: [-0.42, 0.56, 0.72], target: [0, 6, WIDE_MIDDLE], distance: 340 },
    ],
    drum: WIDE_START,
    placed: ['drum', 'drumRing', 'drumFlange', 'magnet'],
    adds: ['flaps'],
    duration: WIDE_FLAPS_END + FILLED.duration,
    timeline: [
      { type: 'flaps', schedule: WIDE_FLAP_TIMES, arrows: 3, at: 60, hold: true,
        callouts: [0, 1, 2].map((k) => `Flap ${wideName(k)}`), // flap 0's are its stages, below
        stages: [
          { from: WIDE_STAGES.tab, text: 'Flap ONE, tilted: near tab into the marked hole first', z: 12 },
          { from: WIDE_STAGES.middle, text: 'Then the middle: the knuckle into the drum-ring', z: W.ring[0] },
          { from: WIDE_STAGES.turn, text: 'Turn it 90° backwards: the far end rests on drum-far’s wall', z: W.farDisc[0] - 6 },
          { from: WIDE_STAGES.bow, text: 'Bow the far half up: the tab stays level and comes in, clear of the wall', z: WIDE_FAR - 48 },
          { from: WIDE_STAGES.lower, text: 'Lower the tab into line with drum-far’s hole', z: WIDE_FAR - 48 },
          { from: WIDE_STAGES.slot, text: 'Let the bow out: the tab slides into drum-far’s hole', z: WIDE_FAR - 48 },
          { from: WIDE_STAGES.flip, text: 'Rotate it 180° to the front, out of the way of the next', z: WIDE_MIDDLE },
        ] },
      { type: 'callout', text: 'In order: the firmware counts from the blank', anchor: [0, -24, WIDE_MIDDLE], start: WIDE_FLAP_TIMES[FULL_SPEED_AT].start, dur: 5 },
      ...filled(WIDE_FLAPS_END, WIDE_START, 'Done: flap ONE at the front', polar(18.25, MARK_AT, W.farDisc[1])),
    ],
  },
  // Seen from lower down than the 1U: the top wall is longer and would hide the motor boss.
  { ...step1U('cap'), camera: { dir: [-0.8, 0.06, 0.52], target: [0, 15, 34], distance: 175 } },
  ...ENCLOSURE_STEPS(['wire', 'motor']),
  {
    // As the 1U's, but the slack goes on into the hollow middle past the board bay, where the back wall has
    // an opening to reach it through.
    ...step1U('board'),
    text: 'The board is still behind the motor wall, in line with the board bay, its parts toward the flaps. Push the wires’ slack through the bay so it goes on into the hollow middle of the enclosure. Slide the board into its slots from the motor side, laying the wires into their channels in the motor wall as it goes in. Drive the M3 × 8 countersunk screw through the back wall to hold the board in its slots. Then, through the opening in the back wall, push the slack into the open space above or below the board. Each wire behaves a little differently, so take it slowly.',
    cameras: [
      { at: 0, dir: [0.45, 0.3, -0.84], target: [-46, -12, 40], distance: 230 },
      { at: 4.2, dir: [0.7, 0.36, -0.62], target: [-36, -10, -14], distance: 200 },
      { at: 9.4, dir: [0.3, 0.45, -0.84], target: [-46, 10, 18], distance: 150 },
      { at: 14.2, dir: [0.45, 0.3, -0.84], target: [-46, -12, 50], distance: 200 },
    ],
    timeline: step1U('board').timeline.map((a) => {
      if (a.type !== 'callout' || !/slack|far side/i.test(a.text)) return a;
      return a.text.startsWith('Tuck')
        ? { ...a, text: 'Through the opening: tuck the slack above or below the board', anchor: [-46, -13, 52] }
        : { ...a, text: 'Slack through the bay, into the hollow middle', anchor: [-46, -13, 50] };
    }),
  },
  {
    ...step1U('retainer'),
    cameras: [{ at: 0, dir: [-0.82, 0.02, 0.5], target: [-8, 0, 8], distance: 150 }, ...step1U('retainer').cameras.slice(1)],
  },
  {
    id: 'drumIn',
    title: 'Put the drum in',
    text: 'From the open far end, slide the finished drum in, drum-near first, so its tube goes over the motor boss. The flaps slot in round it. When drum-near’s hub meets the motor shaft, turn the drum forward until its D-shaped bore lines up with the flat on the shaft, then push it home. It is a push fit. The flaps rest against the flap wall and ride it as the drum turns; the wall keeps them lined up. Which flap shows depends on where the motor shaft stopped: don’t try to turn the drum or the shaft by hand once it is on.',
    parts: ['Drum with its flaps'],
    tools: [],
    consumables: [],
    cameras: [
      { at: 0, dir: [-0.62, 0.42, 0.66], target: [0, 0, 150], distance: 560 },
      { at: 5.4, dir: [-0.72, 0.4, 0.56], target: [0, 8, WIDE_FAR - 8], distance: 230 },
    ],
    drum: -DRUM_IN_TURN,
    placed: ['enclosure', 'cap', 'wires', 'motor', 'hall', 'board', 'boardScrew', 'nuts', 'retainer', 'retainerScrews'],
    adds: ['drum', 'drumRing', 'drumFlange', 'magnet', 'flaps'],
    wires: {},
    duration: 12,
    timeline: [
      ...['rotor', 'drumRing', 'drumFlange'].flatMap((part) => [
        { type: 'move', part, from: [0, 0, WIDE_OUT], to: [0, 0, WIDE_MEETS_HUB], start: 0.5, dur: 4.4 },
        { type: 'move', part, from: [0, 0, WIDE_MEETS_HUB], to: [0, 0, 0], start: 9.0, dur: 1.4 },
      ]).sort((a, b) => a.start - b.start),
      { type: 'arrow', from: [0, 0, WIDE_FAR + 62], to: [0, 0, WIDE_FAR + 37], start: 0.5, dur: 4.4 },
      { type: 'callout', text: 'Drum-near first, over the motor boss', anchor: [0, -24, 120], start: 1.2, dur: 3.6 },
      { type: 'turn', from: -DRUM_IN_TURN, to: 0, start: 5.8, dur: 2.8 },
      { type: 'arrow', from: polar(27, deg(110), WIDE_FAR + 9), to: polar(27, deg(70), WIDE_FAR + 9), start: 5.8, dur: 2.8 },
      { type: 'callout', text: 'Turn it forward until the D-bore drops onto the shaft', anchor: polar(18, MARK_AT, W.farDisc[1] + WIDE_MEETS_HUB), start: 6.0, dur: 2.8 },
      { type: 'callout', text: 'Push it home: a push fit', anchor: [0, 0, W.farDisc[1]], start: 9.2, dur: 2.8 },
    ],
  },
  {
    id: 'endCap',
    title: 'Fit the end cap',
    text: 'Slide the end cap onto the far end: its pin goes into drum-far’s hollow end and holds it in line, and its pockets go over the three lugs. Drive the three M3 × 8 countersunk screws through the end cap into the lugs, two from the top and one from below.',
    parts: ['End cap', '3 × M3 × 8 countersunk screw'],
    tools: ['Phillips screwdriver, size 1 (PH1)'],
    consumables: [],
    cameras: [
      { at: 0, dir: [-0.62, 0.42, 0.66], target: [-10, -2, WIDE_FAR - 3], distance: 250 },
      { at: 5.6, dir: [-0.55, 0.7, 0.45], target: [-10, 20, WIDE_FAR + 4], distance: 210 },
    ],
    drum: 0,
    placed: ['enclosure', 'cap', 'wires', 'motor', 'hall', 'board', 'boardScrew', 'nuts', 'retainer', 'retainerScrews', 'drum', 'drumRing', 'drumFlange', 'magnet', 'flaps'],
    adds: ['endCap', 'endCapScrews', 'endCapScrewBottom'],
    wires: {},
    duration: 12,
    timeline: [
      { type: 'move', part: 'endCap', from: [0, 0, 50], to: [0, 0, 0], start: 0.5, dur: 2.8 },
      { type: 'arrow', from: [-10, 40, WIDE_FAR + 62], to: [-10, 40, WIDE_FAR + 24], start: 0.5, dur: 2.8 },
      { type: 'callout', text: 'Pin into the drum’s hollow end; pockets over the lugs', anchor: [0, 0, WIDE_FAR + 9.6], start: 1.0, dur: 4.0 },
      { type: 'screw', part: 'endCapScrews', from: [0, 16, 0], to: [0, 0, 0], turns: 8, start: 6.0, dur: 4.0 },
      { type: 'screw', part: 'endCapScrewBottom', from: [0, -16, 0], to: [0, 0, 0], turns: 8, start: 6.0, dur: 4.0 },
      { type: 'callout', text: 'PH1: three M3 × 8 into the lugs', anchor: [15.5, 34, WIDE_FAR + 4.5], start: 6.2, dur: 5.4 },
    ],
  },
];

/** The steps for each size. */
export const STEPS_BY_SIZE = { 1: STEPS, 5: WIDE_STEPS };

export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Which of n stages a staged flap is in at time share u: each stage gets the same time. */
export const stageAt = (u, n) => Math.max(0, Math.min(n - 1, Math.floor(u * n)));
/**
 * A flap's progress (0–1) at time share u, staged: each stage (from one start in `starts` to the next, or
 * to 1) gets an equal share of the time; the flap moves through the stage in the first STAGE_MOTION of
 * it and holds for the rest.
 */
export function holdStages(u, starts) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const n = starts.length, i = stageAt(u, n), edges = [...starts, 1];
  return edges[i] + (edges[i + 1] - edges[i]) * Math.min(1, (u * n - i) / STAGE_MOTION);
}
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
/** Where along a straight line or a path of points a move is at progress t. */
function along(action, t) {
  const pts = action.path ? [action.from, ...action.path, action.to] : [action.from, action.to];
  const s = ease(t) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(s));
  return lerp3(pts[i], pts[i + 1], s - i);
}

/**
 * The scene at time t (seconds) into step i. Returns drum angle (in flap steps from rest), each part's
 * visibility, offset and highlight, the flaps (in place, going in, or not yet), props, arrows and callouts.
 */
export function evaluate(i, t, size = '1') {
  const steps = STEPS_BY_SIZE[size];
  const step = steps[i];
  const state = { drum: step.drum, parts: {}, flaps: [], props: {}, arrows: [], callouts: [] };
  for (const id of PART_IDS) state.parts[id] = { visible: false, offset: [0, 0, 0], highlight: false };
  for (const id of [...step.placed, ...step.adds]) state.parts[id].visible = true;
  for (const [id, offset] of Object.entries(step.aside || {})) Object.assign(state.parts[id], { visible: true, offset: [...offset] });
  const plugOut = { J3: step.wires?.plugOut?.J3 ?? 0, J5: step.wires?.plugOut?.J5 ?? 0 };
  let loop = step.wires?.loop;
  // The part being added is highlighted while the step plays; once it is done, it is just fitted.
  if (t < step.duration) for (const id of step.adds) state.parts[id].highlight = true;
  // Flaps already fitted in earlier steps sit in place; in this step they follow the flaps action.
  const before = steps.slice(0, i).some((s) => s.adds.includes('flaps'));
  state.flapMode = size === '1' ? 'flap' : 'wide';
  state.flapSettle = 1; // loaded wide flaps lie forward until a settle action lets them fall to rest
  state.flaps = Array.from({ length: FLAPS }, () => ({ state: before ? 'in' : 'out', progress: before ? 1 : 0 }));
  for (const id of PROP_IDS) state.props[id] = null;

  for (const a of step.timeline) {
    const p = a.dur ? clamp01((t - a.start) / a.dur) : t >= a.start ? 1 : 0;
    if (a.type === 'move') {
      // A part's first move sets where it starts; a later one takes over once it starts.
      const first = !step.timeline.some((b) => b.type === 'move' && b.part === a.part && b.start < a.start);
      if (first || t >= a.start) state.parts[a.part].offset = along(a, p);
    } else if (a.type === 'turn') {
      if (t >= a.start) state.drum = lerp(a.from, a.to, ease(p));
    } else if (a.type === 'glue') {
      state.props[a.id] = t < a.start || t >= a.hideAt ? null : { points: a.points, on: a.on, size: ease(p) };
    } else if (a.type === 'clamp') {
      // In, close, hold, open, out: fifths of its time, holding for two of them.
      const u = clamp01((t - a.start) / a.dur);
      if (u > 0 && u < 1) {
        const approach = u < 0.15 ? ease(u / 0.15) : u > 0.85 ? ease((1 - u) / 0.15) : 1;
        const closed = u < 0.15 ? 0 : u < 0.3 ? ease((u - 0.15) / 0.15) : u < 0.7 ? 1 : u < 0.85 ? ease((0.85 - u) / 0.15) : 0;
        state.props[a.id] = { approach, closed };
      }
    } else if (a.type === 'settle') {
      state.flapSettle = t >= a.start ? ease(p) : 0;
    } else if (a.type === 'slack') {
      if (t >= a.start) loop = lerp(a.from, a.to, ease(p));
    } else if (a.type === 'plug') {
      if (t >= a.start) plugOut[a.connector] = lerp(a.from, a.to, ease(p));
    } else if (a.type === 'screw') {
      state.parts[a.part].offset = lerp3(a.from, a.to, ease(p));
      state.parts[a.part].turn = (a.turns || 0) * ease(p) * 2 * Math.PI;
    } else if (a.type === 'arrow') {
      if (t >= a.start && t <= a.start + a.dur) state.arrows.push({ from: a.from, to: a.to, on: a.on, grow: ease(clamp01(p * 2)) });
    } else if (a.type === 'callout') {
      if (t >= a.start && t <= a.start + a.dur) state.callouts.push({ text: a.text, anchor: a.anchor, on: a.on });
    } else if (a.type === 'flaps') {
      a.schedule.forEach((slot, k) => {
        const f = state.flaps[k];
        if (t >= slot.start + slot.insert) { f.state = 'in'; f.progress = 1; }
        else if (t >= slot.start) {
          const u = (t - slot.start) / slot.insert;
          f.state = 'going';
          // The first flap of a staged step moves through each stage and then holds there, so its label
          // can be read; the others move straight through.
          f.progress = a.hold && k === 0 ? holdStages(u, a.stages.map((st) => st.from)) : ease(u);
          f.at = u; // how far through its time: which stage's label shows
        }
        // The drum turns one step forward after each flap, bringing the next hole to the station.
        if (t >= slot.start + slot.insert) state.drum = START_STEPS + k + ease(clamp01((t - slot.start - slot.insert) / slot.turn));
        if (f.state === 'going' && k < a.arrows) {
          const r = PIN_R, on = REST + k * STEP, z = a.at ?? 24;
          state.arrows.push({ from: polar(r + 22, on, z), to: polar(r + 4, on, z), on: 'drum', grow: ease(clamp01(f.progress * 2)) });
        }
        if (a.stages && k === 0 && f.state === 'going') {
          // The first wide flap: one label for each stage of putting it in.
          const stage = a.hold ? a.stages[stageAt(f.at, a.stages.length)] : a.stages.findLast((st) => f.progress >= st.from);
          if (stage) state.callouts.push({ text: stage.text, anchor: polar(PIN_R + 4, REST, stage.z), on: 'drum' });
        } else if (k < a.callouts.length && t >= slot.start && t < slot.start + slot.insert + slot.turn + (k === a.callouts.length - 1 ? 0.6 : 0)) {
          state.callouts.push({ text: a.callouts[k], anchor: polar(PIN_R + 6, REST + k * STEP, a.at ?? 24), on: 'drum' });
        }
      });
    }
  }
  // The cables follow the motor, the hall sensor and the board, with their plugs where the step has them.
  state.wires = step.wires ? {
    offsets: { motor: state.parts.motor.offset, hall: state.parts.hall.offset, board: state.parts.board.offset },
    plugOut,
    sag: step.wires.sag || 0,
    ...(step.wires.loop === undefined ? {} : { loop }),
  } : null;
  return state;
}

/** The camera for step i at time t: its single view, or the last of its views that has started. */
export function cameraAt(i, t, size = '1') {
  const step = STEPS_BY_SIZE[size][i];
  if (!step.cameras) return step.camera;
  return step.cameras.filter((c) => c.at <= t).at(-1) || step.cameras[0];
}

// While the drum is being filled, a loaded flap lies as it fell in, not as it rests in the enclosure (the
// flap wall isn't there yet): forward over the front from where it went in, hanging below the front, and
// draped back along the drum coming up the back. Coming round to the top again it stays lying back, out
// of the way of the last flaps going in; it only flops over the top to the front once it is past the
// top on that pass (on the turn after the drum is full). One continuous rule in where the hinge is and
// how far it has come, so a flap the drum carries round never jumps. Hinge angles in degrees from the
// front, upward.
export const LOADING = { overFrom: 90, overTo: 60, drapeTo: 180 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smoothstep = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/**
 * Which way a loaded flap lies while the drum is being filled (radians), its hinge at `theta`, having
 * come `travelled` (radians) round from where it went in.
 */
export function loadingDirection(theta, travelled) {
  const a = ((((theta * 180) / Math.PI) % 360) + 360) % 360, base = theta - deg(a); // theta = base + a
  const { overFrom, overTo, drapeTo } = LOADING;
  const firstPass = travelled < Math.PI; // still going down from where it went in
  if (a <= overTo || (firstPass && a <= 180)) return theta - deg(90); // forward over the front, to hanging
  if (a < overFrom) return theta + deg(90) - deg(180) * smoothstep((overFrom - a) / (overFrom - overTo)); // over the top
  if (a <= drapeTo) return theta + deg(90); // draped back along the drum
  return base + deg(270); // hanging below
}
/** How far flap k has come round from the station since it went in, with the drum at `drumSteps`. */
const travelledBy = (k, drumSteps) => Math.max(0, (drumSteps - START_STEPS - k) * STEP);
/** A loaded flap's way: as it fell in, then (settle 0–1, the drum at rest) falling to how it rests. */
function loadedWay(theta, settle, travelled) {
  const fell = loadingDirection(theta, travelled);
  return fell + wrap(flapDirection(theta) - fell) * settle;
}

// A 1U flap goes in in stages (fractions of its time, FLAP_STAGES): held straight out from the drum
// and bowed so both its tabs draw in between the drum's end walls, it comes down to its holes
// (approach); the bow lets out and the tabs spring in (release); it is laid forward, out of the way of the
// next (forward).
export const FLAP_LIFT = { bow: 6.5 }; // its two tabs come in about 1.6 mm each
/**
 * Where a 1U flap lies while it goes in (see FLAP_STAGES). `settle` (0–1) is how far loaded flaps have
 * fallen from how they went in to how they rest: 0 while the drum is being filled and turned, 1 once it
 * is at rest (evaluate() gives it as state.flapSettle).
 */
export function flapPose(k, drumSteps, progress, settle) {
  const theta = REST + k * STEP - drumSteps * STEP; // its pin hole, round the axis
  const { release, forward } = FLAP_STAGES;
  const p = progress;
  const span = (s0, s1) => ease(clamp01((p - s0) / (s1 - s0)));
  const a = span(0, release), b = span(release, forward), c = span(forward, 1);
  const direction = p < 1 ? theta - deg(90) * c : loadedWay(theta, settle, travelledBy(k, drumSteps));
  return { theta, out: (1 - a) * 20, tilt: 0, direction, z: 0, lift: { tilt: 0, bend: 0, bow: FLAP_LIFT.bow * (1 - b) } };
}

// A wide flap goes in in stages (fractions of its time, WIDE_STAGES):
//   tab     held straight out from the drum, tilted so its far end is up, the near tab goes in first;
//   middle  the middle comes down and the knuckle seats in the drum-ring;
//   turn    the flap turns 90° backwards; its far end rests on drum-far's wall (a little up);
//   bow     the far half bows up while the far tab stays level, above the rim: the bow pulls the tab
//           in, clear of drum-far's wall;
//   lower   with the bow held, the tab comes down into line with the hole;
//   slot    the bow lets out and the tab slides into drum-far's hole;
//   flip    the flap rotates 180° to the front, out of the way of the next.
// Loaded flaps lie as they fell in (loadingDirection) until the drum is filled, turned and at rest; then
// a settle action lets them fall to how they rest (flapDirection).
// `lift` raises the flap off the drum (mm, outward): `tilt` along the whole flap from the near end, `bend`
// along its far half from the drum-ring, `bow` an arch over its far half (its far end coming in as it
// rises); the player bends the flap's mesh by it.
export const WIDE_LIFT = { tilt: 14, bend: 2.5, bow: 9.5 }; // bend: the far tab on drum-far's rim; bow: ~2.2 mm in
/** Where a wide flap lies while it goes in (see WIDE_STAGES); `settle` as for flapPose. */
export function wideFlapPose(k, drumSteps, progress, settle) {
  const theta = REST + k * STEP - drumSteps * STEP;
  const { middle, turn, bow, slot, flip } = WIDE_STAGES;
  const p = progress;
  const span = (s0, s1) => ease(clamp01((p - s0) / (s1 - s0)));
  const { lower } = WIDE_STAGES;
  const a = span(0, middle), b = span(middle, turn), c = span(turn, bow), d = span(bow, lower), g = span(lower, slot);
  const f = span(slot, flip), e = span(flip, 1);
  const out = (1 - a) * 18;
  const z = (1 - a) * 2.5; // the near tab slides in toward the motor side
  let direction;
  if (p < 1) {
    // Straight out, 90° backwards, then 180° to the front.
    direction = p < flip ? theta + deg(90) * c : theta + deg(90) - deg(180) * e;
  } else {
    direction = loadedWay(theta, settle, travelledBy(k, drumSteps));
  }
  return {
    theta, out, tilt: 0, direction, z,
    lift: { tilt: WIDE_LIFT.tilt * (1 - b), bend: WIDE_LIFT.bend * b * (1 - g), bow: WIDE_LIFT.bow * d * (1 - f) },
  };
}

// The spring clamps of step 1: each jaw is an arm with a pad on its inner side; closed, the pads sit on the
// drum's two outer faces: the drum-flange's (z 7.1) and the far disc's (z 40.7) on the 1U, drum-near's
// and drum-far's on the 5U.
export const CLAMP = { padRadius: 18, padThickness: 1.6, padInset: 2.1, faces: [7.1, 40.7], openGap: 6 };
export const CLAMP_FACES = { 1: CLAMP.faces, 5: [W.nearDisc[0], W.farDisc[1]] };

/** Where the two jaws (their arms) are, and the faces of their pads, at `closed` (0 open – 1 closed). */
export function clampJaws(closed, [near, far] = CLAMP.faces) {
  const { padThickness, padInset, openGap } = CLAMP;
  const gap = openGap * (1 - closed);
  const reach = padInset + padThickness / 2; // from the arm to the pad's working face
  const nearArm = near - reach - gap, farArm = far + reach + gap;
  return {
    nearArm, farArm,
    nearPad: [nearArm + padInset - padThickness / 2, nearArm + padInset + padThickness / 2],
    farPad: [farArm - padInset - padThickness / 2, farArm - padInset + padThickness / 2],
  };
}

/**
 * Playback: which step, how far into it, playing or not, and Play all. tick(dt) moves it on. With reduced
 * motion each step shows its end pose at once and Play all holds there a moment before the next step.
 */
export function createPlayback({ reduced = false, size = '1' } = {}) {
  const STEPS = STEPS_BY_SIZE[size];
  const isReduced = typeof reduced === 'function' ? reduced : () => reduced; // a live media query works too
  const pb = { index: 0, t: 0, playing: false, playAll: false, held: 0 };
  const last = STEPS.length - 1;
  pb.show = (i, { play = true } = {}) => {
    pb.index = Math.max(0, Math.min(last, i));
    pb.t = isReduced() ? STEPS[pb.index].duration : 0;
    pb.playing = play;
    pb.held = 0;
    return pb;
  };
  pb.togglePlayAll = () => {
    if (pb.playAll && pb.playing) { pb.playing = false; pb.playAll = false; return pb; }
    pb.playAll = true;
    if (pb.index === last && pb.t >= STEPS[last].duration) pb.show(0);
    else pb.playing = true;
    return pb;
  };
  pb.stopAll = () => { pb.playAll = false; return pb; };
  /** Pause or carry on (Play all too); a step that has finished plays again. */
  /** Go to time t in the current step and pause there (Play all stays on, paused); Play carries on. */
  pb.seek = (t) => {
    pb.playing = false;
    pb.t = Math.max(0, Math.min(STEPS[pb.index].duration, t));
    return pb;
  };
  pb.togglePause = () => {
    if (pb.playing) { pb.playing = false; return pb; }
    if (!pb.playAll && pb.t >= STEPS[pb.index].duration) pb.t = isReduced() ? STEPS[pb.index].duration : 0;
    pb.playing = true;
    return pb;
  };
  pb.tick = (dt) => {
    if (!pb.playing) return pb;
    const duration = STEPS[pb.index].duration;
    if (pb.t < duration) pb.t = isReduced() ? duration : Math.min(duration, pb.t + dt);
    else if (pb.playAll && pb.index < last) { pb.held += dt; if (pb.held >= (isReduced() ? 2.5 : 1.2)) pb.show(pb.index + 1); }
    else { pb.playing = false; pb.playAll = false; }
    return pb;
  };
  /** Play all is on and running (the button shows Pause). */
  pb.running = () => pb.playAll && pb.playing;
  return pb;
}

export const STEP_COUNT = STEPS.length;
export { FLAPS };
