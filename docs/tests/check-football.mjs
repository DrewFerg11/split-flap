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
}
