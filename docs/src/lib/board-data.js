// The Premier League board as numbers: where every part sits, the drill plan, the parts list and the fit checks.
// Pure functions, no three.js, so docs/tests/board-data.test.mjs can load it; board-model.js draws from it.
//
// Board coordinates, millimetres: X to the right seen from the front, 0 at the right-hand digit's motor face; Y up,
// 0 at the top edge of the top row; Z out from the back board's front face. A module's own coordinates
// (module-data.js) map to them as X = -z, Y = y + the row's axis, Z = x + WOOD.
import { plan, group } from './planner.js';

export const WOOD = 53.75; // the back board's face is this far behind the drum axis
export const MODULE = { top: 34.05, bottom: -40.4, height: 74.45, front: 22 };
export const DEPTH = WOOD + MODULE.front; // back board to the front of the modules
export const FIVE_U = 205, DIGIT = 41, CAP = 9.6;
export const ROW = { digits: [0, DIGIT], name: 2 * DIGIT, cap: 2 * DIGIT + FIVE_U, width: 2 * DIGIT + FIVE_U + CAP };

// The wall plate positions under a row (their motor ends), and each plate's two wood screws as [y, z].
export const PLATES = [0, DIGIT, 2 * DIGIT, 2 * DIGIT + FIVE_U - DIGIT];
export const PLATE_SCREWS = [[3.5, 30], [-8.5, 10]];
export const WOOD_SCREW = { length: 18, head: 48 }; // the head sits 48 behind the axis
export const PLATE_END = ROW.width + 8.8; // the last plate runs on past the end cap, for the latch
// The rail, one printed piece per row, in module coordinates (z negative: right of the row). The two bus wires run
// flush against the motor wall, in front of the socket and the data wires, so it is only as wide as the socket and the
// wall behind it. The row's fuse and Wago stand in front of the bus wires. GND is the front one of the two.
export const RAIL = {
  width: 16, base: 3, y: [-40.4, 34.05], stackTab: 3, topTab: 8,
  screws: [[-32, -4.2], [-15, -4.2]], // [y, z]
  socket: { x: [-43.6, -37.38], y: [3.12, 15.82], depth: 13.31 },
  bus: { z: -1.9, wire: 3.25, x: { plus: -28, gnd: -21 } },
  data: { z: -10.2, x: -48 },
  fin: { z: [-13.5, -16], front: 14 },
  fuse: { length: 40, d: 10, x: -9.5, z: -6.6, y: -8 }, // y: its middle
  wago: { size: [35.5, 8.9, 8.1], x: 6, z: -6.6, y: -8 },
};
export const HEADER_OUT = 6.15; // the module board's header pins stand this far out of the motor wall
export const SLIDE = 20.5; // a row slides this far left before it lifts off its plates

export const BOX_WALL = 3, REVEAL = 1, COVER_ROWS = 3; // the box's walls, a cover's gap to the row, rows per printed piece
/** What the side covers can be made of: wall thickness, and whether they are one piece from top to bottom. */
export const COVERS = {
  printed: { label: 'Printed', wall: 3, one: false },
  acrylic: { label: 'Cut acrylic', wall: 3, one: true },
  wood: { label: 'Thin wood', wall: 6, one: true },
};
export const PRINT_MAX = 250; // the tallest a P1S prints
export const TOP = 3, BOX_GAP = 3; // back board above the top row; the gap between the bottom row and the box
export const PLY = 18.3; // 3/4 in plywood is 23/32 in thick
export const CLEAT = { height: 90, drop: 60, inset: 30 };

export const PSUS = {
  'LRS-200-12': { amps: 17, size: [215, 115, 30], fan: false },
  'LRS-350-12': { amps: 29, size: [215, 115, 30], fan: true },
  'LRS-600-12': { amps: 50, size: [225, 124, 41], fan: true },
};
export const CONTROLLER = { size: [57.5, 66.2], antenna: 6, standoff: 8, tall: 27, holes: 3.6 };

// A 20 A / 75 mV shunt of the short kind (the common 120 mm one doesn't fit beside the PSU's terminals); a Shelly 2PM is
// 42 x 37 x 16; the panel is a 1.3 in OLED (35.4 x 33.5 board), three LEDs and three buttons on the box's right wall.
export const SHUNT = { size: [18, 85], holes: 70 };
// Lever connectors for the mains, bottom to top: live and earth join three wires, neutral four. [name, height, wires it takes].
export const SPLICES = { each: [['L', 18.7, 3], ['N', 30, 5], ['E', 18.7, 3]], deep: 18.6, thick: 8.4, gap: 2 };
export const PANEL = { wide: 36, tall: 84, deep: 9, oled: [35.4, 33.5], view: [29.4, 14.7] };

export const DEFAULTS = { rows: 21, pitch: 75, side: 22, box: 200, psu: 'LRS-200-12', cover: 'printed' };

/** Everything's place for a set of choices. */
export function layout(choices = {}) {
  const p = { ...DEFAULTS, ...choices };
  const rowsHeight = (p.rows - 1) * p.pitch + MODULE.height;
  const left = -ROW.width - p.side, right = p.side, top = TOP;
  const boxTop = -rowsHeight - BOX_GAP, bottom = boxTop - p.box;
  const board = { left, right, top, bottom, width: right - left, height: top - bottom, thick: PLY };
  const axis = (r) => -MODULE.top - r * p.pitch; // a row's drum axis
  const pieces = [], perPiece = COVERS[p.cover].one ? p.rows : COVER_ROWS;
  for (let r = 0; r < p.rows; r += perPiece) {
    const last = Math.min(p.rows, r + perPiece) - 1;
    pieces.push({ top: r === 0 ? top : axis(r) + MODULE.top + (p.pitch - MODULE.height) / 2, bottom: last === p.rows - 1 ? -rowsHeight - BOX_GAP / 2 : axis(last) + MODULE.bottom - (p.pitch - MODULE.height) / 2 });
  }
  return { p, board, rowsHeight, boxTop, axis, pieces, box: boxItems(p, { left, right, boxTop, bottom }), cleat: { left: left + CLEAT.inset, right: right - CLEAT.inset, top: top - CLEAT.drop, bottom: top - CLEAT.drop - CLEAT.height } };
}

/**
 * What is in the electronics box: each part's corners [x0, y0, z0], [x1, y1, z1] and `clear`, the room it needs around it
 * for wires (left, top, right, bottom). `sure` is false where the size isn't from a drawing.
 */
function boxItems(p, { left, right, boxTop, bottom }) {
  const x0 = left + BOX_WALL, x1 = right - BOX_WALL, y0 = bottom + BOX_WALL, y1 = boxTop - BOX_WALL;
  const [L, W, H] = PSUS[p.psu].size;
  const at = (id, x, y, w, h, z0, z1, sure, clear = [0, 0, 0, 0]) => ({ id, min: [x, y, z0], max: [x + w, y + h, z1], sure, clear });
  const [cw, ch] = CONTROLLER.size;
  const cx = x1 - 15 - CONTROLLER.antenna - cw, cy = y0 + 4;
  const [sw, sh] = SHUNT.size;
  return {
    inside: { min: [x0, y0, 0], max: [x1, y1, DEPTH - BOX_WALL] },
    items: [
      at('psu', x0, y1 - 3 - W, L, W, 0, H, true, [0, 0, 40, 0]),
      at('controller', cx, cy, cw, ch, CONTROLLER.standoff, CONTROLLER.standoff + CONTROLLER.tall, true, [25, 25, CONTROLLER.antenna + 15, 0]),
      at('mainFuse', x1 - 63, y1 - 8 - 60, 26, 60, 0, 26, false),
      at('shunt', x1 - 29, y1 - 6 - sh, sw, sh, 0, 20, false),
      at('panel', x1 - PANEL.deep, y1 - 6 - PANEL.tall, PANEL.deep, PANEL.tall, 14, 14 + PANEL.wide, false),
      at('inlet', x0 + 5, y0, 47.2, 27.5, 20, 48.3, false, [0, 20, 0, 0]),
      at('mainsBlock', x0 + 62, y0 + 2, SPLICES.deep, SPLICES.each.reduce((h, [, tall]) => h + tall, 2 * SPLICES.gap), 0, SPLICES.thick + 2, false, [0, 0, 18, 0]),
      at('relay', x0 + 100, y0 + 4, 42, 37, 0, 16, false, [0, 14, 0, 0]),
      at('espSupply', x0 + 156, y0 + 4, 62.5, 51, 0, 28, false, [13, 0, 0, 0]),
    ],
  };
}

const overlap = (a, b) => [0, 1, 2].every((i) => a.min[i] < b.max[i] - 1e-6 && b.min[i] < a.max[i] - 1e-6);
const grown = ({ min, max, clear: [l, t, r, b] }) => ({ min: [min[0] - l, min[1] - b, min[2]], max: [max[0] + r, max[1] + t, max[2]] });
/** Pairs of parts in the box that hit each other or each other's wiring room, and parts that stick out of it. */
export function boxClashes({ inside, items }) {
  const out = [];
  items.forEach((a, i) => {
    const g = grown(a);
    if ([0, 1, 2].some((k) => g.min[k] < inside.min[k] - 1e-6 || g.max[k] > inside.max[k] + 1e-6)) out.push([a.id, 'box']);
    for (const b of items.slice(i + 1)) if (overlap(g, b) || overlap(a, grown(b))) out.push([a.id, b.id]);
  });
  return out;
}

/** The wood screws, measured from the back board's top left corner: columns (the same on every row), and each row's drop. */
export function drillPlan({ board, axis, p }) {
  const fromLeft = (z) => -z - board.left, down = (y) => board.top - axis(0) - y;
  const holes = [
    ...PLATES.flatMap((at, i) => PLATE_SCREWS.map(([y, z]) => ({ part: i < 3 ? 'Row plate A' : 'Row plate B', x: fromLeft(at + z), y: down(y) }))),
    ...RAIL.screws.map(([y, z]) => ({ part: 'Rail', x: fromLeft(z), y: down(y) })),
  ].sort((a, b) => a.x - b.x);
  return { holes, step: p.pitch, rows: p.rows };
}

// Upper estimates of what the parts weigh, in grams: the CAD volumes as solid PLA, motors, boards and screws guessed.
const GRAMS = { digit: 150, name: 475, cap: 54, plates: 96, rail: 45 };
const PLYWOOD = 600e-9 * 1000; // g per mm3 (600 kg/m3)
export function weight({ p, board }) {
  const { wall } = COVERS[p.cover];
  const rows = p.rows * (2 * GRAMS.digit + GRAMS.name + GRAMS.cap + GRAMS.plates + GRAMS.rail);
  const wood = board.width * board.height * board.thick * PLYWOOD;
  const covers = 2 * 1.24e-3 * wall * (p.side + DEPTH) * board.height;
  return { rows, wood, total: rows + wood + covers + 1500 };
}

const mm = (v) => String(Math.round(v * 10) / 10);
const inches = (v) => (v / 25.4).toFixed(1);
export const both = (v) => `${mm(v)} mm (${inches(v)} in)`;

/**
 * The fit checks. `state`: ok, look (it works, but look at it), no (it doesn't fit) or open (nothing to check yet).
 */
export function checks(l) {
  const { p, board } = l, out = [];
  const add = (state, title, detail) => out.push({ state, title, detail });
  const gap = p.pitch - MODULE.height;
  add(gap < 0 ? 'no' : gap > 0.56 ? 'look' : 'ok', 'Rows stack without touching',
    gap < 0 ? `Rows ${mm(p.pitch)} mm apart overlap: a module is ${MODULE.height} mm tall.`
      : gap > 0.56 ? `${mm(gap)} mm between rows. The rail pieces and row plates only line up with each other up to a 75 mm pitch.`
        : `${gap.toFixed(2)} mm between rows, and the rail pieces still lock into each other by ${(RAIL.stackTab - gap).toFixed(1)} mm.`);
  const cover = COVERS[p.cover], room = p.side - cover.wall, need = RAIL.width + 1;
  add(room >= need ? 'ok' : 'no', 'Right cover clears the rail',
    room >= need ? `${mm(room)} mm inside the cover; the rail takes ${RAIL.width}.` : `${mm(room)} mm inside the cover, but the rail takes ${RAIL.width}. Make the covers at least ${mm(need + cover.wall)} mm wide.`);
  const past = PLATE_END - ROW.width;
  add(room >= past + 1 ? 'ok' : 'no', 'Left cover clears the row latch', `${mm(room)} mm inside the cover; the last wall plate runs ${mm(past)} past the end cap.`);
  const front = DEPTH - cover.wall, deepest = WOOD + RAIL.wago.x + RAIL.wago.size[1] / 2;
  add(front >= deepest + 1 ? 'ok' : 'no', 'Fuse and Wago fit behind the cover', `The Wago reaches ${mm(deepest)} mm off the wood and the cover’s inside is at ${mm(front)}. The fuse holder is ${RAIL.fuse.length} mm long from the listing; its ${RAIL.fuse.d} mm thickness is assumed, so measure one.`);
  add('look', 'The bus wires clear the motor wall', 'They run flush along it, across the opening the module board goes in through. Nothing sticks out there except the header, 11 mm further back. Try one row before printing 21.');
  add('no', 'Row wall plates match the 5U', 'The plates printed so far were made for the 200 mm name module. For the 5U, the far plate and the latch have to move 3 mm to the right. They are drawn moved here.');
  add('ok', 'A row comes off its plates', `It slides ${SLIDE} mm left, which also frees the ${HEADER_OUT} mm header pins and the rail's ${RAIL.topTab} mm tab, then lifts forward. The left cover has to be off.`);
  const deep = WOOD_SCREW.length - (WOOD - WOOD_SCREW.head);
  add(deep < board.thick - 2 ? 'ok' : 'no', 'Plate screws stay inside the wood', `${WOOD_SCREW.length} mm screws go ${mm(deep)} mm into the ${mm(board.thick)} mm board.`);
  const tall = Math.max(...l.pieces.map((c) => c.top - c.bottom));
  if (cover.one) add('ok', 'Side covers have no seams', `One piece a side, ${both(tall)} long. Longer than a printer, so cut from sheet.`);
  else add(tall <= PRINT_MAX ? 'look' : 'no', 'Side covers can be printed', `${l.pieces.length} pieces a side, up to ${mm(tall)} mm tall, so ${l.pieces.length - 1} seams a side. Each seam lines up with a gap between rows.`);
  const clash = boxClashes(l.box);
  add(clash.length ? 'no' : 'look', 'Everything fits in the electronics box',
    clash.length ? 'Too tight: ' + clash.map(([a, b]) => `${INFO[a].title.toLowerCase()} and ${INFO[b]?.title.toLowerCase() || 'the box walls'}`).join('; ') + '.'
      : 'It all fits with room for the wires, but the main fuse, shunt and mains inlet sizes are assumed until you have the parts.');
  const { current } = plan([group(p.rows, { name: 1, digit: 2 })]), psu = PSUS[p.psu];
  const worst = (current.full + current.rowStalled) / 1000;
  add(worst <= 0.8 * psu.amps ? 'ok' : worst <= psu.amps ? 'look' : 'no', 'The PSU has enough current',
    `${p.psu} gives ${psu.amps} A. Every motor at full duty is ${(current.full / 1000).toFixed(1)} A, ${worst.toFixed(1)} A with one row jammed as well.`);
  const drop = (current.full / 1000) * 2 * 0.0052 * (l.rowsHeight / 1000) / 2;
  add(drop < 0.3 ? 'ok' : 'look', '12 V reaches the top row', `About ${drop.toFixed(2)} V lost along the 12 AWG bus wires with every motor at full duty.`);
  const cleat = l.cleat.right - l.cleat.left, stud = 406.4;
  add(cleat >= stud + 40 ? 'ok' : 'look', 'The French cleat reaches two studs',
    cleat >= stud + 40 ? `The cleat is ${mm(cleat)} mm wide.` : `A hidden cleat is ${mm(cleat)} mm wide, and studs are usually 406 mm (16 in) apart, so it only catches one. Plan on one stud plus strong wall anchors, or a wider piece on the wall.`);
  add('look', 'Weight', `Up to about ${Math.round(weight(l).total / 1000)} kg, counting every print as solid plastic. Weigh one finished row before choosing wall fixings.`);
  add('look', 'The controller stays on without the modules', 'Its 5 V supply has its own Shelly channel. On the bench, with USB in and 12 V unplugged, the controller kept running and reported "Display off", then "Display on" when 12 V returned. That was with no modules connected, so try it with one row first.');
  add('look', 'The controller can be restarted from a phone', 'It also runs from the 12 V supply, so turning off only channel 2 does nothing while the modules are on. Turn both channels off, wait about 10 seconds, then turn them on. Set channel 2 to be on after a power cut and to turn itself back on after 15 seconds, so the controller can’t be left off by mistake.');
  add('open', 'Mains wiring', 'Check which inlet terminals are switched and fused, and the terminal order on the Shelly and both supplies. Have the mains side checked before it is plugged in.');
  add('open', 'Top edge', 'Nothing covers the top of the rows yet, so the back board and wall plates can be seen from above.');
  return out;
}

/** Every wire in the box: [from, to, wire, the Shelly channels that must be off for it to go dead (none: always live)]. */
export const WIRING = [
  ['Mains inlet, live', 'Live connector', '18 AWG black', []], ['Mains inlet, neutral', 'Neutral connector', '18 AWG white', []], ['Mains inlet, earth', 'Earth connector', '18 AWG green', []],
  ['Live connector', 'Shelly, both L terminals', '18 AWG black, two', []], ['Neutral connector', 'Shelly N', '18 AWG white', []],
  ['Shelly O1', '12 V supply L', '18 AWG black', [1]], ['Neutral connector', '12 V supply N', '18 AWG white', []], ['Earth connector', '12 V supply earth', '18 AWG green', []],
  ['Shelly O2', '5 V supply L', '18 AWG black', [2]], ['Neutral connector', '5 V supply N', '18 AWG white', []], ['Earth connector', '5 V supply earth', '18 AWG green', []],
  ['5 V supply V+ and V−', 'ESP32 board, UART USB port', 'cut USB cable, red and black', [2]],
  ['12 V supply V+', 'Main fuse, shunt, 12 V bus wire', '12 AWG red', [1]], ['12 V supply V−', 'GND bus wire', '12 AWG black', [1]],
  ['12 V supply V+ and V−, second pair', 'Controller J1', '20 AWG red and black', [1]], ['Shunt, both ends', 'Controller J6', '22 AWG', [1]],
  ['Controller J4', 'Rail: GND, A, B and ENUM', '22 AWG', [1, 2]], ['Controller J7', 'Display, buttons and LEDs', 'ribbon', [1, 2]],
];

/** What to make and buy, [what, how many]. */
export function partsList({ p, board, pieces, rowsHeight }) {
  const r = p.rows;
  return [
    ['1U digit module', 2 * r], ['5U name module', r], ['End cap, with pin', r], ['Row plate A and B, 5U version', `${r} of each`],
    ['Rail piece and socket latch', `${r} of each`], ['Side cover pieces', 2 * pieces.length], ['Flaps, 33 mm', 2 * r * 52], ['Flaps, 197 mm', r * 52],
    ['Tab screws, M3 × 8', 9 * r], ['Wood screws for the row plates, 18 mm', PLATES.length * PLATE_SCREWS.length * r], ['Wood screws for the rail', 2 * r],
    ['MTA-100 5-pin feed-through sockets', r], ['Inline 5 × 20 mm fuse holders, 22 AWG', `${r} (${Math.ceil(r / 6)} six-packs)`], ['5 × 20 mm fuses, 5 A', r], ['Wago 221-2411 inline connectors', r],
    ['12 AWG solid wire, red and black', `${mm((rowsHeight + 250) / 1000)} m of each`],
    ['Back board, 3/4 in plywood', `${mm(board.width)} × ${mm(board.height)} mm`], [`${p.psu} power supply`, 1], ['Controller (rail)', 1], ['Shelly 2PM Gen4', 1], ['Mean Well RS-15-5, 5 V 3 A', 1], ['USB-A to USB-C cable, its A end cut off', 1], ['Fused and switched IEC inlet, 5 A slow-blow fuse', 1], ['Wago 221-413 / 221-415', '2 / 1'], ['20 A / 75 mV shunt, 85 mm', 1], ['1.3 in I²C OLED, 3 buttons, 3 LEDs', 1],
  ];
}

/** The dimensions that can be shown on the model: [from, to, label], grouped. `out` pushes the line off the part. */
export function dimensions(l) {
  const { board, p, axis } = l, z = DEPTH, a = axis(0);
  const d = (from, to, out, text) => ({ from, to, out, text: text || both(Math.hypot(...from.map((v, i) => v - to[i]))) });
  const X = (x0, x1, y, zz, out, text) => d([x0, y, zz], [x1, y, zz], out, text), Y = (y0, y1, x, zz, out, text) => d([x, y0, zz], [x, y1, zz], out, text);
  const box = Object.fromEntries(l.box.items.map((i) => [i.id, i]));
  const hole = drillPlan(l), hx = [...new Set(hole.holes.map((h) => h.x))];
  const back = -2 * PLY, c = l.cleat;
  return {
    behind: [
      X(c.left, c.right, c.top, back, [0, 90, 0]), Y(c.top, c.bottom, c.right, back, [50, 0, 0]), Y(board.top, c.top, c.right, back, [50, 0, 0]),
      X(board.left, board.right, board.top, -board.thick, [0, 60, 0]), Y(board.top, board.bottom, board.left, -board.thick, [-50, 0, 0]),
    ],
    overall: [
      X(board.left, board.right, board.top, z, [0, 45, 0]), Y(board.top, board.bottom, board.left, z, [-45, 0, 0]),
      Y(0, -l.rowsHeight, board.right, z, [45, 0, 0]), Y(l.boxTop, board.bottom, board.right, z, [45, 0, 0]),
      d([board.right, board.top, -board.thick - PLY], [board.right, board.top, z], [45, 0, 0]),
    ],
    row: [
      X(-DIGIT, 0, 0, z, [0, 20, 0]), X(-2 * DIGIT, -DIGIT, 0, z, [0, 20, 0]), X(-ROW.cap, -2 * DIGIT, 0, z, [0, 20, 0]), X(-ROW.width, 0, 0, z, [0, 48, 0]),
      X(0, board.right, 0, z, [0, 48, 0]), X(board.left, -ROW.width, 0, z, [0, 48, 0]),
      Y(a, a - p.pitch, board.left, z, [-25, 0, 0]), Y(0, -MODULE.height, board.right, z, [25, 0, 0]),
    ],
    rail: [
      X(0, RAIL.width, a + 34, 14, [0, 20, 0]), X(0, -RAIL.bus.z, a - 40, WOOD + RAIL.bus.x.gnd, [0, -14, 0]),
      d([-RAIL.bus.z, a - 30, 0], [-RAIL.bus.z, a - 30, WOOD + RAIL.bus.x.plus], [32, 0, 0]), d([-RAIL.bus.z, a - 38, 0], [-RAIL.bus.z, a - 38, WOOD + RAIL.bus.x.gnd], [46, 0, 0]),
      Y(a + RAIL.fuse.y + RAIL.fuse.length / 2, a + RAIL.fuse.y - RAIL.fuse.length / 2, 11, WOOD + RAIL.fuse.x, [22, 0, 0]),
      Y(a, a + 14.55, 6, WOOD - 40.78, [50, 0, 0]),
    ],
    holes: [
      ...hx.map((x, i) => X(board.left, board.left + x, a - 6, 0, [0, 60 + 22 * i, 0], `${mm(x)} mm`)),
      ...hole.holes.slice(0, 2).map((h, i) => Y(board.top, board.top - h.y, board.left + h.x, 0, [-30 - 30 * i, 0, 0], `${mm(h.y)} mm`)),
      Y(a, a - p.pitch, board.left, 0, [-25, 0, 0]),
    ],
    box: [
      X(box.psu.min[0], box.psu.max[0], box.psu.min[1], box.psu.max[2], [0, -8, 0]), Y(box.psu.min[1], box.psu.max[1], box.psu.min[0], box.psu.max[2], [-8, 0, 0]),
      X(box.controller.min[0], box.controller.max[0], box.controller.min[1], box.controller.max[2], [0, -8, 0]), Y(box.controller.min[1], box.controller.max[1], box.controller.min[0], box.controller.max[2], [-10, 0, 0]),
      X(box.psu.max[0], box.controller.min[0], box.controller.min[1] + 30, 30, [0, 0, 0]), X(board.left, board.right, board.bottom, z, [0, -30, 0]), Y(l.boxTop, board.bottom, board.right, z, [30, 0, 0]),
    ],
  };
}

// How settled each part is, in the site's status colours.
export const STATUS = {
  settled: { label: 'Settled', colour: '#7fb296', says: 'drawn from the CAD or the maker’s drawing' },
  changing: { label: 'Will change', colour: '#e2b754', says: 'drawn from real numbers, but the part is being redesigned or tested' },
  idea: { label: 'Placeholder', colour: '#cf6f62', says: 'not designed or not chosen yet: don’t cut or drill from it' },
};
export const INFO = {
  enclosure: { title: 'Module enclosure', status: 'settled', text: 'The printed body: 41 mm of row for a 1U digit, 205 mm for the 5U name. Three lugs on its left go into the next module and take M3 × 8 screws.' },
  inside: { title: 'Module insides', status: 'settled', text: 'Motor, encoder, hall sensor, drum and wiring. "Inside a module" takes them apart one by one.' },
  board: { title: 'Module board', status: 'settled', text: 'One per module. Its 5-pin header carries 12 V, GND, A, B and ENUM into the module or rail socket on its right.' },
  flaps: { title: 'Flaps', status: 'settled', text: '52 on every drum: 33 mm wide on the digits, 197 mm on the name module.' },
  endCap: { title: 'End cap', status: 'changing', text: 'Closes the left end of the row, 9.6 mm thick. Its pin holds the end of the name drum. Not printed yet at this version.' },
  tabScrews: { title: 'Tab screws', status: 'settled', text: 'M3 × 8, three at every joint: two from the top and one from below.' },
  rowPlates: { title: 'Row wall plates', status: 'changing', text: 'Two printed pieces that hold a whole row, with eight 18 mm wood screws. Drawn with the far plate and latch moved 3 mm for the 5U; that version isn’t made yet.' },
  plateScrews: { title: 'Wood screws', status: 'changing', text: '18 mm countersunk, eight per row, 12.2 mm into the wood.' },
  rail: { title: 'Rail', status: 'idea', text: 'One printed piece per row, 16 mm wide. It holds the row’s socket, with both bus wires in front of it against the motor wall and the fuse and Wago in front of those. Worked out here from your description; not modelled in CAD yet.' },
  socket: { title: 'Row socket', status: 'settled', text: 'TE MTA-100, 5 pins, feed-through. The row’s header slides into it from the left. The printed pocket fits at 0.1 mm per side.' },
  bus: { title: 'Bus wires', status: 'changing', text: '12 V (red) and GND (black), 12 AWG solid. They run flush against the motor wall, 25.8 and 32.8 mm off the wood, GND in front.' },
  data: { title: 'Data wires', status: 'changing', text: 'A (blue), B (white) and ENUM (yellow), 22 AWG, pressed through every row’s socket without a cut. They stay at the back, behind the bus wires.' },
  drops: { title: 'Row power wires', status: 'changing', text: '22 AWG, soldered to the bus wires and pressed into the socket’s 12 V and GND pins. Red goes through the fuse, black through the Wago. The routes are sketched.' },
  rowFuse: { title: 'Row fuse', status: 'changing', text: 'Inline 5 × 20 mm holder with its own 22 AWG leads. Unscrewing it disconnects the row’s 12 V. 40 mm long from the listing; 10 mm thick is assumed.' },
  wago: { title: 'Wago connector', status: 'changing', text: 'Joins the two halves of the black wire, so GND comes off too. Drawn as the inline 221-2411: 35.5 × 8.9 × 8.1 mm, takes 22 AWG.' },
  covers: { title: 'Side covers', status: 'idea', text: 'Not designed yet: only the space they take. Printed ones are three rows tall, with a seam between; acrylic or thin wood can be one piece. Both sides are the same width. Magnets were the idea for holding them on.' },
  backBoard: { title: 'Back board', status: 'changing', text: '3/4 in plywood, 18.3 mm thick, cut flush with the covers. Its size follows from the cover width, so don’t cut it before the rail and covers are settled.' },
  cleat: { title: 'French cleat', status: 'idea', text: 'Two strips of the same plywood cut at 45°: one on the wall, one on the back board. A spacer lower down keeps the board upright.' },
  boxCover: { title: 'Electronics box', status: 'idea', text: 'Closes the space under the bottom row. It needs vents, a way in, and a gap for the rail wires.' },
  psu: { title: 'Power supply', status: 'changing', text: 'Mean Well, 12 V. The case size is from the maker; its screw holes aren’t in the drill plan, so mark them from the real one.' },
  controller: { title: 'Controller', status: 'settled', text: 'controller-rail, 57.5 × 66.2 mm on 8 mm standoffs. Terminals at the top, USB to the left, antenna to the right with 15 mm of clear air.' },
  mainFuse: { title: 'Main fuse', status: 'idea', text: 'Between the PSU and the 12 V bus. Its rating follows the bus wire that’s chosen.' },
  shunt: { title: 'Current shunt', status: 'idea', text: '20 A / 75 mV, in the 12 V wire after the main fuse. Two thin wires go to the controller’s J6, which then reads the whole board’s current. Drawn at 85 × 18 mm; the common 120 mm one doesn’t fit here.' },
  panel: { title: 'Display and buttons', status: 'idea', text: 'Optional. A 1.3 in OLED, three LEDs and NEXT / DO / RESET buttons in the box’s right wall, on a ribbon to the controller’s J7. The OLED board is 35.4 × 33.5 mm; check yours before cutting the window.' },
  inlet: { title: 'Mains inlet', status: 'idea', text: 'IEC inlet with a fuse and switch, in the bottom wall. Its switch turns everything off, the controller too. Drawn with a 47.2 × 28.3 mm cutout from a similar part, so measure yours before cutting.' },
  mainsBlock: { title: 'Mains connectors', status: 'changing', text: 'They split one cord to several parts. Bottom to top: live (both of the Shelly’s L terminals), neutral (Shelly and both supplies) and earth (both supplies). Wago 221-413, 221-415 and 221-413.' },
  espSupply: { title: '5 V supply for the controller', status: 'changing', text: 'Normally always on. It has its own Shelly channel and feeds the ESP32 board’s UART USB port (not the one marked ESP32-S3 USB) through a cut USB cable, so the controller, Wi-Fi and display keep running with the modules off. Drawn as a Mean Well RS-15-5, 62.5 × 51 × 28 mm; check its terminal order.' },
  relay: { title: 'Shelly', status: 'changing', text: 'Channel 1 switches the 12 V supply for the modules, channel 2 the controller’s 5 V supply. It measures each one’s wall power. Use its switch profile, not cover. Drawn as a Shelly 2PM Gen4, 42 × 37 × 16 mm, 10 A a channel; its terminal order isn’t confirmed.' },
  boxWires: { title: 'Box wiring', status: 'idea', text: 'Shows what connects to what. The routes are sketched, not planned.' },
};

// ---- what the board shows --------------------------------------------------------------------------
const COLOURS = ['c:yellow', 'c:blue', 'c:orange', 'c:green', 'c:red', 'c:white'];
const drum = (items) => [...items, ...Array(45 - items.length).fill(''), '|divider', ...COLOURS];
// The flap sets of applications/premier-league/flap-sets; the symbol flaps are left blank here.
export const DIGITS = drum(['', '−5', '−4', '−3', '−2', '−1', '−', ...Array.from({ length: 24 }, (_, i) => String(i)), ':00', ':15', ':30', ':45', '↑', '↓', '=', '?']);
export const NAMES = drum(['', 'ARSENAL', 'ASTON VILLA', 'BOURNEMOUTH', 'BRENTFORD', 'BRIGHTON', 'CHELSEA', 'COVENTRY CITY', 'CRYSTAL PALACE', 'EVERTON', 'FULHAM', 'HULL CITY',
  'IPSWICH TOWN', 'LEEDS UNITED', 'LIVERPOOL', 'MAN CITY', 'MAN UNITED', 'NEWCASTLE', 'NOTT\'M FOREST', 'SUNDERLAND', 'TOTTENHAM', 'OPPONENT', 'KICK OFF', '1ST HALF', 'HALF TIME',
  '2ND HALF', 'EXTRA TIME', 'PENALTIES', 'FULL TIME', 'AGGREGATE', 'POSTPONED', 'GOAL!', 'VAR CHECK', 'NO GOAL', 'RED CARD', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY',
  'SATURDAY', 'SUNDAY', 'EUROPA LEAGUE', 'CONFERENCE LEAGUE']);
export const HEADINGS = drum(['', 'PREMIER LEAGUE', 'MATCHWEEK', 'LIVE', 'RESULTS', 'FIXTURES', 'POINTS', 'GOAL DIFFERENCE', 'GOALS FOR', 'GOALS AGAINST', 'PLAYED', 'POSITION']);
// Invented samples, the demo's own (public/demo/premier-league/data.js): club, points, goal difference.
export const TABLE = [['LIVERPOOL', 19, 12], ['ARSENAL', 18, 13], ['MAN CITY', 16, 9], ['CHELSEA', 15, 6], ['NEWCASTLE', 14, 4], ['ASTON VILLA', 13, 3], ['TOTTENHAM', 13, 2],
  ['BRIGHTON', 12, 1], ['CRYSTAL PALACE', 11, 0], ['MAN UNITED', 11, 0], ['BRENTFORD', 10, -1], ['FULHAM', 10, -1], ['BOURNEMOUTH', 9, -2], ['EVERTON', 9, -2], ['NOTT\'M FOREST', 8, -3],
  ['SUNDERLAND', 7, -5], ['LEEDS UNITED', 6, -6], ['COVENTRY CITY', 5, -8], ['IPSWICH TOWN', 4, -10], ['HULL CITY', 2, -12]];
/** A number on two digit flaps, tens and units; a negative one uses the − or a −1 to −5 flap. */
export function digits(n) {
  const t = Math.floor(Math.abs(n) / 10), u = String(Math.abs(n) % 10);
  if (n < 0) return [t ? '−' + t : '−', u];
  return [t ? String(t) : '', u];
}
const zone = (i) => (i < 4 ? 'c:blue' : i === 4 ? 'c:orange' : i === 5 ? 'c:green' : i >= 17 ? 'c:red' : '');
/** The screens the model turns through: rows of [name, left digit, right digit]. */
export const SCREENS = [
  { title: 'Points', rows: [['MATCHWEEK', '', '8'], ...TABLE.map(([club, points]) => [club, ...digits(points)])] },
  { title: 'Goal difference', rows: [['GOAL DIFFERENCE', '', ''], ...TABLE.map(([club, , gd]) => [club, ...digits(gd)])] },
  { title: 'Zones', rows: [['PREMIER LEAGUE', '', ''], ...TABLE.map(([club], i) => [club, zone(i), zone(i)])] },
];

/** The show and hide switches: [name, the kinds of part it covers]. */
export const LAYERS = [
  ['Side covers', ['covers']], ['Module bodies', ['enclosure', 'endCap', 'tabScrews']], ['Module insides', ['inside', 'board']], ['Flaps', ['flaps']],
  ['Row wall plates', ['rowPlates', 'plateScrews']], ['Rail', ['rail', 'socket']], ['Rail wires and fuses', ['bus', 'data', 'drops', 'rowFuse', 'wago']],
  ['Back board', ['backBoard']], ['French cleat', ['cleat']], ['Box cover', ['boxCover']],
  ['Box parts', ['psu', 'controller', 'mainFuse', 'shunt', 'panel', 'inlet', 'mainsBlock', 'relay', 'espSupply']], ['Box wiring', ['boxWires']],
];
const only = (...ids) => Object.keys(INFO).filter((id) => !ids.includes(id));
/** The views: where to look from, what is hidden or made see-through (`clear`), and which measurements belong to it. `look` gets the layout: [centre, width, height]. */
export const VIEWS = {
  whole: { label: 'Whole board', dir: [0.42, 0.1, 1], hide: [], dims: 'overall', look: ({ board }) => [[(board.left + board.right) / 2, (board.top + board.bottom) / 2, 20], board.width + 240, board.height + 260] },
  row: { label: 'Rows', dir: [0, 0.02, 1], hide: [], dims: 'row', look: ({ board, axis }) => [[(board.left + board.right) / 2, axis(0) - 30, 60], board.width + 200, 250] },
  rail: { label: 'Rail and wiring', dir: [1, 0.22, 0.8], hide: ['covers'], clear: ['rail'], dims: 'rail', look: ({ axis }) => [[8, axis(0) - 8, 32], 190, 130] },
  holes: { label: 'Screw holes', dir: [0, 0, 1], hide: only('backBoard'), dims: 'holes', look: ({ board }) => [[(board.left + board.right) / 2, board.top + 30, 0], board.width + 160, 500] },
  box: { label: 'Electronics box', dir: [0.12, 0.12, 1], hide: ['boxCover', 'covers'], dims: 'box', look: ({ board, boxTop }) => [[(board.left + board.right) / 2, (boxTop + board.bottom) / 2, 30], board.width + 220, boxTop - board.bottom + 130] },
  behind: { label: 'From behind', dir: [-0.5, 0.12, -1], hide: [], dims: 'behind', look: ({ board }) => [[(board.left + board.right) / 2, (board.top + board.bottom) / 2, 0], board.width + 200, board.height + 290] },
};
