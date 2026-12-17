import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { walk, tally } from './walk.mjs';
import { app, words, parseTime, COMPARE } from '../public/demo/word-clock/config.js';

test('word clock: every view fits its three rows and uses only printed flaps', () => {
  checkApp(app, 3);
});

test('word clock: the sentence for a time', () => {
  const say = (h, m) => words(h, m).flat().join(' / ');
  assert.equal(say(9, 0), "IT IS / NINE / O'CLOCK");
  assert.equal(say(9, 34), 'HALF PAST / NINE / IN THE MORNING', 'reads to the five minutes below');
  assert.equal(say(17, 35), 'TWENTY-FIVE TO / SIX / IN THE AFTERNOON', 'the hour turns at twenty-five to');
  assert.equal(say(23, 55), 'FIVE TO / TWELVE / IN THE EVENING');
  assert.equal(say(0, 0), "IT IS / TWELVE / O'CLOCK");
  assert.equal(say(4, 5), 'FIVE PAST / FOUR / AT NIGHT');
});

test('word clock: typed times', () => {
  assert.deepEqual(parseTime('17:35'), [17, 35]);
  assert.deepEqual(parseTime('5:35 pm'), [17, 35]);
  assert.deepEqual(parseTime('12:05am'), [0, 5]);
  assert.deepEqual(parseTime('0930'), [9, 30]);
  for (const bad of ['', '25:00', '9:60', '13:00 pm', 'noon']) assert.equal(parseTime(bad), null, bad);
});

test('word clock: a day turns each drum one flap at a time, except the seams the flap plan lists', () => {
  // Two days every five minutes, walked from home; count the second day so no drum is still leaving home.
  const day = Array.from({ length: 288 }, (_, i) => words(Math.floor(i / 12), (i % 12) * 5));
  const second = (row, drum) => {
    const turns = walk(app.drums[drum].flaps, [...day, ...day].map((frame) => frame[row][0])).slice(288);
    return tally(turns.filter((t) => t > 0));
  };
  assert.deepEqual(second(0, 'minutes'), { 1: 288 - 6, 5: 6 }, 'minutes: every step, round every four hours');
  const hours = second(1, 'hour');
  assert.equal(hours[1] + (hours[5] || 0), 24, 'hour: one change an hour');
  assert(!hours[5] || hours[5] === 1, 'hour: round once every two days');
  assert.deepEqual(second(2, 'when'), { 1: 47, 5: 1 }, "time of day: two steps an hour, round at midnight");
  const [[, clock], [, board]] = COMPARE;
  assert.equal(clock, 288 + 6 * 4 + 24 + (hours[5] ? 4 : 0) + 48 + 4);
  assert(board > clock * 100);
});
