import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, PART_IDS, PROP_IDS, ITEMS, CLAMP, evaluate, flapPose, clampJaws, createPlayback, cameraAt, STATION } from '../src/lib/assembly-steps.js';
import { FLAPS, STEP, REST, MARK_AT, CONNECTORS, WIRES, flapDirection, plugEnd, wirePaths } from '../src/lib/module-data.js';

const TAU = 2 * Math.PI;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const sameAngle = (a, b) => near(Math.atan2(Math.sin(a - b), Math.cos(a - b)), 0, 1e-9);

test('assembly guide: every step names real parts and props, a usable camera and a timeline', () => {
  for (const step of STEPS) {
    assert(step.title && step.text, step.id);
    for (const id of [...step.placed, ...step.adds, ...Object.keys(step.aside || {})]) assert(PART_IDS.includes(id), `${step.id}: unknown part ${id}`);
    for (const a of step.timeline) {
      if (a.part) assert(PART_IDS.includes(a.part), `${step.id}: unknown part ${a.part}`);
      if (a.id) assert(PROP_IDS.includes(a.id), `${step.id}: unknown prop ${a.id}`);
      if (a.connector) assert(CONNECTORS[a.connector], `${step.id}: unknown connector ${a.connector}`);
      if (a.start !== undefined) assert(a.start >= 0 && a.start <= step.duration, `${step.id}: ${a.type} starts outside the step`);
    }
    for (const view of step.cameras || [step.camera]) {
      const { dir, target, distance } = view;
      assert(Math.hypot(...dir) > 0.5 && target.every(Number.isFinite) && distance >= 40 && distance <= 600, `${step.id}: camera`);
    }
    if (step.cameras) assert.equal(step.cameras[0].at, 0, `${step.id}: views start at 0`);
    for (const t of [0, step.duration / 3, step.duration]) evaluate(STEPS.indexOf(step), t); // runs without error
  }
});

test('assembly guide: the drum-flange and the magnet end seated, the marks at the flap station', () => {
  const s1 = evaluate(0, STEPS[0].duration), s2 = evaluate(1, STEPS[1].duration);
  assert.deepEqual(s1.parts.drumFlange.offset, [0, 0, 0]);
  assert.deepEqual(s2.parts.magnet.offset, [0, 0, 0]);
  assert.equal(s1.props.clamp, null, 'the clamps are off again');
  // At the start of step 3 the blank's pin hole (the marks) is at the flap station.
  assert(sameAngle(REST + 0 * STEP - evaluate(2, 0).drum * STEP, STATION) && sameAngle(MARK_AT, REST));
});

test('assembly guide: flaps go in 0, 1, 2 … 51, each at the station, the drum turning forward', async () => {
  const step = STEPS.findIndex((s) => s.id === 'flaps');
  const { schedule } = STEPS[step].timeline.find((a) => a.type === 'flaps');
  let lastDrum = -Infinity;
  for (let k = 0; k < FLAPS; k++) {
    const t = schedule[k].start + schedule[k].insert / 2;
    const s = evaluate(step, t);
    assert.equal(s.flaps[k].state, 'going', `flap ${k} going in`);
    assert(s.flaps.slice(0, k).every((f) => f.state === 'in') && s.flaps.slice(k + 1).every((f) => f.state === 'out'), `only flaps before ${k} are in`);
    assert(sameAngle(flapPose(k, s.drum, 1).theta, STATION), `flap ${k} at the station`);
    assert(s.drum > lastDrum, 'the drum only turns forward');
    lastDrum = s.drum;
  }
  // The guide's flap names are the model's drum, in order, and that is the message board's drum, which
  // the page says the guide uses.
  const { ITEMS: drum } = await import('../src/lib/module-model.js');
  assert.deepEqual(ITEMS, drum.map((item) => item.replace(/^c:/, '')));
  const board = JSON.parse(readFileSync(new URL('../../applications/message-board/flap-sets/flap-sets.json', import.meta.url), 'utf8'));
  assert.deepEqual(ITEMS, board.drums.character.map((f) => (f.kind === 'blank' ? '' : f.kind === 'colour' ? f.colour : f.text)));
});

for (const reduced of [false, true]) {
  test(`assembly guide: Play all plays every step to the end${reduced ? ' (reduced motion)' : ''}`, () => {
    const pb = createPlayback({ reduced }).show(0, { play: false });
    pb.togglePlayAll();
    assert(pb.running(), 'Play all is on');
    const seen = [pb.index];
    for (let n = 0; n < 100000 && pb.playing; n++) {
      pb.tick(0.05);
      if (pb.index !== seen.at(-1)) seen.push(pb.index);
      if (pb.playing) assert(pb.running(), 'the button stays on Pause while it plays');
    }
    assert.deepEqual(seen, STEPS.map((_, i) => i), 'every step, in order');
    assert.equal(pb.index, STEPS.length - 1);
    assert.equal(pb.t, STEPS.at(-1).duration, 'the last step ends at its end pose');
    assert(!pb.playing && !pb.playAll && !pb.running(), 'stopped, and the button back to Play all');
    // Play all again from the end starts over.
    pb.togglePlayAll();
    assert.equal(pb.index, 0);
    assert(pb.running());
  });
}

test('assembly guide: Pause stops Play all; with reduced motion a step opens on its end pose', () => {
  const pb = createPlayback({ reduced: false }).show(1, { play: false });
  pb.togglePlayAll().tick(0.5);
  pb.togglePlayAll();
  assert(!pb.playing && !pb.running());
  const r = createPlayback({ reduced: true }).show(2);
  assert.equal(r.t, STEPS[2].duration);
});

test('assembly guide: closed clamps press on the drum-flange and the far disc', () => {
  const closed = clampJaws(1), open = clampJaws(0);
  assert(near(closed.nearPad[1], CLAMP.faces[0], 1e-9), 'near pad on the drum-flange face');
  assert(near(closed.farPad[0], CLAMP.faces[1], 1e-9), 'far pad on the far disc face');
  assert(open.nearPad[1] < CLAMP.faces[0] - 5 && open.farPad[0] > CLAMP.faces[1] + 5, 'open, both clear');
});

test('assembly guide: a step’s highlight goes once it is done', () => {
  STEPS.forEach((step, i) => {
    const playing = evaluate(i, step.duration / 2), done = evaluate(i, step.duration);
    for (const id of step.adds) assert(playing.parts[id].highlight, `${step.id}: ${id} highlighted while it goes in`);
    assert(Object.values(done.parts).every((p) => !p.highlight), `${step.id}: nothing highlighted at the end`);
  });
});

test('assembly guide: after every step its fitted parts sit where the finished module has them', () => {
  STEPS.forEach((step, i) => {
    const s = evaluate(i, step.duration);
    for (const id of [...step.placed, ...step.adds]) {
      assert(s.parts[id].visible, `${step.id}: ${id} shown`);
      assert.deepEqual(s.parts[id].offset, [0, 0, 0], `${step.id}: ${id} in place`);
    }
  });
  // Parts fitted in one step stay fitted in the next.
  for (let i = 1; i < STEPS.length; i++) {
    const fitted = [...STEPS[i - 1].placed, ...STEPS[i - 1].adds].filter((id) => !['drum', 'drumFlange', 'magnet', 'flaps'].includes(id));
    for (const id of fitted) assert(STEPS[i].placed.includes(id), `${STEPS[i].id}: keeps ${id}`);
  }
  const retainer = STEPS.findIndex((s) => s.id === 'retainer');
  const end = evaluate(retainer, STEPS[retainer].duration);
  assert(near(end.parts.retainerScrews.turn, 8 * TAU), 'the screws turned all the way in');
});

test('assembly guide: the finished drum is put aside after step 3 and not shown in the enclosure steps', () => {
  const drumSteps = STEPS.findIndex((s) => s.id === 'cap'), drumIn = STEPS.findIndex((s) => s.id === 'drumIn');
  assert(drumSteps > 0 && drumIn > drumSteps, 'the enclosure steps come between building the drum and putting it in');
  // Played in order, as Play all does, sampling each step from start to end.
  STEPS.slice(0, drumIn).forEach((step, i) => {
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const p = evaluate(i, step.duration * f).parts;
      const rotor = p.drum.visible || p.flaps.visible; // the player shows the rotor group on this
      if (i < drumSteps) assert(p.drum.visible && p.drumFlange.visible, `${step.id}: drum shown`);
      else assert(!rotor && !p.drumFlange.visible && !p.magnet.visible, `${step.id} at ${f}: no drum`);
    }
  });
});

test('assembly guide: every wire ends on its pin, the plugs seated, and starts at its lead', () => {
  const wire = STEPS.findIndex((s) => s.id === 'wire');
  for (const [i, t] of [[wire, STEPS[wire].duration], [wire + 1, STEPS[wire + 1].duration / 2], [STEPS.length - 1, STEPS.at(-1).duration]]) {
    const s = evaluate(i, t);
    assert.deepEqual(s.wires.plugOut, { J3: 0, J5: 0 }, `${STEPS[i].id}: plugs seated`);
    for (const path of wirePaths(s.wires)) {
      const w = WIRES.find((x) => x.id === path.wire), ref = w.connector;
      assert.equal(path.net, CONNECTORS[ref].pins[path.pin].net);
      const end = plugEnd(ref, path.pin).map((v, k) => v + s.wires.offsets.board[k]);
      assert.deepEqual(path.points.at(-1).map((v) => +v.toFixed(9)), end.map((v) => +v.toFixed(9)), `${path.wire} pin ${path.pin + 1} ends on ${ref}`);
      const start = w.start(path.pin).map((v, k) => v + s.wires.offsets[w.from][k]);
      assert.deepEqual(path.points[0].map((v) => +v.toFixed(9)), start.map((v) => +v.toFixed(9)), `${path.wire} wire ${path.pin + 1} starts at its lead`);
    }
  }
  // Before the plugs go in, they are out of their housings.
  const before = evaluate(wire, 0).wires.plugOut;
  assert(before.J3 > 5 && before.J5 > 5);
  // J3 pin 1 is the motor's first output, J5 pin 1 the hall sensor's output.
  assert.equal(CONNECTORS.J3.pins[0].net, 'MOT_OUT1');
  assert.equal(CONNECTORS.J5.pins[0].net, 'HALL_OUT');
});

test('assembly guide: wired up off the motor side, everything comes straight in; board before retainer', () => {
  const at = (id) => STEPS.findIndex((s) => s.id === id);
  assert(at('motor') < at('board') && at('board') < at('retainer'), 'motor, then board, then the retainer over the wires');
  // While they are wired up, the board, motor and hall sensor lie clear of the motor wall (z 0), on the
  // axis they go in along, so nothing passes through the enclosure.
  const wire = STEPS[at('wire')];
  for (const id of ['board', 'motor', 'hall']) {
    const [x, y, z] = wire.aside[id];
    assert(x === 0 && y === 0 && z <= -55, `${id} lies off the motor side, in line`);
  }
  for (const a of STEPS[at('motor')].timeline.filter((a) => a.type === 'move')) assert(!a.path, `${a.part} goes straight in`);
  assert(STEPS[at('board')].adds.includes('boardScrew'), 'the board screw goes in with the board');
});

test('assembly guide: the board goes in with its wires’ slack through the bay, then tucked away', () => {
  const i = STEPS.findIndex((s) => s.id === 'board'), step = STEPS[i];
  assert(i > 0, 'there is a board step');
  for (const t of [0, 3.6, 6.5, 8.8, 11, step.duration]) {
    const s = evaluate(i, t);
    for (const path of wirePaths(s.wires)) {
      const w = WIRES.find((x) => x.id === path.wire);
      const end = plugEnd(w.connector, path.pin).map((v, k) => v + s.wires.offsets.board[k]);
      assert.deepEqual(path.points.at(-1).map((v) => +v.toFixed(9)), end.map((v) => +v.toFixed(9)), `t ${t}: ${path.wire} pin ${path.pin + 1} on its plug`);
      assert.deepEqual(path.points[0], w.start(path.pin), `t ${t}: ${path.wire} wire ${path.pin + 1} at its lead`);
    }
  }
  // Before the board moves, the slack sticks out past the far rim (z 42).
  const out = wirePaths(evaluate(i, 4.4).wires);
  for (const id of ['motor', 'hall']) assert(Math.max(...out.filter((p) => p.wire === id).flatMap((p) => p.points.map((q) => q[2]))) > 42, `${id} slack out of the far side`);
  // The board starts behind the motor wall and slides straight in along its slots.
  const board = step.timeline.find((a) => a.type === 'move' && a.part === 'board');
  assert(board.from[0] === 0 && board.from[1] === 0 && board.from[2] + 1.5 < 0, 'from behind the motor wall, in line');
  // At the end the slack is tucked away and the wires are the finished module's.
  const done = evaluate(i, step.duration);
  assert.equal(done.wires.loop, 0);
  assert.deepEqual(wirePaths(done.wires).map((p) => p.points), wirePaths().map((p) => p.points));
});

test('assembly guide: a part’s moves in a step run one after another, each from where the last ended', () => {
  for (const step of STEPS) {
    const byPart = Map.groupBy(step.timeline.filter((a) => a.type === 'move'), (a) => a.part);
    for (const [part, moves] of byPart) {
      // Listed in the order they run: evaluate() walks the timeline as written.
      for (let k = 1; k < moves.length; k++) {
        const prev = moves[k - 1], next = moves[k];
        assert(prev.start + prev.dur <= next.start, `${step.id}: ${part}'s moves don't overlap`);
        assert.deepEqual(next.from, prev.to, `${step.id}: ${part} moves on from where it stopped`);
      }
    }
  }
});

test('assembly guide: the drum goes in from the far side, turns until the D-bore meets the shaft, then home', () => {
  const i = STEPS.findIndex((s) => s.id === 'drumIn'), step = STEPS[i];
  assert.equal(i, STEPS.length - 1, 'the last step');
  const moves = (part) => step.timeline.filter((a) => a.type === 'move' && a.part === part);
  const [slide, home] = moves('rotor'), turn = step.timeline.find((a) => a.type === 'turn');
  // The drum and its flange move together, straight along the axis from the far side.
  assert.deepEqual(moves('drumFlange').map(({ from, to, start, dur }) => [from, to, start, dur]), moves('rotor').map(({ from, to, start, dur }) => [from, to, start, dur]));
  for (const m of [slide, home]) assert(m.from[0] === 0 && m.from[1] === 0 && m.to[0] === 0 && m.to[1] === 0);
  assert(slide.from[2] > 42, 'starts outside the far rim');
  // It stops where the shaft's tip (z 41.1) reaches the hub's bore (z 36.87), and only goes home once the
  // turn has lined the bore's flat up with the shaft's: both flats face -y at rest (drum angle 0).
  assert(near(slide.to[2], 41.1 - 36.87, 0.5) && slide.to[2] > 41.1 - 36.87);
  assert(slide.start + slide.dur <= turn.start && turn.start + turn.dur <= home.start);
  const turning = evaluate(i, turn.start + turn.dur / 2);
  assert(turning.parts.rotor.offset.every((v, k) => near(v, slide.to[k], 1e-9)), 'held at the shaft while it turns');
  assert(turn.from < 0 && turn.to === 0, 'turned forward to rest');
  const done = evaluate(i, step.duration);
  assert.equal(done.drum, 0);
  for (const id of ['rotor', 'drum', 'drumFlange', 'magnet', 'flaps']) assert.deepEqual(done.parts[id].offset, [0, 0, 0], `${id} home`);
  for (const id of ['drum', 'drumFlange', 'magnet', 'flaps']) assert(done.parts[id].visible, `${id} shown`);
  assert(done.flaps.every((f) => f.state === 'in'));
});

test('assembly guide: a step with several views starts on its first and ends on its last', () => {
  STEPS.forEach((step, i) => {
    if (!step.cameras) return;
    assert.equal(cameraAt(i, 0), step.cameras[0]);
    assert.equal(cameraAt(i, step.duration), step.cameras.at(-1));
  });
});

test('assembly guide: after the last step the drum is the finished module’s drum', () => {
  const last = STEPS.findIndex((s) => s.id === 'flaps');
  const s = evaluate(last, STEPS[last].duration);
  assert(near(((s.drum * STEP) % TAU + TAU) % TAU, 0, 1e-9) || near(((s.drum * STEP) % TAU + TAU) % TAU, TAU, 1e-9), 'drum back at rest');
  for (const id of ['drum', 'drumFlange', 'magnet', 'flaps']) {
    assert(s.parts[id].visible, `${id} shown`);
    assert.deepEqual(s.parts[id].offset, [0, 0, 0], `${id} in place`);
  }
  s.flaps.forEach((f, k) => {
    assert.equal(f.state, 'in', `flap ${k}`);
    const p = flapPose(k, s.drum, f.progress);
    assert(sameAngle(p.theta, REST + k * STEP) && p.out === 0 && p.tilt === 0, `flap ${k} where the module has it`);
    assert(sameAngle(p.direction, flapDirection(REST + k * STEP)));
  });
});
