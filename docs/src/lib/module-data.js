// Numbers for the 3D modules ("Inside a module", the build guide and the films), and the pure kinematics that use them.
// No three.js here, so tests can load it in Node.
//
// Coordinates are the design's own, in millimetres: x is depth (front face +22, back -48), y is up
// (the drum axis at y = 0), z runs along the drum axis from the outer face of the motor wall (z = 0)
// to the far rim (z = 42). Angles round the axis start at +x (the front) and run toward +y (up).

export const FLAPS = 52;
export const STEP = (2 * Math.PI) / FLAPS;
export const CPR = 10856; // encoder counts per drum turn (firmware default, firmware/module/README.md)
export const AFTER_HALL = 39; // the blank comes 39 flaps after the hall edge (same README)
const deg = (d) => (d * Math.PI) / 180;

// Pin holes: 52 on a 20.7 mm circle, half a step either side of the front, so at rest the showing flap's
// hinge sits just above the front and the flap before it hangs just below.
export const PIN_R = 20.7;
export const REST = 0.5 * STEP;

// Flap: 0.48 thick; the hinge tabs sit 1.12 from the tail; 21 mm from hinge to tip. The neck nearest the
// hinge is 29 wide so it turns between the drum discs; the outer 11.5 mm is the full 32.8 face.
// While it goes in, a flap is bowed so its tabs pull in between the drum's end walls: `bow` is the stretch
// that bows (tab tip to tab tip) and the point its ends draw in toward; the mesh is built in bands of
// `bandStep` along z so the bow can show.
export const FLAP = {
  t: 0.48, tail: 1.12, length: 22.12, neck: 10.62, z0: 7.5, z1: 40.3, neckZ0: 9.4, neckZ1: 38.4,
  bow: { z0: 7.9, z1: 39.9, anchor: 23.9, side: 1 }, bandStep: 2, // bows toward its back, away from the flap before it
};

// What is printed on a face. The split between the two halves of a character is at the flaps' tail ends,
// where a standing flap meets the one hanging below it. Characters are 38 mm tall, centred on the split.
// Colour runs from the split to 3.25 mm short of the free edge (the tip), full width: the black band at the
// tip keeps a fallen flap's colour from showing past the next one.
export const FACE = { letter: 38, band: 3.25 };

/**
 * A face in its atlas cell, as fractions of the cell from the bottom (0) to the top (1): the split line and
 * the coloured stretch. The front is drawn with the tip at the top; the back (seen once the flap hangs)
 * with the tip at the bottom.
 */
export function faceLayout(back) {
  const band = FACE.band / FLAP.length;
  return back ? { split: 1, colour: [band, 1] } : { split: 0, colour: [0, 1 - band] };
}

// How the flaps lie round the drum at rest: [hinge angle, direction from hinge to tip], degrees, the
// hinge angle running 0–360 from the front upward. Above the front the flaps stand and lean back on
// each other; past the top they hang behind the drum and swing round underneath.
const LEAN = [
  [3.46, 91.2], [7.2, 90.8], [14.1, 97.8], [21.2, 102.2], [28.0, 111.6], [34.9, 118.5], [41.8, 125.5],
  [48.8, 132.4], [55.7, 139.2], [62.6, 146.3], [69.7, 150.5], [76.5, 160.3], [83.6, 164.2], [90.5, 171.7],
  [97.4, 178.0], [104.1, 188.2], [111.3, 191.7], [118.0, 202.1], [125.1, 205.4], [131.8, 216.1],
  [139.0, 219.1], [145.8, 227.7], [152.8, 232.6], [159.5, 244.5], [166.7, 246.0], [173.4, 258.8],
  [180.3, 261.7], [187.4, 271.0], [194.1, 274.6], [201.4, 275.0], [208.5, 276.4], [215.0, 280.2],
  [222.0, 281.6], [229.9, 280.6], [237.1, 282.0], [243.0, 294.6], [250.8, 297.7], [256.9, 303.3],
  [264.1, 304.8], [271.2, 304.8], [279.8, 300.9], [287.3, 297.7], [293.6, 294.6], [301.2, 289.2],
  [310.1, 281.6], [316.4, 279.4], [323.8, 275.6], [331.9, 270.3], [338.9, 268.8], [345.9, 268.8],
  [352.8, 268.8], [356.54, 268.8],
];
const FRONT_TOP = LEAN[0][0], FRONT_BOTTOM = LEAN[LEAN.length - 1][0];

/**
 * Which way a flap points (radians, from +x toward +y) when its hinge is at `theta` round the axis.
 * The drum turns so the hinges at the front move down. The showing flap stands against the window's top
 * lip until its hinge reaches the front, then falls forward through horizontal and hangs.
 */
export function flapDirection(theta) {
  let a = ((theta * 180) / Math.PI) % 360;
  if (a < 0) a += 360;
  if (a >= FRONT_TOP && a <= FRONT_BOTTOM) {
    let i = 1;
    while (LEAN[i][0] < a) i++;
    const [a0, d0] = LEAN[i - 1], [a1, d1] = LEAN[i];
    return deg(d0 + ((d1 - d0) * (a - a0)) / (a1 - a0));
  }
  // Within half a step of the front: hold while the hinge is above it, then fall (gravity, so it speeds up).
  const above = a < 180 ? a : a - 360; // -3.46 … +3.46
  if (above >= 0) return deg(LEAN[0][1]);
  const t = Math.min(1, -above / FRONT_TOP);
  return deg(LEAN[0][1] - (LEAN[0][1] + (360 - LEAN[LEAN.length - 1][1])) * t * t);
}

// The hall sensor sits on the motor wall just below the axis, on the 13 mm circle the magnet runs on.
export const HALL = { theta: deg(-96), r: 13.0 };
// The marks on the drum and the drum-flange line up on one pin hole: the blank flap's (flap 0). The
// magnet's pocket in the drum-flange is 2.5° behind them. Angles are on the drum, at rest (blank showing).
export const MARK_AT = REST;
export const MAGNET_AT_REST = MARK_AT - deg(2.5);

/** The magnet's angle when the drum has turned `alpha` from rest. */
export const magnetAngle = (alpha) => MAGNET_AT_REST - alpha;

/**
 * True while the hall sensor is switched. The magnet (Ø3 on a 13 mm circle) spans about 13°; the sensor
 * switches as the magnet arrives, about one flap before it is centred, and releases as it leaves.
 */
export function hallActive(alpha) {
  const d = magnetAngle(alpha) - HALL.theta;
  const a = Math.atan2(Math.sin(d), Math.cos(d));
  return a > -deg(6) && a < deg(7.5);
}

/** Drum angle at which the magnet reaches the sensor (mod one turn): the hall edge. */
export const HALL_EDGE = (FLAPS - AFTER_HALL) * STEP;

/** The flap showing for drum angle `alpha`: the one whose hinge is next above the front. */
export const shownIndex = (alpha) => ((Math.floor((alpha - REST + 1e-6) / STEP) + 1) % FLAPS + FLAPS) % FLAPS;

// The module board (pcb/module-board, v0.3): 32 × 54 × 1.6, standing behind the flaps on two rails,
// parts facing the flaps (its parts face at x = -42.05, top edge at y = 18.56, motor-side edge at
// z = 1.5). Footprints from the KiCad layout: [ref, kind, x, y, rotation], board mm with y down from the
// top edge (the 5-pin chain connectors' edge).
export const BOARD = { w: 32, h: 54, t: 1.6, x: -42.05, top: 18.56, zMotor: 33.5 };
/** Board mm (KiCad x right, y down) to module (y, z), on the board's plane. */
export const boardYZ = (bx, by) => [BOARD.top - by, BOARD.zMotor - bx];

// ---- wires ---------------------------------------------------------------------------------------
// The board's connectors (pcb/module-board): J3, JST ZH 6 at 1.5 mm, for the motor and its encoder; J5,
// JST PH 3 at 2 mm, for the hall sensor. Both stand on the parts face (toward the flaps); a plug goes in
// from the flap side. Pin 1 first: [board x, board y] of each pin and its signal.
export const CONNECTORS = {
  J3: { height: 4.5, plug: 4.2, pins: [[21.5, 'MOT_OUT1'], [23, 'GND'], [24.5, 'ENC_A'], [26, 'ENC_B'], [27.5, '+3V3'], [29, 'MOT_OUT2']].map(([bx, net]) => ({ bx, by: 49.5, net })) },
  J5: { height: 6, plug: 5, pins: [[12, 'HALL_OUT'], [14, 'GND'], [16, '+12V']].map(([bx, net]) => ({ bx, by: 49.1, net })) },
};
/** Where a wire leaves a seated plug in J3 or J5, pin `i` (module coordinates). */
export function plugEnd(ref, i) {
  const c = CONNECTORS[ref], p = c.pins[i];
  const [y, z] = boardYZ(p.bx, p.by);
  return [BOARD.x + c.height + c.plug - 2, y, z]; // the plug sits 2 mm into the housing
}

const hallX = HALL.r * Math.cos(HALL.theta) - 1.5 - 3.5, hallY = HALL.r * Math.sin(HALL.theta);
/**
 * The two cables. Each wire starts at its lead (moving with `from`), runs along the cable's route and ends
 * at its pin's plug (moving with the board and the plug). `route` is the cable's centre line; each wire
 * is offset from it by its start offset at the start, blending to its end offset at the end.
 */
export const WIRES = [
  {
    id: 'motor', from: 'motor', connector: 'J3', radius: 0.33,
    // The motor's six-pin lead (on its encoder board) to J3, pin for pin.
    colours: ['#d63a32', '#1d1d1f', '#f0c419', '#2e9e4f', '#2f6fd6', '#f2f2ee'],
    start: (i) => [-13.8, -3.75 + 1.5 * i, 3.8],
    route: [[-24, 0, 3.6], [-30, -3, 5], [-33, -14, 6.5], [-31, -27, 8]],
    slack: [-31.5, -35.2], // where its slack loops through the bay, below the board (x, y)
  },
  {
    id: 'hall', from: 'hall', connector: 'J5', radius: 0.38,
    // The A3144's three leads: output, ground, supply, to J5 pins 1–3. Over the retainer's block, then along
    // the leads' channel (z 4.9 clears the block's top at z 4).
    colours: ['#f2f2ee', '#1d1d1f', '#d63a32'],
    start: (i) => [hallX, hallY + 1.27 * (1 - i), 5.45],
    route: [[-9, -13, 4.9], [-15, -12.9, 3.2], [-26, -12.9, 3], [-31, -16, 8], [-30, -27, 16]],
    slack: [-27, -27.5],
  },
];

/**
 * The wires' centre lines (module coordinates) for given part offsets: `offsets.motor`, `.hall`, `.board`,
 * and `plugOut[connector]` (how far each plug is pulled out of its housing, mm, toward the flaps). `sag`
 * (mm) droops the loose middle of the cable. With `loop` (mm, while the board goes in) the cables lie in
 * their channels and their slack runs through the bay toward the far side, `loop` mm past the end of the
 * route, and back to the board; at 0 the path is the plain one.
 */
export function wirePaths({ offsets = {}, plugOut = {}, sag = 0, loop } = {}) {
  const zero = [0, 0, 0];
  const add = (a, b) => a.map((v, k) => v + b[k]);
  const lerp3 = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  return WIRES.flatMap((w) => {
    const c = CONNECTORS[w.connector];
    const from = offsets[w.from] || zero, board = offsets.board || zero;
    const out = plugOut[w.connector] || 0;
    const mid = w.route.map((p, j) => [p, (j + 1) / (w.route.length + 1)]);
    return c.pins.map((pin, i) => {
      const start = w.start(i), end = plugEnd(w.connector, i);
      const centreStart = w.start((c.pins.length - 1) / 2);
      const centreEnd = [end[0], end[1], boardYZ((c.pins[0].bx + c.pins.at(-1).bx) / 2, pin.by)[1]];
      const so = start.map((v, k) => v - centreStart[k]), eo = end.map((v, k) => v - centreEnd[k]);
      const plugged = add(add(end, board), [out, 0, 0]);
      const points = [add(start, from)];
      for (const [p, s] of mid) {
        const q = add(add(p, lerp3(so, eo, s)), lerp3(from, loop === undefined ? board : zero, s));
        q[1] -= sag * 4 * s * (1 - s);
        points.push(q);
      }
      if (loop > 0) {
        // A hairpin from the end of the route: out along the bay and back, the wires side by side in x.
        const k = Math.min(1, loop / 6), last = points.at(-1);
        const x = last[0] + (w.slack[0] + (i - (c.pins.length - 1) / 2) * w.radius * 2.1 - last[0]) * k;
        const y = last[1] + (w.slack[1] - last[1]) * k, sep = 2 * k, z = last[2];
        points.push([x, y + sep, z], [x, y + sep, z + loop * 0.85], [x, y, z + loop], [x, y - sep, z + loop * 0.85], [x, y - sep, z]);
      }
      points.push(add(plugged, [3, 0, 0]), plugged);
      return { wire: w.id, pin: i, net: pin.net, colour: w.colours[i], radius: w.radius, points };
    });
  });
}

// The access slot through the back wall (x -47.9 to -45.9), behind the board's programming pads (J6), so the
// board can be flashed in place.
export const SLOT = { y0: -16.37, y1: 2.23, z0: 28.77, z1: 33.97 };
export const FOOTPRINTS = [
  ['J1', 'header5', 29.4, 4, 0], ['J2', 'socket5', 2.6, 4, 0], ['J3', 'zh6', 21.5, 49.5, 0],
  ['J5', 'ph3', 12, 49.1, 0], ['J6', 'pads7', 2.2, 18, 0], ['J4', 'pads6', 2.2, 37, 0], ['JP1', 'pads2', 18.5, 16, 0],
  ['U2', 'tssop20', 11.5, 26.5, 0], ['U3', 'soic8', 11, 19, 0], ['U4', 'htsop8', 24.8, 40, 0], ['U1', 'sot89', 26.5, 32.9, 180],
  ['Q1', 'sot23', 27.5, 22.5, 0], ['C1', 'elec63', 19.8, 31.5, 90], ['D1', 'sma', 27, 26.9, 0], ['DZ1', 'sod123', 22.5, 22.5, 0],
  ['F1', 'f1812', 27.5, 18.5, 180], ['R7', 'r1206', 30.66, 40.83, -90], ['D2', 'led0603', 11, 44.5, 0],
  ['C3', 'c0603', 30.3, 34.8, -90], ['C4', 'c0603', 30.3, 31.2, 90], ['C2', 'c0603', 29.7, 46, 0], ['C10', 'c0603', 25.83, 43.65, 180],
  ['C5', 'c0603', 6, 28.5, 90], ['C6', 'c0603', 6, 32, 90], ['C7', 'c0603', 16.5, 24.85, 90], ['C8', 'c0603', 15.9, 18, 90],
  ['C9', 'c0603', 18, 44.5, 0], ['C11', 'c0603', 14.5, 35.5, 0], ['C12', 'c0603', 14.5, 38.5, 0], ['C13', 'c0603', 18, 38.5, 0],
  ['C14', 'c0603', 14.5, 41.5, 0], ['R1', 'r0603', 21.3, 25, 0], ['R2', 'r0603', 5.63, 21.25, 90], ['R3', 'r0603', 18.5, 22.3, 90],
  ['R4', 'r0603', 22, 16, 0], ['R5', 'r0603', 22, 18.5, 0], ['R6', 'r0603', 6.5, 15, 0], ['R8', 'r0603', 18, 41.5, 0],
  ['R9', 'r0603', 7.5, 35.5, 0], ['R10', 'r0603', 11, 35.5, 0], ['R11', 'r0603', 7.5, 38.5, 0], ['R12', 'r0603', 11, 38.5, 0],
  ['R13', 'r0603', 7.5, 41.5, 0], ['R14', 'r0603', 11, 41.5, 0], ['R15', 'r0603', 7.5, 44.5, 0], ['R16', 'r0603', 13.75, 31.1, 0],
  ['R17', 'r0603', 5.63, 17.9, 90],
];

// Pulling the module apart, in assembly order reversed: each part makes one or two moves, each during
// its own stretch of the slider, so the parts come out one after another the way they go in. The wall
// plate's teeth hold the enclosure's rails over half its length, so it slides half a plate's length to
// the motor side to free them, comes back clear of the enclosure, and goes behind the drum on the far
// side. The board slides out of its rails to the motor side, as it went in, then lifts clear; its cables
// stay plugged in to the motor and the hall sensor.
export const PLATE_RELEASE = 21; // mm the wall plate slides to free the rails from its teeth
export const EXPLODE = {
  plate: [[[0, 0, -PLATE_RELEASE], [0.0, 0.1]], [[-14, 0, 0], [0.1, 0.18]], [[0, 0, 100], [0.18, 0.42]]],
  boardScrew: [[[-24, 0, 0], [0.2, 0.36]]],
  tabScrews: [[[0, 24, 0], [0.04, 0.24]]],
  tabScrewBottom: [[[0, -24, 0], [0.04, 0.24]]],
  // The retainer and its screws go well out past where the motor ends up, so the motor never passes them.
  retainerScrews: [[[0, 0, -104], [0.1, 0.4]]],
  // The nuts come out of their traps toward the drum side once the drum is clear, on the screws' axis.
  nuts: [[[0, 0, 26], [0.86, 0.98]]],
  retainer: [[[0, 0, -90], [0.16, 0.42]]],
  motor: [[[0, 0, -62], [0.26, 0.58]]],
  hall: [[[0, 0, -30], [0.3, 0.52]], [[0, -12, 0], [0.5, 0.62]]],
  board: [[[0, 0, -50], [0.36, 0.6]], [[0, 30, 0], [0.6, 0.74]]],
  rotor: [[[0, 0, 72], [0.44, 0.82]]],
  cap: [[[0, 0, 34], [0.64, 0.84]]],
  drumFlange: [[[0, 0, 40], [0.6, 0.84]]],
  // Then the drum goes on out past its flaps, which stay where they came out (`drum` moves it within the
  // rotor). Its far hub reaches z 41; the flaps end at 40.3, so 50 clears them with a gap.
  drum: [[[0, 0, 50], [0.82, 0.96]]],
};

// The page's modules, 1U to 6U: one unit is 41 mm of row width (`row`), a flap is 8 mm less than that, and the
// enclosure is 8 mm more, tabs included (they go into the next module).
export const UNIT = 41;
export const MODULE_SIZES = [1, 2, 3, 4, 5, 6].map((n) => ({ id: String(n), label: `${n}U`, flap: UNIT * n - 8, row: UNIT * n, enclosure: UNIT * n + 8 }));
/**
 * The 4U to 6U's drum along the axis: its two outer discs, the drum-ring between the halves (2.6 past the
 * middle), drum-far's square plug, which goes through the ring into drum-near's square socket, and the mouth of
 * the shaft's hub. `capPin` is how far in the end cap's pin reaches.
 */
export function ringedDrum(n) {
  const far = UNIT * n, ring = far / 2 + 2.6;
  return { nearDisc: [7.1, 8.85], hub: 33.5, socket: [ring - 16.2, ring], ring: [ring, ring + 1.6], ringR: 22.3,
    plug: [ring - 12, ring + 1.6], plugHalf: 9.5, farDisc: [far - 2.05, far - 0.3], capPin: far - 20.1 };
}
export const DRUM_LIFT = 80; // mm the drum rises: its bottom (r 22.3) clears the flaps' tips (r ≈ 43)
export const DRUM_SPLIT = 30; // mm its parts draw apart
/** How far a size's parts go along the axis: the drum and flaps out of the far end, and the end cap past them. */
export const unitReach = (n) => {
  const out = UNIT * n + 32;
  return { out, cap: out + (n > 1 ? 45 : 25) }; // the long modules' cap has a pin, 20 long
};
/**
 * Pulling a module of n units apart: the motor end as above. At the far end the end cap and its screws come
 * off first and go, level, past where the flaps' far end will be. The wall plates come off and up. Then the
 * drum and its flaps slide out of the far end; the drum lifts clear above the flaps (they hang below, turning
 * as if it were still there) and comes apart: the drum-flange from the drum, or on the 4U to 6U drum-near,
 * the drum-ring and drum-far. `drum` moves the drum (drum-far) within the rotor, so the flaps stay put.
 */
export function unitExplode(n) {
  const { out: far, cap } = unitReach(n), ringed = n >= 4;
  const out = [[0, 0, far], [0.44, 0.78]], lift = [[0, DRUM_LIFT, 0], [0.78, 0.9]], split = [0.88, 1];
  return {
    ...EXPLODE,
    plate: [[[0, 0, -PLATE_RELEASE], [0.0, 0.1]], [[-14, 0, 0], [0.1, 0.18]], [[0, 85, 0], [0.18, 0.32]]],
    boardScrew: [[[-24, 0, 0], [0.3, 0.4]]],
    board: [[[0, 0, -50], [0.4, 0.62]], [[0, 30, 0], [0.62, 0.76]]],
    endCapScrews: [[[0, 24, 0], [0.0, 0.16]], [[0, 0, cap], [0.24, 0.44]]],
    endCapScrewBottom: [[[0, -24, 0], [0.0, 0.16]], [[0, 0, cap], [0.24, 0.44]]],
    endCap: [[[0, 0, 30], [0.1, 0.24]], [[0, 0, cap - 30], [0.24, 0.44]]],
    rotor: [out],
    drum: ringed ? [lift, [[0, 0, DRUM_SPLIT], split]] : [lift],
    drumFlange: [out, lift, [[0, 0, -DRUM_SPLIT], split]],
    ...(ringed && { drumRing: [out, lift] }),
  };
}

// Two 1U modules side by side: a module's far rim (z 41–42) slides over the next one's stepped motor wall
// (z 0–1.1) and its lugs (z 42–49, screw holes at z 45.5) into that wall's pockets, where the next module's
// tab screws go in at z 4.5. So the next module sits PITCH further along the axis. Joining, on the slider:
// it slides on from JOIN_GAP away, then its three tab screws go in (from TAB_OUT above and below).
export const PITCH = 41;
export const JOIN_GAP = 60;
export const TAB_OUT = 24;
export const JOIN = { slide: [0, 0.6], screws: [0.68, 1] };

/** How far a part has moved (0–1) at slider value e, eased in and out over its own stretch. */
export function stage(e, [a, b]) {
  const t = Math.max(0, Math.min(1, (e - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Where a part is (offset from its assembled place) at slider value e (in a size's explode table). */
export function explodeOffset(id, e, table = EXPLODE) {
  const out = [0, 0, 0];
  for (const [move, at] of table[id] || []) {
    const s = stage(e, at);
    for (let i = 0; i < 3; i++) out[i] += move[i] * s;
  }
  return out;
}

// ---- module sizes --------------------------------------------------------------------------------
// The 33 mm module and the wide ones (200 mm, with 100 and 150 to come) share the motor end: motor wall,
// motor, hall sensor, board bay and board, retainer. A wide enclosure is the 33's motor end (z 0–41), a
// hollow middle, and the 33's far end moved out by `extra`: body round the bay, rails, far rim and lugs.
// Its drum is three printed parts glued together (drum-near, the drum-ring, drum-far) and an end cap
// closes the far end. Numbers from the CAD (sf-200x52-parts).
export const SIZES = {
  33: { id: '33', label: '33 mm', extra: 0 },
  200: { id: '200', label: '200 mm', extra: 167 },
};

/** The wide drum (z along the axis, r from it), at the 200's length. */
// The magnet's pocket (both sizes): Ø3.1, 1.4 deep from the motor-side face; it doesn't go through.
export const MAGNET_POCKET = { r: 1.55, depth: 1.4 };

export const WIDE = {
  // drum-near: the disc with the pin holes and the magnet (as on the 33's drum-flange), then a tube.
  nearDisc: [7.3, 9.1],
  tube: { r: 10.7, inner: 9.5 },
  // The D-bore for the motor shaft, in a conical web inside drum-near's tube.
  hub: { z0: 33.6, z1: 41.6, bore: 1.68, cone: [34.85, 40.85], coneR: [9.45, 3.5] },
  // Collars the flaps rest on, one in each half: [rise starts, full, falls, back to the tube], r 19.28.
  collarR: 19.28,
  collars: [[44.6, 53.1, 63.1, 71.6], [143.85, 152.35, 162.35, 170.85]],
  // The joint: drum-far's keyed square spigot through the drum-ring into drum-near's square socket.
  socket: { z0: 94.35, z1: 106.8, half: 6.55 },
  spigot: { z0: 94.8, z1: 108.4, half: 6.5, hollow: 4.5, chamfer: 2 },
  // The drum-ring: a slot for each flap's knuckle, open to the rim, with an eye (r 0.9) at the pin circle.
  ring: { z0: 106.8, z1: 108.4, r: 22.3, keyR: 20.66, eye: 0.9, mouth: 0.75 },
  // drum-far: the far disc, with a hole for the end cap's peg, and the hub round it.
  farDisc: [206.1, 207.9],
  farHub: { z0: 194.1, r: 3.25, outer: 4.75, hole: 3.51 },
  // The end cap: a plate over the far end with pockets for the lugs, and a peg into drum-far's hub.
  endCap: { z0: 208.4, z1: 218, pocketsTo: 216.9, peg: { r: 3, z0: 195.15 } },
  shaftTip: 41.1,
};
// In the CAD the drum sits with the magnet at the hall sensor; turning it back to rest (the marks at the
// front) turns the square joint's chamfered corner from 45° to here.
export const WIDE_KEY_AT = deg(45) + REST - deg(266.54);

/** A wide flap: the 33's profile, 200 long, with a knuckle at the middle that snaps into the drum-ring. */
export const WIDE_FLAP = {
  ...FLAP, z0: 7.6, z1: 207.6, neckZ0: 9.3, neckZ1: 205.9, tabZ0: 7.6, tabZ1: 207.6,
  // At the ring the hinge edge steps back to the knuckle (0.6 from the tail), and a slot clears the ring.
  knuckle: { z0: 106.3, z1: 108.9, edge: 0.47, slot: [0.65, 8.5] },
  // Only its far half bows (from the drum-ring), its far tab drawing in toward the ring.
  bow: { z0: 107.6, z1: 207.6, anchor: 107.6, side: -1 }, bandStep: 4,
};
// Name faces: League Gothic, 32 mm cap height, up to 187.7 mm wide (longer names are squeezed sideways).
export const WIDE_FACE = { letter: 32, band: 3.25, maxWidth: 187.7 };

/**
 * The 200's flaps in drum order (flap 0, the blank, at the marks): the premier-league name drum. '' is
 * a blank face, 'c:<colour>' a colour flap, '—' the divider.
 */
export const WIDE_ITEMS = ['', 'ARSENAL', 'ASTON VILLA', 'BOURNEMOUTH', 'BRENTFORD', 'BRIGHTON', 'CHELSEA',
  'COVENTRY CITY', 'CRYSTAL PALACE', 'EVERTON', 'FULHAM', 'HULL CITY', 'IPSWICH TOWN', 'LEEDS UNITED',
  'LIVERPOOL', 'MAN CITY', 'MAN UNITED', 'NEWCASTLE', "NOTT'M FOREST", 'SUNDERLAND', 'TOTTENHAM', 'OPPONENT',
  'KICK OFF', '1ST HALF', 'HALF TIME', '2ND HALF', 'EXTRA TIME', 'PENALTIES', 'FULL TIME', 'AGGREGATE',
  'POSTPONED', 'GOAL!', 'VAR CHECK', 'NO GOAL', 'RED CARD', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY',
  'FRIDAY', 'SATURDAY', 'SUNDAY', 'EUROPA LEAGUE', 'CONFERENCE LEAGUE', '', '—',
  'c:yellow', 'c:blue', 'c:orange', 'c:green', 'c:red', 'c:white'];

// The assembly guide's own flap faces, so the order is easy to follow: numbered 1–52 in drum order on
// the 33 mm module and spelled out on the 200 mm one. Flap 1 goes in at the marks (on a real drum, the
// blank).
const ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE',
  'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY'];
export const spellOut = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
export const GUIDE_FACES = {
  33: Array.from({ length: FLAPS }, (_, k) => String(k + 1)),
  200: Array.from({ length: FLAPS }, (_, k) => spellOut(k + 1)),
};
/** By unit size, for "Inside a module" and the build guide: figures up to 3U, words on the sizes with room for them. */
export const unitFaces = (n) => GUIDE_FACES[n < 4 ? 33 : 200];
