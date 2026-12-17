import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAPS, STEP, CPR, AFTER_HALL, REST, HALL_EDGE, EXPLODE, BOARD, FOOTPRINTS,
  flapDirection, hallActive, shownIndex, explodeOffset,
} from '../src/lib/module-data.js';

const deg = (r) => (r * 180) / Math.PI;
const off = (r, d) => Math.abs(deg(Math.atan2(Math.sin(r - (d * Math.PI) / 180), Math.cos(r - (d * Math.PI) / 180))));

test('module model: the showing flap stands, the one before it hangs', () => {
  assert(off(flapDirection(REST), 90) < 2, 'standing at the top of the window');
  assert(off(flapDirection(-REST), -90) < 2, 'hanging below the front');
  assert(off(flapDirection(0), 90) < 2, 'still standing as its pin reaches the front');
  assert(off(flapDirection(-REST / 2), 45) < 2, 'a quarter of the way through its fall');
});

test('module model: every flap moves smoothly as the drum turns (no jumps, the fall included)', () => {
  let prev = flapDirection(0);
  for (let i = 1; i <= 36000; i++) {
    const theta = (i / 36000) * 2 * Math.PI;
    const now = flapDirection(theta);
    const d = Math.atan2(Math.sin(now - prev), Math.cos(now - prev));
    assert(Math.abs(deg(d)) < 2, `jump of ${deg(d).toFixed(2)}° at ${deg(theta).toFixed(2)}°`);
    prev = now;
  }
});

test('module model: homing lands on the blank, with the firmware numbers', () => {
  assert.equal(Math.round((AFTER_HALL * CPR) / FLAPS), 8142);
  assert(hallActive(HALL_EDGE), 'the magnet is over the sensor at the hall edge');
  assert(!hallActive(HALL_EDGE + 2 * STEP));
  assert.equal(shownIndex(HALL_EDGE + AFTER_HALL * STEP), 0, 'blank after counting on from the edge');
  assert.equal(shownIndex(0), 0);
  assert.equal(shownIndex(STEP), 1);
});

test('module model: parts sit assembled at 0 and come out by the end of the slider', () => {
  for (const id of Object.keys(EXPLODE)) {
    assert.deepEqual(explodeOffset(id, 0), [0, 0, 0], id);
    const end = explodeOffset(id, 1);
    assert(Math.hypot(...end) > 10, id);
    assert.deepEqual(explodeOffset(id, 1.5), end, `${id} holds still past the end`);
  }
});

test('module model: board parts lie on the 32 × 54 board', () => {
  for (const [ref, , x, y] of FOOTPRINTS) {
    assert(x >= 0 && x <= BOARD.w && y >= 0 && y <= BOARD.h, ref);
  }
});
