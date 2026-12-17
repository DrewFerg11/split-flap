import test from 'node:test';
import { checkFootball } from './check-football.mjs';
import { app, league } from '../public/demo/serie-a/config.js';
import { app as match2 } from '../public/demo/serie-a-match-2/config.js';
import { app as match3 } from '../public/demo/serie-a-match-3/config.js';
import { CLUBS } from '../public/demo/serie-a/data.js';

test('Serie A: every board, view and option fits its rows and uses only printed flaps', () => {
  checkFootball({ full: app, match2, match3, clubs: CLUBS, league });
});
