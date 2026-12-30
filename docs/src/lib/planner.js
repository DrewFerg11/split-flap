// Board planner: module counts, size, 12 V current, controller choice and flap count for a layout.
// Pure functions, no DOM; the "Plan a board" page and docs/tests/planner.test.mjs both use them.
// Every figure carries the committed file it comes from (SOURCES); `estimate` marks what isn't measured.

export const SOURCES = {
  current: 'pcb/module-board/design/current-measurements.md',
  geometry: 'pcb/module-board/design/DESIGN-1.md',
  rowPitch: 'hardware/rail/README.md',
  widths: 'hardware/module-versions.md',
  budget: 'pcb/controller-direct/design/DESIGN-1.md',
  lineup: 'pcb/CONTROLLER-LINEUP.md',
  addresses: 'firmware/controller/README.md',
  busMax: 'firmware/shared/sfbus.h',
  flaps: 'applications/premier-league/README.md',
};

// Module widths: the mm each takes in a row, 41 per unit (module-versions.md). Currents (mA at 12 V) are bench
// readings of the 1U and of the 200 mm module. No other size is measured yet: they use the 200 mm figures, which
// suit the 5U best; `estimate` marks the rest.
export const MODULES = {
  digit: { label: '1U', width: 41, idle: 15, moving: 45, full: 89, stall: 1000, equivalent: 1 },
  u2: { label: '2U', width: 82, idle: 15, moving: 47, full: 130, stall: 1000, equivalent: 1.5, estimate: true },
  u3: { label: '3U', width: 123, idle: 15, moving: 47, full: 130, stall: 1000, equivalent: 1.5, estimate: true },
  u4: { label: '4U', width: 164, idle: 15, moving: 47, full: 130, stall: 1000, equivalent: 1.5, estimate: true },
  name: { label: '5U', width: 205, idle: 15, moving: 47, full: 130, stall: 1000, equivalent: 1.5 },
  u6: { label: '6U', width: 246, idle: 15, moving: 47, full: 130, stall: 1000, equivalent: 1.5, estimate: true },
};
/** @type {(keyof typeof MODULES)[]} */
export const TYPE_ORDER = ['digit', 'u2', 'u3', 'u4', 'name', 'u6'];

export const ROW_PITCH = 74.45; // mm, module height (hardware/rail/README.md)
export const FLAPS_PER_DRUM = 52;
export const CONTROLLER_MA = 250; // controller-direct DESIGN-1 §5.1
export const CHAIN_PIN_MA = 3000; // one +12 V pin on the 5-pin chain (current-measurements.md)
export const DEFAULT_ADDRESSES = 64; // controller build default; -DSFCTL_MAX_ADDR raises it
export const ADDR_MAX = 247; // sfbus.h
export const OLD_FIRMWARE_ADDRESSES = 32; // modules above this need module firmware v3

// Controller boards, from the lineup (§2–3) and controllers.md.
export const CONTROLLERS = {
  mini: { name: 'controller-mini', state: 'ordered, not tested yet', modules: 12, rows: 2, perRow: Infinity, supply: 'a 12 V 3 A adapter' },
  direct: { name: 'controller-direct', state: 'ordered, not tested yet', modules: 48, rows: 4, perRow: 16, supply: 'a 12 V 5 A adapter' },
  rail: { name: 'controller-rail', state: 'ordered, board #1 brought up', modules: Infinity, rows: Infinity, perRow: Infinity, supply: 'a mains 12 V PSU and the rail' },
};

/**
 * A group: `rows` identical rows, each with a count of every module type.
 * @param {number} rows
 * @param {Partial<Record<keyof typeof MODULES, number>>} [counts]
 * @returns {{ rows: number } & Record<keyof typeof MODULES, number>}
 */
export const group = (rows, counts = {}) => ({ rows, ...Object.fromEntries(TYPE_ORDER.map((type) => [type, counts[type] ?? 0])) });

/** Rows of a demo layout as groups: each row's modules counted by type, consecutive identical rows merged. */
export function layoutGroups(layout) {
  const groups = [];
  for (const row of layout.rows) {
    const counts = {};
    for (const module of row.modules) {
      if (!MODULES[module.type]) throw new Error('Unknown module type: ' + module.type);
      counts[module.type] = (counts[module.type] ?? 0) + 1;
    }
    const next = group(1, counts);
    const last = groups.at(-1);
    if (last && TYPE_ORDER.every((type) => last[type] === next[type])) last.rows += 1;
    else groups.push(next);
  }
  return groups;
}

const sum = (list) => list.reduce((a, b) => a + b, 0);
const rowModules = (g) => TYPE_ORDER.flatMap((type) => Array(g[type]).fill(MODULES[type]));

/** Everything the planner shows for a list of groups. Currents in mA, sizes in mm. */
export function plan(groups) {
  const used = groups.filter((g) => g.rows > 0 && TYPE_ORDER.some((type) => g[type] > 0));
  const rows = sum(used.map((g) => g.rows));
  const counts = Object.fromEntries(TYPE_ORDER.map((type) => [type, sum(used.map((g) => g.rows * g[type]))]));
  const modules = sum(Object.values(counts));
  const each = (key) => sum(TYPE_ORDER.map((type) => counts[type] * MODULES[type][key]));
  const fullest = Math.max(0, ...used.map((g) => rowModules(g).length));
  const width = Math.max(0, ...used.map((g) => sum(rowModules(g).map((m) => m.width))));

  // Worst row: every module at full duty, the one that draws least at full duty stalled instead.
  const rowStall = (g) => { const list = rowModules(g); return sum(list.map((m) => m.full)) - Math.min(...list.map((m) => m.full)) + MODULES.digit.stall; };
  const worstRow = used.length ? Math.max(...used.map(rowStall)) : 0;
  // Row stalled: every module in the heaviest row stalled at once, until their stall cut-off stops them
  // (module-board DESIGN-1 §6.2 sizes a stalled row of three at the chain pin's 3 A).
  const rowStalled = used.length ? Math.max(...used.map((g) => sum(rowModules(g).map((m) => m.stall)))) : 0;
  const full = each('full');
  const current = {
    idle: each('idle') + CONTROLLER_MA,
    moving: each('moving') + CONTROLLER_MA,
    full: full + CONTROLLER_MA,
    stall: modules ? full - Math.min(...TYPE_ORDER.filter((t) => counts[t]).map((t) => MODULES[t].full)) + MODULES.digit.stall + CONTROLLER_MA : CONTROLLER_MA,
    worstRow,
    rowStalled,
  };

  const equivalents = sum(TYPE_ORDER.map((type) => counts[type] * MODULES[type].equivalent));
  const fits = (c) => equivalents <= c.modules && rows <= c.rows && fullest <= c.perRow;
  const controller = !modules ? null : fits(CONTROLLERS.mini) ? 'mini' : fits(CONTROLLERS.direct) ? 'direct' : 'rail';
  const why = [];
  if (controller === 'rail') {
    if (equivalents > CONTROLLERS.direct.modules) why.push(`${fmt(equivalents)} module loads is over controller-direct's ${CONTROLLERS.direct.modules}`);
    if (rows > CONTROLLERS.direct.rows) why.push(`${rows} rows is over controller-direct's ${CONTROLLERS.direct.rows} row outputs`);
    if (fullest > CONTROLLERS.direct.perRow) why.push(`a row of ${fullest} is over controller-direct's ${CONTROLLERS.direct.perRow} per row`);
  }

  return {
    rows, modules, counts, equivalents, fullest,
    size: { width, height: rows * ROW_PITCH },
    current, chainOk: Math.max(worstRow, rowStalled) <= CHAIN_PIN_MA,
    controller, why,
    addresses: {
      needsFlag: modules > DEFAULT_ADDRESSES, overMax: modules > ADDR_MAX,
      needsV3: modules > OLD_FIRMWARE_ADDRESSES,
    },
    flaps: modules * FLAPS_PER_DRUM,
    flapsByType: Object.fromEntries(TYPE_ORDER.map((type) => [type, counts[type] * FLAPS_PER_DRUM])),
    estimate: TYPE_ORDER.some((type) => MODULES[type].estimate && counts[type] > 0),
  };
}

/** 1.5 → "1.5", 48 → "48". */
export const fmt = (n) => String(Math.round(n * 10) / 10);
/** mA → "2.3 A" (or "250 mA" below 1 A). */
export const amps = (mA) => (mA < 1000 ? Math.round(mA) + ' mA' : (Math.round(mA / 100) / 10).toFixed(1) + ' A');
