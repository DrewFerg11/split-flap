import assert from 'node:assert/strict';
import { checkApp } from './check-app.mjs';

// A European league demo: the full board and both single-game boards pass checkApp, every club is on the
// name drum, the boards share the full board's drums, and the zones colour each end of the table.
export function checkFootball({ full, match2, match3, clubs, league }) {
  assert.equal(new Set(clubs).size, clubs.length);
  for (const club of clubs) assert(full.drums.name.flaps.includes(club), club + ' is on the name drum');
  checkApp(full, clubs.length + 1);
  for (const [board, rows] of [[match2, 2], [match3, 3]]) {
    for (const id of Object.keys(board.drums)) assert.deepEqual(board.drums[id].flaps, full.drums[id].flaps, board.id + ' shares ' + id);
    checkApp(board, rows);
  }
  assert.equal(league.zone(1, 'end'), 'c:yellow');
  assert.equal(league.zone(1, 'early'), 'c:blue');
  assert.equal(league.zone(clubs.length, 'early'), 'c:red');
  for (const drum of Object.values(full.drums)) assert.deepEqual(drum.flaps.slice(46), ['c:yellow', 'c:blue', 'c:orange', 'c:green', 'c:red', 'c:white']);
  const { EARLY, END, GAMES } = league.data;
  // A finished game's result is the score that was on the board at FULL TIME.
  for (const g of GAMES.filter((g) => g[0] === 'FULL TIME')) assert.deepEqual([g[6], g[7]], [g[3], g[5]], g[2] + ' v ' + g[4]);
  // The movement column describes one previous table: undoing each move gives every position exactly once.
  const previous = EARLY.map((r, i) => i + (r[4] === '=' ? 0 : (r[4][0] === '↑' ? 1 : -1) * Number(r[4].slice(1))));
  assert.deepEqual([...previous].sort((a, b) => a - b), EARLY.map((_, i) => i), 'movement is a consistent reordering');
  // Each game gives out 2 or 3 points, so a table's points total lies between 2 and 3 per game played.
  for (const [table, rounds] of [[EARLY, 8], [END, league.played]]) {
    const games = rounds * clubs.length / 2, points = table.reduce((sum, r) => sum + r[1], 0);
    assert(points >= 2 * games && points <= 3 * games, rounds + ' rounds: ' + points + ' points from ' + games + ' games');
    assert(table.every((r) => r[1] <= 3 * rounds && r[1] !== 3 * rounds - 1), 'every club\'s points are reachable');
  }
  // Goal differences net to zero; tables are sorted by points, then goal difference, then goals scored.
  for (const table of [EARLY, END]) {
    assert.equal(table.reduce((sum, r) => sum + r[2], 0), 0);
    table.slice(1).forEach((r, i) => {
      const a = table[i];
      assert(r[1] < a[1] || (r[1] === a[1] && (r[2] < a[2] || (r[2] === a[2] && r[3] <= a[3]))), r[0] + ' is in order below ' + a[0]);
    });
  }
}
