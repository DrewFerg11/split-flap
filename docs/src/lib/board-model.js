// The Premier League board in 3D, built from the numbers in board-data.js and the modules in module-units.js. Every
// kind of part (board-data.js's INFO) is its own group, so it can be hidden, pulled away and picked. The rows repeat the
// same few modules, so a kind draws each of its shapes once per place it stands in (instances).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLATE, circle, rect, prism, zCyl, boxGeo, drill, mesh, makeMaterials, restingFaces } from './module-model.js';
import { buildUnit, unitFlaps, UNIT_SCREWS, VERSION } from './module-units.js';
import { FLAPS, STEP, PIN_R, REST, flapDirection, shownIndex } from './module-data.js';
import { WOOD, DEPTH, ROW, PLATES, PLATE_SCREWS, PLATE_END, WOOD_SCREW, RAIL, PLY, COVERS, REVEAL, BOX_WALL, CONTROLLER, PANEL, SPLICES, DIGITS, NAMES, HEADINGS, SCREENS, drillPlan } from './board-data.js';

// A module's own axes to the board's: x comes forward, y stays up, z goes left.
const TURN = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
/** Where a part of row `y` (the row's axis) that starts at `z` along it goes on the board. */
const placeAt = (y, z) => new THREE.Matrix4().makeTranslation(-z, y, WOOD).multiply(TURN);

/** Everything in an object as one geometry per material: [geometry, material]. */
function flatten(object) {
  object.updateMatrixWorld(true);
  const inverse = object.matrixWorld.clone().invert(), by = new Map();
  object.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const put = (material, geometry) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!g.hasAttribute('normal')) g.computeVertexNormals();
      if (!g.hasAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
      g.clearGroups();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
      if (!by.has(material)) by.set(material, []);
      by.get(material).push(g);
    };
    if (!Array.isArray(o.material)) { put(o.material, o.geometry); return; }
    const flat = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    for (const { start, count, materialIndex } of flat.groups) {
      const part = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(flat.attributes)) part.setAttribute(name, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize));
      put(o.material[materialIndex], part);
    }
  });
  return [...by].map(([material, list]) => [mergeGeometries(list, false), material]);
}
/** An [x, z] outline standing from y0 to y1. */
const upright = (outline, y0, y1, holes = []) => prism(outline.map(([x, z]) => [x, -z]), y0, y1, holes.map((h) => h.map(([x, z]) => [x, -z]))).rotateX(-Math.PI / 2);
/** A [z, y] outline (with holes) from x0 to x1. */
const across = (outline, x0, x1, holes = []) => prism(outline.map(([z, y]) => [-z, y]), x0, x1, holes.map((h) => h.map(([z, y]) => [-z, y]))).rotateY(Math.PI / 2);
const tube = (points, r, smooth = true) => {
  const at = points.map((p) => new THREE.Vector3(...p));
  const curve = smooth ? new THREE.CatmullRomCurve3(at, false, 'centripetal') : at.length > 2 ? at.reduce((path, p, i) => { if (i) path.add(new THREE.LineCurve3(at[i - 1], p)); return path; }, new THREE.CurvePath()) : new THREE.LineCurve3(...at);
  return new THREE.TubeGeometry(curve, Math.max(1, (points.length - 1) * (smooth ? 10 : 1)), r, 8, false);
};

/** A countersunk screw without its thread, for the hundreds here: head at the origin, pointing along -x. */
function plainScrew(m, length, axis) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(1.5, 3, 1.7, 16).translate(0, 0.85, 0), m.steel), mesh(new THREE.CylinderGeometry(1.45, 1.2, length - 1.7, 10).translate(0, 1.7 + (length - 1.7) / 2, 0), m.steel));
  g.add(mesh(new THREE.BoxGeometry(2.6, 0.12, 0.55), m.hole), mesh(new THREE.BoxGeometry(0.55, 0.12, 2.6), m.hole));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...axis));
  return g;
}
const at = (object, x, y, z) => { object.position.set(x, y, z); return object; };

/** The materials beside the modules' own. */
function boardMaterials() {
  const std = (color, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const m = makeMaterials();
  m.enclosure.color.set('#33363b');
  for (const id of ['drum', 'flange', 'retainer', 'cap']) m[id].color.copy(m.enclosure.color);
  return Object.assign(m, {
    plate: std('#7d828a', 0.8), rail: std('#a7abb1', 0.8), latch: std('#6b7078', 0.8), wood: std('#b48d5f', 0.85), woodEdge: std('#a07a4f', 0.9), wall: std('#c9c5bb', 0.95),
    printed: std('#1d1e20', 0.8), acrylic: std('#0c0c0e', 0.12), veneer: std('#6d4a2d', 0.6),
    red: std('#c8322b', 0.5), black: std('#19191b', 0.5), white: std('#ecebe6', 0.5), blue: std('#2f6fd6', 0.5), yellow: std('#f0c419', 0.5), green: std('#2e9e4f', 0.5),
    housing: std('#a92f2a', 0.6), plastic: std('#202226', 0.5), grey: std('#7f848b', 0.6), pcb: std('#17603a', 0.5), terminal: std('#2b8a57', 0.55), clear: std('#d9dde0', 0.2), glass: std('#05070a', 0.08),
    can: std('#c4c8ce', 0.35, 0.9), lit: new THREE.MeshStandardMaterial({ color: '#0b1a22', emissive: '#9fd8ef', emissiveIntensity: 0.9 }), orange: std('#e06a1f', 0.5),
  });
}

/** One row's wall plates: four module plates joined by two strips, and the latch past the end cap. */
function rowPlates(m) {
  const g = new THREE.Group(), add = (geometry) => g.add(mesh(geometry, m.plate));
  PLATES.forEach((z, i) => {
    if (i) { add(prism(PLATE.lowerTeeth, z + 1.1, z + PLATE.split)); if (i < 3) add(boxGeo(-53.75, -6.6, z - 3.1, -47.95, 1.6, z + 1.1)); } else {
      // The first plate has a notch for the rail piece's tongue.
      add(prism([[-47.95, 1.6], [-47.95, 13.37], [-48.53, 13.95], [-51.25, 13.95], [-51.25, 30.9], [-48.53, 30.9], [-47.95, 31.48], [-47.95, 34.05], [-53.75, 34.05], [-53.75, 1.6]], 1.1, 4.2));
      add(prism([[-51.25, -20.3], [-50.21, -20.3], [-47.95, -22.56], [-47.95, -6.6], [-53.75, -6.6], [-53.75, -40.4], [-47.95, -40.4], [-47.95, -34.99], [-50.21, -37.25], [-51.25, -37.25]], 1.1, 4.2));
      add(prism(PLATE.lowerTeeth, 4.2, PLATE.split));
    }
    add(prism(PLATE.upperTeeth, z + PLATE.split, z + 38.9));
    for (const part of PLATE.farEnd) add(prism(part, z + 38.9, z + 42));
    if (i < 3) add(prism(PLATE.latch, z + PLATE.split, z + 38.9)); else add(boxGeo(-53.75, -6.6, z + 38.9, -47.95, 1.6, z + 42));
  });
  const from = PLATES[2] + 42, to = PLATES[3] + 1.1;
  add(boxGeo(-53.75, -40.4, from, -47.95, -28.4, to));
  // The top strip dips where the name module's rail slides over it.
  add(boxGeo(-53.75, 22.05, from + 21.5, -47.95, 34.05, to)); add(boxGeo(-53.75, 22.05, from, -51.25, 30.95, from + 21.5)); add(boxGeo(-53.75, 30.95, from, -47.95, 34.05, from + 21.5));
  drill(g, PLATES.flatMap((z) => PLATE_SCREWS.map(([y, s]) => ({ at: [-47.95, y, z + s], axis: [-1, 0, 0], sink: 3, sinkDepth: 1.7, bore: 1.7, depth: 8 }))));
  // The latch: a springy arm along the wall with a hook over the end cap.
  add(boxGeo(-53.75, -12, PLATES[3] + 42, -51.25, 8, PLATE_END)); add(boxGeo(-51.25, -12, ROW.width + 0.2, -44, 8, ROW.width + 3));
  return g;
}

/** One row's piece of the rail, with its socket latch. */
function railPiece(m) {
  const g = new THREE.Group(), add = (geometry, material = m.rail) => g.add(mesh(geometry, material));
  const { width, base, y: [y0, y1], bus, fin, fuse, wago } = RAIL, back = -WOOD, front = back + base;
  // The base; its bottom edge has a notch for the tab of the piece below.
  add(boxGeo(back, y0 + 3.2, -width, front, y1, -0.1)); add(boxGeo(back, y0, -5.9, front, y0 + 3.2, -0.1)); add(boxGeo(back, y0, -width, front, y0 + 3.2, -14.1));
  drill(g, RAIL.screws.map(([y, z]) => ({ at: [front, y, z], axis: [-1, 0, 0], sink: 3, sinkDepth: 1.7, bore: 1.7, depth: 5 })));
  add(boxGeo(back, y1, -14, front, y1 + RAIL.stackTab, -6));
  add(boxGeo(back, y0, -0.1, -51.25, y1, 1)); add(boxGeo(back, -6.5, -0.1, -47.95, 1.5, 4.1)); // against the row plate, and the tongue into it
  // The socket's pocket, the hook its latch slides under, and the tab into the module's back pocket.
  add(boxGeo(front, -8, -7, -39.31, 3.02, -0.1)); add(boxGeo(front, 15.92, -7, -39.31, 24, -0.1)); add(boxGeo(front, 3.02, -7, -43.7, 15.92, -0.1));
  add(boxGeo(front, 24, -7, -33.6, 24.05, -0.1)); add(boxGeo(-39.31, 24, -7, -33.6, 30, -0.1)); add(boxGeo(front, 24.05, -8, -37.4, 32.05, -0.1)); add(boxGeo(-45.95, 24.05, -0.1, -37.4, 32.05, RAIL.topTab));
  add(boxGeo(-39.31, -6, -7, -36.31, 23.8, -0.1), m.latch); g.add(at(plainScrew(m, 8, [-1, 0, 0]), -36.3, -2, -3.55));
  // The fin on the right carries the clips: two for the bus wires, open to the motor wall, and one each for the fuse and the Wago.
  add(boxGeo(front, -37, fin.z[1], fin.front, 22, fin.z[0]));
  const x0 = bus.x.plus - 3.4, x1 = bus.x.gnd + 3.4, r = bus.wire / 2 + 0.1, face = -0.4;
  const mouth = (x) => [[x + 1.45, face], ...Array.from({ length: 13 }, (_, i) => { const a = 1.1 - (i / 12) * (Math.PI + 2.2); return [x + r * Math.cos(a), bus.z + r * Math.sin(a)]; }), [x - 1.45, face]];
  const arm = [[x0, fin.z[0]], [x1, fin.z[0]], [x1, face], ...mouth(bus.x.gnd), ...mouth(bus.x.plus), [x0, face]];
  add(upright(arm, -37, -33)); add(upright(arm, 18, 22));
  for (const [part, half] of [[fuse, fuse.d / 2], [wago, wago.size[1] / 2]]) for (const y of [part.y - 9, part.y + 5]) for (const s of [-1, 1]) add(boxGeo(part.x + s * (half + 0.7) - 0.6, y, fin.z[0], part.x + s * (half + 0.7) + 0.6, y + 4, part.z + 1.5));
  return g;
}

/** What goes in and on a row's rail piece: { id: group } in the row's own coordinates. */
function railWiring(m, pitch) {
  const { socket, bus, data, fuse, wago } = RAIL, wire = 0.8;
  const out = {}, group = (id) => (out[id] ||= new THREE.Group());
  const pinY = [14.55, 12.01, 9.47, 6.93, 4.39], entry = -10;
  const s = group('socket');
  s.add(mesh(boxGeo(socket.x[0], socket.y[0], -socket.depth, socket.x[1], socket.y[1], -0.1), m.housing));
  for (const y of pinY) s.add(mesh(boxGeo(-41.3, y - 0.5, -0.12, -40.26, y + 0.5, -0.05), m.hole));
  const d = group('data');
  // In at the back of the socket, out at its front, over the top of it and back to the wood, up to the next row.
  [m.blue, m.white, m.yellow].forEach((material, k) => {
    const y = pinY[2 + k], z = data.z + 1.7 * (1 - k), x = data.x, out1 = -35.4 + 1.8 * k, over = 17.4 + 1.8 * k;
    d.add(mesh(tube([[x, -40.4 - (pitch - 74.45), z], [x, y - 8, z], [x + 1.2, y - 2, z], [socket.x[0] - 0.8, y, entry], [socket.x[0] + 1, y, entry]], wire), material));
    d.add(mesh(tube([[socket.x[1] - 1, y, entry], [out1 - 1.4, y, entry - 0.4], [out1, y + 1.6, -12.2], [out1, over - 1.5, -12.2], [out1 - 1.5, over, -11.6], [x + 2, over, data.z], [x, over + 3, z], [x, 34.05, z]], wire), material));
  });
  const w = group('drops'), top = fuse.y + fuse.length / 2, low = fuse.y - fuse.length / 2, solder = (x, y) => w.add(at(mesh(new THREE.CylinderGeometry(2.1, 2.1, 10, 14), m.can), x, y, bus.z));
  solder(bus.x.plus, -26); solder(bus.x.gnd, 13);
  w.add(mesh(tube([[bus.x.plus, -23, bus.z - 1.8], [bus.x.plus + 1, -26, -6], [bus.x.plus + 8, -30.5, -8], [fuse.x - 3, -32, fuse.z], [fuse.x, low - 1.5, fuse.z], [fuse.x, low + 2, fuse.z]], wire), m.red));
  w.add(mesh(tube([[fuse.x, top - 2, fuse.z], [fuse.x, top + 2, fuse.z], [fuse.x - 4, top + 4.5, -7], [-26, pinY[0] + 1.5, -8.6], [-33, pinY[0], -9], [socket.x[1] - 1, pinY[0], entry]], wire), m.red));
  const wTop = wago.y + wago.size[0] / 2, wLow = wago.y - wago.size[0] / 2;
  w.add(mesh(tube([[bus.x.gnd, 10, bus.z - 1.8], [bus.x.gnd + 1, 14.5, -4], [-12, 18.5, -5.5], [wago.x - 5, 18, wago.z], [wago.x, wTop + 2.5, wago.z], [wago.x, wTop - 3, wago.z]], wire), m.black));
  w.add(mesh(tube([[wago.x, wLow + 3, wago.z], [wago.x, wLow - 2, wago.z], [wago.x - 5, wLow - 6, -9], [-15.6, wLow - 3, -12.4], [-17, -12, -12.4], [-24, 6, -12], [-32, pinY[1], -8.4], [socket.x[1] - 1, pinY[1], entry]], wire), m.black));
  const f = group('rowFuse'), rod = (r0, y, length) => f.add(at(mesh(new THREE.CylinderGeometry(r0, r0, length, 24), m.plastic), fuse.x, y, fuse.z));
  rod(fuse.d / 2 - 1.5, fuse.y, fuse.length); rod(fuse.d / 2 - 0.6, fuse.y, fuse.length * 0.62); rod(fuse.d / 2, fuse.y + 1, 6);
  const c = group('wago'), [wl, wh, ww] = wago.size;
  c.add(mesh(boxGeo(wago.x - wh / 2, wago.y - wl / 2, wago.z - ww / 2, wago.x + wh / 2 - 2.6, wago.y + wl / 2, wago.z + ww / 2), m.clear));
  for (const side of [-1, 1]) c.add(mesh(boxGeo(wago.x + wh / 2 - 2.6, wago.y + side * 9 - 8, wago.z - ww / 2 + 0.5, wago.x + wh / 2, wago.y + side * 9 + 8, wago.z + ww / 2 - 0.5), m.orange));
  return out;
}

// ---- the electronics box (board coordinates) -------------------------------------------------------
const block = (m, a, b) => mesh(boxGeo(...a, ...b), m);
function boxParts(m, l) {
  const { box, board, boxTop, p } = l, item = Object.fromEntries(box.items.map((i) => [i.id, i])), out = {};
  const part = (id) => (out[id] ||= new THREE.Group());
  const { psu, controller, mainFuse, shunt, panel, inlet, mainsBlock, relay, espSupply } = item;
  // PSU: a case with a perforated lid and nine screw terminals at its right end.
  let g = part('psu');
  const lipX = psu.max[0] - 18, holes = [];
  for (let x = psu.min[0] + 16; x < lipX - 12; x += 9) for (let y = psu.min[1] + 14; y < psu.max[1] - 10; y += 9) holes.push(circle(x, y, 2.4, 8));
  g.add(block(m.plastic, [psu.min[0] + 1, psu.min[1] + 1, 1], [lipX - 1, psu.max[1] - 1, psu.max[2] - 2]));
  g.add(mesh(prism(rect(psu.min[0], psu.min[1], lipX, psu.max[1]), psu.max[2] - 1.5, psu.max[2], holes), m.can));
  g.add(block(m.can, [psu.min[0], psu.min[1], 0], [psu.max[0], psu.max[1], 1.5]));
  for (const y of [psu.min[1], psu.max[1] - 1.5]) g.add(block(m.can, [psu.min[0], y, 0], [lipX, y + 1.5, psu.max[2]]));
  const step = (psu.max[1] - psu.min[1] - 20) / 9, terminal = (i) => [psu.max[0] - 6, psu.min[1] + 10 + (i + 0.5) * step, 13];
  g.add(block(m.plastic, [lipX, psu.min[1] + 8, 1.5], [psu.max[0] - 1, psu.max[1] - 8, 9]));
  for (let i = 0; i <= 9; i++) g.add(block(m.plastic, [lipX, psu.min[1] + 9.4 + i * step, 9], [psu.max[0] - 1, psu.min[1] + 10.6 + i * step, 17]));
  for (let i = 0; i < 9; i++) { const [x, y] = terminal(i); g.add(at(mesh(new THREE.CylinderGeometry(3.2, 3.2, 3, 16).rotateX(Math.PI / 2), m.brass), x, y, 10.5)); }
  // The controller: its board on standoffs, the dev board on two sockets, screw terminals along the top.
  g = part('controller');
  const [cw, ch] = CONTROLLER.size, cx = (x) => controller.min[0] + x, cy = (y) => controller.max[1] - y, z0 = controller.min[2], face = z0 + 1.6;
  const on = (material, x0, y0, x1, y1, h0, h1) => g.add(block(material, [cx(x0), cy(y1), face + h0], [cx(x1), cy(y0), face + h1]));
  const h = CONTROLLER.holes, corners = [[h, h], [cw - h, h], [h, ch - h], [cw - h, ch - h]];
  g.add(mesh(prism(rect(cx(0), cy(ch), cx(cw), cy(0)), z0, face, corners.map(([x, y]) => circle(cx(x), cy(y), 1.6, 16))), m.pcb));
  for (const [x, y] of corners) { g.add(at(mesh(zCyl(2.7, 0, z0, 1.6, 6), m.brass), cx(x), cy(y), 0)); g.add(at(mesh(zCyl(2.7, face, face + 2, 0, 16), m.steel), cx(x), cy(y), 0)); }
  for (const [x0, x1, pins, pitch, first] of [[14, 24.1, 2, 5.08, 16.47], [26.5, 33.5, 2, 3.5, 28.2], [35.8, 49.8, 4, 3.5, 37.5]]) {
    on(m.terminal, x0, 1, x1, 9, 0, 9);
    for (let i = 0; i < pins; i++) { const x = first + i * pitch; g.add(at(mesh(zCyl(1.3, 9, 9.1, 0, 14), m.steel), cx(x), cy(5), face)); }
  }
  for (const y of [27, 52.4]) on(m.header, 0.7, y - 1.27, 56.6, y + 1.27, 0, 8.5);
  on(m.header, 0.7, 25.6, 57, 53.8, 11, 12.6); on(m.can, 36, 30.7, 54, 48.7, 12.6, 15.8); on(m.pcbEdge, 54, 30.7, cw + CONTROLLER.antenna, 48.7, 12.6, 13.4);
  for (const y of [33, 46.4]) on(m.can, -0.8, y - 4.5, 6.6, y + 4.5, 12.6, 15.8); // its two USB-C ports
  on(m.header, 9.3, 53.95, 31.6, 62.8, 0, 9); on(m.header, 25.5, 60.8, 36, 63.4, 0, 8.5); on(m.steel, 38.3, 60, 43.3, 64.1, 0, 2);
  // Main fuse and shunt.
  g = part('mainFuse');
  g.add(block(m.plastic, mainFuse.min, [mainFuse.max[0], mainFuse.max[1], 12])); g.add(block(m.clear, [mainFuse.min[0] + 3, mainFuse.min[1] + 14, 12], [mainFuse.max[0] - 3, mainFuse.max[1] - 14, 26]));
  const mid = (i, k) => (i.min[k] + i.max[k]) / 2;
  for (const y of [mainFuse.min[1] + 7, mainFuse.max[1] - 7]) g.add(at(mesh(zCyl(4, 12, 17, 0, 6), m.brass), mid(mainFuse, 0), y, 0));
  g = part('shunt');
  g.add(block(m.plastic, shunt.min, [shunt.max[0], shunt.max[1], 6]));
  for (const y of [shunt.min[1], shunt.max[1] - 24]) { g.add(block(m.brass, [shunt.min[0] + 1, y + 1, 6], [shunt.max[0] - 1, y + 23, 14])); g.add(at(mesh(zCyl(4.5, 14, 18, 0, 6), m.brass), mid(shunt, 0), y + 12, 0)); }
  for (const x of [5, 9, 13]) g.add(block(m.copper, [shunt.min[0] + x - 1, shunt.min[1] + 23, 9], [shunt.min[0] + x + 1, shunt.max[1] - 23, 11]));
  // The display, LEDs and buttons on the inside of the right wall.
  g = part('panel');
  const wallX = panel.max[0], pz = mid(panel, 2), top = panel.max[1], [ow, oh] = PANEL.oled, [vw, vh] = PANEL.view;
  g.add(block(m.pcb, [wallX - 4.6, top - oh, pz - ow / 2], [wallX - 3, top, pz + ow / 2])); g.add(block(m.glass, [wallX - 3, top - 27, pz - 17], [wallX - 1.5, top - 5, pz + 17]));
  g.add(block(m.lit, [wallX - 1.5, top - 9 - vh, pz - vw / 2], [wallX - 1.4, top - 9, pz + vw / 2]));
  [m.green, m.blue, m.yellow].forEach((c, i) => g.add(at(mesh(new THREE.SphereGeometry(1.6, 14, 10), c), wallX + 2.6, top - 42, pz + (i - 1) * 9)));
  for (let i = 0; i < 3; i++) { const y = top - 53 - i * 12; g.add(block(m.plastic, [wallX - 7, y - 4, pz - 4], [wallX, y + 4, pz + 4])); g.add(at(mesh(new THREE.CylinderGeometry(3, 3, 5.5, 18).rotateZ(Math.PI / 2), m.grey), wallX + 1.8, y, pz)); }
  // Mains: the inlet through the bottom wall, three lever connectors, the Shelly, and the controller's own 5 V supply.
  g = part('inlet');
  const [ix, , iz] = inlet.min, face0 = board.bottom - 1.4;
  g.add(block(m.plastic, inlet.min, inlet.max)); g.add(block(m.plastic, [ix - 1.4, face0, iz - 1.3], [inlet.max[0] + 1.4, board.bottom, inlet.max[2] + 1.3]));
  g.add(block(m.hole, [ix + 2, face0 - 0.1, iz + 3], [ix + 19, face0, inlet.max[2] - 3])); g.add(block(m.grey, [ix + 32, face0 - 2, iz + 5], [ix + 44, face0, inlet.max[2] - 5]));
  const blade = (i) => [ix + 9 + i * 14, inlet.max[1] + 8, 34];
  for (let i = 0; i < 3; i++) g.add(block(m.brass, [blade(i)[0] - 2.4, inlet.max[1], 33.6], [blade(i)[0] + 2.4, inlet.max[1] + 8, 34.4]));
  g = part('mainsBlock');
  const splice = {};
  let sy = mainsBlock.min[1];
  g.add(block(m.printed, mainsBlock.min, [mainsBlock.max[0], mainsBlock.max[1], 2]));
  for (const [name, tall, ways] of SPLICES.each) {
    const step = (tall - 1) / ways, y0 = sy;
    g.add(block(m.white, [mainsBlock.min[0], y0, 2], [mainsBlock.max[0], y0 + tall, mainsBlock.max[2] - 1.5]));
    for (let i = 0; i < ways; i++) g.add(block(m.orange, [mainsBlock.min[0] + 1, y0 + 1 + i * step, mainsBlock.max[2] - 1.5], [mainsBlock.max[0] - 5, y0 + 0.4 + (i + 1) * step, mainsBlock.max[2]]));
    splice[name] = (i) => [mainsBlock.max[0], y0 + 0.5 + (i + 0.5) * step, 5.5];
    sy += tall + SPLICES.gap;
  }
  g = part('relay');
  g.add(block(m.plastic, relay.min, relay.max)); g.add(block(m.green, [relay.min[0] + 3, relay.max[1] - 8, 16], [relay.max[0] - 3, relay.max[1] - 1, 16.6]));
  g = part('espSupply');
  const [ex, ey] = espSupply.min, five = (i) => [ex + 5, ey + 7 + i * 9.2, 12];
  g.add(block(m.can, [ex + 11, ey, 0], espSupply.max)); g.add(block(m.can, espSupply.min, [ex + 11, espSupply.max[1], 1.5])); g.add(block(m.plastic, [ex + 0.5, ey + 1.5, 1.5], [ex + 11, espSupply.max[1] - 1.5, 9]));
  for (let i = 0; i < 5; i++) g.add(at(mesh(new THREE.CylinderGeometry(2.8, 2.8, 3, 16).rotateX(Math.PI / 2), m.brass), five(i)[0], five(i)[1], 10.5));
  for (let i = 0; i < 6; i++) g.add(block(m.hole, [ex + 18 + i * 7, ey + 10, 28], [ex + 21 + i * 7, espSupply.max[1] - 10, 28.05]));

  // Wires: black, white and green are mains live, neutral and earth; red and black thick ones are 12 V.
  g = part('boxWires');
  const run = (material, r, ...points) => g.add(mesh(tube(points, r), material));
  const T = terminal, sh = [mid(shunt, 0), shunt.min[1] + 12, 19], shUp = [mid(shunt, 0), shunt.max[1] - 12, 19];
  const F = [mid(mainFuse, 0), mainFuse.min[1] + 7, 18], FUp = [mid(mainFuse, 0), mainFuse.max[1] - 7, 18];
  const relayAt = (i) => [relay.min[0] + 4.5 + i * 5.5, // L, L, N, O1, O2, S1, S2: the order isn't confirmed
    relay.max[1] - 3, 17.5], under = psu.min[1] - 5, side = mainsBlock.max[0];
  const leave = (name, i) => { const [x, y, z] = splice[name](i); return [[x, y, z], [x + 7, y, z + 2]]; };
  // The cord's three wires to their connectors.
  [['L', m.black], ['N', m.white], ['E', m.green]].forEach(([name, c], i) => {
    const [end, before] = leave(name, 0), [x, y, z] = blade(i);
    run(c, 1.3, [x, y - 2, z], [x, y + 5, z], [mainsBlock.min[0] - 2, end[1] + 3, 24], [side - 4, end[1] + 1, 20], [side + 9, end[1], 14], before, end);
  });
  // Live to both of the Shelly's inputs, and neutral; channel 1 to the 12 V supply.
  for (const i of [0, 1]) run(m.black, 1.3, ...leave('L', i + 1), [side + 13 - i * 3, splice.L(i + 1)[1] + 10, 18 + i * 3], [relay.min[0] + 1 + i * 4, relay.max[1] + 5 + i * 2, 24 + i], relayAt(i));
  run(m.white, 1.3, ...leave('N', 1), [relay.min[0] + 9, relay.max[1] + 9, 22], relayAt(2));
  run(m.black, 1.3, relayAt(3), [relay.max[0] - 6, relay.max[1] + 8, 24], [relay.max[0] + 22, under, 34], [psu.max[0] + 2, under, 32], [psu.max[0] + 12, T(0)[1] - 5, 20], T(0));
  // Neutral and earth to the 12 V supply, not switched.
  run(m.white, 1.3, ...leave('N', 4), [relay.min[0] + 12, under - 5, 30], [relay.max[0] + 22, under - 4, 38], [psu.max[0] + 4, under - 3, 36], [psu.max[0] + 14, T(1)[1] - 6, 24], T(1));
  run(m.green, 1.3, ...leave('E', 2), [relay.min[0] + 14, under, 26], [relay.max[0] + 22, under - 1, 42], [psu.max[0] + 6, under + 1, 40], [psu.max[0] + 16, T(2)[1] - 6, 28], T(2));
  // Channel 2 to the controller's 5 V supply, with its neutral and earth.
  run(m.black, 1.3, relayAt(4), [relay.max[0] + 2, relay.max[1] + 1, 23], [relay.max[0] + 5, five(2)[1], 13], [ex - 4, five(0)[1] + 1, 14], five(0));
  [['N', 2, m.white, 1], ['E', 1, m.green, 2]].forEach(([name, i, c, k]) => run(c, 1.3, ...leave(name, i), [relay.min[0] + 6, relay.min[1] + 8 + k * 9, 22 + k], [relay.max[0] - 4, five(k)[1], 22 + k], [ex - 5, five(k)[1], 19], five(k)));
  // Its 5 V: a USB cable with the A end cut off, into the dev board's USB port.
  const portY = cy(33), portZ = face + 14.2, plug = cx(-0.8) - 21, sheath = [ex - 5, espSupply.max[1] + 3, 27];
  run(m.red, 0.7, five(4), [ex - 2, five(4)[1] + 2, 19], sheath); run(m.black, 0.7, five(3), [ex - 5, five(3)[1] + 3, 19], sheath);
  run(m.grey, 1.9, sheath, [ex + 10, espSupply.max[1] + 6, 31], [espSupply.max[0] - 6, espSupply.max[1] + 5, 31], [espSupply.max[0] + 7, portY + 8, 28], [plug - 3, portY, portZ], [plug + 2, portY, portZ]);
  g.add(block(m.grey, [plug, portY - 5.5, portZ - 3.2], [plug + 21, portY + 5.5, portZ + 3.2]));
  const X = -RAIL.bus.z, plusZ = WOOD + RAIL.bus.x.plus, gndZ = WOOD + RAIL.bus.x.gnd, up = boxTop + 1.5, wire = RAIL.bus.wire / 2;
  run(m.red, wire, T(8), [psu.max[0] + 14, T(8)[1] + 1, 18], [F[0] - 18, F[1] + 4, 22], [F[0] - 6, F[1] - 6, 22], F);
  run(m.red, wire, FUp, [FUp[0] + 3, FUp[1] + 9, 22], [FUp[0] + 14, FUp[1] - 6, 24], [sh[0] - 11, sh[1] + 10, 24], [sh[0] - 8, sh[1] - 6, 22], sh);
  run(m.red, wire, shUp, [shUp[0], shUp[1] + 6, 22], [X, up - 4, plusZ], [X, up, plusZ]);
  run(m.black, wire, T(5), [psu.max[0] + 18, T(5)[1] - 3, 24], [F[0] + 4, F[1] - 15, 40], [sh[0] - 4, sh[1] + 10, 42], [sh[0] - 1, shUp[1], 40], [X, up - 5, gndZ], [X, up, gndZ]);
  run(m.red, 0.9, T(7), [psu.max[0] + 10, T(6)[1], 20], [cx(6), cy(-14), 26], [cx(21.5), cy(-6), 22], [cx(21.5), cy(2), 18]);
  run(m.black, 0.9, T(4), [psu.max[0] + 9, T(3)[1], 20], [cx(3), cy(-9), 24], [cx(16.5), cy(-5), 21], [cx(16.5), cy(2), 18]);
  run(m.red, 0.6, [sh[0] - 5, sh[1] + 10, 15], [sh[0] - 14, sh[1] - 4, 24], [cx(31.7), cy(-12), 24], [cx(31.7), cy(2), 18]);
  run(m.white, 0.6, [sh[0] - 5, shUp[1] - 9, 15], [sh[0] - 13, sh[1] + 16, 28], [cx(28.2), cy(-14), 27], [cx(28.2), cy(2), 18]);
  // A, B and ENUM up to the back of the rail, and the controller's GND.
  [[m.blue, 1], [m.white, 0], [m.yellow, -1]].forEach(([c, k], i) => run(c, 0.8, [cx(48 - 3.5 * i), cy(2), 18], [cx(48 - 3.5 * i), cy(-8), 20], [board.right - 9 + k, cy(-16), 6], [-RAIL.data.z - 1.7 * k, boxTop - 12, WOOD + RAIL.data.x], [-RAIL.data.z - 1.7 * k, up, WOOD + RAIL.data.x]));
  run(m.black, 0.8, [cx(37.5), cy(2), 18], [cx(37.5), cy(-10), 22], [cx(28), cy(-18), 30], [psu.max[0] + 12, T(3)[1] + 2, 24], T(3));
  // The display's ribbon, out to the right wall under the antenna's end.
  for (let i = 0; i < 6; i++) run(m.grey, 0.55, [cx(13 + 2.5 * i), cy(58), 20], [cx(20 + 2 * i), cy(60), 28 + i], [cx(cw) + 2, cy(57), 32 + i * 1.2], [panel.min[0] + 2, cy(40), 30 + i * 1.2], [panel.min[0] + 2, panel.min[1] + 6, 30 + i * 1.2]);

  // The box itself: front with vents, two sides, bottom.
  g = part('boxCover');
  const cover = COVERS[p.cover], material = { printed: m.printed, acrylic: m.acrylic, wood: m.veneer }[p.cover], L = board.left, R = board.right, B = board.bottom, W = BOX_WALL;
  const slots = (x0, n, y) => Array.from({ length: n }, (_, i) => rect(x0 + i * 7, y, x0 + i * 7 + 3, y + 24));
  g.add(mesh(prism(rect(L, B, R, boxTop), DEPTH - W, DEPTH, [...slots(psu.min[0] + 12, 24, boxTop - 42), ...slots(espSupply.min[0] - 24, 14, B + 14)]), material));
  g.add(block(material, [L, B, 0], [L + W, boxTop, DEPTH - W]));
  g.add(mesh(across(rect(0, B, DEPTH - W, boxTop), R - W, R, [rect(pz - vw / 2 - 1, top - 10 - vh, pz + vw / 2 + 1, top - 8), ...[-1, 0, 1].map((i) => circle(pz + i * 9, top - 42, 1.7, 14)), ...[0, 1, 2].map((i) => circle(pz, top - 53 - i * 12, 3.3, 18))]), material));
  g.add(mesh(upright(rect(L + W, 0, R - W, DEPTH - W), B, B + W, [rect(inlet.min[0], inlet.min[2], inlet.max[0], inlet.max[2])]), material));
  return out;
}

/** From across the room a flap's printing is read from a small copy of its picture, where the next flap's shows at the edge. Keep off it. */
function keepToCell(flaps) {
  for (const material of flaps.material.slice(0, 2)) {
    const before = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader) => {
      before(shader);
      shader.vertexShader = shader.vertexShader.replace('uniform vec2 uCell;', 'uniform vec2 uCell;\nvarying vec2 vCell;').replace(/(vMapUv = uv \* uCell \+ (\w+);)/, '$1\nvCell = $2;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uCell;\nvarying vec2 vCell;').replace('#include <map_fragment>', `
        vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv), size = vec2(textureSize(map, 0));
        vec2 edge = min(vec2(max(length(dx * size), length(dy * size))) / size, uCell * 0.45);
        diffuseColor *= textureGrad(map, clamp(vMapUv, vCell + edge, vCell + uCell - edge), dx, dy);`);
    };
    material.customProgramCacheKey = () => key + '-cell';
  }
}

/** The modules' shapes, made once: they don't change with the board's size. */
export async function loadShapes() {
  const m = boardMaterials();
  const shape = {};
  const inside = ['retainer', 'retainerScrews', 'nuts', 'boardScrew', 'motor', 'hall', 'cap', 'drumFlange', 'drumRing', 'wires'];
  for (const n of [1, 5]) {
    const unit = await buildUnit(n, { materials: m, version: VERSION, complete: n === 5, atlas: 256, faces: [] });
    unit.root.matrix.identity();
    unit.root.updateMatrixWorld(true);
    unit.flaps.removeFromParent();
    for (const mat of unit.flaps.material.slice(0, 2)) mat.map.dispose();
    const of = (ids) => { const g = new THREE.Group(); for (const id of ids) if (unit.parts[id]) g.add(unit.parts[id]); return flatten(g); };
    shape[n] = { enclosure: of(['enclosure']), board: of(['board']), endCap: of(['endCap']), inside: of([...inside, 'rotor']) };
  }
  shape.plates = flatten(rowPlates(m));
  shape.rail = flatten(railPiece(m));
  // The three screws at a joint, and a wood screw.
  const joint = new THREE.Group();
  for (const [x, y, dir] of UNIT_SCREWS) joint.add(at(plainScrew(m, 8, [0, dir, 0]), x, y, 4.5));
  shape.joint = flatten(joint);
  shape.woodScrew = flatten(new THREE.Group().add(plainScrew(m, WOOD_SCREW.length, [-1, 0, 0])));
  shape.flaps = { digit: await unitFlaps(m, 1, DIGITS, 4096), name: await unitFlaps(m, 5, NAMES, 8192), head: await unitFlaps(m, 5, HEADINGS, 8192) };
  for (const flaps of Object.values(shape.flaps)) keepToCell(flaps);
  return { m, shape };
}

/** The board for a layout. `kinds` holds each kind of part's group, materials and the way it is pulled apart. */
export function buildBoard({ m, shape }, l) {
  const { p, board, axis } = l, root = new THREE.Group(), kinds = {}, moving = [], owned = [];
  const rows = Array.from({ length: p.rows }, (_, r) => r);
  const kind = (id, pull = [0, 0, 0]) => {
    if (kinds[id]) return kinds[id];
    const group = new THREE.Group();
    group.name = id;
    root.add(group);
    return (kinds[id] = { id, group, pull, materials: new Map() });
  };
  // Every kind has its own copy of a material, so lighting one up leaves the others alone.
  const own = (k, material) => { if (!k.materials.has(material)) k.materials.set(material, material.clone()); return k.materials.get(material); };
  /** `places`: [row, z] along the row; with `leaves` they come off the wall with their row. */
  const put = (k, shapes, places, { leaves = false, y = 0, x = 0 } = {}) => {
    const meshes = shapes.map(([geometry, material]) => {
      const o = new THREE.InstancedMesh(geometry, own(k, material), places.length);
      o.castShadow = o.receiveShadow = true;
      places.forEach(([r, z, dy = 0], i) => o.setMatrixAt(i, placeAt(axis(r) + y + dy, z).multiply(new THREE.Matrix4().makeTranslation(x, 0, 0))));
      o.userData.rows = places.map(([r]) => r);
      k.group.add(o);
      return o;
    });
    if (leaves) for (const o of meshes) moving.push({ o, base: o.instanceMatrix.array.slice() });
    return meshes;
  };
  const fixed = (k, object) => {
    object.traverse((o) => { if (o.isMesh) { o.material = own(k, o.material); o.castShadow = o.receiveShadow = true; owned.push(o.geometry); } });
    k.group.add(object);
    return object;
  };
  const forward = [0, 0, 260], every = (...zs) => rows.flatMap((r) => zs.map((z) => [r, z])), leaves = { leaves: true };
  const [d1, d2] = ROW.digits;
  for (const id of ['enclosure', 'board']) { put(kind(id, forward), shape[1][id], every(d1, d2), leaves); put(kind(id), shape[5][id], every(ROW.name), leaves); }
  // The insides of the modules at the right end can be seen past the rail; the others' only when they are looked into.
  put(kind('inside', forward), shape[1].inside, every(d1), leaves);
  kinds.inside.deep = [...put(kind('inside'), shape[1].inside, every(d2), leaves), ...put(kind('inside'), shape[5].inside, every(ROW.name), leaves)];
  put(kind('endCap', forward), shape[5].endCap, every(ROW.name), leaves);
  put(kind('tabScrews', forward), shape.joint, every(d2, ROW.name, ROW.cap), leaves);
  put(kind('rowPlates', [0, 0, 90]), shape.plates, every(0));
  put(kind('plateScrews', [0, 0, 170]), shape.woodScrew, rows.flatMap((r) => PLATES.flatMap((z) => PLATE_SCREWS.map(([y, s]) => [r, z + s, y]))), { x: -WOOD_SCREW.head });
  put(kinds.plateScrews, shape.woodScrew, rows.flatMap((r) => RAIL.screws.map(([y, z]) => [r, z, y])), { x: -WOOD + RAIL.base });
  put(kind('rail', [60, 0, 60]), shape.rail, every(0));
  const pulls = { socket: [60, 0, 110], data: [60, 0, 110], drops: [60, 0, 200], rowFuse: [60, 0, 240], wago: [60, 0, 240] };
  for (const [id, g] of Object.entries(railWiring(m, p.pitch))) { const shapes = flatten(g); owned.push(...shapes.map(([s]) => s)); put(kind(id, pulls[id]), shapes, every(0)); }

  // The bus wires, whole from the box to the top row.
  const bus = kind('bus', [60, 0, 160]), end = axis(0) + 28, start = l.boxTop + 1;
  for (const [x, material] of [[RAIL.bus.x.plus, m.red], [RAIL.bus.x.gnd, m.black]]) fixed(bus, at(mesh(new THREE.CylinderGeometry(RAIL.bus.wire / 2, RAIL.bus.wire / 2, end - start, 16), material), -RAIL.bus.z, (end + start) / 2, WOOD + x));

  // The back board, with its pilot holes, and the cleat behind it.
  const wood = kind('backBoard'), plan = drillPlan(l), deep = WOOD_SCREW.length - (WOOD - WOOD_SCREW.head) + 0.7;
  const pilots = rows.flatMap((r) => plan.holes.map((h) => circle(board.left + h.x, board.top - h.y - r * plan.step, 1.25, 8)));
  fixed(wood, mesh(prism(rect(board.left, board.bottom, board.right, board.top), -deep, 0, pilots), m.wood));
  fixed(wood, mesh(boxGeo(board.left, board.bottom, -PLY, board.right, board.top, -deep), m.wood));
  const cleat = kind('cleat', [0, 0, -140]), c = l.cleat, joinY = (c.top + c.bottom) / 2 - PLY / 2, zb = -PLY, zw = -2 * PLY;
  fixed(cleat, mesh(across([[zb, c.top], [zw, c.top], [zw, joinY], [zb, joinY + PLY]], c.left, c.right), m.woodEdge));
  const wallPart = fixed(cleat, mesh(across([[zb, joinY + PLY - 0.4], [zw, joinY - 0.4], [zw, c.bottom], [zb, c.bottom]], c.left, c.right), m.wall));
  wallPart.userData.pull = [0, 0, -90];
  fixed(cleat, mesh(boxGeo(c.left, board.bottom + 60, zw, c.right, board.bottom + 100, zb), m.woodEdge));

  // The covers: an L down each side, in as many pieces as the material allows.
  const covers = kind('covers'), t = COVERS[p.cover].wall, skin = { printed: m.printed, acrylic: m.acrylic, wood: m.veneer }[p.cover];
  const sides = {};
  for (const [name, inner, outer, s] of [['right', REVEAL, board.right, 1], ['left', -ROW.width - REVEAL, board.left, -1]]) {
    const g = sides[name] = new THREE.Group();
    g.userData.pull = [130 * s, 0, 0];
    for (const { top, bottom } of l.pieces) {
      const outline = [[inner, DEPTH], [outer, DEPTH], [outer, 0], [outer - s * t, 0], [outer - s * t, DEPTH - t], [inner, DEPTH - t]];
      g.add(mesh(upright(s > 0 ? outline : outline.reverse(), bottom + 0.15, top - 0.15), skin));
    }
    fixed(covers, g);
  }
  const boxPull = { boxCover: [0, 0, 300], boxWires: [0, 0, 170] };
  for (const [id, g] of Object.entries(boxParts(m, l))) fixed(kind(id, boxPull[id] || [0, 0, 100]), g);

  // Flaps: one drum after another in each set.
  const drums = [], flaps = kind('flaps', forward), poses = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3(0, 0, 1);
  for (const [name, items, places] of [['digit', DIGITS, every(d1, d2)], ['name', NAMES, rows.slice(1).map((r) => [r, ROW.name])], ['head', HEADINGS, [[0, ROW.name]]]]) {
    if (!places.length) continue;
    const from = shape.flaps[name], geometry = from.geometry.clone(), count = places.length * FLAPS;
    for (const a of ['aFront', 'aBack']) geometry.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2));
    owned.push(geometry);
    const o = new THREE.InstancedMesh(geometry, from.material, count);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    o.userData.rows = places.flatMap(([r]) => Array(FLAPS).fill(r));
    flaps.group.add(o);
    places.forEach(([r, z], i) => drums.push({ o, i, r, z, items, set: from.userData.flapSet, a: 0, to: 0, base: placeAt(axis(r), z) }));
  }
  const cell = (set, i) => [(i % set.cols) / set.cols, 1 - (Math.floor(i / set.cols) + 1) / set.rows];
  let off = { row: -1, x: 0, z: 0 }; // the row that is off the wall, and how far
  const lift = new THREE.Matrix4();
  function pose(d) {
    const { o, i, set, a } = d, front = o.geometry.getAttribute('aFront'), back = o.geometry.getAttribute('aBack'), faces = restingFaces(shownIndex(a)), plain = cell(set, 2 * FLAPS);
    const base = d.r === off.row ? lift.makeTranslation(off.x, 0, off.z).multiply(d.base) : d.base;
    for (let k = 0; k < FLAPS; k++) {
      const theta = REST + k * STEP - a, at = i * FLAPS + k;
      pos.set(PIN_R * Math.cos(theta), PIN_R * Math.sin(theta), 0);
      o.setMatrixAt(at, poses.compose(pos, q.setFromAxisAngle(Z, flapDirection(theta)), one).premultiply(base));
      front.setXY(at, ...(faces.front(k) ? cell(set, k) : plain));
      back.setXY(at, ...(faces.back(k) ? cell(set, FLAPS + k) : plain));
    }
    o.instanceMatrix.needsUpdate = front.needsUpdate = back.needsUpdate = true;
  }
  /** Set every drum turning, forward only, to a screen; at once with `now`. */
  function show(screen, now = false) {
    for (const d of drums) {
      const row = SCREENS[screen].rows[d.r] || ['', '', ''], face = d.items === DIGITS ? row[d.z ? 1 : 2] : row[0];
      const k = Math.max(0, d.items.indexOf(face)), whole = Math.round(d.a / STEP), ahead = (((k - whole) % FLAPS) + FLAPS) % FLAPS;
      d.to = (whole + ahead) * STEP;
      if (now) { d.a = d.to; pose(d); }
    }
  }
  /** Turn on by `by` radians; true while any drum still moves. */
  function turn(by) {
    let busy = false;
    for (const d of drums) if (d.a < d.to - 1e-9) { d.a = Math.min(d.to, d.a + by); pose(d); busy = true; }
    return busy;
  }
  /** Move a row left by `x` and forward by `z`. */
  function takeOff(row, x, z) {
    const was = off.row;
    off = { row, x: -x, z };
    lift.makeTranslation(-x, 0, z);
    const at = new THREE.Matrix4();
    for (const { o, base } of moving) {
      o.userData.rows.forEach((r, i) => {
        if (r !== row && r !== was) return;
        at.fromArray(base, i * 16);
        o.setMatrixAt(i, r === row ? at.premultiply(lift) : at);
      });
      o.instanceMatrix.needsUpdate = true;
      o.computeBoundingSphere();
    }
    for (const d of drums) if (d.r === row || d.r === was) pose(d);
  }
  show(0, true);
  return { root, kinds, sides, drums, show, turn, takeOff,
    dispose() { root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); for (const g of owned) g.dispose(); for (const k of Object.values(kinds)) for (const mat of k.materials.values()) mat.dispose(); } };
}
