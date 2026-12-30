import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { plan, group, layoutGroups, MODULES, SOURCES, amps } from '../src/lib/planner.js';
import { MODULE_TYPES } from '../public/demo/signs/board.js';

const near = (actual, expected, tolerance, label) => assert(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} vs ${expected}`);

test('planner: module widths match the demos', () => {
  for (const [type, module] of Object.entries(MODULES)) assert.equal(module.width, MODULE_TYPES[type].width, type);
});

test('planner: a unit is 41 mm of row, and its flap is 8 mm narrower', () => {
  for (const [type, units] of [['digit', 1], ['u2', 2], ['u3', 3], ['u4', 4], ['name', 5], ['u6', 6]]) {
    assert.equal(MODULE_TYPES[type].width, 41 * units, type);
    assert.equal(MODULE_TYPES[type].flapWidth, 41 * units - 8, type);
  }
});

test('planner: every cited source is a committed file', () => {
  for (const path of Object.values(SOURCES)) assert(existsSync(new URL('../../' + path, import.meta.url)), path);
});

test('planner: a 3 × 15 board reproduces the controller-direct power budget', () => {
  // pcb/controller-direct/design/DESIGN-1.md §5.1: idle ~0.93, moves ~2.3, full ~4.3, full + stall ~5.2 A.
  const result = plan([group(3, { digit: 15 })]);
  near(result.current.idle, 930, 50, 'idle');
  near(result.current.moving, 2300, 50, 'moving');
  near(result.current.full, 4300, 50, 'full');
  near(result.current.stall, 5200, 50, 'stall');
  assert.equal(result.controller, 'direct');
  assert.equal(result.modules, 45);
  assert.equal(result.flaps, 45 * 52);
  assert.deepEqual(result.size, { width: 15 * 41, height: 3 * 74.45 });
  assert.equal(amps(result.current.stall), '5.2 A');
});

test('planner: 48 modules reproduce the budget, and controller boundaries follow the lineup', () => {
  const result = plan([group(4, { digit: 12 })]);
  near(result.current.stall, 5400, 50, '48-module stall');
  assert.equal(plan([group(2, { digit: 6 })]).controller, 'mini');
  assert.equal(plan([group(3, { digit: 4 })]).controller, 'direct', 'three rows are past the mini');
  assert.equal(plan([group(1, { digit: 13 })]).controller, 'direct');
  assert.equal(plan([group(1, { digit: 17 })]).controller, 'rail', '16 per row on direct');
  assert.equal(plan([group(5, { digit: 4 })]).controller, 'rail', 'four rows on direct');
  // A 5U counts as ~1.5 of direct's 48: 4 rows of 10 × 5U is 60 loads.
  const names = plan([group(4, { name: 10 })]);
  assert.equal(names.controller, 'rail');
  assert.match(names.why.join(), /60 module loads/);
});

test('planner: the Premier League board needs the rail, extra addresses and new module firmware', () => {
  const result = plan([group(21, { name: 1, digit: 2 })]);
  assert.equal(result.modules, 63);
  assert.equal(result.controller, 'rail');
  assert.equal(result.addresses.needsV3, true);
  assert.equal(result.addresses.needsFlag, false);
  assert.equal(plan([group(22, { name: 1, digit: 2 })]).addresses.needsFlag, true);
  assert.equal(result.chainOk, true);
  // Row of two 1U + one 5U, one stalled: 130 + 89 + 1000.
  assert.equal(result.current.worstRow, 1219);
  // All three stalled: 3 A, the chain pin's rating (module-board DESIGN-1 §6.2, current-measurements.md).
  assert.equal(result.current.rowStalled, 3000);
});

test('planner: a long row stalled at once is over the chain pin', () => {
  const board = plan([group(3, { digit: 15 })]);
  assert.equal(board.current.rowStalled, 15000);
  assert.equal(board.chainOk, false, 'fifteen stalled modules draw 15 A through the first chain pin');
  assert.equal(plan([group(1, { digit: 4 })]).chainOk, false, 'four stalled modules are past 3 A');
  assert.equal(plan([group(2, { digit: 3 })]).chainOk, true);
});

test('planner: every demo layout converts, and unmeasured sizes are flagged as estimates', async () => {
  const directory = new URL('../public/demo/', import.meta.url);
  for (const slug of readdirSync(directory)) {
    if (!existsSync(new URL(slug + '/manifest.json', directory))) continue;
    if (JSON.parse(readFileSync(new URL(slug + '/manifest.json', directory), 'utf8')).parent) continue;
    const { app } = await import(new URL(slug + '/config.js', directory));
    const result = plan(layoutGroups(app.layout));
    assert(result.modules > 0, slug);
  }
  assert.equal(plan([group(1, { u2: 1 })]).estimate, true);
  assert.equal(plan([group(1, { digit: 1, name: 1 })]).estimate, false);
});

test('demos: the rows of a board line up where they should', async () => {
  for (const [slug, units] of [['countdown', [6, 6]], ['flight-tracker', [5, 5]], ['weather', [8, 8, 8, 8]]]) {
    const { layout } = await import(new URL('../public/demo/' + slug + '/config.js', import.meta.url));
    assert.deepEqual(layout.rows.map((row) => row.modules.reduce((sum, m) => sum + layout.types[m.type].width, 0) / 41), units, slug);
  }
});

test('planner: an empty plan is all zeros', () => {
  const result = plan([group(0, { digit: 4 }), group(3, {})]);
  assert.equal(result.modules, 0);
  assert.equal(result.controller, null);
  assert.equal(result.flaps, 0);
  for (const value of Object.values(result.current)) assert(Number.isFinite(value), 'no NaN in an empty plan');
  assert.equal(result.current.rowStalled, 0);
});
