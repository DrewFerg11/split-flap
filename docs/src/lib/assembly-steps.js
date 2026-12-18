// "Assemble a module": the steps, as data, and what the scene looks like at any moment of a step.
// No three.js here: the player (assembly-player.js) draws whatever evaluate() returns, and the tests check
// the data in Node. Positions are module coordinates (see module-data.js); "on: 'drum'" means coordinates
// on the drum, which turn with it.
//
// Adding a step: give it a title, the instruction text, what it needs, a camera, the parts already in
// place (`placed`), the parts it adds (`adds`, highlighted), how long it runs and a timeline of actions:
//   move     a part (or the magnet) from an offset to another, along a straight line or `path` of points
//   turn     the drum forward to an angle (drum angles in flap steps from rest)
//   flaps    flaps going in one by one at a station, the drum turning a step between them
//   glue     drops of glue appearing at points
//   clamp    clamps coming in, closing, holding, opening and going away
//   screw    a screw turning as it drives in along its axis
//   arrow    an arrow showing which way something goes
//   callout  a label with a leader line
import { FLAPS, STEP, REST, PIN_R, HALL, MAGNET_AT_REST, MARK_AT, flapDirection } from './module-data.js';

const deg = (d) => (d * Math.PI) / 180;
const polar = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z];

// Parts the guide can show (the module model's part ids, plus the magnet inside the near-flange), and
// the props it adds.
export const PART_IDS = ['enclosure', 'plate', 'retainer', 'retainerScrews', 'nuts', 'tabScrews', 'tabScrewBottom', 'boardScrew',
  'motor', 'hall', 'board', 'cap', 'nearFlange', 'rotor', 'wires', 'drum', 'flaps', 'magnet'];
export const PROP_IDS = ['glueDrum', 'glueMagnet', 'clamp'];

export const ITEMS = ['', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?\'-:/&', 'yellow', 'blue', 'orange', 'green', 'red', 'white'];
const flapName = (k) => (k === 0 ? 'blank' : ITEMS[k].length > 1 ? ITEMS[k] + ' (colour)' : ITEMS[k]);

// Flaps go in at the top of the drum. Turning the drum forward one step brings the next pin hole there.
// At the start the blank's hole (the marks) is at the station: the drum is 13 steps back from rest.
export const STATION = MARK_AT + 13 * STEP; // just past straight up
const START_STEPS = -13;

// Drum marks and the magnet, on the drum, at rest.
const MARK_FLANGE = polar(18.25, MARK_AT, 7.1);
const MARK_DRUM = polar(18.25, MARK_AT, 40.7);
const MAGNET = polar(HALL.r, MAGNET_AT_REST, 7.39);

// Schedule for step 3: the first four flaps slowly, then quicker and quicker.
const FLAP_TIMES = (() => {
  let t = 0.8;
  return Array.from({ length: FLAPS }, (_, k) => {
    const dur = k < 4 ? 2.4 : Math.max(0.14, 1.6 * 0.8 ** (k - 3));
    const slot = { start: t, insert: dur * 0.62, turn: dur * 0.38 };
    t += dur;
    return slot;
  });
})();
const FLAPS_END = FLAP_TIMES.at(-1).start + FLAP_TIMES.at(-1).insert + FLAP_TIMES.at(-1).turn;

export const STEPS = [
  {
    id: 'drum',
    title: 'Glue the near-flange to the drum',
    text: 'The drum is printed in two parts: the drum and the near-flange. Put a few small drops of superglue on the drum’s near end, round the key. Press the near-flange on: the key fits it one way only, and the marks on the two parts line up. Clamp it until the glue has set, then take the clamps off.',
    parts: ['Drum', 'Near-flange'],
    tools: ['2 small spring clamps'],
    consumables: ['Superglue (cyanoacrylate)'],
    camera: { dir: [0.5, 0.42, 0.76], target: [0, 2, 8], distance: 185 },
    drum: START_STEPS,
    placed: ['drum'],
    adds: ['nearFlange'],
    duration: 10.5,
    timeline: [
      { type: 'glue', id: 'glueDrum', start: 0.3, dur: 1.4, hideAt: 4.4,
        points: [0, 1, 2, 3, 4].map((i) => polar(14.6, MARK_AT + deg(36 + 72 * i), 8.85)), on: 'drum' },
      { type: 'move', part: 'nearFlange', from: [0, 0, -34], to: [0, 0, 0], start: 1.8, dur: 2.6 },
      { type: 'arrow', from: [0, 26, -28], to: [0, 26, -6], start: 1.8, dur: 2.6 },
      { type: 'callout', text: 'Line up the marks', anchor: MARK_FLANGE, on: 'drum', start: 2.2, dur: 3.4 },
      { type: 'clamp', id: 'clamp', start: 5.0, dur: 4.6 },
      { type: 'callout', text: 'Clamp until the glue sets', anchor: [0, -26, 24], start: 6.0, dur: 2.6 },
    ],
  },
  {
    id: 'magnet',
    title: 'Glue the magnet into the near-flange',
    text: 'Put a drop of superglue in the round pocket on the near-flange’s outer face and press the Ø3 × 1 mm magnet in, flush or just below the face. Per the A3144 datasheet, the hall sensor switches when a south pole faces it, so the magnet goes in south pole out, toward the motor wall and the hall sensor. Tip: a simple jig that holds a magnet with its south face marked makes the orientation quick to check and repeatable.',
    parts: ['Drum with near-flange', 'Ø3 × 1 mm magnet'],
    tools: [],
    consumables: ['Superglue (cyanoacrylate)'],
    camera: { dir: [0.92, 0.32, 0.22], target: [0, 10, 8], distance: 95 },
    drum: START_STEPS,
    placed: ['drum', 'nearFlange'],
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
    text: 'Start with the blank flap at the marks on the drum and the near-flange: spring its two pins into the pin holes. Turn the drum forward one hole and add flap 1, then 2, 3 and so on round the drum, in drum order. Keep them in order: the firmware counts flaps from the blank, so one flap out of place shifts every character after it.',
    parts: ['Drum assembly', '52 flaps, in drum order'],
    tools: [],
    consumables: [],
    camera: { dir: [-0.42, 0.56, 0.72], target: [0, 6, 24], distance: 175 },
    drum: START_STEPS,
    placed: ['drum', 'nearFlange', 'magnet'],
    adds: ['flaps'],
    duration: FLAPS_END + 3.2,
    timeline: [
      { type: 'flaps', schedule: FLAP_TIMES, arrows: 3,
        callouts: [0, 1, 2, 3].map((k) => `Flap ${k}: ${flapName(k)}${k === 0 ? ', at the marks' : ''}`) },
      { type: 'callout', text: 'In order: the firmware counts from the blank', anchor: [0, -24, 24], start: FLAP_TIMES[4].start, dur: 5 },
      // When every flap is in, turn the drum on to rest: the blank shows at the front.
      { type: 'turn', from: START_STEPS + FLAPS, to: 2 * FLAPS, start: FLAPS_END + 0.2, dur: 2.2 },
      { type: 'callout', text: 'Done: the blank’s two black halves meet at the marks', anchor: polar(18.25, MARK_AT, 40.7), on: 'drum', start: FLAPS_END + 2.2, dur: 1.0 },
    ],
  },
];

export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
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
export function evaluate(i, t) {
  const step = STEPS[i];
  const state = { drum: step.drum, parts: {}, flaps: [], props: {}, arrows: [], callouts: [] };
  for (const id of PART_IDS) state.parts[id] = { visible: false, offset: [0, 0, 0], highlight: false };
  for (const id of [...step.placed, ...step.adds]) state.parts[id].visible = true;
  // The part being added is highlighted while the step plays; once it is done, it is just fitted.
  if (t < step.duration) for (const id of step.adds) state.parts[id].highlight = true;
  // Flaps already fitted in earlier steps sit in place; in this step they follow the flaps action.
  const before = STEPS.slice(0, i).some((s) => s.adds.includes('flaps'));
  state.flaps = Array.from({ length: FLAPS }, () => ({ state: before ? 'in' : 'out', progress: before ? 1 : 0 }));
  for (const id of PROP_IDS) state.props[id] = null;

  for (const a of step.timeline) {
    const p = a.dur ? clamp01((t - a.start) / a.dur) : t >= a.start ? 1 : 0;
    if (a.type === 'move') {
      state.parts[a.part].offset = along(a, p);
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
        else if (t >= slot.start) { f.state = 'going'; f.progress = ease((t - slot.start) / slot.insert); }
        // The drum turns one step forward after each flap, bringing the next hole to the station.
        if (t >= slot.start + slot.insert) state.drum = START_STEPS + k + ease(clamp01((t - slot.start - slot.insert) / slot.turn));
        if (f.state === 'going' && k < a.arrows) {
          const r = PIN_R, on = REST + k * STEP;
          state.arrows.push({ from: polar(r + 22, on, 24), to: polar(r + 4, on, 24), on: 'drum', grow: ease(clamp01(f.progress * 2)) });
        }
        if (k < a.callouts.length && t >= slot.start && t < slot.start + slot.insert + slot.turn + (k === 3 ? 0.6 : 0)) {
          state.callouts.push({ text: a.callouts[k], anchor: polar(PIN_R + 6, REST + k * STEP, 24), on: 'drum' });
        }
      });
    }
  }
  return state;
}

/** Where a flap lies while it goes in: it comes down from outside onto its pins, tipped a little. */
export function flapPose(k, drumSteps, progress) {
  const theta = REST + k * STEP - drumSteps * STEP; // its pin hole, round the axis
  const out = (1 - progress) * 20;
  return { theta, out, tilt: (1 - progress) * deg(25), direction: flapDirection(theta) };
}

// The spring clamps of step 1: each jaw is an arm with a pad on its inner side; closed, the pads sit on the
// near-flange's outer face (z 7.1) and the drum's far face (z 40.7).
export const CLAMP = { padRadius: 18, padThickness: 1.6, padInset: 2.1, faces: [7.1, 40.7], openGap: 6 };
/** Where the two jaws (their arms) are, and the faces of their pads, at `closed` (0 open – 1 closed). */
export function clampJaws(closed) {
  const { padThickness, padInset, faces: [near, far], openGap } = CLAMP;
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
export function createPlayback({ reduced = false } = {}) {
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
