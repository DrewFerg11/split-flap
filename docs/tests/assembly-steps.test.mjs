import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, PART_IDS, PROP_IDS, ITEMS, evaluate, flapPose, STATION } from '../src/lib/assembly-steps.js';
import { FLAPS, STEP, REST, MARK_AT, flapDirection } from '../src/lib/module-data.js';

const TAU = 2 * Math.PI;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const sameAngle = (a, b) => near(Math.atan2(Math.sin(a - b), Math.cos(a - b)), 0, 1e-9);

test('assembly guide: every step names real parts and props, a usable camera and a timeline', () => {
  for (const step of STEPS) {
    assert(step.title && step.text, step.id);
    for (const id of [...step.placed, ...step.adds]) assert(PART_IDS.includes(id), `${step.id}: unknown part ${id}`);
    for (const a of step.timeline) {
      if (a.part) assert(PART_IDS.includes(a.part), `${step.id}: unknown part ${a.part}`);
      if (a.id) assert(PROP_IDS.includes(a.id), `${step.id}: unknown prop ${a.id}`);
      if (a.start !== undefined) assert(a.start >= 0 && a.start <= step.duration, `${step.id}: ${a.type} starts outside the step`);
    }
    const { dir, target, distance } = step.camera;
    assert(Math.hypot(...dir) > 0.5 && target.every(Number.isFinite) && distance >= 40 && distance <= 600, `${step.id}: camera`);
    for (const t of [0, step.duration / 3, step.duration]) evaluate(STEPS.indexOf(step), t); // runs without error
  }
});

test('assembly guide: the near-flange and the magnet end seated, the marks at the flap station', () => {
  const s1 = evaluate(0, STEPS[0].duration), s2 = evaluate(1, STEPS[1].duration);
  assert.deepEqual(s1.parts.nearFlange.offset, [0, 0, 0]);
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
  // The guide's flap names are the model's drum, in order.
  const { ITEMS: drum } = await import('../src/lib/module-model.js');
  assert.deepEqual(ITEMS, drum.map((item) => item.replace(/^c:/, '')));
});

test('assembly guide: after the last step the drum is the finished module’s drum', () => {
  const last = STEPS.length - 1;
  const s = evaluate(last, STEPS[last].duration);
  assert(near(((s.drum * STEP) % TAU + TAU) % TAU, 0, 1e-9) || near(((s.drum * STEP) % TAU + TAU) % TAU, TAU, 1e-9), 'drum back at rest');
  for (const id of ['drum', 'nearFlange', 'magnet', 'flaps']) {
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
