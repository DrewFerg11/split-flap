import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFootball } from './check-football.mjs';
import { app, league } from '../public/demo/bundesliga/config.js';
import { app as match2 } from '../public/demo/bundesliga-match-2/config.js';
import { app as match3 } from '../public/demo/bundesliga-match-3/config.js';
import { CLUBS } from '../public/demo/bundesliga/data.js';

test('Bundesliga: every board, view and option fits its rows and uses only printed flaps', () => {
  checkFootball({ full: app, match2, match3, clubs: CLUBS, league });
  assert.equal(league.zone(16, 'early'), 'c:white', 'the relegation play-off place');
  // At the end of the season only the top place changes (champions yellow); the rest of the zones hold.
  assert.deepEqual([4, 5, 6, 7, 15, 16, 17, 18].map((p) => league.zone(p, 'end')), ['c:blue', 'c:orange', 'c:green', '', '', 'c:white', 'c:red', 'c:red']);
});
