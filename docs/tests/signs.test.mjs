import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { app as roomSign } from '../public/demo/room-sign/config.js';
import { app as printStatus } from '../public/demo/print-status/config.js';
import { app as moonPhase } from '../public/demo/moon-phase/config.js';

test('room status sign: every view fits its one row and uses only printed flaps', () => {
  checkApp(roomSign, 1);
});

test('3D print status: every view fits its two rows and uses only printed flaps', () => {
  checkApp(printStatus, 2);
});

test('moon phase: every view fits, and the month only ever steps one flap forward', () => {
  checkApp(moonPhase, 2);
  const moon = moonPhase.drums.moon.flaps, names = moonPhase.drums.phrase.flaps;
  const month = moonPhase.createViews(moonPhase.defaults).month.build().frames;
  // From each phase to the next, the picture and name drums have the next phase one flap ahead.
  for (let i = 0; i < month.length; i++) {
    const [picture, name] = month[i][0], [nextPicture, nextName] = month[(i + 1) % month.length][0];
    const p = moon.indexOf(picture), n = names.indexOf(name);
    assert.equal(moon[p + 1], nextPicture, picture + ' is followed by ' + nextPicture);
    assert.equal(names[n + 1], nextName, name + ' is followed by ' + nextName);
  }
});
