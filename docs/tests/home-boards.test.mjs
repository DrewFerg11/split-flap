import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';
import { walk } from './walk.mjs';
import { app as departures, ROLLING, FIXED, COMPARE } from '../public/demo/departures/config.js';
import { app as home, SOLAR, OUTSIDE, TURNS as HOME } from '../public/demo/home-assistant/config.js';
import { app as weather, temp, HOURLY, DAY_TURNS } from '../public/demo/weather/config.js';
import { app as countdown, count, HUNDREDS, TENS, UNITS } from '../public/demo/countdown/config.js';

// One module's targets across a view's frames, and the flaps it turns walking them from home.
const column = (frames, module) => frames.map((frame) => frame.flat()[module]);
const modules = (app) => app.layout.rows.flatMap((row) => row.modules);
const turns = (app, frames, module) => walk(app.drums[modules(app)[module].drum].flaps, column(frames, module));
const board = (app, frames) => modules(app).map((_, i) => turns(app, frames, i));
const sum = (values) => values.reduce((a, b) => a + b, 0);
const views = (app) => app.createViews(app.defaults);
const frames = (app, id) => views(app)[id].build().frames;
const caption = (app, id) => views(app)[id].build().caption;

test('departures: every view fits the six rows and uses only printed flaps', () => {
  checkApp(departures, 6);
});

test('departures: rolling and fixed rows turn the flaps the captions say', () => {
  const at = (frames, f) => sum(board(departures, frames).map((t) => t[f]));
  const rolling = [at(ROLLING, 3), at(ROLLING, 6)], fixed = [at(FIXED, 3), at(FIXED, 6)];
  assert.deepEqual(COMPARE.rolling.at, rolling);
  assert.deepEqual(COMPARE.fixed.at, fixed);
  assert(fixed[0] < rolling[0] / 3 && fixed[1] < rolling[1] / 3, 'fixed rows turn far less');
  assert.match(caption(departures, 'roll'), new RegExp('turns ' + rolling[0] + ' and ' + rolling[1] + ' flaps'));
  assert.match(caption(departures, 'fixed'), new RegExp(fixed[0] + ' and ' + fixed[1] + ' flaps instead of ' + rolling[0] + ' and ' + rolling[1]));
  // The top row's status: ON TIME → BOARDING → DEPARTED.
  const status = turns(departures, ROLLING, 5);
  assert.match(caption(departures, 'roll'), new RegExp('status turns ' + status[1] + ' then ' + status[2] + ' flaps'));
});

test('departures: a growing delay is one flap a step, a platform change a short turn', () => {
  const delay = turns(departures, frames(departures, 'delay'), 2 * 6 + 5);
  assert.deepEqual(delay.slice(1), [1, 1, 1, 1]);
  const platform = turns(departures, frames(departures, 'platform'), 6 + 4)[1];
  assert.equal(platform, 5);
  assert.match(caption(departures, 'platform'), /this change is 5 flaps/);
  // Only the AIRPORT row's status and platform turn.
  const moved = board(departures, frames(departures, 'platform')).map((t, i) => [i, t[1]]).filter(([, t]) => t > 0).map(([i]) => i);
  assert.deepEqual(moved, [6 + 4, 6 + 5]);
});

test('home assistant board: every view fits its four rows and uses only printed flaps', () => {
  checkApp(home, 4);
});

test('home assistant board: counting up is one flap a step, counting down most of a turn', () => {
  const solar = frames(home, 'solar');
  const units = turns(home, solar, 2 * 4 + 3).slice(1);
  assert.deepEqual(units, SOLAR.slice(1).map((kwh, i) => kwh - SOLAR[i]), 'one flap per kWh');
  assert.equal(sum(units), HOME.solar);
  assert.equal(turns(home, solar, 2 * 4 + 2)[SOLAR.indexOf(10)], 2, 'tens: blank to 1 passes 0');
  const falling = turns(home, frames(home, 'falling'), 3 * 4 + 3).slice(1);
  const drops = OUTSIDE.slice(1).map((t, i) => OUTSIDE[i] - t);
  // A drop of d is 10 − d flaps, plus 12 once if the walk passes the drum's seam.
  const extra = falling.map((t, i) => t - (10 - drops[i]));
  assert(extra.every((e) => e === 0 || e === 12) && extra.filter((e) => e === 12).length <= 1, JSON.stringify(falling));
  assert.equal(sum(falling), HOME.falling);
  assert.equal(HOME.rising, OUTSIDE[0] - OUTSIDE.at(-1));
  assert.match(caption(home, 'falling'), new RegExp(HOME.falling + ' flaps for these eight degrees, where the same eight rising would be ' + HOME.rising));
});

test('weather: every view fits its four rows and uses only printed flaps', () => {
  checkApp(weather, 4);
});

test('weather: temperatures map onto the tens and units drums', () => {
  assert.deepEqual([101, 72, 5, 0, -3, -15, -29].map(temp), [['10', '1'], ['7', '2'], ['', '5'], ['', '0'], ['-', '3'], ['-1', '5'], ['-2', '9']]);
});

test('weather: a day of temperatures turns the units module as the caption says', () => {
  const units = turns(weather, frames(weather, 'hours'), 3).slice(1);
  const peak = HOURLY.indexOf(Math.max(...HOURLY));
  const changes = HOURLY.slice(1).map((t, i) => t - HOURLY[i]);
  changes.slice(0, peak).forEach((d, i) => assert.equal(units[i], d, 'rising: one flap a degree'));
  // Falling: 10 − d flaps for a drop of d, plus 2 once if the walk passes the open slot and the blank.
  const extra = changes.slice(peak).map((d, i) => units[peak + i] - (d === 0 ? 0 : 10 + d));
  assert(extra.every((e) => e === 0 || e === 2) && extra.filter((e) => e === 2).length <= 1, JSON.stringify(units));
  assert.deepEqual([sum(units.slice(0, peak)), sum(units.slice(peak))], [DAY_TURNS.rising, DAY_TURNS.falling]);
  assert.match(caption(weather, 'hours'), new RegExp('turned ' + DAY_TURNS.rising + ' flaps, one a degree; falling ' +
    (HOURLY[peak] - HOURLY.at(-1)) + ' degrees, it turned ' + DAY_TURNS.falling));
});

test('weather: at midnight each forecast day module steps one flap', () => {
  const midnight = frames(weather, 'midnight');
  for (const row of [2, 3]) assert.equal(turns(weather, midnight, 4 + (row - 1) * 6)[1], 1);
});

test('countdown: every view fits its two rows and uses only printed flaps', () => {
  checkApp(countdown, 2);
});

test('countdown: counting down is one flap a tick, except a blank leading digit going home', () => {
  assert.deepEqual(count(9), ['', '', '9']);
  assert.deepEqual(count(9, 2), ['', '0', '9']);
  assert.deepEqual(count(412), ['4', '1', '2']);
  const trip = frames(countdown, 'trip');
  assert.deepEqual(turns(countdown, trip, UNITS).slice(1), [1, 1, 1]);
  // A leading module that left home for 1 stops at the first 1 on the drum; going home from there is the rest of the
  // drum (flap 0 is the only blank).
  const flaps = countdown.drums.digit.flaps;
  assert.deepEqual(flaps.flatMap((flap, i) => (flap === '' ? [i] : [])), [0]);
  const goHome = flaps.length - flaps.indexOf('1');
  assert.deepEqual(column(trip, TENS), ['1', '1', '1', ''], '12, 11, 10, 9');
  const home = turns(countdown, trip, TENS)[3];
  assert.equal(home, goHome);
  assert(board(countdown, trip).every((t) => Math.max(...t.slice(1)) <= home), 'the longest move of the countdown');
  assert.match(caption(countdown, 'trip'), new RegExp('tens module turns home to blank, ' + goHome + ' flaps'));
  const hundred = frames(countdown, 'hundred');
  assert.equal(Math.max(...turns(countdown, hundred, HUNDREDS).slice(1)), goHome);
  assert.match(caption(countdown, 'hundred'), new RegExp('hundreds module goes home to blank, ' + goHome + ' flaps'));
  assert.deepEqual([TENS, UNITS].map((m) => turns(countdown, hundred, m)[3]), [1, 1], '100 → 99: tens and units step one');
});

test('countdown: a leading zero keeps every tick to one flap; counting up costs nine', () => {
  assert(turns(countdown, frames(countdown, 'zero'), TENS).slice(1).every((t) => t <= 1));
  const flaps = countdown.drums.digit.flaps;
  const blank = Math.max(...turns(countdown, frames(countdown, 'blank'), TENS).slice(1));
  assert.equal(blank, flaps.length - flaps.indexOf('1'), 'tens: from the first 1 home to blank');
  assert.match(caption(countdown, 'blank'), new RegExp('tens module turns home, ' + blank + ' flaps'));
  assert.deepEqual(turns(countdown, frames(countdown, 'since'), UNITS).slice(1), [9, 9, 9]);
  // The timer's event and icon only step forward a flap at a time; the celebration steps through the colours.
  const focus = frames(countdown, 'focus');
  for (const module of [0, 1]) assert(turns(countdown, focus, module).slice(1).every((t) => t <= 1));
  const party = turns(countdown, frames(countdown, 'newyear'), UNITS).slice(4);
  assert.deepEqual(party, [1, 1, 1, 1, 1]);
});
