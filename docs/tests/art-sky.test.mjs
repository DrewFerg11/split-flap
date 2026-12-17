import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { app as prompts } from '../public/demo/drawing-prompts/config.js';
import { app as seedCity } from '../public/demo/seed-city/config.js';
import { app as clock, moment } from '../public/demo/calendar-clock/config.js';
import { app as flights } from '../public/demo/flight-tracker/config.js';

// The index of `to` reached by turning forward from `from` on a drum.
const steps = (flaps, from, to) => { const a = flaps.indexOf(from); for (let k = 1; k <= flaps.length; k++) if (flaps[(a + k) % flaps.length] === to) return k; return Infinity; };

test('drawing prompts: every view fits its two rows and uses only printed flaps', () => {
  checkApp(prompts, 2);
  assert.equal(prompts.drums.subject.flaps.filter((f) => f && !f.startsWith('@') && !f.startsWith('c:')).length, 24);
});

test('Seed City: the cycle is printed four times, so every scene is one flap from the next', () => {
  checkApp(seedCity, 1);
  const flaps = seedCity.drums.scene.flaps, frames = seedCity.createViews(seedCity.defaults).grow.build().frames;
  for (let i = 0; i < frames.length; i++) assert.equal(steps(flaps, frames[i][0][0], frames[(i + 1) % frames.length][0][0]), 1);
});

test('calendar clock: every view fits, and each minute moves every drum at most one flap', () => {
  checkApp(clock, 2);
  assert.deepEqual(moment(new Date('2026-11-09T19:42:00Z')), [['MON', 'NOV', '9'], ['19', '4', '2']]);
  const ids = [['day', 'month', 'date'], ['hour', 'm10', 'm1']];
  // A whole year, minute by minute, apart from the date drum's month-end wrap.
  let previous = moment(new Date('2026-01-01T00:00:00Z'));
  for (let t = Date.parse('2026-01-01T00:01:00Z'); t < Date.parse('2027-01-01T00:00:00Z'); t += 60000) {
    const next = moment(new Date(t));
    ids.forEach((row, r) => row.forEach((id, c) => {
      if (previous[r][c] === next[r][c] || (id === 'date' && next[r][c] === '1')) return;
      assert.equal(steps(clock.drums[id].flaps, previous[r][c], next[r][c]), 1, id + ' ' + previous[r][c] + ' → ' + next[r][c]);
    }));
    previous = next;
  }
});

test('flight tracker: every view fits and a passing aircraft steps the direction one flap at a time', () => {
  checkApp(flights, 2);
  const flaps = flights.drums.direction.flaps;
  for (const [a, b] of [['NE', 'E'], ['E', 'SE'], ['SE', 'S'], ['NW', 'N']]) assert.equal(steps(flaps, a, b), 1);
});
