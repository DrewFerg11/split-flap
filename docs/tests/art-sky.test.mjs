import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { walk, tally } from './walk.mjs';
import { app as prompts } from '../public/demo/drawing-prompts/config.js';
import { app as seedCity } from '../public/demo/seed-city/config.js';
import { app as clock, moment } from '../public/demo/calendar-clock/config.js';
import { app as flights } from '../public/demo/flight-tracker/config.js';

// The turns after leaving home, for a sequence walked from home: every step 1 flap except a `seam`-flap
// turn exactly once every `every` steps (the first one sooner if the walk starts partway into a cycle).
function assertSeams(turns, seam, every) {
  const steps = turns.slice(1);
  const at = steps.flatMap((t, i) => (t === 1 ? [] : [i]));
  assert(at.length >= 1, 'the walk is long enough to reach a seam');
  assert(at.every((i) => steps[i] === seam), 'every long turn is the ' + seam + '-flap seam: ' + JSON.stringify(tally(steps)));
  assert(at[0] < every, 'the first seam comes within one round');
  at.slice(1).forEach((i, k) => assert.equal(i - at[k], every, 'seams are ' + every + ' steps apart'));
  assert(steps.length - 1 - at.at(-1) < every, 'no seam is missed at the end');
}

test('drawing prompts: every view fits its two rows and uses only printed flaps', () => {
  checkApp(prompts, 2);
  assert.equal(prompts.drums.subject.flaps.filter((f) => f && !f.startsWith('@') && !f.startsWith('c:')).length, 24);
});

test('Seed City: GROW is one flap, with a 5-flap seam every 48 presses', () => {
  checkApp(seedCity, 1);
  const scenes = seedCity.createViews(seedCity.defaults).grow.build().frames.map((f) => f[0][0]);
  assertSeams(walk(seedCity.drums.scene.flaps, Array.from({ length: 10 }, () => scenes).flat()), 5, 48);
});

test('calendar clock: walking four years minute by minute turns each drum as the flap plan says', () => {
  checkApp(clock, 2);
  assert.deepEqual(moment(new Date('2026-11-09T19:42:00Z')), [['MON', 'NOV', '9'], ['19', '4', '2']]);
  const ids = [['day', 'month', 'date'], ['hour', 'm10', 'm1']];
  const values = Object.fromEntries(ids.flat().map((id) => [id, []]));
  for (let t = Date.parse('2026-01-01T00:00:00Z'); t <= Date.parse('2030-01-01T00:00:00Z'); t += 60000) {
    const m = moment(new Date(t));
    ids.forEach((row, r) => row.forEach((id, c) => { if (values[id].at(-1) !== m[r][c]) values[id].push(m[r][c]); }));
  }
  const turns = (id) => walk(clock.drums[id].flaps, values[id]);
  // The flap plan's seam table: 3 flaps every 50 minute changes, 5 every 48 tens or hour changes,
  // 4 every 49 weekdays, 5 every 48 months (exactly at the four-year mark).
  assertSeams(turns('m1'), 3, 50);
  assertSeams(turns('m10'), 5, 48);
  assertSeams(turns('hour'), 5, 48);
  assertSeams(turns('day'), 4, 49);
  assertSeams(turns('month'), 5, 48);
  // The date wraps 22–25 flaps at each month end; otherwise one flap.
  const dates = turns('date').slice(1);
  assert(dates.every((t) => t === 1 || (t >= 22 && t <= 25)));
  assert.equal(dates.filter((t) => t > 1).length, 48);
});

test('flight tracker: every view fits and the direction steps one flap, with a 5-flap seam every 48 steps', () => {
  checkApp(flights, 2);
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  assertSeams(walk(flights.drums.direction.flaps, Array.from({ length: 13 }, () => points).flat()), 5, 48);
});
