import test from 'node:test';
import { checkFootball } from './check-football.mjs';
import { app, league } from '../public/demo/la-liga/config.js';
import { app as match2 } from '../public/demo/la-liga-match-2/config.js';
import { app as match3 } from '../public/demo/la-liga-match-3/config.js';
import { CLUBS } from '../public/demo/la-liga/data.js';

test('La Liga: every board, view and option fits its rows and uses only printed flaps', () => {
  checkFootball({ full: app, match2, match3, clubs: CLUBS, league });
});
