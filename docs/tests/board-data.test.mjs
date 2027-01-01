import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, checks, drillPlan, boxClashes, dimensions, partsList, digits, DEFAULTS, DIGITS, NAMES, HEADINGS, SCREENS, INFO, STATUS, LAYERS, VIEWS, WIRING, ROW, PSUS, PLATES, PLATE_END, RAIL, COVERS } from '../src/lib/board-data.js';
import { FLAPS, unitExplode, UNIT } from '../src/lib/module-data.js';

const near = (a, b, label) => assert(Math.abs(a - b) < 0.01, `${label}: ${a} vs ${b}`);
const stateOf = (choices, title) => checks(layout(choices)).find((c) => c.title === title).state;

test('board: a row is two 1U, one 5U and its end cap', () => {
  near(ROW.width, 7 * UNIT + 9.6, 'row width');
  assert(unitExplode(5));
  assert.deepEqual(PLATES, [0, 41, 82, 246], 'a plate at each end of the 5U');
});

test('board: the back board follows the rows, covers and box', () => {
  const { board, rowsHeight, axis } = layout();
  near(rowsHeight, 20 * 75 + 74.45, 'rows');
  near(board.width, 296.6 + 2 * 22, 'width');
  near(board.height, 3 + rowsHeight + 3 + 200, 'height');
  near(axis(20) - 40.4, -rowsHeight, 'the last row ends where the rows end');
});

test('board: cover pieces meet and cover every row', () => {
  for (const cover of Object.keys(COVERS)) for (const rows of [1, 20, 21, 22]) {
    const l = layout({ rows, cover });
    assert.equal(l.pieces.length, COVERS[cover].one ? 1 : Math.ceil(rows / 3));
    near(l.pieces[0].top, l.board.top, 'top');
    for (let i = 1; i < l.pieces.length; i++) near(l.pieces[i].top, l.pieces[i - 1].bottom, `joint ${i}`);
    assert(l.pieces.at(-1).bottom <= -l.rowsHeight);
  }
});

test('board: drill positions are on the wood and as far apart as the plates put them', () => {
  const l = layout(), { holes, step } = drillPlan(l);
  assert.equal(holes.length, 10);
  assert.equal(step, 75);
  for (const h of holes) assert(h.x > 10 && h.x < l.board.width - 10 && h.y > 0 && h.y < 80, JSON.stringify(h));
  // The right-hand plate's first screw is z 10 left of the digit's motor face.
  assert(holes.some((h) => Math.abs(h.x - (l.board.width - 22 - 10)) < 0.01));
});

test('board: the checks catch what does not fit', () => {
  assert.equal(stateOf({}, 'Rows stack without touching'), 'ok');
  assert.equal(stateOf({ pitch: 74 }, 'Rows stack without touching'), 'no');
  assert.equal(stateOf({ pitch: 77 }, 'Rows stack without touching'), 'look');
  assert.equal(stateOf({}, 'Right cover clears the rail'), 'ok');
  assert.equal(stateOf({ side: 19 }, 'Right cover clears the rail'), 'no');
  assert.equal(stateOf({ cover: 'wood' }, 'Right cover clears the rail'), 'no');
  assert.equal(stateOf({ cover: 'wood', side: 23 }, 'Right cover clears the rail'), 'ok');
  assert.equal(stateOf({ cover: 'wood' }, 'Fuse and Wago fit behind the cover'), 'ok');
  assert.equal(stateOf({ side: 22 }, 'Left cover clears the row latch'), 'ok');
  assert.equal(stateOf({ box: 190 }, 'Everything fits in the electronics box'), 'no');
  for (const psu of Object.keys(PSUS)) assert.equal(stateOf({ psu }, 'The PSU has enough current'), 'ok', psu);
  assert(PLATE_END > ROW.width);
});

test('board: the default box has no clashes', () => assert.deepEqual(boxClashes(layout().box), []));

test('board: every drum has 52 flaps and every screen is on them', () => {
  for (const drum of [DIGITS, NAMES, HEADINGS]) assert.equal(drum.length, FLAPS);
  for (const { rows } of SCREENS) {
    assert.equal(rows.length, DEFAULTS.rows);
    rows.forEach(([name, ...two], r) => {
      assert((r ? NAMES : HEADINGS).includes(name), name);
      for (const d of two) assert(DIGITS.includes(d), d);
    });
  }
  assert.deepEqual([digits(19), digits(7), digits(-5), digits(-12)], [['1', '9'], ['', '7'], ['−', '5'], ['−1', '2']]);
});

test('board: every part says what it is and how settled it is', () => {
  for (const [id, { title, text, status }] of Object.entries(INFO)) assert(title && text && STATUS[status], id);
  for (const [name, list] of Object.entries(dimensions(layout()))) for (const d of list) assert(d.text && d.from.every(Number.isFinite) && d.to.every(Number.isFinite), name);
  assert(partsList(layout()).length > 10);
});

test('board: the rail\'s parts stay inside it and off each other', () => {
  const { bus, fuse, wago, socket, fin, width } = RAIL;
  assert(bus.z + bus.wire / 2 < -0.1, 'the bus wires stop short of the motor wall');
  assert(bus.x.plus - bus.wire / 2 > socket.x[1] + 3, 'the bus wires are in front of the socket and its latch');
  assert(fuse.x - fuse.d / 2 > bus.x.gnd + bus.wire / 2, 'the fuse is in front of the bus wires');
  assert(wago.x - wago.size[1] / 2 > fuse.x + fuse.d / 2, 'the Wago is in front of the fuse');
  assert(fuse.z - fuse.d / 2 > fin.z[0] && socket.depth < -fin.z[0], 'both fit beside the fin');
  assert.equal(-fin.z[1], width);
});

test('board: every kind of part has a switch, and every view its measurements', () => {
  assert.deepEqual(LAYERS.flatMap(([, ids]) => ids).sort(), Object.keys(INFO).sort());
  const l = layout(), dims = dimensions(l);
  for (const [name, view] of Object.entries(VIEWS)) {
    assert(dims[view.dims].length, name);
    assert(view.look(l).flat().every(Number.isFinite), name);
    for (const id of view.hide) assert(INFO[id], id);
  }
});

test('board: the modules and the controller each have a Shelly channel', () => {
  const fed = (to) => WIRING.find((w) => w[1] === to);
  assert.deepEqual([fed('12 V supply L')[0], fed('12 V supply L')[3]], ['Shelly O1', [1]]);
  assert.deepEqual([fed('5 V supply L')[0], fed('5 V supply L')[3]], ['Shelly O2', [2]]);
  assert.deepEqual(fed('Controller J1')[3], [1]);
  assert.deepEqual(fed('Display, buttons and LEDs')[3], [1, 2], 'the controller runs from either supply');
  for (const w of WIRING) if (/neutral|earth/i.test(w[0])) assert.deepEqual(w[3], [], w[1]);
});
