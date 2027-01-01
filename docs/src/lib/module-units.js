// The modules by unit size, 1U to 6U, at the v0.2 design. One unit is 41 mm of row width, so a module of n
// units is 41 n wide and its flaps are 41 n - 8. Every size has the same motor end (motor wall, motor, hall
// sensor, board) and the same far end (rim, lugs); only the stretch between them grows, and with it the drum
// and the flaps. Coordinates are module-data.js's: z runs from the outer face of the motor wall (0) to the
// far end (41 n), where the next module's motor wall goes on.
import * as THREE from 'three';
import { BOARD, FACE, FLAP, FLAPS, HALL, MAGNET_AT_REST, MAGNET_POCKET, SLOT, UNIT, WIDE, WIDE_KEY_AT, ringedDrum } from './module-data.js';
import {
  makeMaterials, arc, circle, rect, prism, zCyl, boxGeo, drill, mesh, Bin, screws, lathe, pinHoles, lugSolid,
  BODY, BAY, VOID, WALL_BAY, HALL_POCKET_EDGE, MOTOR_POCKET, SCREW_AT, trap, BOARD_SCREW,
  buildDrum, buildFlange, buildWideRing, buildCap, buildNuts, buildFlaps, buildMotor, buildHall, buildRetainer, buildBoard, buildWires, buildPlate, liningsOf, ITEMS, mark,
} from './module-model.js';

export { UNIT };
/** The version engraved on the parts on the site: the one the public release starts at. */
export const VERSION = 'v1.0';
export const UNITS = [1, 2, 3, 4, 5, 6];
/** The numbers that follow from a size of n units. */
export function unitSize(n) {
  const far = UNIT * n, extra = far - UNIT;
  // 4U to 6U have a two-part drum with the drum-ring between the halves, 2.6 past the middle.
  const ring = n >= 4 ? ringedDrum(n).ring[0] : null;
  return { n, far, extra, flap: far - 8, ring, version: n === 1 ? '1U v0.2' : `${n}U v0.2b` };
}

// ---- enclosure -------------------------------------------------------------------------------------
// The top wall over the board bay is 2 mm.
const under = ([x, y]) => [x, y > 31 ? y - 0.45 : y];
const UBAY = BAY.map(under), UWALL_BAY = WALL_BAY.map(under), UVOID = VOID;
// The motor slot at the wall's inside face, longer toward the board.
const SLOT_END = [[5.15, 5.85], [4.85, 6.15], [-14.3, 6.15], [-14.3, -6.15], [4.85, -6.15], [5.15, -5.85]];
// The bay with the hall leads' channel, the last 0.4 mm of the channel's depth.
const LEADS_END = [...UWALL_BAY, [-13.5, -17.7], [-12, -17.7], ...HALL_POCKET_EDGE, [-12, -8.1], [-13.5, -8.8], [-32.3, -8.8], [-33.5, -1.9], [-33.5, 1.9]];
// The motor wall's openings: the motor slot and the hall leads' channel, and outside them the recess the
// retainer bar sits in.
const OPENING = [
  [5.15, 5.85], [4.85, 6.15], ...UWALL_BAY, [-12, -17.7], ...HALL_POCKET_EDGE, [-12, -8.1], [-32.5, -8.1], [-32.9, -6.15], [4.85, -6.15], [5.15, -5.85],
];
const OPENING_OUTER = [
  [5.15, 5.85], [4.85, 6.15], [-5.52, 6.15], [-5.52, 16.3], [-13.52, 16.3], [-13.52, 6.15], ...UWALL_BAY, [-13.52, -17.7], [-13.52, -27.73],
  [-5.52, -27.73], [-5.52, -15.48], ...HALL_POCKET_EDGE, [-5.52, -10.38], [-5.52, -6.15], [4.85, -6.15], [5.15, -5.85],
];
// The pockets the previous module's three lugs go into, 9.4 deep; the front one is taller at its mouth.
const BACK_POCKET = rect(-46.15, 23.85, -36.7, 32.25);
const FLOOR_POCKET = [[-28.35, -38.6], [-11, -38.6], [-11, -36.72], [-12.5, -35.6], [-13.52, -34.7], [-16.72, -31.2], [-24.6, -31.2]];
const FRONT_MOUTH = [[10.8, 32.25], [20.26, 32.25], [20.26, 22.22], [18.1, 23.66], [15.68, 25.1], [10.8, 27.42]];
const FRONT_POCKET = [[10.8, 32.25], [20.26, 32.25], [20.26, 24.6], [15.67, 27.32], [10.8, 29.52]];
const POCKETS = [FRONT_MOUTH, BACK_POCKET, FLOOR_POCKET], POCKETS_DEEP = [FRONT_POCKET, BACK_POCKET, FLOOR_POCKET];
const POCKET_DEPTH = 9.4;
// Two sockets in the motor face take the drum support of the module before.
const SOCKETS = [rect(-2.75, 8.15, 2.75, 10.65), rect(1.75, -10.65, 7.25, -8.15)], SOCKET_DEPTH = 5;
const OUTER = rect(-47.9, -40.4, 22, 34);
// The outer 1.1 mm steps in, so the previous module's rim slides over it; not across the window, where the
// rim is open.
const STEPPED = [[-46.8, -39.25], [20.9, -39.25], [20.9, -35.5], [22, -35.5], [22, 21.5], [20.9, 21.5], [20.9, 32.9], [-46.8, 32.9]];
// The three tab screws, all M3 x 8, 4.5 in from the motor face: [x, y of the outer face, pointing in].
export const UNIT_SCREWS = [[15.5, 34, -1], [-41.45, 34, -1], [-20.6, -40.4, 1]];
// The lugs: [outline, screw hole's x, the corner block it grows from on the rim].
export const UNIT_LUGS = [
  [[[20.06, 22.68], [20.06, 31.65], [19.66, 32.05], [11.4, 32.05], [11, 31.65], [11, 27.61], [13.87, 26.33], [17.48, 24.36]], 15.5,
    [[20.06, 24.5], [20.06, 31.65], [19.66, 32.05], [11.4, 32.05], [11, 31.65], [11, 29.23], [13.87, 27.99], [15.88, 26.99], [18.05, 25.76]]],
  [[[-45.55, 24.05], [-37.3, 24.05], [-36.9, 24.45], [-36.9, 31.65], [-37.3, 32.05], [-45.55, 32.05], [-45.95, 31.65], [-45.95, 24.45]], -41.45],
  [[[-28.02, -38.4], [-11.2, -38.4], [-11.2, -36.83], [-12.65, -35.75], [-14.09, -34.41], [-16.81, -31.4], [-24.48, -31.4]], -20.6],
];
// The opening through the back wall beside the board's far edge, with a 45° roof.
const OPEN = { y: -3, half: 15, z0: UNIT, z1: 53, apex: 68 };

/** BODY with its back wall open from y0 to y1 into `hole`: the outline runs in through it and round. */
function bodyOpen(hole, y0, y1) {
  const wall = Math.min(...hole.map(([x]) => x));
  const top = hole.reduce((best, [x, y], i) => (x === wall && (best < 0 || y > hole[best][1]) ? i : best), -1);
  const back = BODY.findIndex(([x, y]) => x === -47.9 && y === 34);
  return [...BODY.slice(0, back + 1), [-47.9, y1], [wall, y1], ...hole.slice(top), ...hole.slice(0, top), [wall, y0], [-47.9, y0], ...BODY.slice(back + 1)];
}

/** Text engraved in a flat face, its digits `size` tall: a small plane to turn and place. */
function engraved(text, size) {
  const canvas = document.createElement('canvas'), width = size * (0.9 * text.length + 0.5), height = size * 1.5;
  canvas.width = Math.round(width * 24); canvas.height = Math.round(height * 24);
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.font = '700 100px "Archivo", sans-serif';
  const digit = c.measureText('0').actualBoundingBoxAscent || 70;
  c.font = `700 ${(100 * size * 24) / digit}px "Archivo", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText(text, canvas.width / 2, canvas.height / 2 + (size * 24) / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ name: 'engraving', color: '#0c0d10', map, alphaTest: 0.5, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
}

function buildEnclosure(m, { n, far, extra, version }) {
  const g = new THREE.Group();
  const add = (geometry) => g.add(mesh(geometry, m.enclosure));
  const holes = SCREW_AT.map(([x, y]) => circle(x, y, 1.7, 20)), traps = SCREW_AT.map(trap);
  // Motor wall, outside in.
  add(prism(STEPPED, 0, 1.1, [OPENING_OUTER, ...POCKETS, ...SOCKETS]));
  add(prism(OUTER, 1.1, 2.2, [OPENING_OUTER, ...POCKETS, ...SOCKETS]));
  add(prism([[-32.5, -8.1], [-13.52, -8.1], [-13.52, -6.15], [-32.9, -6.15]], 0, 2.2)); // between the motor slot and the leads' channel
  add(prism(OUTER, 2.2, 3.4, [OPENING, ...POCKETS, ...SOCKETS, ...holes]));
  add(prism(OUTER, 3.4, SOCKET_DEPTH, [OPENING, ...POCKETS, ...SOCKETS, ...traps]));
  add(prism(OUTER, SOCKET_DEPTH, 5.8, [OPENING, ...POCKETS, ...traps]));
  add(prism(OUTER, 5.8, 6.2, [LEADS_END, SLOT_END, ...POCKETS, ...traps]));
  add(prism(OUTER, 6.2, 6.8, [UBAY, SLOT_END, ...POCKETS_DEEP, ...traps]));
  for (const y of [-14.7, -11.1]) add(prism(rect(-22, y - 0.5, -13.7, y + 0.5), 1.85, 5.8)); // between the sensor's leads
  // The body round the flaps and the board; the access slot opens the bay behind the board's pads.
  add(prism(BODY, 6.8, POCKET_DEPTH, [UBAY, ...POCKETS_DEEP]));
  add(prism(BODY, POCKET_DEPTH, SLOT.z0, [UBAY]));
  add(prism(bodyOpen(UBAY, SLOT.y0, SLOT.y1), SLOT.z0, SLOT.z1));
  add(prism(BODY, SLOT.z1, UNIT, [UBAY]));
  if (n > 1) {
    // On to the far end. 2U and 3U keep the bay's shape all along; 4U to 6U are hollow between the ends.
    const hollow = n >= 4 ? [50, far - 52] : [far, far];
    const at = (z) => (z >= hollow[0] && z < hollow[1] ? UVOID : UBAY);
    const stops = [OPEN.z0, 50, OPEN.z1];
    for (let i = 0; i + 1 < stops.length; i++) add(prism(bodyOpen(at(stops[i]), OPEN.y - OPEN.half, OPEN.y + OPEN.half), stops[i], stops[i + 1]));
    for (let z = OPEN.z1; z < OPEN.apex; z++) {
      const h = OPEN.half - (z + 0.5 - OPEN.z1);
      add(prism(bodyOpen(at(z), OPEN.y - h, OPEN.y + h), z, z + 1));
    }
    if (n >= 4) { add(prism(BODY, OPEN.apex, hollow[1], [UVOID])); add(prism(BODY, hollow[1], far, [UBAY])); }
    else add(prism(BODY, OPEN.apex, far, [UBAY]));
  }
  // Motor boss, with the socket cap's two slots in its end.
  add(prism(circle(0, 0, 9.2, 48), 6.8, 29.5, [MOTOR_POCKET]));
  add(prism(circle(0, 0, 9.2, 48), 29.5, 30.9, [[[5.15, 0.7], [4.85, 6.15], [-4.85, 6.15], [-5.15, 1.2], [-8.6, 1.2], [-8.6, -1.2], [-5.15, -1.2], [-4.85, -6.15], [4.85, -6.15], [5.15, -0.7], [8.6, -0.7], [8.6, 0.7]]]));
  // Far rim, open across the window, with the corner blocks and the lugs.
  add(prism([[22, 34], [-47.9, 34], [-47.9, -40.4], [22, -40.4], [22, -35.6], [21.6, -35.6], [21.05, -36.1], [21.05, -39.4], [-46.95, -39.4], [-46.95, 33.05], [21.05, 33.05], [21.05, 21.5], [22, 21.5]], far, far + 1));
  for (const [outline, hx, block = outline] of UNIT_LUGS) {
    add(prism(block, far, far + 1));
    const lug = new THREE.Group();
    lug.name = 'lug';
    for (const s of lugSolid(outline, hx, extra)) lug.add(mesh(s, m.enclosure));
    g.add(lug);
  }
  // Dovetail rails for the wall plates, a pair at each end.
  const lower = [[-47.9, -22.8], [-50.1, -20.6], [-50.95, -21], [-50.95, -36.6], [-50.1, -36.9], [-47.9, -34.8]];
  const upper = [[-47.9, 28.4], [-50.1, 30.6], [-50.95, 30.2], [-50.95, 14.6], [-50.1, 14.3], [-47.9, 16.4]];
  for (const z of extra ? [0, extra] : [0]) {
    add(prism(lower, 2.5 + z, 21 + z, [], 0.15));
    add(prism(upper, 22 + z, 42 + z, [], 0.15));
  }
  const label = engraved(version.replace(' ', '  '), 4);
  label.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  label.position.set(-42.5, -40.42, 20.5);
  g.add(label);
  drill(g, [
    ...UNIT_SCREWS.map(([x, y, dir]) => ({ at: [x, y, 4.5], axis: [0, dir, 0], sink: 3.15, sinkDepth: 1.55, bore: 1.6, depth: 4 })),
    ...(extra ? [0, extra] : [0]).map((z) => ({ at: [-47.9, BOARD_SCREW.y, BOARD_SCREW.z + z], axis: [1, 0, 0], sink: 3.05, sinkDepth: 1.4, bore: 1.7, depth: 3 })),
  ]);
  return g;
}

// ---- drums -----------------------------------------------------------------------------------------
const DISC_R = 22.05, SEAT_R = 19.28, WALL_R = 18.08; // the discs, what the flaps lie on, and the inside of its wall
/** The far disc (ends 0.3 inside the far face) and the funnel in it for the drum support's or end cap's pin. */
function farDisc(g, material, far) {
  const z1 = far - 0.3, z0 = z1 - 1.75;
  g.add(mesh(prism(circle(0, 0, DISC_R, 96), z0, z1, [...pinHoles(), circle(0, 0, 14.97, 64)], 0.12), material));
  g.add(mesh(lathe([[14.97, z1 - 0.05], [14.6, z1], [3.25, z1 - 11.35], [3.25, z1 - 22.75], [5, z1 - 22.75], [5, z1 - 11.72], [14.97, z0]]), material));
}
// In the CAD the drum's parts are drawn with the magnet at the hall sensor; this turns them to rest.
const DRUM_TURN = WIDE_KEY_AT - Math.PI / 4;
const atRest = (outline) => outline.map(([x, y]) => [x * Math.cos(DRUM_TURN) - y * Math.sin(DRUM_TURN), x * Math.sin(DRUM_TURN) + y * Math.cos(DRUM_TURN)]);
/** The keyed square of the drum's joint. */
const joint = (half) => atRest([[half - 2, half], [half, half - 2], [half, -half], [-half, -half], [-half, half]]);
/** The marks at the first flap's pin hole, on both faces of a disc: a slot in each. */
const marksOn = (g, m, [z0, z1]) => g.add(mark(m.hole, 17, 19.5, z0 - 0.01, z0 + 0.02), mark(m.hole, 17, 19.5, z1 - 0.02, z1 + 0.01));
function magnetIn(g, m) {
  const magnet = new THREE.Group();
  magnet.name = 'magnet';
  // Its two halves are the poles, which the build guide colours: south faces out, toward the hall sensor.
  const south = mesh(zCyl(1.5, 7.39, 7.9, 0, 24), m.magnet), north = mesh(zCyl(1.5, 7.9, 8.41, 0, 24), m.magnet);
  south.name = 'south'; north.name = 'north';
  magnet.add(south, north);
  magnet.position.set(HALL.r * Math.cos(MAGNET_AT_REST), HALL.r * Math.sin(MAGNET_AT_REST), 0);
  g.add(magnet);
}

/** 2U and 3U: one piece, glued to the same drum flange as the 1U's. */
function buildLongDrum(m, { far }) {
  const g = new THREE.Group(), d = m.drum;
  g.add(mesh(lathe([[WALL_R, 8.85], [SEAT_R, 8.85], [SEAT_R, far - 2.05], [WALL_R, far - 2.05]]), d));
  // The shaft's hub hangs on a 45° web from the wall, inside a sleeve open to the motor.
  g.add(mesh(prism(circle(0, 0, WALL_R + 0.1, 64), 8.85, 9.65, [circle(0, 0, 9.5, 48)]), d));
  g.add(mesh(lathe([[9.5, 9.6], [10.3, 9.6], [10.3, 47.5], [WALL_R, 55.4], [WALL_R, 57], [1.68, 40.6], [1.68, 33.1], [3.5, 33.1], [3.5, 40.7], [9.5, 46.7]]), d));
  farDisc(g, d, far);
  return g;
}
/** 4U to 6U, motor half: the flange with the magnet, the shaft's hub, and the socket of the joint. */
function buildNear(m, { ring }) {
  const g = new THREE.Group(), d = m.flange, z = 7.1;
  const mx = HALL.r * Math.cos(MAGNET_AT_REST), my = HALL.r * Math.sin(MAGNET_AT_REST), bore = circle(0, 0, 9.5, 48);
  g.add(mesh(prism(circle(0, 0, DISC_R, 96), z, z + MAGNET_POCKET.depth, [...pinHoles(), bore, circle(mx, my, MAGNET_POCKET.r, 16)]), d));
  g.add(mesh(prism(circle(0, 0, DISC_R, 96), z + MAGNET_POCKET.depth, z + 1.75, [...pinHoles(), bore]), d));
  g.add(mesh(lathe([[WALL_R, z + 1.75], [SEAT_R, z + 1.75], [SEAT_R, ring], [WALL_R, ring]]), d));
  g.add(mesh(lathe([[9.5, z + 1.7], [10.7, z + 1.7], [10.7, z + 25.5], [WALL_R, z + 18.1], [WALL_R, z + 20.2], [10.7, z + 27.6], [3.5, z + 33.5], [3.5, z + 34.1], [1.68, z + 34.1], [1.68, z + 26.4], [9.5, z + 26.4]]), d));
  g.add(mesh(prism(circle(0, 0, 13.71, 64), ring - 16.2, ring - 4, [joint(9.58)]), d));
  g.add(mesh(prism(circle(0, 0, WALL_R + 0.1, 64), ring - 4, ring, [joint(9.58)]), d));
  marksOn(g, m, [z, z + 1.75]);
  magnetIn(g, m);
  return g;
}
/** 4U to 6U, far half: the square plug that goes through the ring into the motor half. */
function buildFar(m, { far, ring }) {
  const g = new THREE.Group(), d = m.drum, z = ring + 1.6;
  g.add(mesh(lathe([[4.6, z], [SEAT_R, z], [SEAT_R, far - 2.05], [WALL_R, far - 2.05], [WALL_R, z + 13.5]]), d));
  g.add(mesh(prism(joint(9.5), z - 13.6, z, [atRest(rect(-7.5, -7.5, 7.5, 7.5))]), d));
  farDisc(g, d, far);
  marksOn(g, m, [far - 2.05, far - 0.3]);
  return g;
}

// ---- end cap, drum support, chain extender ---------------------------------------------------------
const CAP_HOLLOW = [
  ...arc(0, 0, 34.75, 149, 224, 24), [-25, -24.5], [-31, -36.3], [-31.6, -36.7], [-32.4, -37], [-34.9, -37], [-35.9, -36.4], [-44.2, -28.2], [-44.7, -27.2],
  [-44.7, 10.3], [-44.2, 11.3], [-34.1, 21.4], [-33.5, 22.8], [-33.5, 29.7], [-33.2, 30.4], [-32.5, 30.7], [-22.5, 30.7], [-22, 30.2],
];
/** The end cap: closes the last module of a row. The long modules' has a pin that holds the drum's far end. */
export function buildUnitCap(m, { n, far }) {
  const g = new THREE.Group();
  const add = (geometry) => g.add(mesh(geometry, m.enclosure));
  add(prism(STEPPED, far, far + 1.1, [...POCKETS, CAP_HOLLOW]));
  add(prism(OUTER, far + 1.1, far + 6, [...POCKETS, CAP_HOLLOW]));
  add(prism(OUTER, far + 6, far + 8.4, POCKETS_DEEP));
  add(prism(OUTER, far + 8.4, far + 9.6));
  if (n > 1) { add(zCyl(3, far - 19.6, far + 1, 0, 32)); add(new THREE.CylinderGeometry(3, 2.55, 0.5, 32).rotateX(Math.PI / 2).translate(0, 0, far - 19.85)); }
  drill(g, UNIT_SCREWS.map(([x, y, dir]) => ({ at: [x, y, far + 4.5], axis: [0, dir, 0], sink: 3.15, sinkDepth: 1.55, bore: 1.6, depth: 4 })));
  return g;
}
/** The end cap's or the next module's three screws, into the lugs of a module `far` long. */
export const unitScrews = (m, far, top) => screws(m, UNIT_SCREWS.filter(([, , dir]) => (dir < 0) === top).map(([x, y, dir]) => [[x, y, far + 4.5], [0, dir, 0]]), 8);

/** The drum support: pushed into the next module's motor wall, its pin holds the far end of this drum. */
export function buildDrumSupport(m, { far }) {
  const g = new THREE.Group();
  const add = (geometry) => g.add(mesh(geometry, m.support || m.retainer));
  const chamfered = (x0, y0, x1, y1) => [[x0 + 0.5, y0], [x1 - 0.5, y0], [x1, y0 + 0.5], [x1, y1 - 0.5], [x1 - 0.5, y1], [x0 + 0.5, y1], [x0, y1 - 0.5], [x0, y0 + 0.5]];
  add(prism(chamfered(-2.65, 8.25, 2.65, 10.55), far, far + 4.7));
  add(prism(chamfered(1.85, -10.55, 7.15, -8.25), far, far + 4.7));
  add(prism(rect(-3.6, 6.5, 3.6, 11.5), far - 1, far)); add(prism(rect(0.9, -11.5, 8.1, -6.5), far - 1, far)); // it bears on the wall only at its ends
  add(prism([[-3.6, 11.5], [-3.6, -6.5], [0.9, -6.5], [0.9, -11.5], [3.8, -11.5], [6, -10.5], [8.1, -9], [8.1, -2], [3.6, -2], [3.6, 11.5]], far - 3, far - 1));
  add(zCyl(3, far - 19.6, far - 2.9, 0, 32));
  add(new THREE.CylinderGeometry(3, 2.55, 0.5, 32).rotateX(Math.PI / 2).translate(0, 0, far - 19.85));
  return g;
}

/** The chain extender: a passive strip with a 5-pin header into this module's board and a socket at the far end. */
export function buildExtender(m, { n, extra }) {
  // The module board's frame, moved out by the extra length, so its socket lands where a 1U's would.
  const g = new THREE.Group(), inner = new THREE.Group();
  inner.matrix.set(0, 0, 1, BOARD.x, 0, 1, 0, BOARD.top, -1, 0, 0, BOARD.zMotor + extra, 0, 0, 0, 1);
  inner.matrixAutoUpdate = false;
  g.add(inner);
  const width = extra - 9, x0 = -6.43, x1 = width + 1.14, y0 = 2.58, y1 = 15.58, holeAt = [16, 13.2];
  const strip = [[x0, -y1], [x1, -y1], [x1, -y0], [x0, -y0]];
  inner.add(mesh(prism(strip, -BOARD.t, 0, [circle(holeAt[0], -holeAt[1], 1.35, 24)]), m.pcbEdge));
  // Its faces: green mask, pours, the five pads at each end and the silkscreen. The front has the connectors;
  // the back, seen from behind the module, only the size.
  const px = 14, j1 = width - 2.6, pins = Array.from({ length: 5 }, (_, i) => 4 + 2.54 * i);
  for (const back of [false, true]) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(4096, Math.ceil((x1 - x0) * px)); canvas.height = Math.ceil((y1 - y0) * px);
    const c = canvas.getContext('2d'), sx = canvas.width / (x1 - x0), at = (x) => (back ? x0 + x1 - x : x);
    c.setTransform(sx, 0, 0, px, -x0 * sx, -y0 * px);
    c.fillStyle = '#17603a'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    c.fillStyle = '#21774a';
    c.fillRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, 2.6); c.fillRect(x0 + 0.5, y0 + 3.4, x1 - x0 - 1, back ? 9.1 : 2.4);
    if (!back) { c.fillRect(x0 + 0.5, y0 + 8.4, x1 - x0 - 1, 4.1); c.fillStyle = '#2a8754'; for (const y of [8.9, 9.6, 10.3]) c.fillRect(2.6, y - 0.12, width - 5.2, 0.24); }
    for (const x of [2.6, j1]) for (const y of pins) { c.fillStyle = '#d6b25a'; c.beginPath(); c.ellipse(at(x), y, 0.85, 0.85, 0, 0, 7); c.fill(); }
    c.fillStyle = '#07090a'; c.beginPath(); c.ellipse(at(holeAt[0]), holeAt[1], 1.35, 1.35, 0, 0, 7); c.fill();
    c.fillStyle = '#eef1ea'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `500 ${back ? 4.8 : 1.5}px "IBM Plex Mono", monospace`;
    if (back) c.fillText(`${n}U`, at(width / 2), 9.1);
    else if (n > 2) [`CHAIN EXTENDER ${n}U`, 'v0.1', '< NEXT MODULE', 'THIS MODULE >'].forEach((text, i) => c.fillText(text, width / 2, 5 + 1.9 * i));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshStandardMaterial({ map, roughness: 0.42 }));
    plane.position.set((x0 + x1) / 2, -(y0 + y1) / 2, back ? -BOARD.t - 0.01 : 0.01);
    if (back) plane.rotation.y = Math.PI;
    inner.add(plane);
  }
  const bin = new Bin();
  bin.add(m.header, boxGeo(j1 + 1.5, -15.43, 0, j1 + 4, -2.73, 2.54));
  bin.add(m.header, boxGeo(2.6 - 9.8, -15.43, 0, 2.6 - 1.3, -2.73, 2.54));
  for (const y of pins) {
    bin.add(m.gold, boxGeo(j1 - 0.32, -y - 0.32, 0, j1 + 0.32, -y + 0.32, 1.6));
    bin.add(m.gold, boxGeo(j1 - 0.25, -y - 0.32, 0.95, j1 + 10.25, -y + 0.32, 1.59));
    bin.add(m.gold, boxGeo(2.28, -y - 0.32, 0, 2.92, -y + 0.32, 1.6));
    bin.add(m.hole, new THREE.PlaneGeometry(1, 1).rotateY(-Math.PI / 2).translate(2.6 - 9.81, -y, 1.27));
  }
  inner.add(bin.build());
  return g;
}
/** The printed holder that carries the extender in the board slots at the far end. */
export function buildExtenderHolder(m, { far }) {
  const g = new THREE.Group(), z0 = far - 32.1;
  // Drawn as [y, z] outlines and stood up across x (the plate is parallel to the board).
  const plate = (outline, x0, x1, holes = []) => {
    const swap = (p) => p.map(([y, z]) => [z, y]);
    const s = prism(swap(outline), x0, x1, holes.map(swap)); // (z, y) extruded along x
    s.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, z0, 0, 0, 0, 1));
    const index = s.index; // the swap mirrors the solid: turn its triangles back
    if (index) { const a = index.array; for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]]; } else {
      for (const name of ['position', 'normal', 'uv']) { const at = s.attributes[name]; for (let i = 0; i < at.count; i += 3) for (let k = 0; k < at.itemSize; k++) { const v = at.array[(i + 1) * at.itemSize + k]; at.array[(i + 1) * at.itemSize + k] = at.array[(i + 2) * at.itemSize + k]; at.array[(i + 2) * at.itemSize + k] = v; } }
      s.computeVertexNormals();
    }
    g.add(mesh(s, m.support || m.retainer));
  };
  const back = -43.69;
  plate(rect(-35.45, 0, -0.5, 32), back, back + 1.6); plate(rect(-0.5, 20.4, 2.84, 32), back, back + 1.6); plate(rect(-0.5, 0, 2.84, 5), back, back + 1.6);
  plate([[16.1, 0], [18.55, 0], [18.55, 6.97], [17.4, 7.4], [16.9, 8.6], [17.4, 9.9], [18.55, 10.37], [18.55, 32], [16.1, 32]], back, back + 1.6);
  plate(rect(-4, 0, 16.9, 32), back - 1.6, back, [rect(3.2, 19.9, 15.7, 24.2), rect(-0.5, 5, 3, 19)]);
  plate(rect(0.8, 0, 2.6, 19.1), back + 0.1, back + 3); // the snap arm
  plate([[2.6, 15.1], [3.55, 16], [3.55, 19.1], [2.6, 19.1]], back + 1.77, back + 3);
  plate(rect(15.35, 0, 17, 20.1), back + 1.77, back + 2.84); // the fixed lip
  return g;
}

// ---- flaps -----------------------------------------------------------------------------------------
/**
 * A flap of n units: the 1U's profile at its own length; from 4U a notch and a slot clear the drum-ring. With
 * `bend` it can bow as it goes into the drum (see FLAP): the 1U all along, the 4U to 6U from the drum-ring to the
 * far tab, out over its front.
 */
export function unitFlap({ n, far, ring }, bend = false) {
  if (n === 1) { if (bend) return FLAP; const { bow, bandStep, ...flap } = FLAP; return flap; }
  const z0 = 7.4, z1 = far - 0.6, neck = n < 4 ? 1.75 : 1.85, more = n < 4 ? 0 : 0.15;
  return { t: FLAP.t, tail: FLAP.tail, length: FLAP.length, neck: FLAP.neck, z0, z1, neckZ0: z0 + neck, neckZ1: z1 - neck, tabZ0: z0 - more, tabZ1: z1 + more,
    ...(ring && { knuckle: { z0: ring - 0.5, z1: ring + 2.1, edge: 0.47, slot: [0.65, 8.5] } }),
    ...(ring && bend && { bow: { z0: ring + 0.8, z1: z1 + more, anchor: ring + 0.8, side: -1 }, bandStep: 4 }) };
}
/** Printed letters are 38 mm tall over the curves of an O or a 0, on every size; a flat-topped one, like an H, is this. */
const LETTER = 37.19;
/**
 * What is printed on a size's flaps. `items`: up to 52 faces, '' for a blank, 'c:<colour>' a colour flap; the
 * rest of the drum is blank. The 1U has the character drum unless told otherwise.
 */
function flapSet(size, items = size.n === 1 ? ITEMS : [], atlas = 8192, bend = false) {
  if (items.length > FLAPS) throw new Error(`${size.n}U: ${items.length} faces, a drum has ${FLAPS}`);
  const flap = unitFlap(size, bend), wide = flap.z1 - flap.z0;
  // The faces in a grid of cells, as sharp as fits, with the same pixels per mm across as up: letters keep their shape.
  const [maxW, maxH, sharpest] = [atlas, 4096, 7.8];
  const rowsFor = (cols) => Math.ceil((2 * FLAPS + 1) / cols);
  const sharpness = (cols) => Math.min(sharpest, Math.floor(maxW / cols) / wide, Math.floor(maxH / rowsFor(cols)) / flap.length);
  const cols = [3, 4, 5, 6, 7, 8, 9, 10, 12, 14].reduce((best, c) => (sharpness(c) > sharpness(best) + 0.01 ? c : best)), rows = rowsFor(cols);
  const cellW = Math.floor(wide * sharpness(cols)), cellH = Math.round((flap.length * cellW) / wide);
  return { flap, items: Array.from({ length: FLAPS }, (_, k) => items[k] ?? ''), cols, rows, cellW, cellH,
    face: { letter: LETTER, band: FACE.band, maxWidth: size.n === 1 ? 26.6 : size.flap - 12.3 } };
}

/** A drum's 52 flaps on their own, for a board of many modules that share the rest. */
export const unitFlaps = (m, n, faces, atlas) => buildFlaps(m, flapSet(unitSize(n), faces, atlas));

// ---- labels, wall plates, retainer -----------------------------------------------------------------
/** Labels cut into a drum part's flat face at z, facing the far side (dir 1) or the motor: [text, x, y, size, turn]. */
function labelDrum(part, z, dir, labels) {
  const g = new THREE.Group();
  g.rotation.z = DRUM_TURN;
  for (const [text, x, y, size, turn = 0] of labels) {
    const label = engraved(text, size);
    label.position.set(x, y, z + dir * 0.02);
    label.rotation.set(0, dir > 0 ? 0 : Math.PI, turn);
    g.add(label);
  }
  part.add(g);
}
/** The version on every part that has one, and the size on the parts made for one size, where the CAD has them. */
function labelParts({ parts, spin, flangeSpin, ringSpin }, { n, far, ring }, version) {
  const unit = `${n}U`;
  if (n === 1) labelDrum(spin, 40.7, 1, [[version, 0, 11, 4], [unit, 15, 0, 4]]);
  else labelDrum(spin, far - 0.3, 1, [[version, 0, 17.1, 3], [unit, 17.2, 0, 3, -Math.PI / 2]]);
  labelDrum(flangeSpin, 7.1, -1, ring ? [[version, 0, 15, 4], [unit, 15, 0, 4]] : [[version, 0, 15, 4]]);
  if (ring) labelDrum(ringSpin, ring + 1.6, 1, [[version, 0, 13.5, 4]]);
  // The end cap's, on the floor of its hollow, seen from the module's side.
  for (const [text, y] of n === 1 ? [[version, -24], [unit, -18]] : [[version, -24]]) {
    const label = engraved(text, 4);
    label.position.set(-36, y, far + 5.98);
    label.rotation.y = Math.PI;
    parts.endCap.add(label);
  }
  for (const plate of parts.plate.children) {
    const label = engraved(version, 4);
    label.position.set(-53.82, -24, 20);
    label.rotation.y = -Math.PI / 2;
    plate.add(label);
  }
}
/** The lining of the motor wall's three pockets, to light them where the previous module's lugs go in. */
export const unitPocketLinings = () => liningsOf(POCKETS, 6.2);

// ---- module ----------------------------------------------------------------------------------------
/**
 * A module of `n` units. Its root maps the design into the scene as module-model.js does (x toward the
 * viewer, y up, z to the left), but with the motor face at scene x 0, so in a row the next module sits
 * 41 n to the left. `materials` can be shared between modules. `version` ("v1.0") labels every part with it
 * in place of the enclosure's own version. `complete` adds what stands round a single module: its wall
 * plates (one at each end of a long module), the end cap and the tab screws. `atlas` (pixels) limits the
 * flaps' texture. `bend` lets the flaps bow as they go into the drum, for the build guide.
 */
export async function buildUnit(n, { faces, materials: m = makeMaterials(), version, complete = false, atlas, bend = false } = {}) {
  const size = unitSize(n);
  if (version) size.version = `${n}U ${version}`;
  const root = new THREE.Group();
  root.matrix.set(0, 0, -1, 0, 0, 1, 0, 3, 1, 0, 0, 13, 0, 0, 0, 1);
  root.matrixAutoUpdate = false;
  const part = (id, object) => { const g = new THREE.Group(); g.name = id; g.add(object); root.add(g); return g; };
  const long = n > 1, ringed = n >= 4;
  const retainer = buildRetainer(m);
  retainer.add(mesh(prism(rect(-6.4, -14.3, 0.04, -11.55), 0.25, 4.45), m.retainer)); // the pad behind the hall sensor
  retainer.position.z = 0.2; // it sits a little inside the wall's face
  const parts = {
    enclosure: part('enclosure', buildEnclosure(m, size)),
    retainer: part('retainer', retainer),
    retainerScrews: part('retainerScrews', screws(m, SCREW_AT.map(([x, y]) => [[x, y, 0.44], [0, 0, 1]]), 6)),
    nuts: part('nuts', buildNuts(m)),
    boardScrew: part('boardScrew', screws(m, [[[-47.96, BOARD_SCREW.y, BOARD_SCREW.z], [1, 0, 0]]], 8)),
    motor: part('motor', buildMotor(m)),
    hall: part('hall', buildHall(m)),
    board: part('board', buildBoard(m)),
    cap: part('cap', buildCap(m)),
    drumFlange: part('drumFlange', ringed ? buildNear(m, size) : buildFlange(m)),
    rotor: part('rotor', new THREE.Group()),
    wires: part('wires', buildWires(m)),
  };
  if (ringed) parts.drumRing = part('drumRing', buildWideRing(m, { ring: { ...WIDE.ring, z0: size.ring, z1: size.ring + 1.6 }, hole: joint(9.55) }));
  const spin = ringed ? buildFar(m, size) : long ? buildLongDrum(m, size) : buildDrum(m);
  if (complete) {
    parts.plate = part('plate', new THREE.Group());
    parts.plate.clear();
    for (const z of long ? [0, size.extra] : [0]) {
      const plate = buildPlate(m, true);
      plate.position.z = z;
      parts.plate.add(plate);
    }
    parts.endCap = part('endCap', buildUnitCap(m, size));
    for (const [id, end] of [['tabScrews', 0], ['endCapScrews', size.far]]) parts[id] = part(id, unitScrews(m, end, true));
    for (const [id, end] of [['tabScrewBottom', 0], ['endCapScrewBottom', size.far]]) parts[id] = part(id, unitScrews(m, end, false));
  }
  const flaps = await buildFlaps(m, flapSet(size, faces, atlas, bend));
  parts.rotor.add(spin, flaps);
  const flangeSpin = parts.drumFlange.children[0];
  const ringSpin = parts.drumRing?.children[0] || null;
  if (version && complete) labelParts({ parts, spin, flangeSpin, ringSpin }, size, version);
  return { n, size, root, parts, spin, flaps, flangeSpin, ringSpin, magnet: flangeSpin.getObjectByName('magnet'), materials: m };
}

/**
 * The site's look: soft black, as the modules are printed and as the videos show them, matte enough that no
 * face glares as the model turns. The engraved labels and marks are lighter than the plastic, so they can be read.
 */
export function softBlack(unit) {
  for (const id of ['enclosure', 'cap', 'plate', 'retainer', 'drum', 'flange']) {
    unit.materials[id].color.set('#26272a');
    unit.materials[id].roughness = 0.72;
  }
  const marks = new THREE.MeshStandardMaterial({ color: '#85888e', roughness: 0.9 });
  unit.root.traverse((o) => {
    if (o.material?.name === 'engraving') o.material.color.set('#85888e');
    if (o.name === 'mark' && o.material === unit.materials.hole) o.material = marks;
  });
  for (const face of unit.flaps.material.slice(0, 2)) { face.roughness = 0.85; face.envMapIntensity = 0.45; }
}
