import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { prepareFrame, createDrum } from '../public/demo/engine/drums.js';
import { app, wrap, ORDERS, SAMPLES, ROWS, COLS } from '../public/demo/message-board/config.js';

const text = (grid) => grid.map((row) => row.map((cell) => cell || '.').join(''));

test('message board: every view fits the 3 × 15 board and uses only printed flaps', () => {
  checkApp(app, ROWS);
  assert(app.layout.rows.every((row) => row.modules.length === COLS));
  for (const [, sample] of Object.values(SAMPLES)) assert.equal(wrap(sample).overflow, false, sample);
});

test('message board: wrapping keeps words whole, centres lines and flags overflow', () => {
  assert.deepEqual(text(wrap('hello from the\nmessage board').grid), ['HELLO.FROM.THE.', '.MESSAGE.BOARD.', '...............']);
  assert.deepEqual(text(wrap('hi').grid), ['...............', '......HI.......', '...............']);
  assert.deepEqual(text(wrap('abcdefghijklmnopqrst').grid)[0], 'ABCDEFGHIJKLMNO', 'a word longer than a row breaks');
  assert.equal(wrap('one two three four five six seven eight nine ten eleven twelve thirteen').overflow, true);
  assert.equal(wrap('it’s').grid[1].join(''), "IT'S", 'curly apostrophes become the printed one');
});

test('message board: a typed message with characters not on the drum is shown and flagged', () => {
  const drums = { char: createDrum('char', app.drums.char) };
  const view = app.createViews({ ...app.defaults, message: 'HI @ YOU #1' }).type.build();
  assert.match(view.caption, /Not on the drum: @ #; those modules stay on their last flap/);
  const issues = prepareFrame(view.frames[0], app.layout, drums).issues.map((issue) => issue.item);
  assert.deepEqual([...new Set(issues)].sort(), ['#', '@']);
});

test('message board: the colour wave steps one flap at a time, plus one turn back to the start', () => {
  const flaps = app.drums.char.flaps;
  const frames = app.createViews(app.defaults).wave.build().frames;
  const steps = frames.map((frame, f) => frame.flat().map((cell, i) => {
    const from = frames[(f + frames.length - 1) % frames.length].flat()[i];
    return (flaps.indexOf(cell) - flaps.indexOf(from) + flaps.length) % flaps.length;
  }));
  for (const step of steps) assert.deepEqual([...new Set(step)].sort((a, b) => a - b), [1, flaps.length - 5]);
});

test('message board: drum order matters from home, hardly between messages', () => {
  const [[, alphaBetween, alphaHome], [, freqBetween, freqHome]] = ORDERS;
  assert(freqHome < alphaHome, 'frequency order turns less from home');
  assert(Math.abs(freqBetween - alphaBetween) / alphaBetween < 0.1, 'message to message the orders are within 10%');
});
