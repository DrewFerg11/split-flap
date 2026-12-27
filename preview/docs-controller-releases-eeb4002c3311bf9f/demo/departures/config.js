import flapSets from './flap-sets.generated.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, loadDrums, signLayout, travel, sum, view } from '../signs/board.js';

// Six departures, one per row: hour, minute tens and units (33 mm), destination (200 mm), platform (33 mm) and
// status on a proposed 132 mm module. A fixed label strip names the columns; a fixed colon sits after the hour.
export const ROWS = 6;
export const drums = loadDrums(flapSets, { colours: COLOURS, icons: {},
  drums: [['hour', 'hour', 'Hour'], ['minute_tens', 'm10', 'Minute tens'], ['minute_units', 'm1', 'Minute units'],
    ['destination', 'dest', 'Destination'], ['platform', 'plat', 'Platform'], ['status', 'status', 'Status']] });
const row = (label) => ({ label, modules: [{ type: 'digit', drum: 'hour' }, { type: 'digit', drum: 'm10' },
  { type: 'digit', drum: 'm1' }, { type: 'name', drum: 'dest' }, { type: 'digit', drum: 'plat' }, { type: 'w132', drum: 'status' }] });
export const layout = signLayout(Array.from({ length: ROWS }, (_, i) => row(String(i + 1))));

// Invented timetable: [time, destination, platform].
export const TRAINS = [['10:05', 'CENTRAL', '2'], ['10:12', 'AIRPORT', '4'], ['10:18', 'HARBOUR', '1'], ['10:24', 'UNIVERSITY', '3'],
  ['10:31', 'OLD TOWN', '2'], ['10:40', 'MAPLE JUNCTION', '6'], ['10:47', 'STADIUM', '5'], ['10:52', 'LAKESIDE', '1'],
  ['11:03', 'CENTRAL', '2'], ['11:09', 'FERRY TERMINAL', '7']];
const LATE = [['23:10', 'CENTRAL', '2'], ['23:42', 'HARBOUR', '1']];
const BLANK = ['', '', '', '', '', ''];

/** One row: [hour, minute tens, minute units, destination, platform, status]. */
export const departure = ([time, destination, platform], status = 'ON TIME') =>
  [time.slice(0, 2), time[3], time[4], destination, platform, status];
// Six rows from the timetable, starting at `first`; `status` overrides by row.
const board = (trains, first, status = {}) => Array.from({ length: ROWS }, (_, r) => {
  const train = trains[first + r];
  return train ? departure(train, status[r] ?? (train[1] === 'HARBOUR' && trains === TRAINS ? '5 MIN LATE' : 'ON TIME')) : BLANK;
});
const swap = (frame, r, values) => frame.map((cells, i) => (i === r ? values : cells));

// The same two departures, shown two ways. Rolling: everyone moves up a row. Fixed: only the departed row changes.
export const ROLLING = [board(TRAINS, 0), board(TRAINS, 0, { 0: 'BOARDING' }), board(TRAINS, 0, { 0: 'DEPARTED' }),
  board(TRAINS, 1), board(TRAINS, 1, { 0: 'BOARDING' }), board(TRAINS, 1, { 0: 'DEPARTED' }), board(TRAINS, 2)];
const fixedFirst = swap(board(TRAINS, 0, { 0: 'DEPARTED' }), 0, departure(TRAINS[6]));
export const FIXED = [board(TRAINS, 0), board(TRAINS, 0, { 0: 'BOARDING' }), board(TRAINS, 0, { 0: 'DEPARTED' }), fixedFirst,
  swap(fixedFirst, 1, departure(TRAINS[1], 'BOARDING')), swap(fixedFirst, 1, departure(TRAINS[1], 'DEPARTED')),
  swap(fixedFirst, 1, departure(TRAINS[7]))];
// Flaps turned by the whole board at each departure (frames 3 and 6), and the longest single module.
const moves = (frames) => { const t = travel(layout, drums, frames); return { at: [sum(t[3]), sum(t[6])], max: Math.max(...t[3], ...t[6]), status: t }; };
export const COMPARE = { rolling: moves(ROLLING), fixed: moves(FIXED) };

const DELAYS = ['5 MIN LATE', '10 MIN LATE', '15 MIN LATE', '20 MIN LATE'];
const delayFrames = DELAYS.map((status) => board(TRAINS, 0, { 2: status }));
const platformFrames = [board(TRAINS, 0), swap(board(TRAINS, 0), 1, departure(['10:12', 'AIRPORT', '9'], 'PLAT CHANGED'))];
const nightFrames = [board(LATE, 0), board(LATE, 0, { 0: 'DEPARTED' }), board(LATE, 1), board(LATE, 1, { 0: 'DEPARTED' }),
  [['', '', '', 'NO MORE TRAINS', '', ''], BLANK, BLANK, BLANK, BLANK, BLANK]];
const fromHome = travel(layout, drums, [board(TRAINS, 0)])[0];
const statusTurns = travel(layout, drums, ROLLING).map((turns) => turns[5]);
// The AIRPORT row's platform module, at the frame where its status reads PLAT CHANGED.
const AIRPORT_ROW = 1, PLATFORM = 4, STATUS = 5, COLUMNS = layout.rows[0].modules.length;
const changed = platformFrames.findIndex((frame) => frame[AIRPORT_ROW][STATUS] === 'PLAT CHANGED');
const plat = travel(layout, drums, platformFrames)[changed][AIRPORT_ROW * COLUMNS + PLATFORM];

function createViews() {
  const { rolling, fixed } = COMPARE;
  return {
    now: view('board', 'Departures', 'Departures', [board(TRAINS, 0)],
      'Six departures in time order. Invented stations and times. From a blank board the 42 modules turn ' + sum(fromHome) +
      ' flaps between them; the longest single module turns ' + Math.max(...fromHome) + '.'),
    roll: view('board', 'Rolling up', 'A train leaves', ROLLING,
      'The top train boards and departs (its status turns ' + statusTurns[1] + ' then ' + statusTurns[2] + ' flaps, always forward), then every row moves up one and a new departure fills the bottom. Each move turns ' +
      rolling.at[0] + ' and ' + rolling.at[1] + ' flaps across the board, with up to ' + rolling.max + ' on one module: the whole board clatters.', { ms: 2400 }),
    night: view('board', 'Last trains', 'The last trains', nightFrames,
      'Late evening: as the last trains leave there is nothing to move up, so empty rows turn home to blank, and the top row ends on NO MORE TRAINS.', { ms: 2400 }),

    delay: view('changes', 'Growing delay', 'A growing delay', [board(TRAINS, 0, { 2: 'ON TIME' }), ...delayFrames],
      'The HARBOUR train slips from on time to 20 minutes late. The status drum lists the delays in increasing order, so each update turns that one module a single flap.', { ms: 1600 }),
    platform: view('changes', 'Platform change', 'A platform change', platformFrames,
      'The AIRPORT train moves from platform 4 to 9: the status and platform modules turn, nothing else. The platform drum prints 1–12 four times round, so this change is ' + plat + ' flaps.', { ms: 2400 }),
    cancel: view('changes', 'Cancelled', 'A cancellation', [board(TRAINS, 0), board(TRAINS, 0, { 3: 'CANCELLED' })],
      'The UNIVERSITY train is cancelled; it keeps its row until its departure time passes.', { ms: 2400 }),

    rolling: view('compare', 'Rolling rows', 'Rolling: every row moves up', ROLLING,
      'The usual layout: the next train is always on top. Two departures here turn ' + rolling.at[0] + ' and ' + rolling.at[1] + ' flaps.', { ms: 2000 }),
    fixed: view('compare', 'Fixed rows', 'Fixed: only the departed row changes', FIXED,
      'The same two departures with each train keeping its row: only the departed row turns, ' + fixed.at[0] + ' and ' + fixed.at[1] +
      ' flaps instead of ' + rolling.at[0] + ' and ' + rolling.at[1] + '. Quieter, but the board is no longer in time order: the next train could be on any row.', { ms: 2000 }),
  };
}

export const app = {
  id: 'departures',
  description: 'Six departures: the time on three 33 mm modules, the destination on a 200 mm module, the platform on a 33 mm module and the status on a proposed 132 mm module, at the real proportions. All stations and times are invented. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons: {}, stepMs: 25, typography: TYPOGRAPHY,
  defaults: { view: 'roll', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['board', 'The board'], ['changes', 'Changes'], ['compare', 'Rolling or fixed rows']],
  options: DISPLAY_OPTIONS,
  createViews,
  notes: [{
    title: 'Planned flap sets',
    text: '132 mm is a proposed module width; the 33 mm and 200 mm modules exist. Hour, minute and platform drums repeat their cycles so a later time or another platform is a short turn. The status drum is in the order a train goes through it, with the delays increasing, so a growing delay or a departure only turns forward. Motion is illustrative, not a calibrated motor-speed simulation.',
  }],
};
