// The size lineup film (scripts/record-film.mjs --film lineup): the six module sizes, 1U to 6U, on one 41 mm
// grid, and how they join. A 1U; the others under it, a staircase; all six as glass, the same motor, sensor and
// board in each; a 6U joining a 1U; a 5U with its chain extender, and the 2U that holds the end of its drum; the
// six closed up into one block of 7 units by 3; and the block grown into a home board of 19 modules, 4 rows of 14
// units, or 8 rows of 7 on a tall frame (--vertical). Each frame
// is set from its time alone, so stretches can be rendered on their own (--from, --to). The modules are
// module-units.js's.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STEP, FLAPS } from './module-data.js';
import { STYLE } from './module-film.js';
import { makeMaterials, inEnclosureColour, ITEMS } from './module-model.js';
import { buildUnit, buildUnitCap, buildDrumSupport, buildExtender, buildExtenderHolder, unitScrews, unitSize, UNIT, UNITS } from './module-units.js';

export const FPS = 60;
const TALL = new URLSearchParams(location.search).has('vertical'); // 9:16
const END = 63;
const ROW_PITCH = 74.4; // enclosure height: rows stand on each other
const STAIR_PITCH = ROW_PITCH + 9, PAIR_PITCH = TALL ? 340 : 150; // the staircase's steps; the three joined pairs, apart

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const span = (t, a, b) => clamp01((t - a) / (b - a));
const settle = (x) => 1 - (1 - clamp01(x)) ** 3; // arrives gently
/** A smooth curve through [time, value] points that never overshoots them (monotone cubic). */
function through(points) {
  const n = points.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (t) => {
    if (t <= points[0][0]) return points[0][1];
    if (t >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (points[i + 1][0] < t) i++;
    const h = points[i + 1][0] - points[i][0], u = (t - points[i][0]) / h;
    return points[i][1] * (1 + 2 * u) * (1 - u) ** 2 + m[i] * h * u * (1 - u) ** 2 + points[i + 1][1] * u * u * (3 - 2 * u) + m[i + 1] * h * u * u * (u - 1);
  };
}

// ---- the flaps ----
// Each size has its own colour flap, and the words it shows in the film; the rest of its drum is more of the
// same kind, seen as it turns. The colour is the last flap, after a blank: through the slots by the drum's discs a
// flap's neighbour shows.
const COLOUR = { 1: 'c:red', 2: 'c:orange', 3: 'c:yellow', 4: 'c:green', 5: 'c:blue', 6: 'c:white' };
const NAME = { 1: '1', 2: '2U', 3: '3U', 4: '4U', 5: '5U', 6: '6U' };
const drum = (n, words, more) => [...['', NAME[n], ...words, ...more.split('|')].slice(0, FLAPS - 2), ...Array(FLAPS).fill('')].slice(0, FLAPS - 1).concat(COLOUR[n]);
const WORDS = {
  1: ITEMS, // the character drum
  2: drum(2, ['SIX', 'BUS', '2PM', 'FT', 'ME'], 'YES|NO|ON|OFF|AM|PM|HT|ET|1PM|3PM|4PM|5PM|6PM|7PM|8PM|9PM|GYM|NOW|NEW|OUT|IN|UP|MON|TUE|WED|THU|FRI|SAT|SUN|10|15|20|25|30|35|40|45|50|55|60|65|70|75'),
  3: drum(3, ['GRID', 'MON', '7:30'], 'TUE|WED|THU|FRI|SAT|SUN|JAN|FEB|MAR|APR|MAY|JUNE|JULY|AUG|SEPT|OCT|NOV|DEC|6:00|6:30|7:00|8:00|8:30|9:00|9:30|HOME|WORK|AWAY|LATE|GATE|OPEN|SHUT|RAIN|SNOW|WIND|FOG|HOT|COLD|72 F|65 F|80 F|10:00|11:30|NOON'),
  4: drum(4, ['ONE', '14 JUNE', 'SUNNY', 'DINNER', 'TODAY'], '15 JUNE|16 JUNE|17 JUNE|18 JUNE|19 JUNE|CLOUDY|WINDY|SNOWY|RAINY|FOGGY|STORMS|LUNCH|BRUNCH|COFFEE|SCHOOL|SOCCER|MOVIE|MONDAY|TUESDAY|FRIDAY|SUNDAY|PARIS|TOKYO|LONDON|DUBLIN|MADRID|LISBON|BERLIN|OSLO|ROME|NOW|LATER|ON TIME|DELAYED|BOARDING|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE'),
  5: drum(5, ['SIZES', '8 MIN', 'MEETING', 'LIVERPOOL', 'ARSENAL', 'BUILD'], '1 MIN|2 MIN|3 MIN|4 MIN|5 MIN|6 MIN|7 MIN|9 MIN|10 MIN|12 MIN|15 MIN|20 MIN|EVERTON|CHELSEA|FULHAM|BRENTFORD|BURNLEY|DENTIST|PRACTICE|RECYCLING|LAUNDRY|GROCERIES|BIRTHDAY|HOLIDAY|DEPARTED|ARRIVING|CANCELLED|PLATFORM|BREAKFAST|HOMEWORK|TOMORROW|TONIGHT|WEEKEND|NEW YORK|CHICAGO|BOSTON|SEATTLE|DENVER|HOUSTON|TORONTO|MONTREAL'),
  6: drum(6, ['SPLIT FLAP', 'GOOD MORNING'], 'GOOD EVENING|GOOD NIGHT|WELCOME HOME|HAPPY BIRTHDAY|TAKE OUT BINS|PARTLY CLOUDY|HEAVY RAIN|CLEAR SKIES|NEXT TRAIN|NEXT BUS|MOVIE NIGHT|GAME DAY|MANCHESTER|NOTTINGHAM|SAN FRANCISCO|LOS ANGELES|PHILADELPHIA|WASHINGTON|EDINBURGH|COPENHAGEN|AMSTERDAM|BARCELONA|STOCKHOLM|SINGAPORE|HONG KONG|BUENOS AIRES|CAPE TOWN|MELBOURNE|VANCOUVER|RECYCLING DAY|PIANO LESSON|DATE NIGHT|DINNER AT SIX|WALK THE DOG|WATER PLANTS|CALL GRANDMA|PIZZA NIGHT|SCHOOL HOLIDAY|LIBRARY BOOKS|SWIMMING|BASKETBALL|BASEBALL'),
};
const FAST = 24, SLOW = 0.4; // flaps a second; and the time to stop in
/**
 * A drum's turns, always forward. It starts showing `start`; each turn is [when it lands, the flap] and sets off in
 * time for that, or [when it lands, the flap, when it sets off] and turns all that time, round as often as it takes.
 */
function turns(n, start, list) {
  const indexOf = (text) => { const k = WORDS[n].indexOf(text); if (k < 0) throw new Error(`${n}U has no flap "${text}"`); return k; };
  let at = FLAPS + indexOf(start), free = -1;
  const moves = list.map(([land, text, from]) => {
    let far = (indexOf(text) - (at % FLAPS) + FLAPS) % FLAPS || FLAPS, speed = FAST;
    if (from === undefined) from = land - (far / FAST > SLOW / 2 ? far / FAST + SLOW / 2 : Math.sqrt((2 * far * SLOW) / FAST));
    else {
      const time = land - from - SLOW / 2;
      while ((far + FLAPS) / time <= FAST) far += FLAPS;
      speed = far / time;
      if (speed > FAST * 1.3) throw new Error(`${n}U: no time to reach "${text}" by ${land} s`);
    }
    if (from < free) throw new Error(`${n}U: sets off for "${text}" at ${from.toFixed(2)} s, still turning until ${free} s`);
    at += far; free = land;
    return { from, land, speed, at, far };
  });
  const begin = FLAPS + indexOf(start);
  return (t) => {
    let now = begin;
    for (const m of moves) {
      if (t < m.from) break;
      const left = Math.max(0, m.land - t);
      now = m.at - Math.min(m.far, left < SLOW ? (m.speed * left * left) / (2 * SLOW) : m.speed * (left - SLOW / 2));
    }
    return now;
  };
}

// ---- the board ----
// Four rows of 14 units, each from its right end, which is the way a row is built: [size, the home board's word,
// the end board's word (none: the size's colour)]. Three pairs of 7 units are the block, the film's first six
// modules, with a message of their own: the right halves of the top three rows. The same 19 modules make the tall
// frame's 8 rows of 7; there the block's pairs are the second, fourth and sixth rows.
const BOARD = TALL ? [
  [[4, '14 JUNE'], [3, 'MON']],
  [[1, '!'], [6, 'GOOD MORNING']],
  [[4, 'SUNNY'], [1, 'F'], [1, '2'], [1, '7']],
  [[5, '8 MIN'], [2, 'BUS']],
  [[2, '2PM', 'ME'], [5, 'MEETING', 'BUILD']],
  [[3, '7:30'], [4, 'DINNER', 'TODAY']],
  [[1, '1'], [1, '2'], [5, 'LIVERPOOL']],
  [[2, 'FT'], [5, 'ARSENAL']],
] : [
  [[1, '!'], [6, 'GOOD MORNING'], [4, '14 JUNE'], [3, 'MON']],
  [[5, '8 MIN'], [2, 'BUS'], [4, 'SUNNY'], [1, 'F'], [1, '2'], [1, '7']],
  [[3, '7:30'], [4, 'DINNER', 'TODAY'], [2, '2PM', 'ME'], [5, 'MEETING', 'BUILD']],
  [[2, 'FT'], [5, 'ARSENAL'], [1, '1'], [1, '2'], [5, 'LIVERPOOL']],
];
const BLOCK_ROWS = TALL ? [1, 3, 5] : [0, 1, 2], TOP_ROW = BLOCK_ROWS[0], LAST_ROW = BOARD.length - 1;
const RISING = TALL ? 6 : 3; // from this row on, the rows come up from below, already joined
const BLOCK = { 1: '!', 6: 'SPLIT FLAP', 5: 'SIZES', 2: 'SIX', 3: 'GRID', 4: 'ONE' };

// ---- the times (seconds) ----
const arrives = (n) => 4.2 + 1.05 * (n - 2); // 2U to 6U, on to the staircase; each takes SLIDE
const SLIDE = 1.15;
const GLASS = [14.2, 15.5], TURNING = [14.6, 18.9];
const CLEAR = 19.0; // 2U to 6U go, and the camera comes round behind
const JOIN1 = { in: [20.3, 22.1], home: [23.7, 24.7], gap: 20, screws: 24.9 };
const JOIN2 = { strip: [28.8, 30.8], glow: [31.0, 32.2], in: [31.9, 33.3], home: [34.6, 35.8], gap: 74, screws: 35.9 };
const SCREW = 0.75, SCREW_EVERY = 0.28;
const SOLID = [37.6, 38.6], CLOSE = [TALL ? 37.6 : 39.5, 41.0];
const COLOURS_AT = 41.2, MESSAGE_AT = 43.5;
const GRID = [41.5, 42.3, 44.9, 45.8]; // the lines over the block: up, full, until, gone
const SPREAD = [46.0, 47.1]; // tall: the block's rows make room for the ones between
const MORE = 46.2, FOURTH = [46.5, 48.3], CAPS = 48.9;
const HOME_AT = [50.3, 52.9]; // the home board's first and last flap to land
const LAST_AT = [58.6, 59.6], WORDS_AT = 59.9;

// Camera: [time, azimuth (0 front, 90 motor side, 180 behind), elevation, centre x, y, z, width and height to fit,
// lens, how far right of the middle (tall: how far above it)].
const KEYS = TALL ? [
  [0, -38, 9, -20, 0, 6, 122, 183, 30, 0.08],
  [3.6, -12, 5, -20, 0, 8, 118, 177, 30, 0.08],
  [4.6, 1, 5, -40, -50, 16, 150, 330, 30, 0.12],
  [5.5, 6, 5, -61, -91, 22, 200, 480, 29, 0.13],
  [6.6, 10, 5.5, -80, -133, 28, 250, 630, 28, 0.135],
  [7.7, 13, 5.5, -100, -175, 32, 290, 780, 27, 0.135],
  [8.9, 16, 6, -118, -208.5, 35, 330, 900, 26, 0.135],
  [14.0, 19, 6, -118, -208.5, 35, 330, 900, 26, 0.135],
  [16.0, 62, 9, -70, -208.5, 0, 330, 930, 26, 0.155],
  [18.9, 77, 9, -60, -208.5, 0, 330, 930, 26, 0.155],
  [21.0, 136, 17, -46, 0, -6, 185, 278, 30, 0.07],
  [26.4, 145, 15, -46, 0, -6, 180, 270, 30, 0.07],
  [28.7, 134, 18, -112, -PAIR_PITCH, -8, 270, 405, 30, 0.07],
  [31.6, 132, 17, -112, -PAIR_PITCH, -8, 265, 398, 30, 0.07],
  [33.4, 130, 17, -232, -PAIR_PITCH, 0, 225, 338, 30, 0.11],
  [34.6, 132, 17, -230, -PAIR_PITCH, 0, 220, 330, 30, 0.11],
  [36.9, 140, 15, -205, -PAIR_PITCH, -6, 200, 300, 30, 0.11],
  [38.7, 80, 8, -143, -276, 10, 460, 820, 30, 0.05],
  [40.6, 6, 4, -143.5, -84, 35, 345, 518, 30, 0.07],
  [45.8, -1, 3, -143.5, -74.4, 35, 335, 503, 30, 0.07],
  [48.8, -3, 4, -146, -186, 35, 350, 720, 30, 0],
  [57.2, -6, 4, -146, -186, 35, 350, 720, 30, 0],
  [60.0, -8, 4, -146, -186, 35, 350, 720, 30, 0],
] : [
  [0, -40, 9, -20, 0, 6, 100, 112, 22, 0.05],
  [3.6, -12, 5, -20, 0, 8, 120, 122, 22, 0.05],
  [6.4, 8, 5, -56, -84, 24, 300, 320, 20, 0.05],
  [7.9, 13, 5.5, -92, -160, 32, 330, 500, 18, 0.05],
  [10.4, 17, 6, -123, -208.5, 35, 330, 590, 17, 0.05],
  [14.0, 19, 6, -123, -208.5, 35, 330, 590, 17, 0.05],
  [16.6, 70, 9, -70, -208.5, 0, 330, 560, 17, 0.15],
  [18.9, 77, 9, -60, -208.5, 0, 330, 548, 17, 0.15],
  [21.0, 136, 17, -46, 0, -6, 220, 134, 22, 0],
  [26.4, 145, 15, -46, 0, -6, 214, 130, 22, 0],
  [28.7, 152, 14, -118, -PAIR_PITCH, -8, 330, 180, 22, 0],
  [31.6, 152, 13, -118, -PAIR_PITCH, -8, 326, 176, 22, 0],
  [33.4, 134, 16, -238, -PAIR_PITCH, 0, 220, 134, 22, 0],
  [34.6, 136, 16, -236, -PAIR_PITCH, 0, 216, 132, 22, 0],
  [36.9, 144, 14, -205, -PAIR_PITCH, -6, 214, 130, 22, 0],
  [38.7, 80, 8, -143, -166, 10, 460, 500, 20, 0.03],
  [40.6, 6, 4, -143.5, -84, 35, 450, 330, 20, 0.05],
  [45.8, -1, 3, -143.5, -74.4, 35, 430, 300, 20, 0.05],
  [48.8, -3, 4, -292, -111.6, 35, 690, 360, 20, 0],
  [57.2, -7, 4, -292, -111.6, 35, 690, 360, 20, 0],
  [60.0, -9, 4, -292, -111.6, 35, 690, 360, 20, 0],
];
const CAPTIONS = [
  [0.5, 3.7, 'Split-flap modules', 'Six sizes'],
  [5.0, 13.7, '1U to 6U', 'Every unit is 41 mm'],
  [15.4, 19.0, 'The same motor, sensor and board in every size'],
  [20.6, 24.2, 'Any size joins any other', 'Three tabs, three screws'],
  [24.7, 27.3, '5 pins carry power and data'],
  [28.5, 32.3, 'In long modules, a strip carries the chain across'],
  [33.0, 37.2, 'The next module holds the end of the drum'],
  [41.7, 45.7, '6 + 1 = 2 + 5 = 4 + 3'],
];

export async function startFilm(rig) {
  const { stageEl, camera, key, scene } = rig;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  stageEl.dataset.filmStage = '';
  document.body.append(stageEl);
  const caption = document.createElement('div');
  caption.className = 'mx-film-caption';
  caption.innerHTML = '<strong></strong><span></span>';
  stageEl.append(caption);
  rig.resize();
  const aspect = stageEl.clientWidth / stageEl.clientHeight;
  if (aspect < 1) document.body.classList.add('mx-film-tall');
  rig.model.root.visible = false; // the viewer's own module
  rig.floor.visible = false;
  Object.assign(key.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, far: 1500 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.map?.dispose();
  key.shadow.map = null;

  // ---- the look: satin black, lit by long soft boxes, as in the home page's film ----
  const materials = makeMaterials();
  inEnclosureColour(materials);
  const room = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(rig.renderer);
  room.background = new THREE.Color('#0a0b0d');
  for (const [w, h, x, y, z, light] of [
    [9, 3, 0, 8, 2, 7], [2.2, 9, -8, 1.5, 4, 5], [1.6, 9, 8, 1, 2.5, 6], [8, 1.2, 0, 2, -8, 3], [9, 5, -5, 5, 8, 2.6], [4, 7, 9, 0, 6, 1.2],
    [2.5, 10, -8, 0, -5, 11], [2.5, 10, 8, 0, -5, 11], [12, 1.5, 0, -7, -5, 7], [10, 6, 0, -1, 10, 0.75],
  ]) {
    const box = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(light, light, light * 1.04), side: THREE.DoubleSide }));
    box.position.set(x, y, z); box.lookAt(0, 0, 0); room.add(box);
  }
  const studio = pmrem.fromScene(room, 0.03).texture;
  for (const [id, color, roughness] of [['enclosure', '#1d1e22', 0.4], ['cap', '#1d1e22', 0.4], ['retainer', '#1a1b1e', 0.44], ['drum', '#1a1b1e', 0.44], ['flange', '#1a1b1e', 0.44]]) {
    Object.assign(materials[id], { roughness, envMap: studio, envMapIntensity: 1 }).color.set(color);
  }
  key.intensity = 1.2; // any more, and the colour flaps go pale
  rig.rim.intensity = 2.6; rig.rim.color.set('#ffffff');
  stageEl.style.background = 'radial-gradient(closest-side, #1c1c1c 0%, #131313 45%, #000 100%)';
  /** The flaps a deeper black than the viewer's, their print as it is. */
  const deepen = (m) => {
    const before = m.onBeforeCompile, key0 = m.customProgramCacheKey();
    m.onBeforeCompile = (...a) => {
      before.apply(m, a);
      a[0].fragmentShader = a[0].fragmentShader.replace('#include <roughnessmap_fragment>',
        'float print = smoothstep(0.03, 0.3, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));\ndiffuseColor.rgb *= mix(0.5, 1.0, print);\n#include <roughnessmap_fragment>')
        .replace('#include <opaque_fragment>', 'outgoingLight *= mix(0.55, 1.0, print);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => key0 + 'deep';
  };

  // ---- the modules: one of each size, and copies of them ----
  const FAR = 1e4;
  /** A group's plain meshes joined into one for each material, in the group's own frame. */
  function joined(group, keep = () => true) {
    const byMaterial = new Map();
    group.updateMatrixWorld(true);
    const home = group.matrixWorld.clone().invert();
    group.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !keep(o)) return;
      const geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', ...(o.material.map ? ['uv'] : [])].includes(name)) geometry.deleteAttribute(name);
      geometry.clearGroups();
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(home, o.matrixWorld));
      if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
      byMaterial.get(o.material).push(geometry);
    });
    return [...byMaterial].map(([material, list]) => [material, mergeGeometries(list, false)]);
  }
  /** The enclosure is built in slices along its length; as glass, the faces between them would show: drop them. */
  function withoutSlices(geometry, far) {
    const p = geometry.getAttribute('position'), nm = geometry.getAttribute('normal'), pos = [], nrm = [];
    const faces = [0, 6.8, far + 1, far + 8];
    for (let i = 0; i < p.count; i += 3) {
      if (Math.abs(nm.getZ(i)) > 0.99 && !faces.some((z) => Math.abs(z - p.getZ(i)) < 0.05)) continue;
      for (let k = i; k < i + 3; k++) { pos.push(p.getX(k), p.getY(k), p.getZ(k)); nrm.push(nm.getX(k), nm.getY(k), nm.getZ(k)); }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    return out;
  }
  const SHELL = ['enclosure', 'retainer', 'cap']; // what turns to glass
  const INSIDE = ['motor', 'hall', 'board', 'wires', 'nuts', 'boardScrew', 'retainerScrews'];
  const first = {}, shellOf = {}, glassOf = {}, capOf = {}, screwsOf = {};
  for (const n of UNITS) {
    const unit = first[n] = await buildUnit(n, { faces: WORDS[n], materials });
    for (const m of unit.flaps.material.slice(0, 2)) { deepen(m); m.roughness = 0.85; m.envMapIntensity = 0.45; }
    // add() moves these parts out of unit.root, so copy() finds only the rest there.
    const shell = new THREE.Group();
    shell.add(...SHELL.map((id) => unit.parts[id]));
    shellOf[n] = joined(shell);
    glassOf[n] = withoutSlices(mergeGeometries(shellOf[n].filter(([m]) => !m.map).map(([, g]) => g)), unit.size.far);
    const cap = new THREE.Group();
    cap.add(buildUnitCap(materials, unitSize(n)));
    capOf[n] = joined(cap);
    screwsOf[n] = [true, false].flatMap((top) => [...unitScrews(materials, unitSize(n).far, top).children]);
  }
  const meshes = (list) => {
    const g = new THREE.Group();
    for (const [material, geometry] of list) { const o = new THREE.Mesh(geometry, material); o.castShadow = o.receiveShadow = true; g.add(o); }
    return g;
  };

  // A see-through enclosure is drawn twice: solid where the sweep along it has passed, glass where it hasn't. The
  // glass is nearly clear face on and brighter where a surface turns away from the camera.
  const patch = (mat, sweep, fragment) => {
    mat.onBeforeCompile = (s) => {
      s.uniforms.uSweep = sweep;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong;').replace('#include <project_vertex>', '#include <project_vertex>\nvAlong = transformed.z;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong;\nuniform float uSweep;').replace('#include <opaque_fragment>', fragment + '\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => fragment;
    return mat;
  };
  const EDGE_GLOW = 'outgoingLight += vec3(0.55, 0.75, 1.0) * 0.9 * smoothstep(5.0, 0.0, abs(vAlong - uSweep));';
  function seeThrough(shell, n) {
    const sweep = { value: -FAR }, body = shell.children[shellOf[n].findIndex(([m]) => m === materials.enclosure)];
    const solids = shell.children.map((o) => [o, o.material, patch(o.material.clone(), sweep, `if (vAlong <= uSweep) discard;\n${EDGE_GLOW}`)]);
    const glass = new THREE.Mesh(glassOf[n], patch(new THREE.MeshStandardMaterial({ color: '#a9bdd8', roughness: 0.18, transparent: true, depthWrite: false, envMapIntensity: 1.3 }), sweep,
      `if (vAlong > uSweep) discard;
      diffuseColor.a = mix(0.05, 0.6, pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2));
      ${EDGE_GLOW}`));
    glass.renderOrder = 5;
    body.parent.add(glass);
    /** u: 0 solid, 1 glass; from the motor end to the far end. */
    return (u) => {
      sweep.value = u <= 0 ? -FAR : u >= 1 ? FAR : -6 + (UNIT * n + 16) * u;
      for (const [o, plain, swept] of solids) { o.material = u <= 0 ? plain : swept; o.visible = u < 1; o.castShadow = u < 0.5; }
      glass.visible = u > 0;
    };
  }

  /**
   * A module of size n in its own holder. `whole`: with everything inside it, and its enclosure can turn to glass;
   * otherwise only what shows from the front.
   */
  function copy(n, { whole = false } = {}) {
    const root = first[n].root.clone(false), from = first[n].root.children;
    root.matrixAutoUpdate = false;
    const shell = meshes(shellOf[n]);
    root.add(shell);
    const part = {}; // everything but the SHELL parts, which are the merged shell above
    for (const o of from) if (whole || !INSIDE.includes(o.name)) { part[o.name] = o.clone(); root.add(part[o.name]); }
    const flaps = part.rotor.children.find((o) => o.isInstancedMesh);
    flaps.geometry = flaps.geometry.clone();
    flaps.userData.flapSet = first[n].flaps.userData.flapSet;
    // Three screws into this module's lugs, through the next module or the end cap.
    const driven = screwsOf[n].map((s) => { const o = s.clone(); root.add(o); o.visible = false; return { o, at: o.position.clone(), turn: o.quaternion.clone(), out: new THREE.Vector3(0, -1, 0).applyQuaternion(o.quaternion) }; });
    const holder = new THREE.Group();
    holder.add(root);
    scene.add(holder);
    const pins = [];
    root.traverse((o) => { if (o.name === 'J1') pins.push(o); });
    return {
      n, holder, root, flaps, spin: part.rotor.children.find((o) => !o.isInstancedMesh), flangeSpin: part.drumFlange.children[0], ringSpin: part.drumRing?.children[0] || null,
      glass: whole ? seeThrough(shell, n) : null,
      pins: (on) => { for (const o of pins) o.visible = on; },
      /** The screws, going in one after another from time a; those a row above or below covers are just there. */
      screws(t, a, top = true, bottom = true) {
        driven.forEach(({ o, at, turn, out }, i) => {
          const u = span(t, a + i * SCREW_EVERY, a + i * SCREW_EVERY + SCREW);
          o.visible = u > 0;
          if (!o.visible) return;
          const left = (i < 2 ? top : bottom) ? (1 - u) ** 2 : 0;
          o.position.copy(at).addScaledVector(out, 42 * left);
          o.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -26 * left));
        });
      },
    };
  }

  // The board's modules, each at its place: x of its motor face, y of its row. The six of the block come first, and
  // are the film's from the start.
  const tiles = BOARD.flatMap((row, r) => {
    let at = 0;
    const units = row.reduce((sum, [n]) => sum + n, 0);
    return row.map(([n, home, end], c) => {
      const b = BLOCK_ROWS.indexOf(r), block = b >= 0 && c < 2, last = c === row.length - 1;
      const m = Object.assign(copy(n, { whole: block }), { r, c, b, block, last, x: -UNIT * at, y: -ROW_PITCH * (r - TOP_ROW), left: units - at - n });
      if (last) { m.cap = meshes(capOf[n]); m.root.add(m.cap); }
      at += n;
      return Object.assign(m, { home, end });
    });
  });
  const hero = Object.fromEntries(tiles.filter((m) => m.block).map((m) => [m.n, m]));

  // The flaps' plan. The home board lands in reading order, its last flap at the end of HOME_AT; the last board's
  // colours come in a wave from the top left corner, then its words.
  const reading = [...tiles].sort((a, b) => a.r - b.r || b.c - a.c);
  const wave = (m) => TALL ? (m.left + 1.6 * m.r) / 17.2 : (m.left + 2.5 * m.r) / 21.5;
  const RUNS = { 1: [JOIN1.home[1] + 0.2], 6: [JOIN1.home[1] + 0.2], 5: [JOIN2.home[1] + 0.2], 2: [JOIN2.home[1] + 0.2], 3: [SOLID[0]], 4: [SOLID[0]] };
  for (const m of tiles) {
    const home = [HOME_AT[0] + ((HOME_AT[1] - HOME_AT[0]) * reading.indexOf(m)) / (reading.length - 1), m.home];
    const last = m.end ? [WORDS_AT + 0.22 * ['BUILD', 'ME', 'TODAY'].indexOf(m.end), m.end] : [LAST_AT[0] + (LAST_AT[1] - LAST_AT[0]) * wave(m), COLOUR[m.n]];
    if (!m.block) { m.at = turns(m.n, COLOUR[m.n], [home, last]); continue; }
    const place = [6, 1, 2, 5, 4, 3].indexOf(m.n);
    m.at = turns(m.n, COLOUR[m.n], [
      m.n === 1 ? [2.4, NAME[1]] : [arrives(m.n) + SLIDE + 2.15, NAME[m.n]],
      [TURNING[1] + 0.05 * m.n, COLOUR[m.n], TURNING[0] + 0.05 * m.n],
      [COLOURS_AT + 0.07 * place, COLOUR[m.n], RUNS[m.n][0]],
      [MESSAGE_AT + 0.12 * place, BLOCK[m.n]],
      home, last,
    ]);
  }

  // What the joins need: the 5U's and 3U's chain extender in its holder, the drum support on the next one's wall.
  const strip = {};
  for (const n of [5, 3]) {
    strip[n] = new THREE.Group();
    strip[n].add(buildExtender(materials, unitSize(n)), buildExtenderHolder(materials, unitSize(n)));
    hero[n].root.add(strip[n]);
  }
  const support = {};
  for (const n of [2, 4]) { support[n] = buildDrumSupport(materials, { far: 0 }); hero[n].root.add(support[n]); }

  // Glows: the signal on its way along the extender, and the five pins as they meet.
  const dot = document.createElement('canvas');
  dot.width = dot.height = 128;
  const g2 = dot.getContext('2d'), grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(43,212,106,.95)'); grad.addColorStop(0.3, 'rgba(43,212,106,.4)'); grad.addColorStop(1, 'rgba(43,212,106,0)');
  g2.fillStyle = grad; g2.fillRect(0, 0, 128, 128);
  const glowMap = new THREE.CanvasTexture(dot);
  glowMap.colorSpace = THREE.SRGBColorSpace;
  const halo = (parent, size, x, y, z) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
    s.renderOrder = 9; s.scale.setScalar(size); s.position.set(x, y, z); s.visible = false;
    parent.add(s);
    return s;
  };
  const CHAIN = [-42.8, 9.5], TAIL = 16;
  const beads = Array.from({ length: TAIL }, (_, k) => halo(hero[5].root, 13 * (1 - 0.6 * (k / TAIL)), ...CHAIN, 0));
  const pinGlow = [[6, JOIN1], [2, JOIN2]].map(([n, join]) => [halo(hero[n].root, 34, ...CHAIN, -2), join]);
  const flash = (sprite, o, scale) => { sprite.visible = o > 0.003; sprite.material.opacity = o; if (scale) sprite.scale.setScalar(scale); };

  // ---- the grid lines ----
  // Upright lines every unit, in the plane of the enclosures' front faces. On the staircase each comes down to the
  // module that ends on it, and shows again under the last one; over the block they run the whole height.
  const FRONT = 35.1;
  const lines = [];
  const line = (scene0, k, y0, y1, colour = '#6f7680') => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(0.7, y1 - y0), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, depthWrite: false }));
    o.position.set(-UNIT * k, (y0 + y1) / 2, FRONT + (scene0 === 'block' ? 0.4 : 0));
    o.renderOrder = 3;
    scene.add(o);
    lines.push({ o, scene0, k, foot: y1 < -400 });
  };
  const TOP = 37 + 16, STAIR_END = -37.4 - STAIR_PITCH * 5;
  for (let k = 0; k <= 6; k++) {
    line('stairs', k, k ? 37 - STAIR_PITCH * (k - 1) : 37, TOP);
    line('stairs', k, STAIR_END - 16, STAIR_END);
  }
  for (let k = 0; k <= 7; k++) line('block', k, -37.4 - ROW_PITCH * 2 - 16, TOP, '#c9d0da');
  function placeLines(t) {
    for (const { o, scene0, k, foot } of lines) {
      const a = foot ? arrives(6) + 0.8 + 0.04 * k : k < 2 ? 4.4 + 0.2 * k : arrives(k) + 0.55;
      o.material.opacity = scene0 === 'stairs' ? 0.6 * smooth(span(t, a, a + 0.6)) * (1 - smooth(span(t, 13.6, 14.3)))
        : 0.55 * smooth(span(t, GRID[0] + 0.05 * k, GRID[1] + 0.05 * k)) * (1 - smooth(span(t, GRID[2], GRID[3])));
      o.visible = o.material.opacity > 0.002;
    }
  }

  // ---- where everything is ----
  function placeHeroes(t) {
    const stairs = t < CLEAR + 1.25;
    const rows = 1 - smooth(span(t, ...CLOSE)); // the pairs apart (1), closed up (0)
    for (const m of Object.values(hero)) {
      const { n } = m;
      let x = m.x, y = -ROW_PITCH * m.b - (PAIR_PITCH - ROW_PITCH) * m.b * rows, on = true;
      if (TALL) y += (m.y - y) * smooth(span(t, ...SPREAD));
      if (n === 1) { x = 0; y = 0; }
      else if (stairs) {
        const a = arrives(n), go = span(t, CLEAR + 0.05 * (6 - n), CLEAR + 0.05 * (6 - n) + 1.0);
        on = t >= a;
        const left = 1 - settle(span(t, a, a + SLIDE)); // up from below, or on a tall frame from the left: clear of the caption
        x = -1100 * go * go - (TALL ? 620 * left : 0); y = -STAIR_PITCH * (n - 1) - (TALL ? 0 : 340 * left);
      } else if (n === 6 || n === 2) {
        const join = n === 6 ? JOIN1 : JOIN2;
        on = t >= join.in[0];
        x = m.x - join.gap * (1 - smooth(span(t, ...join.home))) - 1500 * (1 - settle(span(t, ...join.in)));
      } else on = n === 5 ? t > (TALL ? 24.5 : 26.6) : t > (TALL ? 35.5 : 37.0);
      m.holder.visible = on;
      m.holder.position.set(x, y, 0);
      m.pins(!stairs && [6, 2, 4].includes(n));
      // Glass from the staircase's end; the 1U and the 5U stay so for their joins.
      const back = n === 1 || n === 5 ? span(t, ...SOLID) : stairs ? 0 : 1;
      m.glass(back > 0 ? 1 - back : span(t, GLASS[0] + 0.06 * n, GLASS[1] + 0.06 * n));
      m.screws(t, n === 1 ? JOIN1.screws : n === 5 ? JOIN2.screws : n === 3 && t > 30 ? 30 : m.last ? capAt(m) + 0.8 : t > MORE ? MORE + 1.2 : 1e6, !stairs && t < MORE || m.r === 0, t < MORE || m.r === LAST_ROW);
      if (m.last) placeCap(m, t);
    }
    const u = smooth(span(t, ...JOIN2.strip));
    strip[5].visible = t >= JOIN2.strip[0]; strip[5].position.set(0, 0, (TALL ? 560 : 330) * (1 - u));
    strip[3].visible = support[4].visible = support[2].visible = !stairs;
    beads.forEach((s, k) => {
      const v = (t - JOIN2.glow[0] - k * 0.022) / (JOIN2.glow[1] - JOIN2.glow[0]);
      s.position.z = 14 + 190 * clamp01(v);
      flash(s, v > 0 && v < 1.12 ? 0.85 * (1 - k / TAIL) * (1 - smooth(span(v, 1, 1.12))) : 0);
    });
    for (const [s, join] of pinGlow) { const a = join.home[1] - 0.12; flash(s, 0.9 * smooth(span(t, a, a + 0.15)) * (1 - smooth(span(t, a + 0.35, a + 1.4))), 24 + 18 * span(t, a, a + 1.4)); }
  }
  // The end cap on each row's left end.
  const capAt = (m) => CAPS + (TALL ? 0.09 : 0.15) * m.r;
  function placeCap(m, t) {
    const c = capAt(m);
    m.cap.visible = t >= c;
    m.cap.position.z = 260 * (1 - settle(span(t, c, c + 0.9)));
  }
  function placeRest(t) {
    for (const m of tiles) {
      if (m.block) continue;
      const rising = m.r >= RISING;
      const a = rising ? FOURTH[0] : TALL ? MORE + 0.35 + 0.3 * m.c + 0.07 * m.r : MORE + 0.3 * (m.c - 2) + 0.14 * m.r;
      m.holder.visible = t >= a;
      m.holder.position.set(m.x - (rising ? 0 : 640 * (1 - settle(span(t, a, a + 1.25)))), m.y - (rising ? (TALL ? 700 : 300) * (1 - settle(span(t, ...FOURTH))) : 0), 0);
      m.screws(t, m.last ? capAt(m) + 0.8 : rising ? 0 : a + 1.2, m.r === 0, m.r === LAST_ROW && m.last);
      if (m.last) placeCap(m, t);
    }
  }

  // ---- camera and lights ----
  scene.add(key.target, rig.rim.target);
  const KEY_FROM = new THREE.Vector3(-270, 510, 360), RIM_FROM = new THREE.Vector3(140, 60, -120), UP = new THREE.Vector3(0, 1, 0);
  const view = KEYS[0].slice(1).map((_, k) => through(KEYS.map((row) => [row[0], row[k + 1]])));
  const at = new THREE.Vector3(), way = new THREE.Vector3();
  function aim(t) {
    const [az, el, x, y, z, w, h, fov, shift] = view.map((f) => f(t));
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el), tan = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
    const dist = Math.max(h / 2 / tan, w / 2 / (tan * aspect));
    at.set(x, y, z);
    camera.fov = fov;
    camera.position.copy(at).addScaledVector(way.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), dist);
    camera.lookAt(at);
    if (TALL) camera.setViewOffset(1000 * aspect, 1000, 0, 1000 * shift, 1000 * aspect, 1000); // clear of the caption below
    else if (shift > 0.001) camera.setViewOffset(1000 * aspect, 1000, -1000 * aspect * shift, 0, 1000 * aspect, 1000); else camera.clearViewOffset();
    camera.near = Math.max(5, dist - 900); camera.far = dist + 900;
    camera.updateProjectionMatrix();
    // The lights stand still for the views from the front, and go round with the camera behind the modules.
    const round = THREE.MathUtils.degToRad(Math.max(0, az - 20));
    key.target.position.copy(at); key.target.updateMatrixWorld();
    key.position.copy(KEY_FROM).applyAxisAngle(UP, round).add(at);
    rig.rim.target.position.copy(at); rig.rim.target.updateMatrixWorld();
    rig.rim.position.copy(RIM_FROM).applyAxisAngle(UP, round).add(at);
  }
  const [title, sub] = caption.children;
  function captionAt(t) {
    const c = CAPTIONS.find(([a, b]) => t >= a && t <= b);
    if (!c) { caption.style.opacity = '0'; return; }
    const [a, b, text, small = ''] = c, o = Math.min(smooth((t - a) / 0.4), smooth((b - t) / 0.4));
    title.textContent = text; sub.textContent = small;
    caption.style.opacity = String(o);
    caption.style.transform = `translateY(${(1 - o) * 1.2}vh)`;
  }

  return {
    ready: true, fps: FPS, frames: Math.round(END * FPS),
    chapters: [{ at: 0, title: 'Six sizes' }, { at: 19, title: 'How they join' }, { at: 38, title: 'One grid' }],
    frame(i, draw = true) {
      const t = i / FPS;
      placeHeroes(t); placeRest(t); placeLines(t);
      if (draw) for (const m of tiles) if (m.holder.visible) rig.pose(m, m.at(t) * STEP);
      aim(t); captionAt(t);
      if (draw) rig.draw();
    },
  };
}
