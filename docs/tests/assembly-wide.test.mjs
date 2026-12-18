import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, STEPS_BY_SIZE, WIDE_STEPS, WIDE_STAGES, PART_IDS, PROP_IDS, CLAMP_FACES, evaluate, wideFlapPose, clampJaws, createPlayback, cameraAt } from '../src/lib/assembly-steps.js';
import { FLAPS, STEP, REST, MARK_AT, SIZES, WIDE, WIDE_FLAP, WIDE_ITEMS, CONNECTORS, flapDirection, plugEnd, wirePaths, WIRES } from '../src/lib/module-data.js';

const TAU = 2 * Math.PI;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const sameAngle = (a, b) => near(Math.atan2(Math.sin(a - b), Math.cos(a - b)), 0, 1e-9);
const at = (id) => WIDE_STEPS.findIndex((s) => s.id === id);

test('sizes: every size has its steps, and the 33 mm guide is unchanged', () => {
  assert.deepEqual(Object.keys(STEPS_BY_SIZE).sort(), Object.keys(SIZES).sort());
  assert.equal(STEPS_BY_SIZE[33], STEPS);
  assert.equal(SIZES[200].extra, 200 - 33);
});

test('200 mm guide: every step names real parts and props, a usable camera and a timeline', () => {
  for (const step of WIDE_STEPS) {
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
    const i = WIDE_STEPS.indexOf(step);
    for (const t of [0, step.duration / 3, step.duration]) {
      evaluate(i, t, '200');
      assert(cameraAt(i, t, '200'), `${step.id}: a view at ${t}`);
    }
  }
});

test('200 mm guide: the drum, then the 33’s enclosure steps, then the drum in and the end cap last', () => {
  assert.deepEqual(WIDE_STEPS.map((s) => s.id), ['wideDrum', 'magnet', 'flaps', 'cap', 'wire', 'motor', 'board', 'retainer', 'drumIn', 'endCap']);
  for (const id of ['cap', 'wire', 'motor', 'retainer']) assert.equal(WIDE_STEPS[at(id)], STEPS.find((s) => s.id === id), `${id} is the 33's step`);
});

test('200 mm guide: fitted parts end where the finished module has them, highlights gone, and stay fitted', () => {
  WIDE_STEPS.forEach((step, i) => {
    const s = evaluate(i, step.duration, '200');
    for (const id of [...step.placed, ...step.adds]) {
      assert(s.parts[id].visible, `${step.id}: ${id} shown`);
      assert.deepEqual(s.parts[id].offset.map((v) => +v.toFixed(9)), [0, 0, 0], `${step.id}: ${id} in place`);
    }
    assert(Object.values(s.parts).every((p) => !p.highlight), `${step.id}: nothing highlighted at the end`);
  });
  const drum = ['drum', 'drumRing', 'drumFlange', 'magnet', 'flaps'];
  for (let i = 1; i < WIDE_STEPS.length; i++) {
    for (const id of [...WIDE_STEPS[i - 1].placed, ...WIDE_STEPS[i - 1].adds].filter((x) => !drum.includes(x))) {
      assert(WIDE_STEPS[i].placed.includes(id), `${WIDE_STEPS[i].id}: keeps ${id}`);
    }
  }
  const end = evaluate(at('endCap'), WIDE_STEPS[at('endCap')].duration, '200');
  for (const id of ['endCapScrews', 'endCapScrewBottom']) assert(near(end.parts[id].turn, 8 * TAU), `${id} turned all the way in`);
});

test('200 mm guide: a part’s moves run one after another, each from where the last ended', () => {
  for (const step of WIDE_STEPS) {
    const byPart = Map.groupBy(step.timeline.filter((a) => a.type === 'move'), (a) => a.part);
    for (const [part, moves] of byPart) {
      for (let k = 1; k < moves.length; k++) {
        assert(moves[k - 1].start + moves[k - 1].dur <= moves[k].start, `${step.id}: ${part}'s moves don't overlap`);
        assert.deepEqual(moves[k].from, moves[k - 1].to, `${step.id}: ${part} moves on from where it stopped`);
      }
    }
  }
});

test('200 mm drum: the ring goes onto drum-far’s spigot, then drum-near over it, along the axis; clamped on both outer faces', () => {
  const step = WIDE_STEPS[at('wideDrum')];
  const move = (part) => step.timeline.find((a) => a.type === 'move' && a.part === part);
  for (const part of ['drumRing', 'drumFlange']) {
    const m = move(part);
    assert(m.from[0] === 0 && m.from[1] === 0 && m.from[2] < 0, `${part} comes from the motor side, on the axis`);
  }
  // drum-near's socket starts clear of the spigot: socket mouth (z 106.8 moved back) short of the spigot's end.
  assert(WIDE.socket.z1 + move('drumFlange').from[2] < WIDE.spigot.z0);
  assert(move('drumRing').start < move('drumFlange').start, 'the ring first');
  assert(WIDE.spigot.z0 < WIDE.ring.z0 && WIDE.ring.z1 === WIDE.spigot.z1, 'the ring sits on the spigot, against drum-far');
  const [nearFace, farFace] = CLAMP_FACES[200];
  const closed = clampJaws(1, CLAMP_FACES[200]);
  assert(near(closed.nearPad[1], nearFace) && near(closed.farPad[0], farFace), 'pads on drum-near’s and drum-far’s outer faces');
  assert.deepEqual([nearFace, farFace], [WIDE.nearDisc[0], WIDE.farDisc[1]]);
});

test('200 mm flaps: the name drum’s order, blank first at the marks', () => {
  const flaps = JSON.parse(readFileSync(new URL('../../applications/premier-league/flap-sets/flap-sets.json', import.meta.url), 'utf8'));
  const name = (f) => (f.kind === 'blank' || f.kind === 'open' ? '' : f.kind === 'divider' ? '—' : f.kind === 'colour' ? 'c:' + f.colour : f.text);
  assert.deepEqual(WIDE_ITEMS, flaps.drums.name.map(name));
  assert.equal(WIDE_ITEMS.length, FLAPS);
});

test('200 mm flaps: each goes in in its stages and ends where it rests, the drum turning a step between', () => {
  const i = at('flaps'), step = WIDE_STEPS[i];
  // At the start of a flap it stands straight out, its near tab not yet in; pushed down flat it rests.
  const start = wideFlapPose(0, 0, 0);
  assert(sameAngle(start.direction, start.theta), 'straight out from the drum');
  assert(start.out > 10 && start.z > 0, 'away from the drum, near tab not yet in');
  const seated = wideFlapPose(0, 0, WIDE_STAGES.flat);
  assert(seated.out === 0 && seated.z === 0 && sameAngle(seated.direction, seated.theta), 'tab and knuckle in, still straight out');
  const done = wideFlapPose(0, 0, 1);
  assert(done.out === 0 && done.z === 0 && near(done.tilt, 0, 1e-12) && sameAngle(done.direction, flapDirection(done.theta)), 'flat, where it rests');
  assert(WIDE_STAGES.tab < WIDE_STAGES.knuckle && WIDE_STAGES.knuckle < WIDE_STAGES.flat && WIDE_STAGES.flat < WIDE_STAGES.far && WIDE_STAGES.far < 1);
  // The whole step: every flap ends in, and the drum back at rest with the blank at the marks.
  const end = evaluate(i, step.duration, '200');
  assert.equal(end.flapMode, 'wide');
  assert(end.flaps.every((f) => f.state === 'in'));
  assert(near(((end.drum * STEP) % TAU + TAU) % TAU, 0, 1e-9), 'drum back at rest');
  // The flap at the marks is the blank (flap 0), at the marked hole.
  const p = wideFlapPose(0, end.drum, 1);
  assert(sameAngle(p.theta, MARK_AT) && sameAngle(p.theta, REST));
});

test('200 mm flap: the 33’s profile at the 200’s length, tabs into both discs, knuckle at the drum-ring', () => {
  const F = WIDE_FLAP;
  assert(F.z1 - F.z0 === 200);
  assert(F.tabZ0 >= WIDE.nearDisc[0] && F.neckZ0 >= WIDE.nearDisc[1], 'near tab in drum-near’s disc');
  assert(F.tabZ1 <= WIDE.farDisc[1] && F.neckZ1 <= WIDE.farDisc[0], 'far tab in drum-far’s disc');
  assert(F.knuckle.z0 < WIDE.ring.z0 && F.knuckle.z1 > WIDE.ring.z1, 'the knuckle spans the drum-ring');
  assert(near((F.knuckle.z0 + F.knuckle.z1) / 2, (F.z0 + F.z1) / 2, 0.1), 'at the middle of the flap');
});

test('200 mm guide: the drum goes in from past the far end, turns onto the shaft, then home', () => {
  const i = at('drumIn'), step = WIDE_STEPS[i];
  const moves = (part) => step.timeline.filter((a) => a.type === 'move' && a.part === part);
  const strip = (ms) => ms.map(({ from, to, start, dur }) => [from, to, start, dur]);
  // Drum-far (with the flaps), the ring and drum-near move as one.
  assert.deepEqual(strip(moves('drumRing')), strip(moves('rotor')));
  assert.deepEqual(strip(moves('drumFlange')), strip(moves('rotor')));
  const [slide, home] = moves('rotor'), turn = step.timeline.find((a) => a.type === 'turn');
  assert(slide.from[2] + WIDE.nearDisc[0] > 41 + SIZES[200].extra + 7, 'starts clear of the far end and its lugs');
  assert(near(slide.to[2], WIDE.shaftTip - WIDE.hub.z0, 0.5) && slide.to[2] > WIDE.shaftTip - WIDE.hub.z0, 'stops at the shaft');
  assert(slide.start + slide.dur <= turn.start && turn.start + turn.dur <= home.start);
  assert(turn.from < 0 && turn.to === 0);
  const done = evaluate(i, step.duration, '200');
  assert.equal(done.drum, 0);
  for (const id of ['rotor', 'drum', 'drumRing', 'drumFlange', 'magnet', 'flaps']) assert.deepEqual(done.parts[id].offset.map((v) => +v.toFixed(9)), [0, 0, 0], `${id} home`);
});

test('200 mm guide: the end cap goes on along the axis, its peg into drum-far’s hub', () => {
  const step = WIDE_STEPS[at('endCap')];
  assert.equal(at('endCap'), WIDE_STEPS.length - 1, 'the last step');
  const m = step.timeline.find((a) => a.type === 'move' && a.part === 'endCap');
  assert(m.from[0] === 0 && m.from[1] === 0 && m.from[2] > 0, 'from the far side, on the axis');
  assert(WIDE.endCap.peg.z0 > WIDE.farHub.z0 && WIDE.endCap.peg.z0 < WIDE.farDisc[0], 'the peg reaches into the hub');
  assert(WIDE.endCap.z0 > WIDE.farDisc[1], 'the plate clears the drum');
});

test('200 mm guide: the board step’s wires stay on their pins and end as the finished module’s', () => {
  const i = at('board'), step = WIDE_STEPS[i];
  for (const t of [0, 4.4, 8.8, 12, step.duration]) {
    const s = evaluate(i, t, '200');
    for (const path of wirePaths(s.wires)) {
      const w = WIRES.find((x) => x.id === path.wire);
      const end = plugEnd(w.connector, path.pin).map((v, k) => v + s.wires.offsets.board[k]);
      assert.deepEqual(path.points.at(-1).map((v) => +v.toFixed(9)), end.map((v) => +v.toFixed(9)));
    }
  }
  const done = evaluate(i, step.duration, '200');
  assert.deepEqual(wirePaths(done.wires).map((p) => p.points), wirePaths().map((p) => p.points));
});

for (const reduced of [false, true]) {
  test(`200 mm guide: Play all plays every step to the end${reduced ? ' (reduced motion)' : ''}`, () => {
    const pb = createPlayback({ reduced, size: '200' }).show(0, { play: false });
    pb.togglePlayAll();
    const seen = [pb.index];
    for (let n = 0; n < 200000 && pb.playing; n++) {
      pb.tick(0.05);
      if (pb.index !== seen.at(-1)) seen.push(pb.index);
    }
    assert.deepEqual(seen, WIDE_STEPS.map((_, i) => i));
    assert.equal(pb.t, WIDE_STEPS.at(-1).duration);
  });
}
