import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { app, layout, leaderboard, position, toPar, thru, spell } from '../public/demo/golf/config.js';

test('golf: every view fits the 16-module rows and uses only printed flaps', () => {
  checkApp(app, 11);
  assert(layout.rows.every((row) => row.modules.length === 16));
  assert.deepEqual(layout.rows[0].modules.map((module, i) => (module.gap ? i : -1)).filter((i) => i >= 0), [2, 12, 14], 'gaps before the name, score and holes');
});

test('golf: scores to par, positions with ties, holes and names', () => {
  assert.deepEqual(toPar(-12), ['−1', '2']);
  assert.deepEqual(toPar(-5), ['−', '5']);
  assert.deepEqual(toPar(0), ['', 'E']);
  assert.deepEqual(toPar(3), ['+', '3']);
  assert.deepEqual(toPar(12), ['+1', '2']);
  assert.deepEqual(toPar(-40), ['', '?']);
  assert.deepEqual(position(4, true), ['T', '4']);
  assert.deepEqual(position(12, false), ['1', '2']);
  assert.deepEqual(position(12, true), ['T1', '2']);
  assert.deepEqual(thru('F'), ['', 'F']);
  assert.deepEqual(thru(14), ['1', '4']);
  assert.equal(spell('VANDERMEULEN').join(''), 'VANDERMEUL', 'names longer than ten are cut');
  assert.deepEqual(spell("O'DONNELL").slice(0, 2), ['O', "'"]);
});

test('golf: tied players share the better position', () => {
  const rows = leaderboard([['A', -5, 'F'], ['B', -7, 'F'], ['C', -5, 'F'], ['D', -4, 'F']]);
  assert.deepEqual(rows.map((row) => row.slice(0, 2).join('')), ['1', 'T2', 'T2', '4']);
});

test('golf: the playoff ends with the winner first and the runner-up second', () => {
  const [, , decided] = app.createViews(app.defaults).playoff.build().frames;
  assert.deepEqual(decided.slice(1, 3).map((row) => row.slice(0, 2).join('')), ['1', '2']);
});
