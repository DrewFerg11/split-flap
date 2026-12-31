import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, STEPS_BY_SIZE, SHAFT_TIP, WIDE_STEPS, WIDE_STAGES, WIDE_PACE, STAGE_MOTION, holdStages, FLAP_STAGES, FLAP_LIFT, SLOW_FLAPS, FULL_SPEED_AT, loadingDirection, flapPose, PART_IDS, PROP_IDS, CLAMP_FACES, evaluate, wideFlapPose, clampJaws, createPlayback, cameraAt } from '../src/lib/assembly-steps.js';
import { FLAPS, STEP, REST, PIN_R, MARK_AT, UNIT, MODULE_SIZES, FLAP, CONNECTORS, ringedDrum, unitFaces, flapDirection, plugEnd, wirePaths, WIRES } from '../src/lib/module-data.js';
import { unitFlap, unitSize } from '../src/lib/module-units.js';

const TAU = 2 * Math.PI;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const sameAngle = (a, b) => near(Math.atan2(Math.sin(a - b), Math.cos(a - b)), 0, 1e-9);
const W = ringedDrum(5), FAR = 5 * UNIT, F = unitFlap(unitSize(5), true);
const at = (id) => WIDE_STEPS.findIndex((s) => s.id === id);

test('sizes: the guide covers the 1U and the 5U, both real module sizes', () => {
  assert.deepEqual(Object.keys(STEPS_BY_SIZE), ['1', '5']);
  assert.equal(STEPS_BY_SIZE[1], STEPS);
  assert.equal(STEPS_BY_SIZE[5], WIDE_STEPS);
  for (const size of Object.keys(STEPS_BY_SIZE)) assert(MODULE_SIZES.some((m) => String(m.id ?? m) === size), size);
});

test('size picker: the guide greys out exactly the sizes it has no steps for, and old links open the 1U and 5U', () => {
  const page = readFileSync(new URL('../src/content/docs/guide/assemble.mdx', import.meta.url), 'utf8');
  const later = [...page.match(/later=\{\[([^\]]*)\]\}/)[1].matchAll(/'(\d)'/g)].map((m) => m[1]);
  assert.deepEqual([...later, ...Object.keys(STEPS_BY_SIZE)].sort(), ['1', '2', '3', '4', '5', '6']);
  assert.match(page, /old=\{\{ 33: '1', 200: '5' \}\}/);
  const picker = readFileSync(new URL('../src/components/SizePicker.astro', import.meta.url), 'utf8');
  assert.match(picker, /<button[^>]*disabled[^>]*aria-describedby="size-picker-later"/);
});

test('5U guide: every step names real parts and props, a usable camera and a timeline', () => {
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
      evaluate(i, t, '5');
      assert(cameraAt(i, t, '5'), `${step.id}: a view at ${t}`);
    }
  }
});

test('5U guide: the drum, then the 1U’s enclosure steps, then the drum in and the end cap last', () => {
  assert.deepEqual(WIDE_STEPS.map((s) => s.id), ['wideDrum', 'magnet', 'flaps', 'cap', 'wire', 'motor', 'board', 'retainer', 'drumIn', 'endCap']);
  for (const id of ['cap', 'wire', 'motor', 'retainer']) {
    // The same step, seen from its own angle where the longer top wall would hide the part.
    const { camera, cameras, ...own } = WIDE_STEPS[at(id)], { camera: c1, cameras: c2, ...one } = STEPS.find((s) => s.id === id);
    assert.deepEqual(own, one, `${id} is the 1U's step`);
  }
});

test('5U guide: fitted parts end where the finished module has them, highlights gone, and stay fitted', () => {
  WIDE_STEPS.forEach((step, i) => {
    const s = evaluate(i, step.duration, '5');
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
  const end = evaluate(at('endCap'), WIDE_STEPS[at('endCap')].duration, '5');
  for (const id of ['endCapScrews', 'endCapScrewBottom']) assert(near(end.parts[id].turn, 8 * TAU), `${id} turned all the way in`);
});

test('5U guide: a part’s moves run one after another, each from where the last ended', () => {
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

test('5U drum: the ring goes onto drum-far’s plug, then drum-near over it, along the axis; clamped on both outer faces', () => {
  const step = WIDE_STEPS[at('wideDrum')];
  const move = (part) => step.timeline.find((a) => a.type === 'move' && a.part === part);
  for (const part of ['drumRing', 'drumFlange']) {
    const m = move(part);
    assert(m.from[0] === 0 && m.from[1] === 0 && m.from[2] < 0, `${part} comes from the motor side, on the axis`);
  }
  // drum-near's socket starts clear of the plug: its mouth, moved back, short of the plug's end.
  assert(W.socket[1] + move('drumFlange').from[2] < W.plug[0]);
  assert(move('drumRing').start < move('drumFlange').start, 'the ring first');
  assert(W.plug[0] < W.ring[0] && W.ring[1] === W.plug[1], 'the ring sits on the plug, against drum-far');
  const [nearFace, farFace] = CLAMP_FACES[5];
  const closed = clampJaws(1, CLAMP_FACES[5]);
  assert(near(closed.nearPad[1], nearFace) && near(closed.farPad[0], farFace), 'pads on drum-near’s and drum-far’s outer faces');
  assert.deepEqual([nearFace, farFace], [W.nearDisc[0], W.farDisc[1]]);
});

test('the guide’s own flap faces: 1–52 on the 1U, spelled out on the 5U, in drum order', () => {
  assert.deepEqual(unitFaces(1), Array.from({ length: FLAPS }, (_, k) => String(k + 1)));
  assert.equal(unitFaces(5).length, FLAPS);
  assert.deepEqual([unitFaces(5)[0], unitFaces(5)[12], unitFaces(5)[20], unitFaces(5)[44], unitFaces(5)[51]],
    ['ONE', 'THIRTEEN', 'TWENTY-ONE', 'FORTY-FIVE', 'FIFTY-TWO']);
});

test('5U flaps: each goes in in its stages and ends where it rests, the drum turning a step between', () => {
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
  const pulledIn = (Math.PI * s3.lift.bow) ** 2 / (4 * ((F.z1 - F.z0) / 2));
  assert(pulledIn > F.z1 - F.neckZ1, 'the bow pulls the far tab in past its length');
  // The bow let out: the tab in.
  const s4 = pose(flip);
  assert(s4.lift.bow === 0 && s4.lift.bend === 0 && s4.lift.tilt === 0, 'straight again, tab in');
  // Then 180° to the front, turning one way all along.
  let last = s4.direction;
  for (let p = flip; p < 1; p += 0.01) { const d = pose(p).direction; assert(d <= last + 1e-12, 'toward the front'); last = d; }
  assert(sameAngle(pose(0.999999).direction, s4.theta - Math.PI / 2), 'lying forward, 180° from where it was turned');
  // Loaded flaps lie as they fell in (forward, at the station) until the drum is at rest, then settle.
  assert(sameAngle(pose(1, 0).direction, loadingDirection(s0.theta, 0)) && sameAngle(loadingDirection(s0.theta, 0), s0.theta - Math.PI / 2));
  assert(sameAngle(pose(1, 1).direction, flapDirection(s0.theta)));
  // The whole step: every flap ends in, settled, and the drum back at rest with the blank at the marks.
  const end = evaluate(i, step.duration, '5');
  assert.equal(end.flapMode, 'wide');
  assert.equal(end.flapSettle, 1);
  assert(end.flaps.every((f) => f.state === 'in'));
  assert(near(((end.drum * STEP) % TAU + TAU) % TAU, 0, 1e-9), 'drum back at rest');
  assert(sameAngle(wideFlapPose(0, end.drum, 1, end.flapSettle).theta, MARK_AT));
  // Mid-step, the loaded flaps still lie forward; in later steps they rest.
  assert.equal(evaluate(i, step.duration / 2, '5').flapSettle, 0);
  assert.equal(evaluate(at('drumIn'), 0, '5').flapSettle, 1);
});

test('5U flaps: the far tab never passes through drum-far’s rim on its way into the hole', () => {
  // The tab's tip along the axis (the bow pulls it in by about (pi h)^2 / 4L) and how far its underside
  // is from the axis (the hinge's radius, raised by the tilt and the bend; the bow's arch ends at the tab).
  const farHalf = (F.z1 - F.z0) / 2, t = F.t;
  for (let p = 0; p < WIDE_STAGES.slot; p += 0.001) {
    const pose = wideFlapPose(0, -13, p, 0);
    const tip = F.z1 + pose.z - (Math.PI * pose.lift.bow) ** 2 / (4 * farHalf);
    const under = PIN_R + pose.out + pose.lift.tilt + pose.lift.bend - t / 2;
    if (tip > W.farDisc[0]) assert(under >= 22.05, `p ${p.toFixed(3)}: tab tip at z ${tip.toFixed(2)} is over the disc, so it must be above the rim (${under.toFixed(2)})`);
  }
  // At the slot stage it is pulled in clear of the wall and level with the hole; let out, it is in.
  const s = wideFlapPose(0, -13, WIDE_STAGES.slot, 0);
  assert(F.z1 - (Math.PI * s.lift.bow) ** 2 / (4 * farHalf) < W.farDisc[0] && s.lift.bend === 0);
});

test('both sizes: a loaded flap never jumps as the drum carries it round; it settles only at rest', () => {
  // Every flap's hinge swept through the fill and the turn after it, at a twentieth of a step: the way it
  // lies as it fell in turns at most 5° per sample (it flops over the top smoothly, and hangs below).
  let worst = 0;
  for (const pose of [flapPose, wideFlapPose]) {
    for (let k = 0; k < FLAPS; k++) {
      let prev = null;
      for (let d = -13 + k; d <= 2 * FLAPS; d += 0.05) { // from when it goes in
        const p = pose(k, d, 1, 0);
        if (prev) worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(p.direction - prev.direction), Math.cos(p.direction - prev.direction))));
        prev = p;
      }
    }
  }
  assert(worst < (5 * Math.PI) / 180, `at most 5° per twentieth of a step (worst ${(worst * 180 / Math.PI).toFixed(1)}°)`);
  // Forward over the front from the station, hanging below the front, draped up the back.
  assert(sameAngle(loadingDirection(REST + 13 * STEP, 0), REST + 13 * STEP - Math.PI / 2));
  assert(sameAngle(loadingDirection(-Math.PI / 2, Math.PI), -Math.PI / 2) && sameAngle(loadingDirection(Math.PI, 1.5 * Math.PI), -Math.PI / 2));
  // While the last flaps go in, the first ones have come round to the top again and lie back, out of the
  // way; on the turn after, they flop over the top to the front.
  for (const pose of [flapPose, wideFlapPose]) {
    for (const k of [0, 1, 2]) {
      const lastIn = -13 + FLAPS - 1; // the drum as the last flap goes in
      const p = pose(k, lastIn, 1, 0);
      assert(sameAngle(p.direction, p.theta + Math.PI / 2), `flap ${k} lies back while the last ones go in`);
      const past = pose(k, lastIn + 8, 1, 0); // carried on past the top
      assert(sameAngle(past.direction, past.theta - Math.PI / 2), `flap ${k} has flopped over to the front`);
    }
  }
  // The settle (lying as they fell in → resting) only once the drum has stopped at rest.
  for (const size of ['1', '5']) {
    const step = STEPS_BY_SIZE[size].find((s) => s.id === 'flaps');
    const settle = step.timeline.find((a) => a.type === 'settle'), turn = step.timeline.find((a) => a.type === 'turn');
    assert(settle.start >= turn.start + turn.dur, `${size}: settles after the turn`);
    assert.equal((turn.to - turn.from) % FLAPS, (FLAPS - ((turn.from % FLAPS) + FLAPS) % FLAPS) % FLAPS, `${size}: the turn ends at rest`);
    assert(turn.to - turn.from >= FLAPS, `${size}: at least once round`);
  }
});

test('1U flaps: straight out and bowed, both tabs clear of the end walls, then in and laid forward', () => {
  const station = STEPS.find((s) => s.id === 'flaps').drum;
  const pose = (p) => flapPose(0, station, p, 0);
  const { release, forward } = FLAP_STAGES;
  // The bow pulls each tab tip in toward the middle by its share of (pi h)^2 / 4L.
  const tips = (bow) => {
    const { z0, z1, anchor } = FLAP.bow, L = z1 - z0, shrink = (Math.PI * bow) ** 2 / (4 * L * L);
    return [z0 + (anchor - z0) * shrink, z1 - (z1 - anchor) * shrink];
  };
  // While a tab is at the discs' radius, bowed, it is between the drum-flange (inner face 8.85) and the
  // far disc (inner face 38.95).
  for (let p = 0; p < release; p += 0.005) {
    const s = pose(p);
    assert(sameAngle(s.direction, s.theta), 'straight out');
    assert.equal(s.lift.bow, FLAP_LIFT.bow, 'bowed all the way in');
    const [near, far] = tips(s.lift.bow);
    if (PIN_R + s.out - 0.4 < 22.05) assert(near > 8.85 && far < 38.95, `p ${p.toFixed(3)}: tabs between the end walls`);
  }
  // Let out, the tabs are in their holes; then it is laid forward, 90° from straight out.
  const inHoles = pose(forward);
  assert(inHoles.out === 0 && inHoles.lift.bow === 0 && sameAngle(inHoles.direction, inHoles.theta));
  assert.deepEqual(tips(0), [FLAP.bow.z0, FLAP.bow.z1]);
  assert(sameAngle(pose(0.9999999).direction, inHoles.theta - Math.PI / 2), 'laid forward');
  // The whole step: every flap in, settled, the drum at rest.
  const i = STEPS.findIndex((s) => s.id === 'flaps'), end = evaluate(i, STEPS[i].duration);
  assert.equal(end.flapSettle, 1);
  assert(end.flaps.every((f) => f.state === 'in'));
  assert.equal(evaluate(i, STEPS[i].duration / 2).flapSettle, 0);
});

test('both sizes: two flaps slowly, speeding up to full speed by the fifth, all the same way', () => {
  const durations = (size) => STEPS_BY_SIZE[size].find((s) => s.id === 'flaps').timeline.find((a) => a.type === 'flaps').schedule.map((s) => s.insert + s.turn);
  for (const size of ['1', '5']) {
    const dur = durations(size);
    assert(size === '5' ? dur[0] === WIDE_PACE.first && dur[0] > dur[1] : near(dur[0], dur[1]), `${size}: the first two slow (the 5U's first slowest)`);
    assert(dur[1] > dur[2] && dur[2] > dur[3] && dur[3] > dur[4], `${size}: speeding up`);
    assert(dur[4] < dur[0] / 4);
    assert.equal(FULL_SPEED_AT, 4);
    assert.equal(SLOW_FLAPS, 2);
  }
  // The 1U: full speed from the fifth to the end.
  const d1U = durations('1');
  assert(d1U.slice(FULL_SPEED_AT).every((d) => near(d, d1U[FULL_SPEED_AT])));
  // The 5U: quicker still from the tenth flap, then the last two slowing again.
  const d5U = durations('5');
  assert(d5U.slice(FULL_SPEED_AT, WIDE_PACE.fastFrom).every((d) => near(d, WIDE_PACE.quick)), 'full speed from the fifth');
  assert(d5U.slice(WIDE_PACE.fastFrom, FLAPS - 2).every((d) => near(d, WIDE_PACE.fast)) && WIDE_PACE.fast < WIDE_PACE.quick, 'quicker from the tenth');
  assert(WIDE_PACE.fastFrom === 9, 'the tenth flap is flap 9');
  assert(d5U[FLAPS - 2] > WIDE_PACE.quick && d5U[FLAPS - 1] > d5U[FLAPS - 2], 'the last two slow down');
});

test('5U flaps: the first flap holds at each stage with its label up; the rest move straight through', () => {
  const i = at('flaps'), step = WIDE_STEPS[i];
  const flaps = step.timeline.find((a) => a.type === 'flaps'), slot = flaps.schedule[0];
  const starts = flaps.stages.map((st) => st.from), edges = [...starts, 1], n = starts.length;
  assert.deepEqual(starts, Object.values(WIDE_STAGES), 'the stages in order');
  for (let j = 0; j < n; j++) {
    // Each stage gets an equal share of the time: moving through the first part, then holding at its end.
    const u0 = j / n, u1 = (j + 1) / n;
    assert(near(holdStages(u0 + (u1 - u0) * STAGE_MOTION, starts), edges[j + 1], 1e-9), `stage ${j}: moved by the hold`);
    assert(near(holdStages(u0 + (u1 - u0) * 0.99, starts), edges[j + 1], 1e-9), `stage ${j}: still held`);
    // The label during the hold is the stage's own, and the hold is long enough to read it.
    const s = evaluate(i, slot.start + slot.insert * (u0 + (u1 - u0) * 0.9), '5');
    assert(s.callouts.some((c) => c.text === flaps.stages[j].text), `stage ${j}: its label up while it holds`);
    assert(slot.insert * (u1 - u0) * (1 - STAGE_MOTION) >= 1.8, `stage ${j}: held long enough to read`);
  }
  // The second flap moves straight through.
  const s2 = flaps.schedule[1], mid = evaluate(i, s2.start + s2.insert / 2, '5');
  assert(near(mid.flaps[1].progress, 0.5, 1e-9));
});

test('the slider: seeking pauses the step at that moment, and Play carries on from there', () => {
  for (const size of ['1', '5']) {
    const pb = createPlayback({ reduced: false, size }).show(2);
    pb.tick(0.5).seek(7.25);
    assert(!pb.playing && pb.t === 7.25, `${size}: paused at the moment dragged to`);
    pb.tick(1);
    assert.equal(pb.t, 7.25, `${size}: stays there`);
    pb.togglePause().tick(0.5);
    assert(pb.playing && near(pb.t, 7.75), `${size}: Play carries on from there`);
    assert.equal(pb.seek(-3).t, 0);
    assert.equal(pb.seek(1e6).t, STEPS_BY_SIZE[size][2].duration);
  }
});

test('Pause stops a step where it is and Play carries on; a finished step plays again', () => {
  for (const size of ['1', '5']) {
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

test('5U flap: the 1U’s profile at the 5U’s length, tabs into both discs, knuckle at the drum-ring', () => {
  assert(near(F.z1 - F.z0, 197, 1e-6));
  assert(F.tabZ0 >= W.nearDisc[0] && F.neckZ0 >= W.nearDisc[1], 'near tab in drum-near’s disc');
  assert(F.tabZ1 <= W.farDisc[1] && F.neckZ1 <= W.farDisc[0], 'far tab in drum-far’s disc');
  assert(F.knuckle.z0 < W.ring[0] && F.knuckle.z1 > W.ring[1], 'the knuckle spans the drum-ring');
  assert(near((F.knuckle.z0 + F.knuckle.z1) / 2, (F.z0 + F.z1) / 2, 0.1), 'at the middle of the flap');
});

test('5U guide: the drum goes in from past the far end, turns onto the shaft, then home', () => {
  const i = at('drumIn'), step = WIDE_STEPS[i];
  const moves = (part) => step.timeline.filter((a) => a.type === 'move' && a.part === part);
  const strip = (ms) => ms.map(({ from, to, start, dur }) => [from, to, start, dur]);
  // Drum-far (with the flaps), the ring and drum-near move as one.
  assert.deepEqual(strip(moves('drumRing')), strip(moves('rotor')));
  assert.deepEqual(strip(moves('drumFlange')), strip(moves('rotor')));
  const [slide, home] = moves('rotor'), turn = step.timeline.find((a) => a.type === 'turn');
  assert(slide.from[2] + W.nearDisc[0] > FAR + 7, 'starts clear of the far end and its lugs');
  assert(near(slide.to[2], SHAFT_TIP - W.hub, 0.5) && slide.to[2] > SHAFT_TIP - W.hub, 'stops at the shaft');
  assert(slide.start + slide.dur <= turn.start && turn.start + turn.dur <= home.start);
  assert(turn.from < 0 && turn.to === 0);
  const done = evaluate(i, step.duration, '5');
  assert.equal(done.drum, 0);
  for (const id of ['rotor', 'drum', 'drumRing', 'drumFlange', 'magnet', 'flaps']) assert.deepEqual(done.parts[id].offset.map((v) => +v.toFixed(9)), [0, 0, 0], `${id} home`);
});

test('5U guide: the end cap goes on along the axis, its pin into drum-far’s hollow end', () => {
  const step = WIDE_STEPS[at('endCap')];
  assert.equal(at('endCap'), WIDE_STEPS.length - 1, 'the last step');
  const m = step.timeline.find((a) => a.type === 'move' && a.part === 'endCap');
  assert(m.from[0] === 0 && m.from[1] === 0 && m.from[2] > 0, 'from the far side, on the axis');
  assert(W.capPin > W.ring[1] && W.capPin < W.farDisc[0], 'the pin reaches into drum-far');
});

test('5U guide: the board step’s wires stay on their pins and end as the finished module’s', () => {
  const i = at('board'), step = WIDE_STEPS[i];
  for (const t of [0, 4.4, 8.8, 12, step.duration]) {
    const s = evaluate(i, t, '5');
    for (const path of wirePaths(s.wires)) {
      const w = WIRES.find((x) => x.id === path.wire);
      const end = plugEnd(w.connector, path.pin).map((v, k) => v + s.wires.offsets.board[k]);
      assert.deepEqual(path.points.at(-1).map((v) => +v.toFixed(9)), end.map((v) => +v.toFixed(9)));
    }
  }
  const done = evaluate(i, step.duration, '5');
  assert.deepEqual(wirePaths(done.wires).map((p) => p.points), wirePaths().map((p) => p.points));
});

for (const reduced of [false, true]) {
  test(`5U guide: Play all plays every step to the end${reduced ? ' (reduced motion)' : ''}`, () => {
    const pb = createPlayback({ reduced, size: '5' }).show(0, { play: false });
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
