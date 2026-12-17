import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { app as indycar } from '../public/demo/indycar/config.js';
import { app as nascar } from '../public/demo/nascar/config.js';
import * as INDY from '../public/demo/indycar/data.js';
import * as CUP from '../public/demo/nascar/data.js';
import { car, moved, pass, pitCycle } from '../public/demo/racing/race.js';

const textFlaps = (app) => app.drums.name.flaps.filter((flap) => flap && !flap.startsWith('c:') && flap !== '@open');

for (const [app, data, rows, field] of [[indycar, INDY, 12, 33], [nascar, CUP, 11, 40]]) {
  test(app.id + ': every view fits the board and uses only printed flaps', () => {
    checkApp(app, rows);
  });

  test(app.id + ': the field, car numbers and orders are consistent', () => {
    const numbers = Object.values(data.CARS);
    assert.equal(new Set(numbers).size, numbers.length, 'car numbers are unique');
    assert(numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 99));
    assert.deepEqual(textFlaps(app).sort(), Object.keys(data.CARS).sort(), 'the driver drum prints exactly the sample drivers');
    for (const order of [data.MID, data.FINAL]) assert.deepEqual([...order].sort(), [...data.GRID].sort());
    assert.equal(data.GRID.length, field);
    assert.equal(new Set(data.GRID).size, field);
  });

  test(app.id + ': two name modules that swap turn once round the drum between them', () => {
    const flaps = app.drums.name.flaps;
    const passes = app.createViews(app.defaults).passes.build().frames;
    for (let f = 1; f < passes.length; f++) {
      const changed = passes[f].map((row, r) => [passes[f - 1][r][0], row[0]]).filter(([a, b]) => a !== b);
      const turned = changed.reduce((sum, [a, b]) => sum + (flaps.indexOf(b) - flaps.indexOf(a) + flaps.length) % flaps.length, 0);
      assert.equal(turned, flaps.length * changed.length / 2);
    }
  });
}

test('racing: car numbers, places gained, passes and pit cycles', () => {
  assert.deepEqual(car(7), ['', '7']);
  assert.deepEqual(car(48), ['4', '8']);
  assert.deepEqual(moved(3), ['↑', '3']);
  assert.deepEqual(moved(-12), ['↓', '12']);
  assert.deepEqual(moved(0), ['', '−']);
  assert.deepEqual(moved(25), ['↑', '?']);
  assert.deepEqual(pass(['A', 'B', 'C'], 3), ['A', 'C', 'B']);
  assert.deepEqual(pitCycle(['A', 'B', 'C', 'D', 'E'], ['B', 'D'], 2), ['A', 'C', 'B', 'D', 'E']);
});

test('nascar: stage points 10 to 1, and the one-off entry shows a blank name with its number', () => {
  const views = nascar.createViews(nascar.defaults);
  const points = views.stage.build().frames[1].slice(1).map((row) => row.slice(1).join(''));
  assert.deepEqual(points, ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1']);
  const oneoff = views.oneoff.build().frames[0][CUP.ONE_OFF.position];
  assert.deepEqual(oneoff, ['', ...car(CUP.ONE_OFF.car)]);
  assert(!Object.values(CUP.CARS).includes(CUP.ONE_OFF.car));
});
