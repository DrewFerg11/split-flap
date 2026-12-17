import flapSets from './flap-sets.generated.js';
import { ROUND_3, MOVING, FINAL, PLAYOFF, BIRDIE } from './data.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, TYPES } from '../league/board.js';
import { loadDrums } from '../league/flaps.js';
import { travel } from '../league/travel.js';

// A header plus 10 rows of 16 modules of 33 mm: position (2), surname (10 characters), score to par (2),
// holes played (2), in four groups. A field of about 150 won't fit one name drum, so surnames are spelled out.
export const bodyRows = 10, NAME = 10;
export const icons = {
  '#flag': '<svg viewBox="0 0 24 24"><path d="M7 2.5v19" stroke="#f1eee6" stroke-width="1.8" stroke-linecap="round"/><path d="M8 3l10 3.5L8 10z" fill="#f1eee6"/><ellipse cx="7" cy="21" rx="4" ry="1.2" fill="#f1eee6"/></svg>',
  '#trophy': '<svg viewBox="0 0 24 24" fill="#f1eee6"><path d="M8 3h8l1-1 1 1-1 2-1 0v4a4 4 0 01-3 3.9V16h3v2H8v-2h3v-3.1A4 4 0 018 9V5H7L6 3l1-1z"/><path d="M8 6H5v2a3 3 0 003 3zM16 6h3v2a3 3 0 01-3 3z" fill="none" stroke="#f1eee6" stroke-width="1.2"/></svg>',
};
export const drums = loadDrums(flapSets, { colours: COLOURS, icons, drums: [['character', 'char', 'Character'], ['digit', 'digit', 'Digit']] });

// The four groups sit 12 mm apart on the frame, so position, name, score and holes read separately.
export const GAP = 12;
const module = (drum, gap) => ({ type: 'digit', drum, ...(gap ? { gap } : {}) });
const rowModules = () => [module('digit'), module('digit'), ...Array.from({ length: NAME }, (_, i) => module('char', i ? 0 : GAP)),
  module('digit', GAP), module('digit'), module('digit', GAP), module('digit')];
export const layout = { rowHeight: 74, padding: 12, types: TYPES,
  rows: [{ label: 'H', header: true, modules: rowModules() },
    ...Array.from({ length: bodyRows }, (_, i) => ({ label: String(i + 1), modules: rowModules() }))] };

const M = '−';
/** A surname on the ten character modules, left-aligned; longer names are cut. */
export const spell = (text) => Array.from({ length: NAME }, (_, i) => (text[i] && text[i] !== ' ' ? text[i] : ''));
/** Position, with T for a tie: 4, T4, 12, T12 (the squeezed 1 and T1 sit on the left module). */
export function position(p, tied) {
  if (p < 10) return [tied ? 'T' : '', String(p)];
  if (p < 20) return [tied ? 'T1' : '1', String(p % 10)];
  return ['', '?'];
}
/** Score to par: −12, −5, E, +3, +12 (squeezed −1 … −3 and +1 on the left module). */
export function toPar(s) {
  if (s === 0) return ['', 'E'];
  const a = Math.abs(s), sign = s < 0 ? M : '+';
  if (a < 10) return [sign, String(a)];
  if (s < 0 && a < 40) return [M + Math.floor(a / 10), String(a % 10)];
  if (s > 0 && a < 20) return ['+1', String(a % 10)];
  return ['', '?'];
}
/** Holes played: 1 … 18, or F when the round is finished. */
export const thru = (h) => (h === 'F' ? ['', 'F'] : h < 10 ? ['', String(h)] : ['1', String(h % 10)]);

/** Sort by score (stable for ties) and rank, ties sharing the better position. */
export function leaderboard(players) {
  const sorted = [...players].sort((a, b) => a[1] - b[1]);
  return sorted.map(([name, score, holes]) => {
    const better = sorted.filter((p) => p[1] < score).length;
    const tied = sorted.filter((p) => p[1] === score).length > 1;
    return [...position(better + 1, tied), ...spell(name), ...toPar(score), ...thru(holes)];
  });
}
const BLANK = Array(NAME + 6).fill('');
const pad = (rows) => [...rows, ...Array(Math.max(0, bodyRows - rows.length)).fill(BLANK)].slice(0, bodyRows);
const header = (words, left = ['#flag', '']) => [...left, ...spell(words), '', '', '', ''];
const colourRow = (c) => Array(NAME + 6).fill('c:' + c);

function createViews() {
  const V = (g, label, title, frames, caption, extra = {}) => ({ g, label, title, build: () => ({ frames, caption, ...extra }) });
  const moving = MOVING.map((players) => [header('ROUND 3'), ...pad(leaderboard(players))]);
  const steps = travel(moving, layout, drums).slice(1);
  // The board one hole earlier for the birdie player only: a stroke worse, a hole fewer. Everyone else holds.
  const before = BIRDIE.after.map(([name, s, h]) => (name === BIRDIE.player ? [name, s + 1, h - 1] : [name, s, h]));
  const flashed = pad(leaderboard(before)).map((row) => (row.slice(2, 2 + NAME).join('') === BIRDIE.player ? colourRow('red') : row));
  const finalBoard = pad(leaderboard(FINAL));
  const [a, b] = PLAYOFF.players;
  const playoffRows = (scores) => pad(leaderboard(scores.map(([name, s]) => [name, s, PLAYOFF.hole])));
  const champion = [...finalBoard];
  champion[0] = ['', '#trophy', ...spell(PLAYOFF.winner), ...toPar(-15), '', ''];

  return {
    leaders: V('board', 'Leaderboard', 'Round 3 leaderboard', [[header('ROUND 3'), ...pad(leaderboard(ROUND_3))]],
      'Position (T for tied), the surname on ten character modules, the score to par, and holes played or F for finished, in four groups spaced 12 mm apart on the frame. VANDERMEULEN is cut to ten characters.'),
    moving: V('board', 'Moving day', 'Moving day: three holes', moving,
      'Scores change and players swap places. A swap respells both names on ten character modules each, so a reshuffle turns far more flaps than a name drum would. Hole by hole: ' +
        steps.map((s, i) => 'step ' + (i + 1) + ', ' + s.moved + ' modules turn ' + s.total + ' flaps in all, the longest ' + s.longest).join('; ') + '.',
      { ms: 3500 }),
    final: V('board', 'Final round', 'Final round, all finished', [[header('FINAL'), ...finalBoard]],
      'Everyone has finished: F in the last column. Two players tie for the lead at −14.'),
    birdie: V('moments', 'Birdie', 'A birdie, a climb', [[header('ROUND 3'), ...pad(leaderboard(before))], [header('ROUND 3'), ...flashed], [header('ROUND 3'), ...pad(leaderboard(BIRDIE.after))]],
      'HAYASHI birdies the fifteenth: the row flashes red, then shows −8 through 15 and climbs from T7 to T5. Nobody else changes.', { ms: 2400 }),
    playoff: V('moments', 'Playoff', 'Playoff and champion', [
      [header('FINAL'), ...finalBoard],
      [header('PLAYOFF'), ...playoffRows([a, [b[0], -14]])],
      [header('PLAYOFF'), ...playoffRows([b, a])],
      [header('CHAMPION'), ...champion],
    ], 'Tied after 72 holes: the board clears to the two players and the playoff hole, the winner birdies, and the trophy goes on the champion\'s row.', { ms: 2600 }),
    green: V('moments', 'Colour bands', 'Pattern: course colours', [
      [colourRow('white'), ...Array.from({ length: bodyRows }, (_, i) => colourRow(i < 7 ? 'green' : i < 9 ? 'yellow' : 'blue'))],
      [header('ROUND 3'), ...pad(leaderboard(ROUND_3))],
    ], 'Every module turns to a colour, sky, fairway, bunker and water, then back to the round 3 leaderboard: all 176 modules move both ways. Both drums print all six colours.', { ms: 2200 }),
  };
}

export const app = {
  id: 'golf',
  description: 'A header plus ' + bodyRows + ' rows of sixteen 33 mm modules, at the real modules’ proportions. All players and scores are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 25, typography: TYPOGRAPHY,
  defaults: { view: 'leaders', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['board', 'Leaderboard'], ['moments', 'Moments']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [
    {
      title: 'Why spell the names',
      text: 'A 200 mm name module holds 44 names, and a tournament field is about 150 players, different every week. Ten character modules spell anyone, for 16 modules a row instead of 3, and a new name changes most of its characters. Surnames longer than ten characters are cut.',
    },
    {
      title: 'Planned flap sets',
      text: 'Two drums. Character: A–Z, 0–9 and \' - . for names and the header words. Digit: − + E T F, 0–9, squeezed 10–19, and squeezed −1 −2 −3 +1 T1 for the left module, so scores run from −39 to +19 and positions to T19; then arrows, a flag and a trophy. Both carry the six colours. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
