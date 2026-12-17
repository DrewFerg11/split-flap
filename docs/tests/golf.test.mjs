import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { app, layout, leaderboard, position, toPar, thru, spell } from '../public/demo/golf/config.js';
import { BIRDIE } from '../public/demo/golf/data.js';
import { travel } from '../public/demo/league/travel.js';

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

test('golf: the birdie lowers the score by one, holes never go back, and the row rises or holds', () => {
  const frames = app.createViews(app.defaults).birdie.build().frames;
  const row = (frame) => frame.slice(1).find((r) => r.slice(2, 12).join('') === BIRDIE.player);
  const [before, after] = [row(frames[0]), row(frames[2])];
  const score = (r) => { const t = r.slice(12, 14).join(''); return t === 'E' ? 0 : Number(t.replace('−', '-').replace('+', '')); };
  const holes = (r) => (r[15] === 'F' ? 18 : Number(r.slice(14, 16).join('')));
  const place = (r) => Number(r.slice(0, 2).join('').replace('T', ''));
  assert.equal(score(after), score(before) - 1, 'one stroke better');
  assert.equal(holes(after), holes(before) + 1, 'one more hole played');
  assert(place(after) <= place(before), 'the row rises or holds');
  assert(frames[1].slice(1).some((r) => r.every((cell) => cell === 'c:red')), 'the row flashes red');
  // Everyone else is the same before and after.
  const others = (frame) => frame.slice(1).filter((r) => r.slice(2, 12).join('') !== BIRDIE.player && r[2]).map((r) => r.slice(2).join('|'));
  assert.deepEqual(others(frames[0]).sort(), others(frames[2]).sort());
});

test('golf: the colour view turns every module both ways, and the apostrophe is printed', () => {
  const frames = app.createViews(app.defaults).green.build().frames;
  const steps = travel([...frames, ...frames], layout, app.drums);
  assert(steps.every((step) => step.moved === 176), JSON.stringify(steps));
  assert(app.drums.char.flaps.includes("'"));
});

test('golf: the playoff ends with the winner first and the runner-up second', () => {
  const [, , decided] = app.createViews(app.defaults).playoff.build().frames;
  assert.deepEqual(decided.slice(1, 3).map((row) => row.slice(0, 2).join('')), ['1', '2']);
});
