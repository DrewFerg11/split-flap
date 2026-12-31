// The parts of one 33 mm module, built from simple shapes at the design's dimensions (see
// module-data.js for the coordinates). Each part is its own group so it can be pulled apart and picked.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { FLAP, FACE, FLAPS, PIN_R, REST, STEP, BOARD, FOOTPRINTS, HALL, MAGNET_AT_REST, MARK_AT, SLOT, CONNECTORS, faceLayout, boardYZ, wirePaths, MAGNET_POCKET,
  SIZES, WIDE, WIDE_KEY_AT, WIDE_FLAP, WIDE_FACE, WIDE_ITEMS } from './module-data.js';
import ART from './module-board-art.js';

const tau = 2 * Math.PI;
const deg = (d) => (d * Math.PI) / 180;

// ---- materials -------------------------------------------------------------------------------------
export function makeMaterials() {
  const pla = (color, roughness = 0.78) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const metal = (color, roughness = 0.32) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 });
  return {
    enclosure: pla('#3b3f46'),
    drum: pla('#d8d4cb'),
    flange: pla('#d8d4cb'),
    retainer: pla('#2c2f35'),
    cap: pla('#2c2f35'),
    plate: pla('#7b8089'),
    steel: metal('#c4c8ce', 0.28),
    darkSteel: metal('#3d4046', 0.4),
    brass: metal('#c9a55a', 0.35),
    copper: metal('#b87333', 0.35),
    gold: metal('#d7b45a', 0.25),
    magnet: metal('#b9bcc2', 0.2),
    pcbEdge: new THREE.MeshStandardMaterial({ color: '#16452c', roughness: 0.6 }),
    encoderPcb: new THREE.MeshStandardMaterial({ color: '#1d6b40', roughness: 0.45 }),
    chip: new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.55 }),
    capTan: new THREE.MeshStandardMaterial({ color: '#b99a6b', roughness: 0.6 }),
    jst: new THREE.MeshStandardMaterial({ color: '#ece6d6', roughness: 0.6 }),
    header: new THREE.MeshStandardMaterial({ color: '#141417', roughness: 0.5 }),
    alu: metal('#d9dde2', 0.3),
    sleeve: new THREE.MeshStandardMaterial({ color: '#1c1f2a', roughness: 0.45 }),
    led: new THREE.MeshStandardMaterial({ color: '#ff5a4a', roughness: 0.2, emissive: '#5a0e08' }),
    hall: new THREE.MeshStandardMaterial({ color: '#202124', roughness: 0.5, emissive: '#000000' }),
    flapEdge: new THREE.MeshStandardMaterial({ color: '#161618', roughness: 0.6, side: THREE.DoubleSide }),
    hole: new THREE.MeshBasicMaterial({ color: '#0b0b0d' }),
  };
}

// ---- small geometry helpers (design coordinates: extrusions run along z) ----------------------------
const v2 = ([x, y]) => new THREE.Vector2(x, y);
/** Points on an arc round (cx, cy) from a0 to a1 (degrees), inclusive. */
function arc(cx, cy, r, a0, a1, n = 12) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = deg(a0 + ((a1 - a0) * i) / n);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}
const circle = (cx, cy, r, n = 24) => arc(cx, cy, r, 0, 360, n).slice(0, -1);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function shape(outline, holes = []) {
  const s = new THREE.Shape(outline.map(v2));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(v2)));
  return s;
}
/** An outline (with holes) extruded from z0 to z1, optionally with a small rounded edge. */
function prism(outline, z0, z1, holes = [], bevel = 0) {
  const geometry = new THREE.ExtrudeGeometry(shape(outline, holes), bevel
    ? { depth: z1 - z0 - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 24 }
    : { depth: z1 - z0, bevelEnabled: false, curveSegments: 24 });
  geometry.translate(0, 0, z0 + bevel);
  return geometry;
}
/** A cylinder (or tube, with inner radius) along z. */
function zCyl(r, z0, z1, inner = 0, segments = 40) {
  if (inner) return prism(circle(0, 0, r, segments), z0, z1, [circle(0, 0, inner, segments)]);
  const g = new THREE.CylinderGeometry(r, r, z1 - z0, segments);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, (z0 + z1) / 2);
  return g;
}
const boxGeo = (x0, y0, z0, x1, y1, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
/**
 * Cut countersunk screw holes into a group's meshes (the parts are extruded along z, so a hole across them
 * can't be part of an outline). Each hole: the face point it opens at, the axis into the part (a unit
 * vector along x or y), the countersink's radius at the face and its depth, the bore's radius and how far
 * it goes. Only meshes the hole reaches are cut.
 */
function drill(group, holes) {
  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  evaluator.attributes = ['position', 'normal'];
  const up = new THREE.Vector3(0, 1, 0);
  const cutters = holes.map(({ at, axis, sink, sinkDepth, bore, depth }) => {
    // One closed solid turned about +y from its profile: a cap a little proud of the face, the countersink
    // down to the bore, the bore, and its end. (CSG needs a single watertight brush, not overlapping ones.)
    const proud = 0.4, slope = (sink - bore) / sinkDepth;
    const profile = [[0, proud], [sink + proud * slope, proud], [bore, -sinkDepth], [bore, -depth], [0, -depth]].reverse()
      .map(([r, y]) => new THREE.Vector2(r, y));
    let geometry = new THREE.LatheGeometry(profile, 32);
    geometry.deleteAttribute('uv');
    geometry.deleteAttribute('normal');
    geometry = mergeVertices(geometry); // weld the seam and the axis points, so the solid is closed
    // The lathe's triangles that met at the axis collapse to lines when welded: drop them.
    const index = [...geometry.index.array].reduce((keep, v, i, all) => {
      if (i % 3 === 0 && all[i] !== all[i + 1] && all[i + 1] !== all[i + 2] && all[i] !== all[i + 2]) keep.push(all[i], all[i + 1], all[i + 2]);
      return keep;
    }, []);
    geometry.setIndex(index);
    geometry = geometry.toNonIndexed();
    geometry.computeVertexNormals();
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(...axis).negate()));
    geometry.translate(...at);
    geometry.computeBoundingBox();
    return geometry;
  });
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    o.geometry.computeBoundingBox();
    const hits = cutters.filter((c) => c.boundingBox.intersectsBox(o.geometry.boundingBox));
    if (!hits.length) return;
    const base = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    if (base.hasAttribute('uv')) base.deleteAttribute('uv');
    let brush = new Brush(base);
    for (const c of hits) brush = evaluator.evaluate(brush, new Brush(c), SUBTRACTION);
    o.geometry.dispose();
    o.geometry = brush.geometry;
  });
}

const mesh = (geometry, material, shadows = true) => {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  return m;
};
/** Merge geometries that share a material into one mesh per material. */
function merged(byMaterial) {
  const group = new THREE.Group();
  for (const [material, geometries] of byMaterial) {
    if (!geometries.length) continue;
    const flat = geometries.map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      for (const name of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(name)) n.deleteAttribute(name);
      n.clearGroups();
      return n;
    });
    group.add(mesh(mergeGeometries(flat, false), material));
  }
  return group;
}
class Bin {
  constructor() { this.map = new Map(); }
  add(material, geometry) { if (!this.map.has(material)) this.map.set(material, []); this.map.get(material).push(geometry); }
  build() { return merged(this.map); }
}

// A countersunk M3 screw along +axis from its head at the origin, `length` long.
function screwGeometries(bin, m, length, { wood = false } = {}) {
  bin.add(m.steel, new THREE.CylinderGeometry(1.5, 3.0, 1.7, 28).translate(0, 0.85, 0));
  const shank = new THREE.CylinderGeometry(1.45, 1.45, length - 1.7 - (wood ? 2 : 0), 20).translate(0, 1.7 + (length - 1.7 - (wood ? 2 : 0)) / 2, 0);
  bin.add(m.steel, shank);
  if (wood) bin.add(m.steel, new THREE.ConeGeometry(1.45, 2, 20).translate(0, length - 1, 0)); // the point, away from the head
  // thread crests
  for (let y = 2.4; y < length - (wood ? 2.2 : 0.6); y += 0.5) {
    bin.add(m.steel, new THREE.TorusGeometry(1.48, 0.12, 4, 20).rotateX(Math.PI / 2).translate(0, y, 0));
  }
  // Phillips cross recess in the head.
  bin.add(m.hole, new THREE.BoxGeometry(2.6, 0.12, 0.55).translate(0, -0.05, 0));
  bin.add(m.hole, new THREE.BoxGeometry(0.55, 0.12, 2.6).translate(0, -0.05, 0));
}
/** Screws as a group: each [position, axis] with the head at position, pointing along axis. */
function screws(m, list, length, opts) {
  const group = new THREE.Group();
  for (const [p, axis] of list) {
    const bin = new Bin();
    screwGeometries(bin, m, length, opts);
    const s = bin.build();
    s.position.set(...p);
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...axis).normalize());
    group.add(s);
  }
  return group;
}

function tabScrewGroup(m, list) {
  const group = new THREE.Group();
  for (const [x, y, dir, length] of list) group.add(screws(m, [[[x, y, 4.5], [0, dir, 0]]], length));
  return group;
}

// ---- enclosure -----------------------------------------------------------------------------------
// One printed part: the motor wall (z 0–6.8), the body round the flaps and the board (z 6.8–41), the far
// rim (z 41–42) and three lugs (z 42–49) that plug into the next module's motor wall.
const BODY = [
  [22, 34], [-47.9, 34], [-47.9, -40.4], [22, -40.4], [22, -35.6], [21.6, -35.6], [21.1, -36.1], [19.3, -38.4], [-2, -38.4],
  ...arc(-2, -22.9, 15.5, -90, -137.9, 8).slice(1), [-24, -21.6],
  ...arc(0, 0, 32.3, 222, 99.6, 36).slice(1), [-4.1, 31.9], [2.6, 31.1], [9.1, 29.3], [15.3, 26.6], [21, 23.1], [21.1, 23.1], [21.1, 21.5], [22, 21.5],
];
// The board bay behind the curved partition, with the two slots the board's edges ride in.
const BAY = [
  [-40.7, 19.6], [-40.4, 20.5], [-39.7, 21.3], [-38.7, 21.6], [-36.8, 22.1], [-35.4, 23.5], [-34.9, 25.4], [-34.9, 30.5],
  [-34.6, 31.5], [-33.9, 32.2], [-32.9, 32.5], [-20.4, 32.5], [-19.9, 32.4], [-19.6, 32.1], [-19.4, 31.7], [-19.5, 30.9], [-26.8, 20.2],
  ...arc(0, 0, 33.51, 143, 222, 28).slice(1), [-22.9, -24.7], [-22.4, -25.6], [-22.5, -26.6], [-23, -27.5], [-25.5, -29.6],
  [-26.1, -30.3], [-26.6, -31.1], [-29.4, -36.8], [-30.1, -37.6], [-31, -38.2], [-32.1, -38.4], [-37.7, -38.4], [-39.2, -38], [-40.3, -36.9],
  [-40.7, -35.4], [-40.7, -34.6], [-41.1, -34.2], [-41.5, -34.2], [-41.9, -34.6], [-41.9, -35.8], [-43.8, -35.8], [-43.8, -34.6],
  [-44.2, -34.2], [-44.9, -34.2], [-45.5, -34.1], [-45.8, -33.7], [-45.9, -33.2], [-45.9, 16.4], [-45.8, 16.9], [-45.5, 17.2], [-45, 17.4],
  [-44.2, 17.4], [-43.8, 17.8], [-43.8, 18.9], [-41.9, 18.9], [-41.9, 17.8], [-41.5, 17.4], [-41.1, 17.4], [-40.7, 17.8],
];
// The opening through the outer layers of the motor wall: the motor slot, open back into the board bay,
// and the channel the hall sensor's leads run in.
// From the motor slot's top edge, round the board bay, to the bottom of the hall channel.
const WALL_BAY = [
  [-32.9, 6.2], ...arc(0, 0, 33.51, 169.3, 143, 10).slice(1, -1), [-26.8, 20.2],
  [-19.5, 30.9], [-19.4, 31.7], [-19.6, 32.1], [-19.9, 32.4], [-20.4, 32.5], [-32.9, 32.5], [-33.9, 32.2], [-34.6, 31.5], [-34.9, 30.5],
  [-34.9, 25.4], [-35.4, 23.5], [-36.8, 22.1], [-38.7, 21.6], [-39.7, 21.3], [-40.4, 20.5], [-40.7, 19.6], [-40.7, 17.8], [-41.1, 17.4],
  [-41.5, 17.4], [-41.9, 17.8], [-41.9, 18.9], [-43.8, 18.9], [-43.8, 17.8], [-44.2, 17.4], [-45, 17.4], [-45.5, 17.2], [-45.8, 16.9],
  [-45.9, 16.4], [-45.9, -33.2], [-45.8, -33.7], [-45.5, -34.1], [-44.9, -34.2], [-44.2, -34.2], [-43.8, -34.6], [-43.8, -35.8],
  [-41.9, -35.8], [-41.9, -34.6], [-41.5, -34.2], [-41.1, -34.2], [-40.7, -34.6], [-40.7, -35.4], [-40.3, -36.9], [-39.2, -38],
  [-37.7, -38.4], [-32.1, -38.4], [-31, -38.2], [-30.1, -37.6], [-29.4, -36.8], [-26.6, -31.1], [-26.1, -30.3], [-25.5, -29.6], [-23, -27.5],
  [-22.5, -26.6], [-22.4, -25.6], [-22.9, -24.7], [-24.9, -22.4], [-26.8, -20.2], [-28.4, -17.7],
];
const HALL_POCKET_EDGE = [[-3.1, -14.6], [-3.1, -15.1], [0.3, -15.1], [0.3, -10.7], [-3.1, -10.7], [-3.1, -11.2]];
// The motor slot, open back into the board bay, and the channel the hall sensor's leads run in; a rib
// between slot and channel runs back from the solid wall beside the hall pocket.
const WALL_OPENING = [
  [5.2, 5.9], [4.9, 6.2], ...WALL_BAY, [-12, -17.7], ...HALL_POCKET_EDGE, [-12, -8.1], [-32.5, -8.1], [-32.85, -6.2], [4.9, -6.2], [5.2, -5.9],
];
// The outer 2 mm also has the recess the retainer bar sits in, straddling the slot and the channel.
const WALL_OPENING_OUTER = [
  [5.2, 5.9], [4.9, 6.2], [-5.52, 6.2], [-5.52, 16.3], [-13.52, 16.3], [-13.52, 6.2], ...WALL_BAY, [-13.52, -17.7], [-13.52, -27.73],
  [-5.52, -27.73], [-5.52, -15.44], ...HALL_POCKET_EDGE, [-5.52, -10.36], [-5.52, -6.2], [4.9, -6.2], [5.2, -5.9],
];
const POCKETS = [
  [[10.8, 32.4], [20.3, 32.4], [20.3, 24.6], [15.7, 27.3], [10.8, 29.5]],
  rect(-46.2, 23.9, -37.2, 32.4),
  [[-28.4, -38.7], [-11, -38.7], [-11, -36.7], [-12.5, -35.6], [-14.2, -34], [-16.7, -31.2], [-24.6, -31.2]],
];
/**
 * Thin linings of the motor wall's three lug pockets (z 0–6.8), each a little proud of the pocket's
 * walls, so a viewer can light the pockets where two modules join.
 */
export const pocketLinings = () => liningsOf(POCKETS, 6.8);
/** Thin linings for pockets with these outlines, `depth` deep from the motor face. */
export function liningsOf(pockets, depth) {
  const grow = (poly, d) => {
    const cx = poly.reduce((s, [x]) => s + x, 0) / poly.length, cy = poly.reduce((s, [, y]) => s + y, 0) / poly.length;
    return poly.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / l) * d, y + ((y - cy) / l) * d]; });
  };
  return mergeGeometries(pockets.map((p) => prism(grow(p, 0.5), -0.03, depth, [grow(p, -0.06)])));
}
const OUTER = rect(-47.9, -40.4, 22, 34);
// The retainer bar's two screws, and the hex traps for their nuts on the wall's inside face: 5.7 across
// the flats (flats level, corners toward front and back), from z 3.5 to the inside face at z 6.8.
const SCREW_AT = [[-9.52, 12.3], [-9.52, -23.73]];
const trap = ([x, y]) => Array.from({ length: 6 }, (_, i) => [x + 3.29 * Math.cos(deg(60 * i)), y + 3.29 * Math.sin(deg(60 * i))]);
// Tab screws lock the next module's lugs into this module's motor-wall pockets, 4.5 in from the motor
// face: [x, y of the outer face, pointing in, length].
const TAB_SCREWS = [[17, 34.05, -1, 6], [-41.95, 34.05, -1, 8], [-22, -40.4, 1, 8]];
// The board screw: through the back wall into the board's top edge, from its head at the back face.
const BOARD_SCREW = { y: 18.6, z: 17.6 };
const HALL_POCKET = rect(-3.1, -15.1, 0.3, -10.7);
const MOTOR_POCKET = [[5.15, 5.85], [4.85, 6.15], [-4.85, 6.15], [-5.15, 5.85], [-5.15, -5.85], [-4.85, -6.15], [4.85, -6.15], [5.15, -5.85]];

// The three corner blocks on the far rim and the lugs that carry on from them: [outline, pilot hole x].
export const LUGS = [
  [[[19.2, 25.6], [20.1, 26.1], [20.1, 31.6], [19.7, 32], [11.4, 32], [11, 31.6], [11, 29.8], [15.2, 27.9]], 17],
  [[[-45.6, 24.1], [-37.8, 24.1], [-37.4, 24.5], [-37.4, 31.6], [-37.8, 32], [-45.6, 32], [-46, 31.6], [-46, 24.5]], -41.95],
  [[[-28, -38.4], [-11.2, -38.4], [-11.2, -36.8], [-12.9, -35.6], [-14.4, -34.1], [-16.8, -31.4], [-24.5, -31.4]], -22],
];

function bodyWithSlot() {
  // BODY's back edge runs down x = -47.9; detour in through the slot, round the bay the other way (so the
  // bay is outside the outline here) and back out.
  const k = BAY.findIndex(([x, y]) => x === -45.9 && y === 16.4);
  const bay = [...BAY.slice(k), ...BAY.slice(0, k)];
  const back = BODY.findIndex(([x, y]) => x === -47.9 && y === 34);
  return [
    ...BODY.slice(0, back + 1),
    [-47.9, SLOT.y1], [-45.9, SLOT.y1], ...bay, [-45.9, SLOT.y0], [-47.9, SLOT.y0],
    ...BODY.slice(back + 1),
  ];
}

/** Keep the part of a polygon on one side of the line x = at (side +1: x >= at, -1: x <= at). */
function clipX(points, at, side) {
  const inside = ([x]) => side * (x - at) >= 0;
  const out = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    if (inside(p)) out.push(p);
    if (inside(p) !== inside(q)) {
      const t = (at - p[0]) / (q[0] - p[0]);
      out.push([at, p[1] + t * (q[1] - p[1])]);
    }
  });
  return out;
}

/**
 * A lug: the block's outline from z 42 to 49, with a round vertical hole (r 1.25) at x = hx, z = 45.5,
 * straight through from top to bottom. Across the hole's height the lug is built in thin slices of its
 * own outline, each cut back either side of the hole's width at that height, so nothing leaves the outline.
 */
export function lugWithHole(outline, hx, dz = 0) {
  const r = 1.25, hz = 45.5 + dz, slices = 16;
  const out = [prism(outline, 42 + dz, hz - r), prism(outline, hz + r, 49 + dz)];
  for (let i = 0; i < slices; i++) {
    const z0 = hz - r + (2 * r * i) / slices, z1 = z0 + (2 * r) / slices;
    const half = Math.sqrt(Math.max(0, r * r - ((z0 + z1) / 2 - hz) ** 2));
    out.push(prism(clipX(outline, hx - half, -1), z0, z1), prism(clipX(outline, hx + half, 1), z0, z1));
  }
  return out;
}

// A wide enclosure's middle (from z 41 to the far end's body): the body's outline with a hollow behind the
// partition, open through the back wall by a window (y −28 to 2 from z 41 to 57, then a 45° roof to a point
// at z 72). Inside it, from the back wall round to the partition, as BAY runs.
const VOID = [
  [-45.95, 31.45], [-44.95, 32.45], [-20.37, 32.45], [-19.54, 30.89], [-26.76, 20.17], ...arc(0, 0, 33.51, 143, 222, 28).slice(1, -1),
  [-24.9, -22.42], [-22.9, -24.65], [-14.4, -34.09], [-13.56, -34.96], [-14.94, -38.4], [-44.95, -38.4], [-45.95, -37.4],
];
const WINDOW = { y: -13, half: 15, z0: 41, z1: 57, apex: 72 };
/** The body with the back wall cut from y0 to y1 into the hollow: the outline runs in and round it. */
function bodyWithWindow(y0, y1) {
  const back = BODY.findIndex(([x, y]) => x === -47.9 && y === 34);
  return [...BODY.slice(0, back + 1), [-47.9, y1], [-45.95, y1], ...VOID, [-45.95, y0], [-47.9, y0], ...BODY.slice(back + 1)];
}

function buildEnclosure(m, extra = 0) {
  const g = new THREE.Group();
  const screwHoles = SCREW_AT.map(([x, y]) => circle(x, y, 1.7, 20));
  const add = (geometry) => g.add(mesh(geometry, m.enclosure));
  // Motor wall, outside in: a recess for the retainer bar, the solid wall, then a 1 mm skin that closes the
  // motor slot behind the motor but leaves its pocket, the hall pocket and the board bay open.
  // The outer 1.1 mm steps in all round, so the next module's far rim slides over it.
  add(prism(rect(-46.8, -39.25, 20.9, 32.9), 0, 1.1, [WALL_OPENING_OUTER, ...POCKETS], 0.15));
  add(prism(OUTER, 1.1, 2, [WALL_OPENING_OUTER, ...POCKETS]));
  add(prism([[-32.5, -8.1], [-13.52, -8.1], [-13.52, -6.2], [-32.85, -6.2]], 0, 2)); // the rib, cut off by the recess
  add(prism(OUTER, 2, 3.5, [WALL_OPENING, ...POCKETS, ...screwHoles]));
  add(prism(OUTER, 3.5, 5.8, [WALL_OPENING, ...POCKETS, ...SCREW_AT.map(trap)]));
  add(prism(OUTER, 5.8, 6.8, [BAY, MOTOR_POCKET, HALL_POCKET, ...POCKETS, ...SCREW_AT.map(trap)]));
  // Two ribs keep the hall sensor's three leads apart in their channel; they start under the retainer's
  // arm (z 1.65), which covers them.
  add(prism(rect(-22, -15.2, -13.7, -14.2), 1.65, 5.8));
  add(prism(rect(-22, -11.6, -13.7, -10.6), 1.65, 5.8));
  // Body: top, floor, back wall, the curved partition between flaps and board, the bezels. Between z 28.77
  // and 33.97 the access slot opens the board bay through the back wall, so that stretch of the body is
  // one outline that runs in through the slot and round the bay.
  add(prism(BODY, 6.8, SLOT.z0, [BAY]));
  add(prism(bodyWithSlot(), SLOT.z0, SLOT.z1));
  add(prism(BODY, SLOT.z1, 41, [BAY]));
  if (extra) {
    // A wide module's middle: hollow behind the partition, with the window in the back wall near the
    // motor end, then the body round the bay again for the far end.
    const { y, half, z0, z1, apex } = WINDOW, end = extra - 1;
    add(prism(bodyWithWindow(y - half, y + half), z0, z1));
    for (let z = z1; z < apex; z++) {
      const h = half - (z + 0.5 - z1); // the roof closes in at 45°
      add(prism(bodyWithWindow(y - h, y + h), z, z + 1));
    }
    add(prism(BODY, apex, end, [VOID]));
    add(prism(BODY, end, 41 + extra, [BAY]));
  }
  // Motor boss: the motor sits in its pocket; the drum's inner tube turns on the outside.
  add(prism(circle(0, 0, 9.25, 48), 6.8, 29.5, [MOTOR_POCKET]));
  // Its end has the two slots the socket cap's keys fit (2.4 and 1.4 wide), so the cap goes on one way.
  add(prism(circle(0, 0, 9.25, 48), 29.5, 30.9, [[[5.15, 0.7], [4.85, 6.15], [-4.85, 6.15], [-5.15, 1.2], [-8.6, 1.2], [-8.6, -1.2], [-5.15, -1.2], [-4.85, -6.15], [4.85, -6.15], [5.15, -0.7], [8.6, -0.7], [8.6, 0.7]]]));
  // Far rim, open across the window, and the corner blocks the lugs grow from.
  // (A wide module's far end is the same, moved out by `extra`.)
  const dz = extra;
  add(prism([[22, 34], [-47.9, 34], [-47.9, -40.4], [22, -40.4], [22, -35.6], [21.6, -35.6], [21.1, -36.1], [21.1, -39.4], [-46.9, -39.4], [-46.9, 33], [21.1, 33], [21.1, 21.5], [22, 21.5]], 41 + dz, 42 + dz)); // square-edged: flush with the body, no seam
  for (const [b] of LUGS) add(prism(b, 41 + dz, 42 + dz));
  // Lugs: each corner block carries on as a solid lug (z 42–49) that slides into the next module's pocket,
  // with a Ø2.5 pilot hole straight through it, top to bottom, for the tab screw.
  // Named, so a viewer can pick them out where two modules join.
  for (const [outline, hx] of LUGS) { const lug = mesh(mergeGeometries(lugWithHole(outline, hx, dz)), m.enclosure); lug.name = 'lug'; g.add(lug); }
  // Dovetail rails on the back for the wall plate; a wide module has a second pair at the far end.
  const lower = [[-47.9, -22.8], [-50.1, -20.6], [-51, -21], [-51, -36.6], [-50.1, -36.9], [-47.9, -34.8]];
  const upper = [[-47.9, 28.4], [-50.1, 30.6], [-51, 30.2], [-51, 14.6], [-50.1, 14.3], [-47.9, 16.4]];
  for (const z of extra ? [0, extra] : [0]) {
    add(prism(lower, 1.1 + z, 21 + z, [], 0.15));
    add(prism(upper, 22 + z, 42 + z, [], 0.15));
  }
  // "v1.0" engraved in the bottom face near the back.
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 96;
  const c = canvas.getContext('2d');
  c.fillStyle = 'rgba(20,22,26,0.85)';
  c.font = '700 84px "Archivo", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('v1.0', 128, 52);
  const engraving = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(canvas), alphaTest: 0.5, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  engraving.map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.1), engraving);
  label.rotation.set(Math.PI / 2, 0, Math.PI / 2); // face down, reading along the module's width
  label.position.set(-42.5, -40.42, 20.5);
  g.add(label);
  // Countersunk holes: the tab screws that lock the previous module's lugs in this wall's pockets (two in
  // the top, one in the bottom, Ø3.4 into the pocket), and the board screw in the back wall (a wide module
  // has a second at the far end).
  drill(g, [
    ...TAB_SCREWS.map(([x, y, dir]) => ({ at: [x, y, 4.5], axis: [0, dir, 0], sink: 3.0, sinkDepth: 1.7, bore: 1.7, depth: 4 })),
    ...(extra ? [BOARD_SCREW.z, BOARD_SCREW.z + extra] : [BOARD_SCREW.z]).map((z) => (
      { at: [-47.9, BOARD_SCREW.y, z], axis: [1, 0, 0], sink: 3.0, sinkDepth: 1.75, bore: 1.25, depth: 3 })),
  ]);
  return g;
}
// ---- drum, flange, socket cap -------------------------------------------------------------------
function pinHoles(r = 0.8) {
  return Array.from({ length: FLAPS }, (_, k) => {
    const a = REST + k * STEP;
    return circle(PIN_R * Math.cos(a), PIN_R * Math.sin(a), r, 10);
  });
}
const KEY = [[-5.5, 11.3], [7.7, 9.9], ...arc(0, 0, 12.5, 52, 26, 4).slice(1, -1), [11.3, 5.5], [9.9, -7.7],
  ...arc(0, 0, 12.5, -38, -64, 4).slice(1, -1), [5.5, -11.3], [-6.6, -10], [-11.2, -4.3], [-9.9, 7.7], ...arc(0, 0, 12.5, 142, 116, 4).slice(1, -1)];

function buildDrum(m) {
  const g = new THREE.Group();
  const d = m.drum;
  // Far disc with the 52 pin holes and a D bore for the motor shaft.
  const bore = arc(0, 0, 1.675, -44.5, 224.5, 18); // the chord closing the arc is the flat
  g.add(mesh(prism(circle(0, 0, 22.05, 96), 38.95, 40.7, [...pinHoles(), bore], 0.15), d));
  g.add(mesh(prism(circle(0, 0, 3.5, 32), 36.87, 38.95, [bore]), d));
  g.add(mesh(zCyl(16.7, 8.85, 38.95, 15.5, 72), d)); // outer tube
  g.add(mesh(zCyl(10.3, 8.85, 38.95, 9.5, 56), d)); // inner tube, turning on the motor boss
  g.add(mesh(zCyl(15.5, 33.13, 38.95, 10.3, 56), d)); // web joining them at the far end
  g.add(mesh(prism(KEY, 7.1, 8.85, [circle(0, 0, 9.5, 40)]), d)); // key into the flange
  // The marks: a slot in the far disc's outer face, and a small ridge on the tube at each end.
  g.add(mark(m.hole, 17, 19.5, 40.69, 40.72));
  g.add(mark(d, 16.5, 17.96, 8.85, 10.65), mark(d, 16.5, 17.96, 37.15, 39.35));
  return g;
}

/**
 * A mark: a short radial slot cut into a face (or a ridge on the tube), at the blank flap's pin hole, so
 * the drum and the drum-flange line up and the blank flap goes in the right place.
 */
function mark(material, r0, r1, z0, z1, width = 0.6) {
  const m = mesh(boxGeo(r0, -width / 2, z0, r1, width / 2, z1).rotateZ(MARK_AT), material, false);
  m.name = 'mark';
  return m;
}

function buildFlange(m) {
  const g = new THREE.Group();
  const a = MAGNET_AT_REST;
  const mx = HALL.r * Math.cos(a), my = HALL.r * Math.sin(a);
  // The magnet's pocket is blind: 1.4 deep from the motor-side face.
  const pocketTo = 7.1 + MAGNET_POCKET.depth;
  g.add(mesh(prism(circle(0, 0, 22.05, 96), 7.1, pocketTo, [...pinHoles(), KEY, circle(mx, my, MAGNET_POCKET.r, 16)]), m.flange));
  g.add(mesh(prism(circle(0, 0, 22.05, 96), pocketTo, 8.85, [...pinHoles(), KEY]), m.flange));
  g.add(mark(m.hole, 17, 19.5, 7.09, 7.12), mark(m.hole, 17, 19.5, 8.83, 8.86));
  // The Ø3 × 1 magnet in its pocket on the motor side. Its two halves are the poles: the guide colours
  // them; south faces out, toward the hall sensor.
  const magnet = new THREE.Group();
  magnet.name = 'magnet';
  const south = mesh(zCyl(1.5, 7.39, 7.9, 0, 24), m.magnet), north = mesh(zCyl(1.5, 7.9, 8.41, 0, 24), m.magnet);
  south.name = 'south'; north.name = 'north';
  magnet.add(south, north);
  magnet.position.set(mx, my, 0);
  g.add(magnet);
  return g;
}

// ---- the wide drum: drum-near, the drum-ring, drum-far; and the end cap ----------------------------
/** A solid of revolution about z from a closed (r, z) profile, one lathe per edge so the corners stay sharp. */
function lathe(profile, segments = 72) {
  const parts = profile.map((p, i) => {
    const q = profile[(i + 1) % profile.length];
    if (p[0] === 0 && q[0] === 0) return null;
    return new THREE.LatheGeometry([v2(p), v2(q)], segments).rotateX(Math.PI / 2);
  }).filter(Boolean).map((g) => g.toNonIndexed());
  return mergeGeometries(parts, false);
}
/** The joint's keyed square (half-width h, one corner chamfered), turned to where the marks are at rest. */
function keyedSquare(h, chamfer) {
  const c = chamfer + (h - 6.5), turn = WIDE_KEY_AT - deg(45);
  return [[h - c, h], [h, h - c], [h, -h], [-h, -h], [-h, h]].map(([x, y]) =>
    [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
}
const square = (h) => rect(-h, -h, h, h);

/** drum-near: the disc with the pin holes and the magnet, the tube with its collar, the hub, the socket. */
function buildWideNear(m) {
  const g = new THREE.Group();
  const { nearDisc: [d0, d1], tube, hub, collarR, collars: [c], socket } = WIDE;
  const a = MAGNET_AT_REST, mx = HALL.r * Math.cos(a), my = HALL.r * Math.sin(a);
  // The magnet's pocket is blind: 1.4 deep from the motor-side face.
  g.add(mesh(prism(circle(0, 0, 22.05, 96), d0, d0 + MAGNET_POCKET.depth, [...pinHoles(), circle(mx, my, MAGNET_POCKET.r, 16)]), m.flange));
  g.add(mesh(prism(circle(0, 0, 22.05, 96), d0 + MAGNET_POCKET.depth, d1, pinHoles()), m.flange));
  g.add(mesh(lathe([[tube.inner, d1], [12.5, d1], [tube.r, d1 + 1.8], [tube.r, c[0]], [collarR, c[1]], [collarR, c[2]], [tube.r, c[3]],
    [tube.r, socket.z0], [6.75, socket.z0], [9.3, socket.z0 - 2.75], [tube.inner, socket.z0 - 2.75]]), m.flange));
  // The hub: a conical web from the tube wall in to the D-bore the motor shaft goes into.
  g.add(mesh(lathe([[hub.bore, hub.z0], [tube.inner, hub.z0], [tube.inner, hub.cone[0]], [hub.coneR[1], hub.cone[1]], [hub.coneR[1], hub.z1], [hub.bore, hub.z1]]), m.flange));
  g.add(mesh(prism(circle(0, 0, tube.r, 48), socket.z0, socket.z1, [keyedSquare(socket.half, 2)]), m.flange));
  g.add(mark(m.hole, 17, 19.5, d0 - 0.01, d0 + 0.02), mark(m.hole, 17, 19.5, d1 - 0.02, d1 + 0.01));
  // The magnet, as on the 33's drum-flange: south out, toward the hall sensor.
  const magnet = new THREE.Group();
  magnet.name = 'magnet';
  const south = mesh(zCyl(1.5, d0 + 0.29, d0 + 0.8, 0, 24), m.magnet), north = mesh(zCyl(1.5, d0 + 0.8, d0 + 1.31, 0, 24), m.magnet);
  south.name = 'south'; north.name = 'north';
  magnet.add(south, north);
  magnet.position.set(mx, my, 0);
  g.add(magnet);
  return g;
}

/** The drum-ring: sits between the halves on the square spigot; its keyholes take the flaps' knuckles. */
function buildWideRing(m, { ring, hole } = { ring: WIDE.ring, hole: keyedSquare(WIDE.spigot.half + 0.03, 2) }) {
  const g = new THREE.Group();
  // A slot for each flap's knuckle at its pin: a mouth open to the rim (so the ring's rim is teeth with
  // gaps between) into an eye on the pin circle.
  const h = ring.mouth / 2, eyeAt = Math.sqrt(ring.eye ** 2 - h ** 2), rim = Math.sqrt(ring.r ** 2 - h ** 2);
  const outline = [];
  for (let k = 0; k < FLAPS; k++) {
    const a = REST + k * STEP, c = Math.cos(a), s = Math.sin(a);
    const at = (u, v) => [u * c - v * s, u * s + v * c]; // u out from the axis, v along the rim
    // The rim from the last slot up to this one, then in down the near wall, round the eye, out the far.
    const prev = a - STEP + Math.asin(h / ring.r), next = a - Math.asin(h / ring.r);
    for (let i = 0; i <= 6; i++) { const t = prev + ((next - prev) * i) / 6; outline.push([ring.r * Math.cos(t), ring.r * Math.sin(t)]); }
    outline.push(at(rim, -h), at(ring.keyR + eyeAt, -h));
    const from = Math.atan2(-h, eyeAt);
    for (let i = 1; i < 12; i++) { const t = from - ((2 * Math.PI - 2 * Math.abs(from)) * i) / 12; outline.push(at(ring.keyR + ring.eye * Math.cos(t), ring.eye * Math.sin(t))); }
    outline.push(at(ring.keyR + eyeAt, h), at(rim, h));
  }
  g.add(mesh(prism(outline, ring.z0, ring.z1, [hole]), m.flange));
  g.add(mark(m.hole, 15, 17.5, ring.z0 - 0.02, ring.z0 + 0.01), mark(m.hole, 15, 17.5, ring.z1 - 0.01, ring.z1 + 0.02));
  return g;
}

/** drum-far: the keyed square spigot, the tube with its collar, the far hub and the far disc. */
function buildWideFar(m) {
  const g = new THREE.Group();
  const d = m.drum;
  const { tube, collarR, collars: [, c], spigot, farDisc: [f0, f1], farHub } = WIDE;
  g.add(mesh(prism(keyedSquare(spigot.half, spigot.chamfer), spigot.z0, spigot.z1, [square(spigot.hollow)]), d));
  g.add(mesh(lathe([[4.7, spigot.z1], [tube.r, spigot.z1], [tube.r, c[0]], [collarR, c[1]], [collarR, c[2]], [tube.r, c[3]],
    [tube.r, f0 - 1.75], [12.5, f0], [farHub.r, f0], [farHub.r, farHub.z0], [farHub.outer, farHub.z0], [farHub.outer, f0 - 4.5],
    [tube.inner, f0 - 0.2], [tube.inner, spigot.z1 + 5.2]]), d));
  g.add(mesh(prism(circle(0, 0, 22.05, 96), f0, f1, [...pinHoles(), circle(0, 0, farHub.hole, 24)], 0.15), d));
  g.add(mark(m.hole, 17, 19.5, f1 - 0.02, f1 + 0.01), mark(m.hole, 17, 19.5, f0 - 0.01, f0 + 0.02));
  return g;
}

/** The end cap: closes the far end over the lugs, and its peg goes into drum-far's hub. */
function buildEndCap(m, extra, withPeg = true) {
  const g = new THREE.Group();
  const { endCap: { z0, z1, pocketsTo, peg } } = WIDE;
  const add = (geometry) => g.add(mesh(geometry, m.enclosure));
  // Like a motor wall: the first 1.25 mm steps in so it sits inside the far rim; pockets take the lugs.
  add(prism(rect(-46.8, -39.25, 20.9, 32.9), z0, z0 + 1.25, [...POCKETS, BAY], 0.15));
  add(prism(OUTER, z0 + 1.25, z0 + 6.25, [...POCKETS, BAY]));
  add(prism(OUTER, z0 + 6.25, pocketsTo, POCKETS));
  add(prism(OUTER, pocketsTo, z1, [], withPeg ? 0.15 : 0));
  if (withPeg) add(zCyl(peg.r, peg.z0, z0 + 0.5, 0, 32));
  // Countersunk holes for the three tab screws, two in the top and one in the bottom, over the lugs.
  drill(g, TAB_SCREWS.map(([x, y, dir]) => ({ at: [x, y, 41 + extra + 4.5], axis: [0, dir, 0], sink: 3.0, sinkDepth: 1.7, bore: 1.7, depth: 4 })));
  return g;
}

// The socket cap has two counterbored holes over the gearbox posts (screws can go in them, but the cap is
// glued on, so the model has none).
const CAP_SCREWS = [[-2.8, 3.8], [2.8, -3.8]];
function buildCap(m) {
  const g = new THREE.Group();
  g.add(mesh(prism(circle(0, 0, 9.25, 48), 30.93, 31.53, [circle(0, 0, 2.3, 20), ...CAP_SCREWS.map(([x, y]) => circle(x, y, 0.95, 14))]), m.cap));
  g.add(mesh(prism(circle(0, 0, 9.25, 48), 31.53, 32.53, [circle(0, 0, 2.3, 20), ...CAP_SCREWS.map(([x, y]) => circle(x, y, 1.7, 16))], 0.12), m.cap));
  // Two keys, 2.2 and 1.2 wide, fit the matching slots in the motor boss's end, so the cap goes on one way.
  g.add(mesh(prism(rect(-8.5, -1.1, -6.1, 1.1), 29.53, 30.93), m.cap));
  g.add(mesh(prism(rect(6.1, -0.6, 8.5, 0.6), 29.53, 30.93), m.cap));
  return g;
}

/** Two M3 hex nuts (5.5 across the flats, 2.4 thick), seated on the floors of their traps. */
function buildNuts(m) {
  const bin = new Bin();
  for (const [x, y] of SCREW_AT) {
    const hex = Array.from({ length: 6 }, (_, i) => [x + 3.175 * Math.cos(deg(60 * i)), y + 3.175 * Math.sin(deg(60 * i))]);
    bin.add(m.steel, prism(hex, 3.5, 5.9, [circle(x, y, 1.5, 20)], 0.12));
  }
  return bin.build();
}

// ---- flaps (one instanced mesh, faces from one texture atlas) --------------------------------------
export const COLOURS = { yellow: '#f2c230', blue: '#1f5fbf', orange: '#ee7a1f', green: '#23a05a', red: '#c8231f', white: '#eeeeea' };
export const ITEMS = ['', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?\'-:/&', ...Object.keys(COLOURS).map((c) => 'c:' + c)];

// Each size's flaps: their shape, what is printed on them, and the atlas they are drawn into (one cell per
// face, in the face's proportions: 33 x 22 mm on the 33, 200 x 22 on the wide flaps).
const FLAP_SETS = {
  // One row more than the faces need, for a plain black cell after them (see showBacks).
  33: { flap: FLAP, face: FACE, items: ITEMS, cols: 8, rows: 14, cellW: 256, cellH: 172 },
  wide: { flap: WIDE_FLAP, face: WIDE_FACE, items: WIDE_ITEMS, cols: 4, rows: 27, cellW: 1024, cellH: 113 },
};
/** Atlas cell for flap k's front (top half of character k) or back (bottom half of character k + 1). */
const cellOf = (set, k, back) => { const i = back ? FLAPS + k : k; return [(i % set.cols) / set.cols, 1 - (Math.floor(i / set.cols) + 1) / set.rows]; };

async function flapAtlas(set) {
  const { cols: COLS, rows: ROWS, cellW: CELL_W, cellH: CELL_H, flap, face, items } = set;
  try { await document.fonts.load('100px "League Gothic"'); } catch { /* fall back to the system font */ }
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL_W;
  canvas.height = ROWS * CELL_H;
  const ctx = canvas.getContext('2d');
  ctx.font = '100px "League Gothic", "Arial Narrow", sans-serif';
  const cap = ctx.measureText('H').actualBoundingBoxAscent || 72;
  const pxPerMm = CELL_H / flap.length;
  const capPx = face.letter * pxPerMm; // characters centred on the split
  const size = (100 * capPx) / cap;
  // Names longer than the face allows are squeezed sideways only.
  const maxPx = face.maxWidth ? face.maxWidth * (CELL_W / (flap.z1 - flap.z0)) : Infinity;
  // Symbol faces ('#name', drawn from set.icons' SVG) fill 70% of the face (set.iconScale), a wide one 94%;
  // '|divider' is a bar above the split.
  const pxX = CELL_W / (flap.z1 - flap.z0);
  const icons = {};
  await Promise.all([...new Set(items)].filter((item) => item.startsWith('#') && set.icons?.[item]).map(async (item) => {
    const svg = set.icons[item];
    const [, , vw, vh] = (svg.match(/viewBox="([^"]+)"/)?.[1] || '0 0 24 24').split(/\s+/).map(Number);
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${vw * 40}" height="${vh * 40}"`));
    await img.decode();
    const wide = /class="wide"/.test(svg);
    const box = Math.min((set.iconScale || 0.7) * (flap.z1 - flap.z0), 0.7 * 2 * flap.length);
    const w = wide ? 0.94 * (flap.z1 - flap.z0) : box * Math.min(1, vw / vh), h = wide ? (w * vh) / vw : box * Math.min(1, vh / vw);
    icons[item] = { img, w: w * pxX, h: h * pxPerMm };
  }));
  // set.art: a face's printed outlines (mm across the face from its left edge, and up from the split),
  // drawn in place of the text or icon; nested outlines alternate ink and flap (even-odd).
  const art = set.art || {};
  const draw = (i, item, back) => {
    const x = (i % COLS) * CELL_W, y = Math.floor(i / COLS) * CELL_H;
    const layout = faceLayout(back);
    const rowY = (v) => y + (1 - v) * CELL_H; // cell fraction from the bottom → canvas y
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, CELL_W, CELL_H);
    ctx.clip();
    ctx.fillStyle = '#141416';
    ctx.fillRect(x, y, CELL_W, CELL_H);
    if (item.startsWith('c:')) {
      // Colour from the split to the black band at the tip.
      const [v0, v1] = layout.colour;
      ctx.fillStyle = COLOURS[item.slice(2)];
      ctx.fillRect(x, rowY(v1), CELL_W, rowY(v0) - rowY(v1));
    } else if (art[item]) {
      ctx.fillStyle = '#f1eee6';
      ctx.beginPath();
      for (const c of art[item]) c.forEach(([px, py], j) => ctx[j ? 'lineTo' : 'moveTo'](x + px * pxX, rowY(layout.split) - py * pxPerMm));
      ctx.fill('evenodd');
    } else if (icons[item]) {
      const { img, w, h } = icons[item];
      ctx.drawImage(img, x + (CELL_W - w) / 2, rowY(layout.split) - h / 2, w, h);
    } else if (item === '|divider') {
      // As printed: a bar 10 mm thick centred on the split, edge to edge across the face.
      ctx.fillStyle = '#f1eee6';
      const h = 10 * pxPerMm;
      ctx.fillRect(x, rowY(layout.split) - h / 2, CELL_W, h);
    } else if (item && !item.startsWith('#') && item !== '@open') {
      ctx.fillStyle = '#f1eee6';
      ctx.font = size + 'px "League Gothic", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const squeeze = Math.min(1, maxPx / ctx.measureText(item).width);
      ctx.translate(x + CELL_W / 2, rowY(layout.split) + capPx / 2);
      ctx.scale(squeeze, 1);
      ctx.fillText(item, 0, 0);
    }
    ctx.restore();
  };
  items.forEach((item, k) => { draw(k, item, false); draw(FLAPS + k, items[(k + 1) % FLAPS], true); });
  draw(2 * FLAPS, '', false); // the plain cell
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Keep the part of an [x, z] polygon on one side of z = at (side +1: z >= at, -1: z <= at). */
function clipZ(points, at, side) {
  return clipX(points.map(([x, z]) => [z, x]), at, side).map(([z, x]) => [x, z]);
}
/** The same [x, z] polygon with a point added wherever an edge crosses one of the z values. */
function densifyZ(points, zs) {
  const out = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    out.push(p);
    const cross = zs.filter((z) => (z - p[1]) * (z - q[1]) < 0).sort((a, b) => (q[1] > p[1] ? a - b : b - a));
    for (const z of cross) out.push([p[0] + ((z - p[1]) / (q[1] - p[1])) * (q[0] - p[0]), z]);
  });
  return out;
}

/**
 * One flap: hinge at the origin, its length along +x, its width along z, 0.48 thick along y. A wide flap
 * also has its knuckle at the middle: the hinge edge steps back there, and a slot clears the drum-ring.
 */
function flapGeometry(F = FLAP) {
  const { t, tail, length, neck, z0, z1, neckZ0, neckZ1, tabZ0 = 7.9, tabZ1 = 39.9, knuckle } = F;
  const tip = length - tail;
  // Outline in (x = along the flap, z = across): tabs at the hinge, a narrow neck, the full face.
  const outline = [
    [-tail, neckZ0 + 0.5], [-0.4, neckZ0], [-0.4, tabZ0], [0.4, tabZ0], [0.4, neckZ0], [neck - tail, neckZ0],
    [neck - tail, z0 + 0.5], [neck - tail + 0.5, z0], [tip - 0.5, z0], [tip, z0 + 0.5], [tip, z1 - 0.5], [tip - 0.5, z1],
    [neck - tail + 0.5, z1], [neck - tail, z1 - 0.5], [neck - tail, neckZ1], [0.4, neckZ1], [0.4, tabZ1], [-0.4, tabZ1], [-0.4, neckZ1],
    [-tail, neckZ1 - 0.5],
  ];
  const holes = [];
  if (knuckle) {
    const k = knuckle;
    outline.push([-tail, k.z1], [-tail + k.edge, k.z1], [-tail + k.edge, k.z0], [-tail, k.z0]);
    holes.push([[k.slot[0], k.z0], [k.slot[0], k.z1], [k.slot[1], k.z1], [k.slot[1], k.z0]]);
  }
  // The faces as triangles, each three [x, z] points. A flap bends along its length while it goes in
  // (see bendFlaps), so its outline gets points every few mm along z and its faces are built in bands
  // across it (kept clear of a wide flap's knuckle slot).
  let edgeOutline = outline;
  const faces = [];
  const triangulate = (poly, hs) => {
    const pts = [...poly, ...hs.flat()];
    for (const ids of THREE.ShapeUtils.triangulateShape(poly.map(v2), hs.map((h) => h.map(v2)))) faces.push(ids.map((i) => pts[i]));
  };
  if (F.bow) {
    const cuts = [];
    const clear = (z) => !knuckle || z <= knuckle.z0 - 0.3 || z >= knuckle.z1 + 0.3;
    for (let z = Math.min(z0, F.tabZ0 ?? 7.9); z < z1; z += F.bandStep) if (clear(z)) cuts.push(z);
    if (knuckle) cuts.push(knuckle.z0 - 0.3, knuckle.z1 + 0.3);
    cuts.push(z1, F.tabZ1 ?? 39.9);
    const bands = [...new Set(cuts)].sort((a, b) => a - b);
    edgeOutline = densifyZ(outline, bands);
    for (let i = 0; i + 1 < bands.length; i++) {
      const [za, zb] = [bands[i], bands[i + 1]];
      const poly = clipZ(clipZ(edgeOutline, za, 1), zb, -1);
      if (poly.length >= 3) triangulate(poly, holes.filter((h) => h.every(([, z]) => z >= za && z <= zb)));
    }
  } else {
    triangulate(outline, holes);
  }
  const pos = [], nrm = [], uv = [];
  const groups = [];
  const inset = (s) => 0.012 + 0.976 * s; // keep clear of the neighbouring atlas cells
  const u = (z) => inset((z1 - z) / (z1 - z0));
  // One triangle, wound so it faces along n.
  const tri = (ps, n, qs) => {
    const [a, b, c] = ps.map((p) => new THREE.Vector3(...p));
    const facing = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).dot(new THREE.Vector3(...n));
    const order = facing >= 0 ? [0, 1, 2] : [0, 2, 1];
    for (const i of order) { pos.push(...ps[i]); nrm.push(...n); uv.push(...qs[i]); }
  };
  // Front (y = -t/2, facing the viewer while the flap stands): up the cell is toward the tip.
  let start = 0;
  for (const f of faces) {
    tri(f.map(([x, z]) => [x, -t / 2, z]), [0, -1, 0], f.map(([x, z]) => [u(z), inset((x + tail) / length)]));
  }
  groups.push([start, pos.length / 3 - start, 0]); start = pos.length / 3;
  // Back (y = +t/2, facing the viewer once the flap hangs): up the cell is toward the hinge.
  for (const f of faces) {
    tri(f.map(([x, z]) => [x, t / 2, z]), [0, 1, 0], f.map(([x, z]) => [u(z), inset((tip - x) / length)]));
  }
  groups.push([start, pos.length / 3 - start, 1]); start = pos.length / 3;
  // Edges, facing outward from the outline's centre line.
  const mid = new THREE.Vector2((tip - tail) / 2, (z0 + z1) / 2);
  for (let i = 0; i < edgeOutline.length; i++) {
    const [xa, za] = edgeOutline[i], [xb, zb] = edgeOutline[(i + 1) % edgeOutline.length];
    let n = new THREE.Vector3(zb - za, 0, -(xb - xa)).normalize();
    if (n.x * ((xa + xb) / 2 - mid.x) + n.z * ((za + zb) / 2 - mid.y) < 0) n = n.negate();
    const nn = [n.x, n.y, n.z], q = [[0, 0], [0, 0], [0, 0]];
    tri([[xa, -t / 2, za], [xb, -t / 2, zb], [xb, t / 2, zb]], nn, q);
    tri([[xa, -t / 2, za], [xb, t / 2, zb], [xa, t / 2, za]], nn, q);
  }
  // The slot's walls face into it.
  for (const h of holes) {
    const cx = (h[0][0] + h[2][0]) / 2, cz = (h[0][1] + h[2][1]) / 2;
    h.forEach(([xa, za], i) => {
      const [xb, zb] = h[(i + 1) % h.length];
      let n = new THREE.Vector3(zb - za, 0, -(xb - xa)).normalize();
      if (n.x * (cx - (xa + xb) / 2) + n.z * (cz - (za + zb) / 2) < 0) n = n.negate();
      const nn = [n.x, n.y, n.z], q = [[0, 0], [0, 0], [0, 0]];
      tri([[xa, -t / 2, za], [xb, -t / 2, zb], [xb, t / 2, zb]], nn, q);
      tri([[xa, -t / 2, za], [xb, t / 2, zb], [xa, t / 2, za]], nn, q);
    });
  }
  groups.push([start, pos.length / 3 - start, 2]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  for (const [s, c, mi] of groups) geometry.addGroup(s, c, mi);
  return geometry;
}

/**
 * A flap bends while it goes in (see flapPose and wideFlapPose). Per flap: aLiftDir (xy), the way off the
 * drum in the flap's own axes; aLift, how far it is raised by tilting the whole flap from the near end
 * (x), by bending its far half up from the middle (y, wide flaps), and how high it is bowed (z): an arch
 * out of its face over the stretch in flap.bow, whose ends draw in as it rises. The declarations go in
 * before main(), so they don't depend on what else is put after #include <common>.
 */
function bendFlaps(shader, flap) {
  if (!flap.bow) return;
  const mid = flap.knuckle ? (flap.knuckle.z0 + flap.knuckle.z1) / 2 : (flap.z0 + flap.z1) / 2;
  shader.uniforms.uFlapZ = { value: new THREE.Vector3(flap.z0, mid, flap.z1) };
  shader.uniforms.uBow = { value: new THREE.Vector4(flap.bow.z0, flap.bow.z1, flap.bow.anchor, flap.bow.side) };
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute vec2 aLiftDir;\nattribute vec3 aLift;\nuniform vec3 uFlapZ;\nuniform vec4 uBow;\nvoid main() {')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  // Tilt (whole flap, from the near end) and bend (far half, from the middle): off the drum.
  float u = clamp((position.z - uFlapZ.y) / (uFlapZ.z - uFlapZ.y), 0.0, 1.0);
  transformed.xy += aLiftDir * (aLift.x * (position.z - uFlapZ.x) / (uFlapZ.z - uFlapZ.x) + aLift.y * u);
  // Bow: an arch over the bowing stretch, out of the flap's face (toward uBow.w: +1 its back, -1 its
  // front); its ends draw in toward the anchor by the length the arch takes up, about (pi h)^2 / 4L.
  float bowLen = uBow.y - uBow.x;
  float zc = clamp(position.z, uBow.x, uBow.y);
  transformed.z -= (zc - uBow.z) * PI * PI * aLift.z * aLift.z / (4.0 * bowLen * bowLen);
  transformed.y += uBow.w * aLift.z * sin(PI * (zc - uBow.x) / bowLen);`);
}

/** A face material that reads its atlas cell from a per-flap attribute. */
function atlasMaterial(map, attribute, set) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    bendFlaps(shader, set.flap);
    shader.uniforms.uCell = { value: new THREE.Vector2(1 / set.cols, 1 / set.rows) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 ${attribute};\nuniform vec2 uCell;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = uv * uCell + ${attribute};`);
  };
  material.customProgramCacheKey = () => 'flap-' + attribute + '-' + set.cols + 'x' + set.rows;
  return material;
}

async function buildFlaps(m, set = FLAP_SETS[33]) {
  const geometry = flapGeometry(set.flap);
  const front = new Float32Array(FLAPS * 2), back = new Float32Array(FLAPS * 2);
  for (let k = 0; k < FLAPS; k++) {
    front.set(cellOf(set, k, false), k * 2);
    back.set(cellOf(set, k, true), k * 2);
  }
  geometry.setAttribute('aFront', new THREE.InstancedBufferAttribute(front, 2));
  geometry.setAttribute('aBack', new THREE.InstancedBufferAttribute(back, 2));
  let edge = m.flapEdge;
  if (set.flap.bow) {
    geometry.setAttribute('aLiftDir', new THREE.InstancedBufferAttribute(new Float32Array(FLAPS * 2), 2).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aLift', new THREE.InstancedBufferAttribute(new Float32Array(FLAPS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    edge = m.flapEdge.clone();
    edge.onBeforeCompile = (shader) => bendFlaps(shader, set.flap);
    edge.customProgramCacheKey = () => 'flap-edge-bend';
  }
  const atlas = await flapAtlas(set);
  const flaps = new THREE.InstancedMesh(geometry, [atlasMaterial(atlas, 'aFront', set), atlasMaterial(atlas, 'aBack', set), edge], FLAPS);
  flaps.castShadow = true;
  flaps.receiveShadow = true;
  flaps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flaps.frustumCulled = false;
  flaps.userData.flapSet = set;
  return flaps;
}

/**
 * Which flaps show their printing: `front(k)` and `back(k)` say whether flap k's front and back keep
 * theirs; the rest are plain black (the atlas's plain cell), so the printing of flaps standing behind the
 * showing one, or hanging behind the one under it, never peeks out.
 */
export function showFaces(flaps, front, back) {
  const set = flaps.userData.flapSet, plain = cellOf(set, FLAPS, true); // cell 2 x FLAPS
  for (const [name, shown, isBack] of [['aFront', front, false], ['aBack', back, true]]) {
    const attr = flaps.geometry.getAttribute(name);
    let changed = false;
    for (let k = 0; k < FLAPS; k++) {
      const [u, v] = shown(k) ? cellOf(set, k, isBack) : plain;
      if (attr.getX(k) !== u || attr.getY(k) !== v) { attr.setXY(k, u, v); changed = true; }
    }
    if (changed) attr.needsUpdate = true;
  }
}
/** At rest, the faces that show: the showing flap s's front and the next one's, and the backs of the
 * flap hanging under s and of s itself (as it falls). */
export const restingFaces = (s) => ({
  front: (k) => k === s || k === (s + 1) % FLAPS,
  back: (k) => k === s || k === (s + FLAPS - 1) % FLAPS,
});

/** Show the drum (with its flange or drum-near and drum-ring), the socket cap, the retainer and the wall plate in the enclosure's colour. */
export function inEnclosureColour(materials) {
  for (const id of ['plate', 'drum', 'flange', 'retainer', 'cap']) materials[id].color.copy(materials.enclosure.color);
}

// ---- N20 gear motor with its encoder ---------------------------------------------------------------
function buildMotor(m) {
  const bin = new Bin();
  // Encoder: a Ø9.2 magnet disc on the motor's back shaft, a small board with two hall chips, and its
  // six-pin connector pointing back toward the module board.
  bin.add(m.chip, zCyl(4.6, 0.8, 2.6, 0, 40));
  bin.add(m.steel, zCyl(0.5, 0.6, 0.8, 0, 12));
  bin.add(m.encoderPcb, boxGeo(-13.5, -6, 5.6, 5, 6, 6.6));
  bin.add(m.chip, boxGeo(-4.2, 3.6, 4.7, -1.8, 5.2, 5.6));
  bin.add(m.chip, boxGeo(-4.2, -5.2, 4.7, -1.8, -3.6, 5.6));
  bin.add(m.jst, boxGeo(-13.5, -5.25, 2.1, -8.5, 5.25, 5.6));
  for (let i = 0; i < 6; i++) bin.add(m.gold, boxGeo(-13.6, -3.75 + i * 1.5 - 0.25, 3.5, -12.8, -3.75 + i * 1.5 + 0.25, 4.0));
  // Motor can: Ø12 with two flats 10 apart.
  const can = arc(0, 0, 6, 33.6, 146.4, 16).concat(arc(0, 0, 6, 213.6, 326.4, 16));
  bin.add(m.steel, prism(can, 6.8, 21.9, [], 0.3));
  bin.add(m.brass, zCyl(2.5, 5.7, 6.8, 0, 24)); // rear bearing
  bin.add(m.copper, boxGeo(-0.75, 3.5, 5, 0.75, 4, 6.8));
  bin.add(m.copper, boxGeo(-0.75, -4, 5, 0.75, -3.5, 6.8));
  // Gearbox: three plates on four posts with the gear train between them.
  for (const [z0, z1] of [[21.9, 22.7], [25.15, 25.95], [30.13, 30.93]]) bin.add(m.steel, boxGeo(-5, -6, z0, 5, 6, z1));
  for (const [x, y] of [[2.8, -3.8], [-2.8, 3.8], [2.8, 3.8], [-2.8, -3.8]]) bin.add(m.steel, zCyl(0.6, 22.7, 30.13, 0, 12).translate(x, y, 0));
  const gear = (r, teeth, z0, z1, x = 0, y = 0) => {
    const pts = [];
    for (let i = 0; i < teeth * 2; i++) { const a = (i / (teeth * 2)) * 360; pts.push([x + (i % 2 ? r : r * 0.86) * Math.cos(deg(a)), y + (i % 2 ? r : r * 0.86) * Math.sin(deg(a))]); }
    return prism(pts, z0, z1);
  };
  bin.add(m.brass, gear(2.9, 18, 26.2, 27.0));
  bin.add(m.brass, gear(1.9, 12, 23.2, 24.0, 2.0, -0.5));
  bin.add(m.brass, gear(2.6, 16, 23.8, 24.6, -1.4, 2.6));
  bin.add(m.brass, gear(1.4, 10, 27.4, 28.2, -1.0, -3.0));
  bin.add(m.brass, gear(2.97, 20, 28.5, 30.0));
  bin.add(m.brass, zCyl(2, 30.93, 31.73, 0, 24)); // output bearing
  // Ø3 output shaft with its D flat, into the drum's far hub.
  bin.add(m.steel, prism(arc(0, 0, 1.5, -41.8, 221.8, 20), 30, 41.1));
  return bin.build();
}

// ---- hall sensor, retainer bar -----------------------------------------------------------------
function buildHall(m) {
  const g = new THREE.Group();
  const x = HALL.r * Math.cos(HALL.theta), y = HALL.r * Math.sin(HALL.theta);
  // A3144 in its TO-92S body: 4 × 3 × 1.5, flat face toward the magnet, leads running back in the channel.
  const body = mesh(prism([[0, -2], [2.4, -2], [3, -1.4], [3, 1.4], [2.4, 2], [0, 2]], 4.67, 6.21), m.hall);
  body.position.set(x - 1.5, y, 0);
  g.add(body);
  const bin = new Bin();
  for (const dy of [-1.27, 0, 1.27]) bin.add(m.steel, boxGeo(x - 1.5 - 3.5, y + dy - 0.2, 5.25, x - 1.5, y + dy + 0.2, 5.65));
  g.add(bin.build());
  g.userData.body = body;
  return g;
}

/**
 * The retainer: a strap over the motor with the two countersunk M3 holes, and two thin arms that close the
 * motor's wire slot and the hall leads' channel from outside (the wall's rib between them sits in the gap).
 * The arms' ends follow the board bay's curve (r 33.5). The strap is cut back where the motor's connector
 * sits, and a block with rounded edges stands into the leads' channel beside the hall sensor's pocket.
 */
function buildRetainer(m) {
  const g = new THREE.Group();
  const add = (geometry) => g.add(mesh(geometry, m.retainer));
  const upperArm = arc(0, 0, 33.5, 169.68, 190.32, 10), lowerArm = arc(0, 0, 33.5, 194.31, 211.65, 10);
  const plate = [[-5.67, -27.58], [-5.67, 16.15], [-13.37, 16.15], [-13.37, 6], ...upperArm, [-13.37, -6], [-13.37, -8.28], ...lowerArm, [-13.37, -17.58], [-13.37, -27.58]];
  // Countersinks: Ø3.4 holes opening to about Ø6.6 at the outer face.
  add(prism(plate, 0.25, 1.0, SCREW_AT.map(([x, y]) => circle(x, y, 3.1, 24)), 0.12));
  add(prism([[-13.37, -8.28], ...lowerArm, [-13.37, -17.58]], 1.0, 1.4));
  add(prism([[-5.67, -27.58], [-5.67, 16.15], [-13.37, 16.15], [-13.37, 6], [-8.2, 6], [-8.2, -6], [-13.37, -6], [-13.37, -27.58]], 1.0, 2.0,
    SCREW_AT.map(([x, y]) => circle(x, y, 1.7, 20))));
  add(prism([[-13.37, -8.28], [-13.37, -17.68], [-11.95, -17.68], [-5.67, -15.48], [-5.67, -10.48], [-11.95, -8.28]], 2.0, 4.0, [], 0.6));
  // The countersinks' cones, between the Ø6.2 opening and the Ø3.4 hole.
  for (const [x, y] of SCREW_AT) {
    const cone = new THREE.CylinderGeometry(1.7, 3.1, 1.41, 24, 1, true).rotateX(-Math.PI / 2).translate(x, y, 0.25 + 1.41 / 2);
    add(cone);
  }
  return g;
}

// ---- module board ---------------------------------------------------------------------------------
// Parts by footprint: [length along x, width, height, body material, leads per long side, pitch].
const PARTS = {
  c0603: [1.6, 0.8, 0.45, 'capTan'], r0603: [1.6, 0.8, 0.45, 'chip'], led0603: [1.6, 0.8, 0.5, 'led'], r1206: [3.2, 1.6, 0.55, 'chip'],
  sot23: [2.9, 1.3, 1.0, 'chip'], sot89: [4.5, 2.5, 1.5, 'chip'], sod123: [2.7, 1.6, 1.1, 'chip'], sma: [4.3, 2.6, 2.1, 'chip'],
  f1812: [4.5, 3.2, 1.0, 'capTan'], soic8: [4.9, 3.9, 1.5, 'chip', 4, 1.27], tssop20: [6.5, 4.4, 1.1, 'chip', 10, 0.65], htsop8: [4.9, 3.9, 1.2, 'chip', 4, 1.27],
};

// The board's two faces, drawn from its KiCad layout (module-board-art.js): solder mask over copper tracks
// and pours, gold pads, vias and silkscreen. The back is drawn as seen from behind.
const ART_PX = 14; // pixels per mm
function artBounds() {
  const xs = ART.outline.map((p) => p[0]), ys = ART.outline.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
function boardFace(sideName) {
  const b = artBounds(), back = sideName === 'B', side = ART[sideName];
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((b.x1 - b.x0) * ART_PX);
  canvas.height = Math.ceil((b.y1 - b.y0) * ART_PX);
  const c = canvas.getContext('2d');
  c.fillStyle = '#17603a';
  c.fillRect(0, 0, canvas.width, canvas.height);
  // KiCad mm → canvas pixels (mirrored for the back).
  c.setTransform(back ? -ART_PX : ART_PX, 0, 0, ART_PX, back ? b.x1 * ART_PX : -b.x0 * ART_PX, -b.y0 * ART_PX);
  const poly = (pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  c.fillStyle = '#21774a'; // copper under the mask
  for (const p of side.pours) { poly(p); c.fill(); }
  c.strokeStyle = '#2a8754';
  c.lineCap = 'round';
  for (const [x0, y0, x1, y1, w] of side.tracks) { c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  for (const [x, y, size, drill] of ART.vias) {
    c.fillStyle = '#2a8754'; c.beginPath(); c.arc(x, y, size / 2, 0, tau); c.fill();
    c.fillStyle = '#0e2a1a'; c.beginPath(); c.arc(x, y, drill / 2, 0, tau); c.fill();
  }
  for (const [x, y, w, h, a, kind, drill] of side.pads) {
    c.save();
    c.translate(x, y);
    c.rotate((-a * Math.PI) / 180);
    c.fillStyle = '#d6b25a';
    c.beginPath();
    if (kind === 'c') c.arc(0, 0, w / 2, 0, tau);
    else if (kind === 'r') c.rect(-w / 2, -h / 2, w, h);
    else c.roundRect(-w / 2, -h / 2, w, h, kind === 'o' ? Math.min(w, h) / 2 : Math.min(w, h) * 0.25);
    c.fill();
    if (drill) { c.fillStyle = '#1a1a1a'; c.beginPath(); c.arc(0, 0, drill / 2, 0, tau); c.fill(); }
    c.restore();
  }
  c.strokeStyle = c.fillStyle = '#eef1ea';
  c.lineCap = 'round';
  for (const g of side.silk) {
    c.lineWidth = g.w;
    if (g.circle) { const [x, y, r] = g.circle; c.beginPath(); c.arc(x, y, r, 0, tau); if (g.fill) c.fill(); else c.stroke(); continue; }
    c.beginPath();
    g.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (g.fill) { c.closePath(); c.fill(); } else c.stroke();
  }
  // Text reads normally on both faces, so it is drawn without the mirror.
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const t of side.text) {
    const px = back ? (b.x1 - t.x) * ART_PX : (t.x - b.x0) * ART_PX, py = (t.y - b.y0) * ART_PX;
    c.setTransform(1, 0, 0, 1, px, py);
    c.rotate(((back ? 1 : -1) * t.a * Math.PI) / 180);
    c.font = `500 ${(t.h * ART_PX) / 0.72}px "IBM Plex Mono", monospace`;
    c.fillText(t.s, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** One face of the board as a flat outline, its texture mapped from KiCad mm (mirrored for the back). */
function boardFaceGeometry(back) {
  const b = artBounds();
  const geometry = new THREE.ShapeGeometry(new THREE.Shape(ART.outline.map(([x, y]) => new THREE.Vector2(x, -y))));
  const pos = geometry.attributes.position, uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = pos.getY(i);
    uv.setXY(i, back ? (b.x1 - u) / (b.x1 - b.x0) : (u - b.x0) / (b.x1 - b.x0), 1 - (-v - b.y0) / (b.y1 - b.y0));
    pos.setZ(i, back ? -BOARD.t - 0.01 : 0.01);
  }
  if (back) {
    const index = geometry.index.array;
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }
  geometry.computeVertexNormals();
  return geometry;
}

// With `pieces`, each component is its own group, named by its reference, its place on the board in
// userData.at (board-local), so a film can put them on one by one.
function buildBoard(m, pieces = false) {
  // Board-local: u right, v up (KiCad y negated), w out of the parts face, mapped into the module so the
  // parts face the flaps and the J1 header sticks out through the motor wall's side.
  const g = new THREE.Group();
  g.matrixAutoUpdate = false;
  const inner = new THREE.Group();
  inner.matrix.set(0, 0, 1, BOARD.x, 0, 1, 0, BOARD.top, -1, 0, 0, BOARD.zMotor, 0, 0, 0, 1);
  inner.matrixAutoUpdate = false;
  g.add(inner);
  // The board's real outline: 32 wide, with the chain connectors' ears at the top (39.6 across) and the
  // notch the board screw passes through.
  const outline = new THREE.Shape(ART.outline.map(([x, y]) => new THREE.Vector2(x, -y)));
  inner.add(mesh(new THREE.ExtrudeGeometry(outline, { depth: BOARD.t, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -BOARD.t), m.pcbEdge));
  for (const back of [false, true]) {
    const face = new THREE.MeshStandardMaterial({ map: boardFace(back ? 'B' : 'F'), roughness: 0.42, metalness: 0 });
    inner.add(mesh(boardFaceGeometry(back), face, false));
  }
  const all = new Bin();
  const place = (geometry, x, y, rot) => geometry.rotateZ((rot * Math.PI) / 180).translate(x, -y, 0);
  for (const [ref, kind, x, y, rot] of FOOTPRINTS) {
    const p = PARTS[kind], bin = pieces ? new Bin() : all;
    const own = (group) => { group.name = ref; group.userData.at = [x, -y, 0]; inner.add(group); };
    if (p) {
      const [l, w, h, mat, leads, pitch] = p;
      bin.add(m[mat], place(new THREE.BoxGeometry(l, w, h).translate(0, 0, h / 2 + (leads ? 0.1 : 0)), x, y, rot));
      if (!leads && (kind[0] === 'c' || kind[0] === 'r' || kind.startsWith('led') || kind === 'f1812')) {
        for (const s of [-1, 1]) bin.add(m.steel, place(new THREE.BoxGeometry(0.3, w, h + 0.02).translate(s * (l / 2 - 0.15), 0, h / 2), x, y, rot));
      }
      if (leads) {
        for (let i = 0; i < leads; i++) {
          const lx = (i - (leads - 1) / 2) * pitch;
          for (const s of [-1, 1]) bin.add(m.steel, place(new THREE.BoxGeometry(Math.min(0.4, pitch * 0.5), 0.9, 0.18).translate(lx, s * (w / 2 + 0.35), 0.35), x, y, rot));
        }
      }
      if (kind === 'sot23' || kind === 'sot89' || kind === 'sma' || kind === 'sod123') {
        for (const s of [-1, 1]) bin.add(m.steel, place(new THREE.BoxGeometry(0.5, 0.5, 0.15).translate(s * (l / 2 + 0.2), 0, 0.1), x, y, rot));
      }
    } else if (kind === 'elec63') {
      bin.add(m.chip, place(new THREE.BoxGeometry(6.6, 6.6, 1.0).translate(0, 0, 0.5), x, y, rot));
      bin.add(m.alu, place(new THREE.CylinderGeometry(3.15, 3.15, 4.4, 36).rotateX(Math.PI / 2).translate(0, 0, 3.2), x, y, rot));
      bin.add(m.sleeve, place(new THREE.CylinderGeometry(3.2, 3.2, 4.2, 36, 1, true, 0.4, 1.2).rotateX(Math.PI / 2).translate(0, 0, 3.2), x, y, rot));
    } else if (kind === 'header5' || kind === 'socket5') {
      const male = kind === 'header5';
      // 1 × 5 at 2.54, right-angle, lying on the board: J1's pins reach through the motor wall into the
      // next module's J2 socket. Each is its own group, named J1 or J2, so a viewer can pick it out.
      const [b0, b1] = male ? [1.5, 4.0] : [-1.3, -9.8];
      const bin = new Bin();
      bin.add(m.header, new THREE.BoxGeometry(Math.abs(b1 - b0), 12.7, 2.54).translate(x + (b0 + b1) / 2, -(y + 5.08), 1.27));
      for (let i = 0; i < 5; i++) {
        const py = -(y + i * 2.54);
        if (male) {
          bin.add(m.gold, new THREE.BoxGeometry(0.64, 0.64, 1.6).translate(x, py, 0.8));
          bin.add(m.gold, new THREE.BoxGeometry(10.5, 0.64, 0.64).translate(x + 5.0, py, 1.27));
        } else {
          bin.add(m.hole, new THREE.PlaneGeometry(1.0, 1.0).rotateY(-Math.PI / 2).translate(x + b1 - 0.01, py, 1.27));
          bin.add(m.gold, new THREE.BoxGeometry(0.64, 0.64, 1.6).translate(x, py, 0.8));
        }
      }
      own(bin.build());
      continue;
    } else if (kind === 'zh6' || kind === 'ph3') {
      const [l, w, h, n, pitch] = kind === 'zh6' ? [10.5, 3.5, 4.5, 6, 1.5] : [8, 4.5, 6, 3, 2];
      const cx = x + ((n - 1) * pitch) / 2;
      bin.add(m.jst, new THREE.BoxGeometry(l, w, h).translate(cx, -y, h / 2));
      for (let i = 0; i < n; i++) bin.add(m.hole, new THREE.PlaneGeometry(pitch * 0.6, w * 0.45).translate(x + i * pitch, -y - 0.3, h + 0.01));
    }
    if (pieces) own(bin.build());
  }
  inner.add(all.build());
  return g;
}

// ---- wall plate ----------------------------------------------------------------------------------
// The wall plate's two dovetail grooves take the enclosure's rails. Each has teeth (the dovetail's lips,
// gripping the rail) over half the plate's length and is open over the other half, the other way round in
// each: the lower groove grips at the motor end, the upper at the far end. Slid half a plate's length the
// rails sit in the open halves, and the enclosure comes straight off. A small latch sits by the lower
// groove at the far end. From the CAD (sf-1u-52-parts, wall-plate).
export const PLATE = {
  lowerTeeth: [[-51.25, -20.3], [-50.21, -20.3], [-47.95, -22.56], [-47.95, 13.37], [-48.53, 13.95], [-51.25, 13.95], [-51.25, 30.9],
    [-48.53, 30.9], [-47.95, 31.48], [-47.95, 34.05], [-53.75, 34.05], [-53.75, -40.4], [-47.95, -40.4], [-47.95, -34.99],
    [-50.21, -37.25], [-51.25, -37.25]],
  upperTeeth: [[-48.53, -37.25], [-51.25, -37.25], [-51.25, -20.3], [-48.53, -20.3], [-47.95, -19.72], [-47.95, -15], [-50.05, -15],
    [-50.05, -9], [-47.95, -9], [-47.95, 16.21], [-50.21, 13.95], [-51.25, 13.95], [-51.25, 30.9], [-50.21, 30.9], [-47.95, 28.64],
    [-47.95, 34.05], [-53.75, 34.05], [-53.75, -40.4], [-47.95, -40.4], [-47.95, -37.83]],
  latch: rect(-48.75, -14, -47.95, -10),
  split: 22.65, // where the teeth change grooves
  // The far end (z 38.9 to 42) has a notch across the middle for the next plate's key.
  farEnd: [
    [[-47.95, 1.6], [-47.95, 16.21], [-50.21, 13.95], [-51.25, 13.95], [-51.25, 30.9], [-50.21, 30.9], [-47.95, 28.64], [-47.95, 34.05], [-53.75, 34.05], [-53.75, 1.6]],
    [[-48.53, -37.25], [-51.25, -37.25], [-51.25, -20.3], [-48.53, -20.3], [-47.95, -19.72], [-47.95, -6.6], [-53.75, -6.6], [-53.75, -40.4], [-47.95, -40.4], [-47.95, -37.83]],
  ],
};
// The plate's two wall screws: [y, z], heads in the face toward the enclosure.
const PLATE_SCREWS = [[3.5, 30], [-8.5, 10]];
const plateScrews = (m) => screws(m, PLATE_SCREWS.map(([y, z]) => [[-48, y, z], [-1, 0, 0]]), 18, { wood: true });
function buildPlate(m, withScrews = false) {
  const g = new THREE.Group();
  // Slab behind the enclosure, the module's full length, with the two grooves (see PLATE); a key at the
  // motor end and a notch at the far end, so plates side by side lock together.
  // Square-edged, so the sections meet without a seam.
  g.add(mesh(prism(PLATE.lowerTeeth, 1.1, PLATE.split), m.plate));
  g.add(mesh(prism(PLATE.upperTeeth, PLATE.split, 38.9), m.plate));
  g.add(mesh(prism(PLATE.latch, PLATE.split, 38.9), m.plate));
  for (const part of PLATE.farEnd) g.add(mesh(prism(part, 38.9, 42), m.plate));
  g.add(mesh(boxGeo(-53.8, -6.5, -1.9, -48, 1.5, 1.1), m.plate));
  // Countersunk holes right through the plate for its two wall screws (see PLATE_SCREWS).
  drill(g, PLATE_SCREWS.map(([y, z]) => ({ at: [-47.95, y, z], axis: [-1, 0, 0], sink: 3.0, sinkDepth: 1.7, bore: 1.7, depth: 8 })));
  if (withScrews) g.add(plateScrews(m));
  return g;
}

// ---- wires ---------------------------------------------------------------------------------------
/** A wire's tube along its centre line (see wirePaths in module-data.js). */
export function wireGeometry(path) {
  const curve = new THREE.CatmullRomCurve3(path.points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return new THREE.TubeGeometry(curve, 72, path.radius, 8, false);
}
const wireMaterials = new Map();
export const wireMaterial = (colour) => wireMaterials.get(colour)
  || wireMaterials.set(colour, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.45 })).get(colour);

/** A plug's housing on the end of a cable: JST ZH 6 (J3) or PH 3 (J5), seated on the wires' ends. */
export function plugGeometry(ref) {
  const c = CONNECTORS[ref];
  const zs = c.pins.map((p) => boardYZ(p.bx, p.by)[1]);
  const [y] = boardYZ(c.pins[0].bx, c.pins[0].by);
  const z0 = Math.min(...zs) - 1.2, z1 = Math.max(...zs) + 1.2;
  const x0 = BOARD.x + c.height - 2;
  return boxGeo(x0, y - (ref === 'J3' ? 1.4 : 2.0), z0, x0 + c.plug, y + (ref === 'J3' ? 1.4 : 2.0), z1);
}

function buildWires(m) {
  const g = new THREE.Group();
  // Assembled: both plugs seated, everything in place.
  for (const path of wirePaths()) g.add(mesh(wireGeometry(path), wireMaterial(path.colour)));
  for (const ref of ['J3', 'J5']) g.add(mesh(plugGeometry(ref), m.jst));
  return g;
}

// ---- assembly ------------------------------------------------------------------------------------
/**
 * Build every part. Returns the root group (design coordinates mapped into the scene: x → toward the
 * viewer, y → up, z → to the left) and the parts by id.
 */
export async function buildModule({ size = '33', faces, faceWidth, icons, iconScale, art, pieces, endCap } = {}) {
  const { extra } = SIZES[size];
  const m = makeMaterials();
  const root = new THREE.Group();
  // Design (x, y, z) -> scene (X, Y, Z) = (21 + extra/2 - z, y + 3, x + 13): the motor wall on the right seen
  // from the front, the window toward the viewer, the module centred on the origin.
  root.matrix.set(0, 0, -1, 21 + extra / 2, 0, 1, 0, 3, 1, 0, 0, 13, 0, 0, 0, 1);
  root.matrixAutoUpdate = false;

  const part = (id, object) => { const g = new THREE.Group(); g.name = id; g.add(object); root.add(g); return g; };
  const parts = {
    enclosure: part('enclosure', buildEnclosure(m, extra)),
    plate: part('plate', buildPlate(m)),
    retainer: part('retainer', buildRetainer(m)),
    retainerScrews: part('retainerScrews', screws(m, SCREW_AT.map(([x, y]) => [[x, y, 0.24], [0, 0, 1]]), 6)),
    nuts: part('nuts', buildNuts(m)),
    tabScrews: part('tabScrews', tabScrewGroup(m, TAB_SCREWS.filter(([, , dir]) => dir < 0))),
    tabScrewBottom: part('tabScrewBottom', tabScrewGroup(m, TAB_SCREWS.filter(([, , dir]) => dir > 0))),
    boardScrew: part('boardScrew', screws(m, [[[-47.96, BOARD_SCREW.y, BOARD_SCREW.z], [1, 0, 0]]], 8)),
    motor: part('motor', buildMotor(m)),
    hall: part('hall', buildHall(m)),
    board: part('board', buildBoard(m, pieces)),
    cap: part('cap', buildCap(m)),
    // On a wide module the drum-flange's place is drum-near's (the disc with the magnet), and the drum's is
    // drum-far's; the drum-ring and the end cap are its own.
    drumFlange: part('drumFlange', extra ? buildWideNear(m) : buildFlange(m)),
    rotor: part('rotor', new THREE.Group()),
    wires: part('wires', buildWires(m)),
  };
  if (extra) {
    parts.drumRing = part('drumRing', buildWideRing(m));
    parts.endCap = part('endCap', buildEndCap(m, extra));
    // Its three tab screws into the lugs at the far end: two from the top, one from below. Each screw is
    // a direct child, so the guide can turn it about its own axis.
    const tabScrewsAt = (list) => {
      const group = new THREE.Group();
      for (const [x, y, dir, length] of list) group.add(...screws(m, [[[x, y, 45.5 + extra], [0, dir, 0]]], length).children);
      return group;
    };
    parts.endCapScrews = part('endCapScrews', tabScrewsAt(TAB_SCREWS.filter(([, , dir]) => dir < 0)));
    parts.endCapScrewBottom = part('endCapScrewBottom', tabScrewsAt(TAB_SCREWS.filter(([, , dir]) => dir > 0)));
  }
  // `endCap`: a row of 33s closed at its far end by the same plate, without the peg (the motor shaft carries
  // the 33's drum) and flush against the rim.
  if (endCap && !extra) {
    const reach = SIZES[200].extra, cap = buildEndCap(m, reach, false);
    cap.position.z = 42 - (WIDE.endCap.z0 + 1.25);
    parts.endCap = part('endCap', cap);
  }
  // Wall plate screws travel with the plate.
  parts.plate.add(plateScrews(m));
  // Rotor: the drum turns; the flaps hang from its pins but lie according to gravity, so they sit beside it.
  const spin = extra ? buildWideFar(m) : buildDrum(m);
  // `faces` (52 texts, flap 0 first) replaces what the size's flaps normally show.
  const set = extra ? FLAP_SETS.wide : FLAP_SETS[33];
  // `faceWidth` (mm) squeezes longer faces sideways to fit, as on the league board's two-digit flaps.
  const face = faceWidth ? { ...set.face, maxWidth: faceWidth } : set.face;
  const flaps = await buildFlaps(m, faces ? { ...set, items: faces, face, icons, iconScale, art } : set);
  parts.rotor.add(spin, flaps);
  const flangeSpin = parts.drumFlange.children[0];
  const ringSpin = parts.drumRing?.children[0] || null;
  const magnet = flangeSpin.getObjectByName('magnet');
  return { root, parts, spin, flaps, flangeSpin, ringSpin, magnet, materials: m, size };
}

// For module-units.js, which builds the 1U to 6U from the same shapes and parts.
export {
  arc, circle, rect, prism, zCyl, boxGeo, drill, mesh, Bin, screws, lathe, pinHoles, lugWithHole as lugSolid,
  BODY, BAY, VOID, WALL_BAY, HALL_POCKET_EDGE, MOTOR_POCKET, SCREW_AT, trap, BOARD_SCREW,
  buildDrum, buildFlange, buildWideRing, buildCap, buildNuts, buildFlaps, buildMotor, buildHall, buildRetainer, buildBoard, buildWires, buildPlate, mark,
};
