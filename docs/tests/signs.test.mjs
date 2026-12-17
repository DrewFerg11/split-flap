import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { walk, tally } from './walk.mjs';
import { app as roomSign } from '../public/demo/room-sign/config.js';
import { app as printStatus } from '../public/demo/print-status/config.js';
import { app as moonPhase } from '../public/demo/moon-phase/config.js';

test('room status sign: every view fits its one row and uses only printed flaps', () => {
  checkApp(roomSign, 1);
});

test('3D print status: every view fits its two rows and uses only printed flaps', () => {
  checkApp(printStatus, 2);
});

test('moon phase: every view fits, and two years of phases turn the drums as the flap plan says', () => {
  checkApp(moonPhase, 2);
  const month = moonPhase.createViews(moonPhase.defaults).month.build().frames;
  // 24 lunar months, phase by phase, walked from home on each drum: the first move leaves home, then single
  // steps except the documented seams (5 flaps every 48 changes on pictures and names, 17 once a year below).
  const months = Array.from({ length: 24 }, () => month).flat();
  const column = (row, module) => months.map((frame) => frame[row][module]);
  const [pictures, names] = [walk(moonPhase.drums.moon.flaps, column(0, 0)), walk(moonPhase.drums.phase.flaps, column(0, 1))];
  for (const turns of [pictures, names]) assert.deepEqual(tally(turns.slice(1)), { 1: months.length - 1 - 3, 5: 3 });
  // The bottom row only turns when its word changes: three steps a month.
  const words = column(1, 1).filter((word, i, all) => i === 0 || word !== all[i - 1]);
  // 36 words fill the twelve repeats, so the seam comes after every 36th word.
  const seams = Math.floor((words.length - 1) / 36);
  assert(seams >= 1);
  assert.deepEqual(tally(walk(moonPhase.drums.event.flaps, words).slice(1)), { 1: words.length - 1 - seams, 17: seams });
});
