import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { walk, tally } from './walk.mjs';
import { app, words, parseTime, COMPARE } from '../public/demo/word-clock/config.js';
import { app as minute, words as minuteWords, COMPARE as MINUTE_COMPARE } from '../public/demo/word-clock-minute/config.js';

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

test('to the minute: every view fits its row and uses only printed flaps', () => {
  checkApp(minute, 1);
});

test('to the minute: the words for a time', () => {
  const say = (h, m) => minuteWords(h, m).flat().filter(Boolean).join(' / ');
  assert.equal(say(16, 26), "IT'S FOUR / TWENTY / SIX");
  assert.equal(say(16, 0), "IT'S FOUR / O'CLOCK");
  assert.equal(say(9, 5), "IT'S NINE / OH / FIVE");
  assert.equal(say(9, 10), "IT'S NINE / TEN");
  assert.equal(say(23, 19), "IT'S ELEVEN / NINETEEN");
  assert.equal(say(0, 20), "IT'S TWELVE / TWENTY");
  assert.equal(say(12, 59), "IT'S TWELVE / FIFTY / NINE");
  const all = Array.from({ length: 720 }, (_, i) => say(Math.floor(i / 60), i % 60));
  assert.equal(new Set(all).size, 720, 'every minute of twelve hours reads differently');
});

test('to the minute: a day turns each drum one flap at a time, except the seams the flap plan lists', () => {
  const day = Array.from({ length: 1440 }, (_, i) => minuteWords(Math.floor(i / 60), i % 60)[0]);
  const second = (column, drum) =>
    tally(walk(minute.drums[drum].flaps, [...day, ...day].map((row) => row[column])).slice(1440).filter((t) => t > 0));
  const hours = second(0, 'hour');
  assert.equal(hours[1] + (hours[5] || 0), 24, 'hour: one change an hour');
  assert(!hours[5] || hours[5] === 1, 'hour: round once every two days');
  assert.deepEqual(second(1, 'tens'), { 1: 24 * 16 - 8, 5: 8 }, 'tens: 16 changes an hour, round every three hours');
  assert.deepEqual(second(2, 'ones'), { 1: 24 * 49, 3: 24 }, 'ones: round once an hour');
  const [[, clock], [, board]] = MINUTE_COMPARE;
  assert.equal(clock, 24 + (hours[5] ? 4 : 0) + 24 * 16 + 8 * 4 + 24 * 52);
  assert(board > clock * 100);
});
