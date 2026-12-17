import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDrum, forwardPath, prepareFrame, validateLayout } from '../public/demo/engine/drums.js';
import { MotionController } from '../public/demo/engine/motion.js';
import { app } from '../public/demo/premier-league/config.js';
import { loadDrums } from '../public/demo/premier-league/flaps.js';
import { wildcards } from '../public/demo/premier-league/config.js';
import { app as match2 } from '../public/demo/premier-league-match-2/config.js';
import { app as match3 } from '../public/demo/premier-league-match-3/config.js';
import { num, clockTime } from '../public/demo/league/numbers.js';
import { boardLayout, rowsLayout } from '../public/demo/league/board.js';
import { gameRows, scoreWave, champions, finishViews } from '../public/demo/league/views.js';
import { app as nfl } from '../public/demo/nfl/config.js';
import { app as nflGame2 } from '../public/demo/nfl-game-2/config.js';
import { app as nflGame3 } from '../public/demo/nfl-game-3/config.js';
import { app as nflTeam } from '../public/demo/nfl-team/config.js';
import { TEAMS as NFL_TEAMS, MY_TEAM as NFL_MY_TEAM } from '../public/demo/nfl/data.js';
import { app as nhl } from '../public/demo/nhl/config.js';
import { app as nhlGame2 } from '../public/demo/nhl-game-2/config.js';
import { app as nhlGame3 } from '../public/demo/nhl-game-3/config.js';
import { app as nhlTeam } from '../public/demo/nhl-team/config.js';
import { TEAMS as NHL_TEAMS, MY_TEAM as NHL_MY_TEAM } from '../public/demo/nhl/data.js';
import { app as mlb } from '../public/demo/mlb/config.js';
import { app as mlbGame2 } from '../public/demo/mlb-game-2/config.js';
import { app as mlbGame3 } from '../public/demo/mlb-game-3/config.js';
import { app as mlbTeam } from '../public/demo/mlb-team/config.js';
import { TEAMS as MLB_TEAMS, MY_TEAM as MLB_MY_TEAM } from '../public/demo/mlb/data.js';
import { gamesBack } from '../public/demo/mlb/views.js';
import { app as nba } from '../public/demo/nba/config.js';
import { app as nbaGame2 } from '../public/demo/nba-game-2/config.js';
import { app as nbaGame3 } from '../public/demo/nba-game-3/config.js';
import { app as nbaTeam } from '../public/demo/nba-team/config.js';
import { TEAMS as NBA_TEAMS, MY_TEAM as NBA_MY_TEAM } from '../public/demo/nba/data.js';

const flapSets = JSON.parse(readFileSync(new URL('../../applications/premier-league/flap-sets/flap-sets.json', import.meta.url), 'utf8'));

test('all application flap entries reach the demo at their firmware indices', () => {
  const keys = { name: 'name', digit: 'digit', header_name: 'hname', header_digit: 'hdigit' };
  const kinds = new Set();
  assert.equal(Object.keys(app.drums).length, 4);
  for (const [key, id] of Object.entries(keys)) {
    assert.equal(app.drums[id].flaps.length, flapSets.flaps);
    let wildcard = 0;
    for (const [index, entry] of flapSets.drums[key].entries()) {
      kinds.add(entry.kind);
      let expected;
      switch (entry.kind) {
        case 'blank': expected = ''; break;
        case 'open': expected = '@open'; break;
        case 'divider': expected = '|divider'; break;
        case 'text': expected = entry.text; break;
        case 'colour': expected = 'c:' + entry.colour; break;
        case 'symbol': expected = '#' + (entry.symbol === 'wildcard' ? wildcards[key][wildcard++]
          : entry.symbol === 'pl-lion' ? 'lion' : entry.symbol); break;
        default: assert.fail('Uncovered JSON kind: ' + entry.kind);
      }
      assert.equal(app.drums[id].flaps[index], expected, key + ' flap ' + index);
    }
  }
  assert.deepEqual([...kinds].sort(), ['blank', 'colour', 'divider', 'open', 'symbol', 'text']);
});

test('application edits flow through the adapter and unsupported definitions fail clearly', () => {
  const source = structuredClone(flapSets);
  const options = { colours: app.colours, icons: app.icons, wildcards };
  source.drums.name[1] = { kind: 'text', text: 'UPDATED CLUB' };
  assert.equal(loadDrums(source, options).name.flaps[1], 'UPDATED CLUB');
  source.drums.name[1] = { kind: 'future-kind' };
  assert.throws(() => loadDrums(source, options), /Unsupported flap in name/);
  const unillustrated = structuredClone(flapSets);
  unillustrated.drums.digit[43] = { kind: 'symbol', symbol: 'wildcard' };
  assert.throws(() => loadDrums(unillustrated, { ...options, wildcards: {} }), /Unsupported flap in digit/);
  source.drums.name.pop();
  assert.throws(() => loadDrums(source, options), /Invalid drum: name/);
});

test('forward paths wrap, stay put, use the nearest duplicate, and never target a spare', () => {
  const drum = createDrum('short', { flaps: ['', 'A', 'B', 'A', '@open'] });
  assert.deepEqual(forwardPath(drum, 4, 'A'), [0, 1]);
  assert.deepEqual(forwardPath(drum, 2, 'A'), [3]);
  assert.deepEqual(forwardPath(drum, 3, 'A'), []);
  assert.equal(forwardPath(drum, 0, '@open'), null);
  assert.equal(forwardPath(drum, 0, 'missing'), null);
  assert.throws(() => forwardPath(drum, -1, 'A'), RangeError);
});

test('every planned step is exactly one forward slot on drums of different lengths', () => {
  for (const flaps of [['', 'a', 'b'], ['', 'a', 'b', 'c', 'd', 'a', '@open']]) {
    const drum = createDrum('generic', { flaps });
    for (let from = 0; from < flaps.length; from++) for (const token of flaps.filter((item) => item !== '@open')) {
      let position = from;
      for (const next of forwardPath(drum, from, token)) {
        assert.equal(next, (position + 1) % flaps.length);
        position = next;
      }
      assert.equal(flaps[position], token);
    }
  }
});

test('an unavailable target holds the real flap rather than painting an invented value', async () => {
  const drum = createDrum('test', { flaps: ['', 'A'] });
  const module = { drum, index: 1 };
  let steps = 0;
  const motion = new MotionController([module], () => { steps++; });
  await motion.moveTo(['not printed']);
  assert.equal(module.index, 1);
  assert.equal(steps, 0);
});

test('interrupting motion settles forward and replans from the in-flight position', async () => {
  const drum = createDrum('test', { flaps: ['', 'A', 'B'] });
  const module = { drum, index: 0 };
  const trace = [];
  const motion = new MotionController([module], (cell, next, { signal }) => {
    cell.index = next;
    trace.push(next);
    if (trace.length === 1) return new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }));
    return Promise.resolve();
  });
  const first = motion.moveTo(['B']);
  const second = motion.moveTo(['']);
  assert.equal(await first, false);
  assert.equal(await second, true);
  assert.deepEqual(trace, [1, 2, 0]);
  assert.equal(module.index, 0);
});

test('engine accepts a board larger than the league build with a small unrelated drum', () => {
  const drums = { other: createDrum('other', { flaps: ['', 'X', 'Y'] }) };
  const layout = {
    rowHeight: 10, padding: 2, types: { square: { width: 10, flapWidth: 8, flapHeight: 8, faceWidth: 7 } },
    rows: Array.from({ length: 27 }, () => ({ modules: [{ type: 'square', drum: 'other' }] })),
  };
  validateLayout(layout, drums);
  const result = prepareFrame(Array.from({ length: 27 }, () => ['X']), layout, drums);
  assert.equal(result.targets.length, 27);
  assert.deepEqual(result.issues, []);
  assert.throws(() => prepareFrame(Array.from({ length: 28 }, () => ['X']), layout, drums));
  assert.throws(() => prepareFrame([['X', 'Y']], layout, drums));
  assert.equal(prepareFrame([['missing']], layout, drums).issues[0].state, 'missing');
});

test('Premier League uses the newer planned drum order and preserves every mockup view', () => {
  const drums = Object.fromEntries(Object.entries(app.drums).map(([id, definition]) => [id, createDrum(id, definition)]));
  validateLayout(app.layout, drums);
  assert.equal(app.layout.rows.length, 21);
  for (const drum of Object.values(drums)) {
    assert.equal(drum.flaps.length, 52);
    assert.equal(drum.flaps[0], '');
    assert.deepEqual(drum.flaps.slice(46), ['c:yellow', 'c:blue', 'c:orange', 'c:green', 'c:red', 'c:white']);
  }
  for (const id of ['name', 'digit', 'hname']) assert.equal(drums[id].flaps[45], '|divider');
  assert.equal(drums.hdigit.flaps.filter((item) => item === '@open').length, 7);
  const expected = ['pts', 'gd', 'gf', 'ga', 'pl', 'mov', 'zones', 'l1', 'l4g', 'l3', 'l4', 'l2', 'res', 'fix',
    'fa', 'fadraw', 'fafinal', 'lcsf', 'uclt', 'ucl', 'thu', 'cs', 'intl', 'off', 'pzone', 'pchamp',
    'pgoal', 'prain', 'pcheck', 'pflags'];
  for (const season of ['early', 'end']) for (const clock of ['24', '12']) {
    const views = app.createViews({ ...app.defaults, season, clock });
    assert.deepEqual(Object.keys(views), expected);
    for (const [id, view] of Object.entries(views)) {
      const model = view.build();
      assert(model.frames.length > 0);
      assert((model.still || 0) < model.frames.length);
      for (const frame of model.frames) {
        const result = prepareFrame(frame, app.layout, drums);
        assert.deepEqual(result.issues, [], id + ': every target must exist on its drum');
        assert.equal(result.targets.length, 63);
      }
    }
  }
});

test('single-game boards reuse the league drums and every view fits their rows', () => {
  const drumIds = ['digit', 'name'];
  for (const [board, rows] of [[match2, 2], [match3, 3]]) {
    const drums = Object.fromEntries(Object.entries(board.drums).map(([id, definition]) => [id, createDrum(id, definition)]));
    assert.deepEqual(Object.keys(drums).sort(), drumIds);
    for (const id of drumIds) assert.deepEqual(board.drums[id].flaps, app.drums[id].flaps);
    validateLayout(board.layout, drums);
    assert.equal(board.layout.rows.length, rows);
    assert(board.layout.rows.every((row) => !row.header && row.modules.every((m) => drumIds.includes(m.drum))));
    for (const season of ['early', 'end']) for (const clock of ['24', '12']) {
      const views = board.createViews({ ...board.defaults, season, clock });
      assert(Object.hasOwn(views, board.defaults.view));
      for (const [id, view] of Object.entries(views)) {
        assert(board.groups.some(([group]) => group === view.g), id + ': unknown group');
        const model = view.build();
        assert(model.frames.length > 0);
        assert((model.still || 0) < model.frames.length);
        for (const frame of model.frames) {
          assert.equal(frame.length, rows, id + ': one entry per row');
          const result = prepareFrame(frame, board.layout, drums);
          assert.deepEqual(result.issues, [], rows + '-row ' + id + ': every target must exist on its drum');
          assert.equal(result.targets.length, rows * 3);
        }
      }
    }
  }
});

test('league kit numbers, clocks and layouts work for boards of any size', () => {
  assert.deepEqual([num(0), num(7), num(42), num(186), num(-3), num(-47), num(-60), num(200)],
    [['', '0'], ['', '7'], ['4', '2'], ['18', '6'], ['−', '3'], ['−4', '7'], ['', '?'], ['', '?']]);
  assert.deepEqual(clockTime('t13:05'), ['13', ':05']);
  assert.deepEqual(clockTime('t01:30', { shift: -5, twelveHour: true }), ['8', ':30']);
  assert.deepEqual(clockTime('t12:00', { twelveHour: true }), ['12', ':00']);
  for (const bodyRows of [15, 16, 20, 24]) {
    const layout = boardLayout(bodyRows);
    assert.equal(layout.rows.length, bodyRows + 1);
    assert(layout.rows[0].header && !layout.rows[1].header);
    const games = [['QTR', ['', '3'], 'A', 21, 'B', 17], ['KICK OFF', 't13:00', 'C', null, 'D', null]];
    const rows = gameRows(games, 2, 3, { bodyRows, time: (t) => clockTime(t) });
    assert.equal(rows.length, bodyRows);
    assert.deepEqual(rows.slice(0, 6), [['QTR', '', '3'], ['A', '', '21'], ['B', '', '17'],
      ['KICK OFF', '13', ':00'], ['C', '', ''], ['D', '', '']]);
    const views = finishViews({
      wave: scoreWave({ bodyRows, header: ['LIVE', '', ''], hold: [['TOUCHDOWN', '', ''], ['A', '', '7'], ['B', '', '0']] }),
      champ: champions({ bodyRows, champion: 'A', header: ['TITLE', '', ''], finalTable: Array.from({ length: bodyRows }, (_, i) => ['T' + i, i]) }),
    });
    for (const view of Object.values(views)) {
      const model = view.build();
      assert(model.still < model.frames.length);
      for (const frame of model.frames) assert.equal(frame.length, bodyRows + 1);
    }
  }
  assert.equal(rowsLayout(3).rows.length, 3);
});

// A league demo: every board (full, single-game, team) and view, in every option, fits its rows and asks
// only for printed flaps; all teams are on the name drum; the star marks only the followed team.
function checkLeague({ boards, teams, teamCount, myTeam, zones }) {
  const [[full]] = boards;
  const drums = Object.fromEntries(Object.entries(full.drums).map(([id, definition]) => [id, createDrum(id, definition)]));
  assert.equal(new Set(teams).size, teamCount);
  assert(teams.includes(myTeam));
  for (const name of teams) assert(drums.name.flaps.includes(name), name + ' is on the name drum');
  for (const drum of Object.values(drums)) {
    assert.equal(drum.flaps.length, 52);
    assert.deepEqual(drum.flaps.slice(46), ['c:yellow', 'c:blue', 'c:orange', 'c:green', 'c:red', 'c:white']);
  }
  let starred = 0;
  for (const [board, rows] of boards) {
    const boardDrums = Object.fromEntries(Object.entries(board.drums).map(([id, definition]) => [id, createDrum(id, definition)]));
    for (const [id, drum] of Object.entries(boardDrums)) assert.deepEqual(drum.flaps, drums[id].flaps, board.id + ' shares the ' + id + ' drum');
    validateLayout(board.layout, boardDrums);
    assert.equal(board.layout.rows.length, rows, board.id + ' rows');
    for (const season of ['mid', 'end']) for (const zone of zones) {
      const views = board.createViews({ ...board.defaults, season, zone });
      assert(Object.hasOwn(views, board.defaults.view));
      for (const [id, view] of Object.entries(views)) {
        assert(board.groups.some(([group]) => group === view.g), board.id + ' ' + id + ': unknown group');
        const model = view.build();
        assert(model.frames.length > 0);
        assert((model.still || 0) < model.frames.length);
        for (const frame of model.frames) {
          assert.equal(frame.length, rows, board.id + ' ' + id + ': one entry per row');
          const result = prepareFrame(frame, board.layout, boardDrums);
          assert.deepEqual(result.issues, [], board.id + ' ' + season + '/' + zone + ' ' + id + ': every target must exist on its drum');
          assert.equal(result.targets.length, rows * 3);
          starred += frame.filter((row) => row[1] === '#star').length;
          assert(frame.every((row) => row[1] !== '#star' || row[0] === myTeam), 'only the followed team gets the star');
        }
      }
    }
  }
  assert(starred > 0, 'the followed team is starred somewhere');
}

test('NFL: every board, view and option fits its rows and uses only printed flaps', () => {
  checkLeague({ boards: [[nfl, 21], [nflGame2, 2], [nflGame3, 3], [nflTeam, 5]], teams: NFL_TEAMS, teamCount: 32, myTeam: NFL_MY_TEAM, zones: ['et', 'pt'] });
});

test('NHL: every board, view and option fits its rows and uses only printed flaps', () => {
  checkLeague({ boards: [[nhl, 19], [nhlGame2, 2], [nhlGame3, 3], [nhlTeam, 9]], teams: NHL_TEAMS, teamCount: 32, myTeam: NHL_MY_TEAM, zones: ['et', 'ct'] });
});

test('MLB: every board, view and option fits its rows and uses only printed flaps', () => {
  checkLeague({ boards: [[mlb, 19], [mlbGame2, 2], [mlbGame3, 3], [mlbTeam, 6]], teams: MLB_TEAMS, teamCount: 30, myTeam: MLB_MY_TEAM, zones: ['et', 'ct'] });
});

test('NBA: every board, view and option fits its rows and uses only printed flaps', () => {
  checkLeague({ boards: [[nba, 16], [nbaGame2, 2], [nbaGame3, 3], [nbaTeam, 6]], teams: NBA_TEAMS, teamCount: 30, myTeam: NBA_MY_TEAM, zones: ['et', 'pt'] });
});

test('MLB games back: leader dash, half games and whole games', () => {
  assert.deepEqual([gamesBack(0), gamesBack(0.5), gamesBack(3.5), gamesBack(7), gamesBack(12.5), gamesBack(42), gamesBack(20.5)],
    [['', '−'], ['', '½'], ['3', '½'], ['', '7'], ['12', '½'], ['4', '2'], ['', '?']]);
});
