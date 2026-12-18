import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, STEPS_BY_SIZE, WIDE_STEPS, WIDE_STAGES, SLOW_FLAPS, FULL_SPEED_AT, loadedDirection, loadedOffset, LOADED_ZONE, PART_IDS, PROP_IDS, CLAMP_FACES, evaluate, wideFlapPose, clampJaws, createPlayback, cameraAt } from '../src/lib/assembly-steps.js';
import { FLAPS, STEP, REST, PIN_R, MARK_AT, SIZES, WIDE, WIDE_FLAP, WIDE_ITEMS, CONNECTORS, flapDirection, plugEnd, wirePaths, WIRES } from '../src/lib/module-data.js';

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
  // Flap 0 at the station, where the flaps go in (the drum 13 steps back from rest).
  const station = WIDE_STEPS[i].drum;
  const pose = (p, settle = 0) => wideFlapPose(0, station, p, settle);
  const { middle, turn, bow, lower, slot, flip } = WIDE_STAGES;
  assert(0 < middle && middle < turn && turn < bow && bow < lower && lower < slot && slot < flip && flip < 1, 'seven stages, in order');
  // Tilted, straight out, coming in: the far end up, the near tab not yet in.
  const s0 = pose(0);
  assert(sameAngle(s0.direction, s0.theta) && s0.out > 10 && s0.z > 0 && s0.lift.tilt > 10, 'tilted, straight out, coming in');
  // The middle seated: the tilt gone, the far end a little up, still straight out.
  const s1 = pose(turn);
  assert(s1.out === 0 && s1.z === 0 && s1.lift.tilt === 0 && s1.lift.bend > 0 && sameAngle(s1.direction, s1.theta), 'middle in, far end up');
  // Turned 90° backwards (away from the front), its far end on drum-far's wall.
  const s2 = pose(bow);
  assert(sameAngle(s2.direction, s2.theta + Math.PI / 2) && s2.lift.bend > 0 && s2.lift.bow === 0, 'turned 90° backwards');
  // Bowed, the far tab still up on the rim; then lowered into line with the hole, the bow held.
  const sb = pose(lower);
  assert(sameAngle(sb.direction, sb.theta + Math.PI / 2) && sb.lift.bend > 0 && sb.lift.bow > 0, 'bowed, tab still up');
  const s3 = pose(slot);
  assert(sameAngle(s3.direction, s3.theta + Math.PI / 2) && s3.lift.bend === 0 && s3.lift.bow > 0, 'bowed, tab lowered');
  const pulledIn = (Math.PI * s3.lift.bow) ** 2 / (4 * ((WIDE_FLAP.z1 - WIDE_FLAP.z0) / 2));
  assert(pulledIn > WIDE_FLAP.z1 - WIDE_FLAP.neckZ1, 'the bow pulls the far tab in past its length');
  // The bow let out: the tab in.
  const s4 = pose(flip);
  assert(s4.lift.bow === 0 && s4.lift.bend === 0 && s4.lift.tilt === 0, 'straight again, tab in');
  // Then 180° to the front, turning one way all along.
  let last = s4.direction;
  for (let p = flip; p < 1; p += 0.01) { const d = pose(p).direction; assert(d <= last + 1e-12, 'toward the front'); last = d; }
  assert(sameAngle(pose(0.999999).direction, s4.theta - Math.PI / 2), 'lying forward, 180° from where it was turned');
  // Loaded flaps lie forward until the drum is done, then settle to how they rest.
  assert(sameAngle(pose(1, 0).direction, loadedDirection(s0.theta)) && sameAngle(loadedDirection(s0.theta), s0.theta - Math.PI / 2));
  assert(sameAngle(pose(1, 1).direction, flapDirection(s0.theta)));
  // The whole step: every flap ends in, settled, and the drum back at rest with the blank at the marks.
  const end = evaluate(i, step.duration, '200');
  assert.equal(end.flapMode, 'wide');
  assert.equal(end.flapSettle, 1);
  assert(end.flaps.every((f) => f.state === 'in'));
  assert(near(((end.drum * STEP) % TAU + TAU) % TAU, 0, 1e-9), 'drum back at rest');
  assert(sameAngle(wideFlapPose(0, end.drum, 1, end.flapSettle).theta, MARK_AT));
  // Mid-step, the loaded flaps still lie forward; in later steps they rest.
  assert.equal(evaluate(i, step.duration / 2, '200').flapSettle, 0);
  assert.equal(evaluate(at('drumIn'), 0, '200').flapSettle, 1);
});

test('200 mm flaps: the far tab never passes through drum-far’s rim on its way into the hole', () => {
  // The tab's tip along the axis (the bow pulls it in by about (pi h)^2 / 4L) and how far its underside
  // is from the axis (the hinge's radius, raised by the tilt and the bend; the bow's arch ends at the tab).
  const farHalf = (WIDE_FLAP.z1 - WIDE_FLAP.z0) / 2, t = WIDE_FLAP.t;
  for (let p = 0; p < WIDE_STAGES.slot; p += 0.001) {
    const pose = wideFlapPose(0, -13, p, 0);
    const tip = WIDE_FLAP.z1 + pose.z - (Math.PI * pose.lift.bow) ** 2 / (4 * farHalf);
    const under = PIN_R + pose.out + pose.lift.tilt + pose.lift.bend - t / 2;
    if (tip > WIDE.farDisc[0]) assert(under >= 22.05, `p ${p.toFixed(3)}: tab tip at z ${tip.toFixed(2)} is over the disc, so it must be above the rim (${under.toFixed(2)})`);
  }
  // At the slot stage it is pulled in clear of the wall and level with the hole; let out, it is in.
  const s = wideFlapPose(0, -13, WIDE_STAGES.slot, 0);
  assert(WIDE_FLAP.z1 - (Math.PI * s.lift.bow) ** 2 / (4 * farHalf) < WIDE.farDisc[0] && s.lift.bend === 0);
});

test('200 mm flaps: a loaded flap never jumps as the drum carries it round, filling or settling', () => {
  // Sweep every flap's hinge through the whole fill (and the turn to rest) at a twentieth of a step, at
  // several points of the settle, and check its way turns smoothly. The front, where a resting flap
  // falls (flapDirection's own steep fall, the same on the 33), is left out.
  const falling = (theta) => { const a = ((theta * 180 / Math.PI) % 360 + 360) % 360; return a > 350 || a < 4.5; };
  let worst = 0;
  for (const settle of [0, 0.25, 0.5, 0.75, 1]) {
    for (let k = 0; k < FLAPS; k++) {
      let prev = null;
      for (let d = -13; d <= 40; d += 0.05) {
        const p = wideFlapPose(k, d, 1, settle);
        if (prev && !falling(p.theta) && !falling(prev.theta)) worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(p.direction - prev.direction), Math.cos(p.direction - prev.direction))));
        prev = p;
      }
    }
  }
  assert(worst < (5 * Math.PI) / 180, `turns at most 5° per twentieth of a step (worst ${(worst * 180 / Math.PI).toFixed(1)}°)`);
  // Lying forward at the station, resting where the offset has faded out.
  const station = REST + 13 * STEP;
  assert(sameAngle(loadedDirection(station), station - Math.PI / 2), 'forward over the front at the station');
  assert.equal(loadedOffset((LOADED_ZONE.to[1] + 10) * Math.PI / 180), 0);
  assert.equal(loadedOffset((LOADED_ZONE.from[0] - 1) * Math.PI / 180), 0);
});

test('both sizes: two flaps slowly, speeding up to full speed by the fifth, all the same way', () => {
  for (const size of ['33', '200']) {
    const step = STEPS_BY_SIZE[size].find((s) => s.id === 'flaps');
    const { schedule } = step.timeline.find((a) => a.type === 'flaps');
    const dur = schedule.map((s) => s.insert + s.turn);
    assert(near(dur[0], dur[1]), `${size}: the first two at one pace`);
    assert(dur[1] > dur[2] && dur[2] > dur[3] && dur[3] > dur[4], `${size}: speeding up`);
    assert(dur.slice(FULL_SPEED_AT).every((d) => near(d, dur[FULL_SPEED_AT])), `${size}: full speed from the fifth`);
    assert.equal(FULL_SPEED_AT, 4);
    assert.equal(SLOW_FLAPS, 2);
    assert(dur[4] < dur[0] / 4);
  }
});

test('Pause stops a step where it is and Play carries on; a finished step plays again', () => {
  for (const size of ['33', '200']) {
    const pb = createPlayback({ reduced: false, size }).show(2);
    pb.tick(1);
    const t = pb.t;
    pb.togglePause();
    pb.tick(1);
    assert.equal(pb.t, t, `${size}: paused`);
    pb.togglePause().tick(0.5);
    assert(near(pb.t, t + 0.5), `${size}: carries on`);
    // Pausing Play all holds it; Play carries on with Play all still on.
    const all = createPlayback({ reduced: false, size }).show(0, { play: false });
    all.togglePlayAll().tick(0.5);
    all.togglePause();
    assert(!all.playing && all.playAll && !all.running());
    all.togglePause();
    assert(all.running());
    // At the end of a step (not Play all), Play replays it.
    const done = createPlayback({ reduced: false, size }).show(1);
    for (let n = 0; n < 4000 && done.playing; n++) done.tick(0.05);
    assert(!done.playing);
    done.togglePause();
    assert(done.playing && done.t === 0, `${size}: plays again`);
  }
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
