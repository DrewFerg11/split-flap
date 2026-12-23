// The build film, rendered frame by frame by scripts/record-film.mjs (--film build): one 33 mm module put
// together from its parts. They start laid out in rows, then go together in the order it is really built: the board's components, the two cables (one
// plugged, one soldered to the hall sensor), then everything into a see-through enclosure. It powers up,
// turns until the magnet passes the hall sensor, counts to its flap on the motor's encoder, and the glass
// turns solid; then nine more modules and two end caps join it and spell SPLIT FLAP! Each frame is set from its time.
import { STEP, FLAPS, PITCH, REST, HALL, HALL_EDGE, CPR, CONNECTORS, WIRES, boardYZ, hallActive, shownIndex, wirePaths } from './module-data.js';
import { ITEMS, wireGeometry, showFaces, restingFaces } from './module-model.js';
import { STYLE } from './module-film.js';
import { FLAP_TIME, LOAD_TIME, TRANSFER, flapStart, flapApproach, flapFlight, gridPlace } from './flap-flight.js';

export const FPS = 60;
const LEAD = 4.8, END = 52.6; // the laid-out parts run from -LEAD to 0; every other time counts from there
const ALONG = PITCH - 0.1, ROW_PITCH = 74.4; // enclosure height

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

// The board first, floating well to the right: its components drop on, small ones first.
const ASIDE = -80, TOGETHER = [9.4, 11.4]; // how far right (module z) the electronics start, and when they come over
const PIECES_AT = 0.3, PIECE_EVERY = 0.05, PIECE_TIME = 1.3;
// The motor and the sensor join it, then the cables: each flies in, then closes on its two ends.
const WAIT = { motor: [0, 0, -58], hall: [6, -16, -70], board: [0, 0, -110] };
const ARRIVE = { motor: [3.9, 5.3, [-13, 29, 22]], hall: [4.8, 6.1, [-20, 57, 8]] }; // from the layout
const CABLES = {
  motor: { ref: 'J3', in: [3.6, 5.0], from: [0, 3, 62], partEnd: [5.8, 6.2], boardEnd: [6.1, 6.5] },
  hall: { ref: 'J5', in: [4.5, 6.0], from: [0, 27, 29], partEnd: [6.7, 7.1], boardEnd: [9.0, 9.4] },
};
const SOLDER = [7.35, 7.95, 8.55], SOLDER_TIME = 0.42; // the hall sensor's three joints

// The parts going in: [part, from (mm, module x y z), start, end]. The motor, the sensor and the board go in
// on their wires from the motor side; the cap, the nuts and the drum from the open far side.
const MOVES = [
  ['cap', [0, 0, 230], 9.9, 11.4],
  ['motor', WAIT.motor, 11.2, 12.6],
  ['hall', WAIT.hall, 11.5, 13.1],
  ['board', WAIT.board, 12.3, 14.6],
  ['boardScrew', [-260, 0, 0], 14.1, 15.4],
  ['nuts', [0, 0, 240], 14.5, 15.9],
  ['retainer', [0, 0, -210], 15.2, 16.8],
  ['retainerScrews', [0, 0, -230], 16.0, 17.6],
];
const WIRED = ['motor', 'hall', 'board'];
// The opening: every part laid out facing the camera, the flaps in four rows of 13 above the rest. [part,
// scene x, y of its middle, turned to face us]. The enclosure, the board, the motor and the sensor are
// already where they are needed; the rest are put away once the camera has gone in to the board.
const LAID_OUT = [
  ['drumFlange', -126, 3, true], ['rotor', -72, 3, false], ['retainer', 42, -2, true],
  ['cap', 71, 25, true], ['nuts', 65, -13, true], ['retainerScrews', 77, -13, false], ['boardScrew', 71, -13, false],
];
const PUT_AWAY = [0.2, 1.3];
const FLAP_ROW = 13, FLAP_GRID = { x: -118, y: 142, dx: 36.4, dy: 26.5 };
// The drum waits beside the enclosure while its flaps go on in order, then slides in, the drum-flange first.
const DRUM_WAIT = 66, DRUM_ON = [17.3, 18.7], DRUM_IN = [23.5, 25.3];
const FLAPS_AT = 18.6, flapAt = (k) => FLAPS_AT + flapStart(k);

// The drum, in flaps turned: found by the hall sensor at HALL_EDGE (flap 13), then on to S.
const WALL = ['SPLIT', 'FLAP!'];
// The landing cut's board, three rows of twelve, and when it starts turning to each message.
const COLS = 12;
const SAYS = [
  [6.9, ['', ' SPLIT FLAP', '']],
  [10.4, ['LONDON 09:45', 'PARIS  10:30', 'TOKYO  11:15']],
  [14.4, ['MON  14 JUNE', 'SUNNY   72 F', 'MEETING 2 PM']],
  [20.35, null], // a wave of the six colour flaps, landing from here on, corner to corner
  [21.5, ['   BUILD', '     ME', '   TODAY']],
].map(([t, rows]) => [t, rows?.map((row) => row.padEnd(COLS)).join('')]);
const EDGE = HALL_EDGE / STEP, HERO = ITEMS.indexOf(WALL[0][0]);
const POWER = 27.4;
const drumAt = through([[27.9, 1], [29.9, EDGE - 0.6], [31.4, EDGE + 0.6], [32.6, EDGE + 1.2], [35.2, EDGE + 2.9], [37.6, EDGE + 5.0], [38.4, HERO - 0.55], [39.1, HERO]]);
const EDGE_AT = (() => { let t = 28; while (drumAt(t) < EDGE) t += 1 / 240; return t; })();
const PULSE = [EDGE_AT + 0.05, EDGE_AT + 1.35]; // the signal, from the sensor to the board
const COUNTING = [32.3, 32.9, 37.6, 38.6]; // the encoder's glow: up, full, until, gone
const SOLID = [39.3, 40.7];

// The finale: the first module is the top left one; an end cap closes each row's far (left) end.
const RUN = 15; // flaps a second
const wallIn = (r, c) => (r === 0 ? 40.8 + 0.3 * (c - 1) : 41.4 + 0.3 * c);
const wallLands = (r, c) => 45.2 + 0.27 * (r === 0 ? c - 1 : 4 + c);
const END_CAPS = [[42.9, 44.9], [43.4, 46.2]]; // per row: slides in, turns solid
function wallDrum(t, target, land) {
  const left = Math.max(0, land - t), slow = 0.5;
  return FLAPS * 3 + target - (left < slow ? (RUN * left * left) / (2 * slow) : RUN * (left - slow / 2));
}

// Camera: [time, azimuth (0 = front, 90 = motor side), elevation, centre (scene x, y, z), radius to fit].
const KEYS = [
  [-LEAD, -16, 3, -46, 141, 0, 27],
  [-4.1, -14, 3, -40, 140, 0, 30],
  [-2.0, -6, 6, 92, 54, 0, 147],
  [-0.9, -1, 7, 92, 54, 0, 142],
  [0.9, 24, 15, 212, -2, -26, 48],
  [3.6, 10, 14, 194, -6, -29, 39],
  [5.4, 24, 16, 166, -6, -10, 60],
  [7.2, 30, 16, 168, -25, 10, 15],
  [8.8, 38, 13, 168, -25, 10, 12.5],
  [9.7, 38, 16, 160, -12, -6, 58],
  [11.3, 44, 20, 36, -1, -4, 90],
  [12.6, 42, 19, 30, -1, -4, 88],
  [13.9, 40, 18, 12, -1, -5, 70],
  [16.1, 46, 17, 10, -1, -4, 66],
  [18.7, -22, 17, -32, 0, 0, 86],
  [23.2, -46, 15, -36, 0, 0, 84],
  [25.1, -30, 13, -6, 0, 0, 68],
  [27.9, 70, 8, 12, -3, -6, 54],
  [31.5, 77, 5, 14, -4, -8, 48],
  [33.1, 72, 8, 19, 0, 2, 28],
  [35.2, 64, 9, 19, 0, 2, 28],
  [37.2, 28, 11, 0, -1, 0, 56],
  [39.2, 17, 8, 0, -1, 0, 54],
  [40.5, 8, 9, 6, -3, 0, 64],
  [42.7, -12, 10, 70, -34, 0, 108],
  [44.9, -20, 10, 77, -38, 0, 108],
  [48.1, -9, 6, 77, -38, 0, 105],
  [END, 0, 3, 77, -38, 0, 102],
];
const camera0 = KEYS[0].slice(1).map((_, k) => through(KEYS.map((key) => [key[0], key[k + 1]])));

const counts = (t) => Math.max(0, Math.round((drumAt(t) - EDGE) * (CPR / FLAPS)));
const CAPTIONS = [
  [-2.5, -0.4, 'Split-flap module', 'From parts to display'],
  [0.9, 3.5, 'Module board'],
  [4.6, 9.2, 'Motor and hall sensor'],
  [18.9, 23.2, 'Drum and 52 flaps'],
  [27.4, 29.7, 'Power on', 'It doesn’t know which flap is showing'],
  [30.0, 32.2, 'A magnet passes the hall sensor', 'Now it knows where the drum is'],
  [32.6, 39.3, 'The encoder counts to the right flap', (t) => counts(t).toLocaleString('en-US') + ' counts'],
];

/** `cut`: 'build', the whole film; 'landing', the short silent loop for the home page (see startLanding). */
export async function startFilm(rig, cut = 'build') {
  const { THREE, stageEl, camera, key, parts, model } = rig;
  const style = document.createElement('style');
  style.textContent = STYLE + '.mx-film-caption span { font-variant-numeric: tabular-nums; }';
  document.head.append(style);
  stageEl.dataset.filmStage = '';
  document.body.append(stageEl);
  const caption = document.createElement('div');
  caption.className = 'mx-film-caption';
  caption.innerHTML = '<strong></strong><span></span>';
  stageEl.append(caption);
  const [title, sub] = caption.children;
  rig.resize();
  const aspect = stageEl.clientWidth / stageEl.clientHeight;
  if (aspect < 1) { camera.fov = 46; document.body.classList.add('mx-film-tall'); }
  Object.assign(key.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, far: 900 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.map?.dispose();
  key.shadow.map = null;

  // A see-through part is drawn twice: solid where the sweep has passed (scene x past `sweep`), glass where
  // it hasn't. The glass is nearly clear face on and brighter where a surface turns away from the camera.
  const FAR = 1e5;
  const patch = (mat, sweep, fragment) => {
    mat.onBeforeCompile = (s) => {
      s.uniforms.uSweep = sweep;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSceneX;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSceneX = (modelMatrix * vec4(transformed, 1.0)).x;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSceneX;\nuniform float uSweep;')
        .replace('#include <opaque_fragment>', fragment + '\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => fragment;
    return mat;
  };
  // The landing cut's modules are satin black, lit by long soft boxes: black shows its shape by what it
  // reflects.
  const black = cut === 'landing';
  let studio = null;
  if (black) {
    const room = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(rig.renderer);
    room.background = new THREE.Color('#0a0b0d');
    const box = (w, h, x, y, z, light) => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(light, light, light * 1.04), side: THREE.DoubleSide }));
      o.position.set(x, y, z); o.lookAt(0, 0, 0); room.add(o);
    };
    box(9, 3, 0, 8, 2, 7); box(2.2, 9, -8, 1.5, 4, 5); box(1.6, 9, 8, 1, 2.5, 6); box(8, 1.2, 0, 2, -8, 3); box(9, 5, -5, 5, 8, 2.6); box(4, 7, 9, 0, 6, 1.2);
    // Against black, the parts' edges need light of their own: tall strips behind them on both sides, a long
    // one below, and a broad dim one in front for the flat faces.
    box(2.5, 10, -8, 0, -5, 11); box(2.5, 10, 8, 0, -5, 11); box(12, 1.5, 0, -7, -5, 7); box(10, 6, 0, -1, 10, 0.75);
    studio = pmrem.fromScene(room, 0.03).texture;
    rig.rim.intensity = 2.6; rig.rim.color.set('#ffffff');
    // Nearly black, and black at the frame's edges, so the film sits in the site's black page.
    stageEl.style.background = 'radial-gradient(closest-side, #1c1c1c 0%, #131313 45%, #000 100%)';
  }
  const finish = (materials) => {
    if (!black) return;
    for (const [id, color, roughness] of [['enclosure', '#1d1e22', 0.4], ['cap', '#1d1e22', 0.4], ['retainer', '#1a1b1e', 0.44], ['drum', '#1a1b1e', 0.44], ['flange', '#1a1b1e', 0.44]]) {
      const m = materials[id];
      if (!m) continue;
      m.color.set(color); m.roughness = roughness; m.envMap = studio; m.envMapIntensity = 1;
    }
  };
  // The first module's parts carry their own copies of the plastic: the ones in the enclosure's colour.
  if (black) {
    const grey = model.materials.enclosure.color.getHex();
    for (const [id, as] of [['enclosure', 'enclosure'], ['cap', 'cap'], ['retainer', 'retainer'], ['rotor', 'drum'], ['drumFlange', 'flange']]) {
      parts[id].traverse((o) => { for (const m of [o.material].flat()) if (m?.color?.getHex() === grey && !m.map) finish({ [as]: m }); });
    }
  }
  const EDGE_GLOW = 'outgoingLight += vec3(0.55, 0.75, 1.0) * 0.9 * smoothstep(5.0, 0.0, abs(vSceneX - uSweep));';
  const isLug = (o) => { for (let p = o; p; p = p.parent) if (p.name === 'lug') return true; return false; };
  function seeThrough(group) {
    const sweep = { value: FAR }, meshes = [];
    group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const glass = (flat) => patch(new THREE.MeshStandardMaterial({ color: '#a9bdd8', roughness: 0.18, transparent: true, depthWrite: false, envMapIntensity: 1.3, flatShading: flat }), sweep,
      `if (vSceneX > uSweep) discard;
      diffuseColor.a = mix(0.09, 0.62, pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2));
      ${EDGE_GLOW}`);
    const clear = glass(false), clearFlat = glass(true);
    const list = meshes.map((o) => {
      const solid = patch(o.material.clone(), sweep, `if (vSceneX <= uSweep) discard;\n${EDGE_GLOW}`);
      solid.transparent = false; solid.opacity = 1; solid.depthWrite = true;
      const g = new THREE.Mesh(o.geometry, isLug(o) ? clearFlat : clear);
      g.renderOrder = 5;
      o.add(g);
      return { o, solid, g };
    });
    return {
      /** x: where the sweep is (FAR: all glass; -FAR: all solid). */
      set(x) {
        sweep.value = x;
        for (const { o, solid, g } of list) { o.material = solid; o.castShadow = x < -20; g.visible = x > -FAR; }
      },
    };
  }

  // The wall's modules, copies of one with the real character drum, everything inside each.
  const chars = await rig.makeModule({ size: '33', endCap: true });
  finish(chars.materials);
  const capPart = chars.parts.endCap;
  capPart.removeFromParent();
  // The first module's board, in pieces.
  const kit = (await rig.makeModule({ size: '33', pieces: true })).parts.board;
  parts.board.clear();
  parts.board.add(...kit.children);
  for (const id of ['plate', 'tabScrews', 'tabScrewBottom']) chars.parts[id].visible = parts[id].visible = false;
  model.flaps.material = [chars.flaps.material[0], chars.flaps.material[1], model.flaps.material[2]];
  if (black) for (const m of model.flaps.material.slice(0, 2)) { // a deeper black, the print left as it is
    const before = m.onBeforeCompile, key0 = m.customProgramCacheKey();
    m.onBeforeCompile = (...a) => {
      before.apply(m, a);
      a[0].fragmentShader = a[0].fragmentShader.replace('#include <roughnessmap_fragment>',
        'float print = smoothstep(0.03, 0.3, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));\ndiffuseColor.rgb *= mix(0.5, 1.0, print);\n#include <roughnessmap_fragment>')
        .replace('#include <opaque_fragment>', 'outgoingLight *= mix(0.55, 1.0, print);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => key0 + 'deep';
    m.needsUpdate = true;
  }
  model.flaps.userData.flapSet = chars.flaps.userData.flapSet;
  model.flaps.frustumCulled = false;

  const glowOf = (rgb) => {
    const dot = document.createElement('canvas');
    dot.width = dot.height = 128;
    const g2 = dot.getContext('2d'), grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgba(${rgb},.95)`); grad.addColorStop(0.3, `rgba(${rgb},.4)`); grad.addColorStop(1, `rgba(${rgb},0)`);
    g2.fillStyle = grad; g2.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(dot);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  const map = glowOf('43,212,106'), amber = glowOf('255,154,31'); // the signal; the magnet
  const halo = (parent, size, texture = map) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
    s.renderOrder = 9; s.scale.setScalar(size); s.visible = false;
    parent.add(s);
    return s;
  };
  const SENSOR = [HALL.r * Math.cos(HALL.theta), HALL.r * Math.sin(HALL.theta), 5.4];

  const wall = [];
  (black ? ['', '', ''].map((row) => row.padEnd(COLS)) : WALL).forEach((text, r) => [...text].forEach((ch, c) => {
    if (r === 0 && c === 0) return; // the first module
    const root = chars.root.clone();
    const part = (name) => root.children.find((o) => o.name === name);
    const rotor = part('rotor'), flaps = rotor.children.find((o) => o.isInstancedMesh);
    flaps.geometry = flaps.geometry.clone();
    flaps.userData.flapSet = chars.flaps.userData.flapSet;
    // The 5-pin header at the right-hand end of a row has no next board to plug into.
    if (c === text.length - 1) root.traverse((o) => { if (o.name === 'J1') o.visible = false; });
    const holder = new THREE.Group();
    holder.add(root);
    rig.scene.add(holder);
    const flash = halo(root, 18);
    flash.position.set(...SENSOR);
    wall.push({ r, c, holder, flash, target: ITEMS.indexOf(ch), shell: seeThrough(part('enclosure')), cap: seeThrough(part('cap')),
      mdl: { flaps, spin: rotor.children.find((o) => !o.isInstancedMesh), flangeSpin: part('drumFlange').children[0] } });
  }));
  const shell = seeThrough(parts.enclosure), bar = seeThrough(parts.retainer), cap = seeThrough(parts.cap);
  const endCaps = (black ? [...END_CAPS, END_CAPS[1]] : END_CAPS).map(([a, solid], r) => {
    const holder = new THREE.Group(), frame = new THREE.Group(), body = capPart.clone();
    frame.matrix.copy(chars.root.matrix); frame.matrixAutoUpdate = false;
    frame.add(body); holder.add(frame); rig.scene.add(holder);
    return { a, solid, r, holder, shell: seeThrough(body) };
  });

  // The signal: a bead with a short tail along the hall sensor's output wire, then a glow on the
  // microcontroller; the board's LED comes on with the power.
  const output = new THREE.CatmullRomCurve3(wirePaths().find((w) => w.wire === 'hall' && w.pin === 0).points.map((p) => new THREE.Vector3(...p)));
  const TAIL = 14;
  const beads = Array.from({ length: TAIL }, (_, k) => halo(model.root, 8 * (1 - 0.6 * (k / TAIL))));
  const magnetGlow = halo(model.magnet, 13, amber);
  magnetGlow.position.set(0, 0, 7.3);
  const sensorGlow = halo(model.root, 22), chipGlow = halo(model.root, 30);
  sensorGlow.position.set(...SENSOR);
  const [cy, cz] = boardYZ(11.5, 26.5);
  chipGlow.position.set(-40.4, cy, cz);
  const leds = [];
  parts.board.traverse((o) => { if (o.isMesh && o.material.color?.getHexString() === 'ff5a4a') leds.push(o.material); });

  // The board's components: each drops on from in front of the board, tumbling, the small ones first.
  const chance = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const rank = (name) => (/^[RC]\d/.test(name) && name !== 'C1' ? 0 : /^[UQDF]/.test(name) ? 1 : 2);
  const pieces = [];
  parts.board.traverse((o) => { if (o.userData.at && o.children.length) pieces.push(o); });
  pieces.sort((a, b) => rank(a.name) - rank(b.name) || chance(a.id - pieces[0].id) - chance(b.id - pieces[0].id));
  // They start in rows beside the board: [how many across, spacing x, y, first x, y (board-local mm)].
  const TRAY = [[9, 8.5, 6.5, 52, 12], [5, 16, 10, 54, -17], [5, 17, 0, 54, -43]], placed = [0, 0, 0];
  const pieceMoves = pieces.map((o, k) => {
    o.matrixAutoUpdate = false;
    const box = new THREE.Box3().setFromObject(o), group = rank(o.name), n = placed[group]++;
    const [across, dx, dy, x0, y0] = TRAY[group], at = new THREE.Vector3(...o.userData.at);
    // Its own middle goes on the row, not its first pin. (Scene x, y run along board-local x, y.)
    const mid = box.getCenter(new THREE.Vector3()).applyMatrix4(o.parent.matrixWorld.clone().invert());
    return { o, at, start: PIECES_AT + k * PIECE_EVERY, mid,
      from: new THREE.Vector3(x0 + (n % across) * dx - mid.x, y0 - Math.floor(n / across) * dy - mid.y, 0),
      axis: new THREE.Vector3(chance(k + 180) - 0.5, chance(k + 240) - 0.5, chance(k + 300) - 0.5).normalize() };
  });
  const pieceAt = new THREE.Vector3(), pieceTurn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), back = new THREE.Matrix4();
  /** `along(k, start)`: how far component k is on its way, 0 to 1. */
  function placePieces(along) {
    pieceMoves.forEach(({ o, start, from, mid, axis }, k) => {
      const u = smooth(along(k, start)), away = 1 - u;
      // Up off its row, over, and straight down on to its pads.
      const across = smooth((away - 0.12) / 0.88);
      pieceAt.set(from.x * across, from.y * across, 34 * Math.sin(Math.PI * Math.sqrt(away)) * (away < 1 ? 1 : 0)).add(mid);
      pieceTurn.setFromAxisAngle(axis, 2 * Math.PI * across);
      o.matrix.compose(pieceAt, pieceTurn, one).multiply(back.makeTranslation(-mid.x, -mid.y, -mid.z));
    });
  }

  // The motor cable's own plug, in the encoder board's connector.
  const motorPlug = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.2, 2.7), new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: 0.6 }));
  motorPlug.castShadow = true;
  parts.wires.add(motorPlug);

  // Soldering the hall sensor: a drop on each joint, glowing as the iron touches it, then cooling.
  const lead = WIRES.find((w) => w.id === 'hall').start;
  const drops = SOLDER.map((at, i) => {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.25, metalness: 1, emissive: '#ff7a1c' }));
    drop.position.set(...lead(i)); drop.castShadow = true;
    parts.hall.add(drop);
    const heat = halo(parts.hall, 9, amber);
    heat.position.set(...lead(i));
    return { at, drop, heat };
  });
  const iron = new THREE.Group();
  for (const [r0, r1, y0, y1, color, metalness, roughness] of [[0.12, 0.95, 0, 7, '#b9bcc2', 1, 0.3], [0.95, 0.95, 7, 13, '#b9bcc2', 1, 0.3], [2.1, 2.1, 13, 34, '#8d9198', 1, 0.4], [3.6, 3.6, 34, 38, '#1f2126', 0, 0.6], [3.1, 4.2, 38, 95, '#2a5d9c', 0, 0.55]]) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 32).translate(0, (y0 + y1) / 2, 0), new THREE.MeshStandardMaterial({ color, metalness, roughness }));
    o.castShadow = true;
    iron.add(o);
  }
  const reach = new THREE.Vector3(0.3, 0.72, -0.62).normalize(); // up and to the right, clear of the wires
  iron.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), reach);
  parts.hall.add(iron);
  const tip = new THREE.Vector3(), next = new THREE.Vector3();
  function solder(t) {
    drops.forEach(({ at, drop, heat }) => {
      const on = span(t, at, at + 0.18), hot = t < at ? 0 : t < at + SOLDER_TIME ? 1 : 1 - span(t, at + SOLDER_TIME, at + SOLDER_TIME + 0.7);
      drop.visible = on > 0;
      drop.scale.set(1.5, 0.6, 0.6).multiplyScalar(Math.max(0.01, smooth(on)));
      drop.material.emissiveIntensity = 1.6 * hot;
      heat.visible = hot > 0; heat.material.opacity = 0.8 * hot;
    });
    const a = SOLDER[0], b = SOLDER[2] + SOLDER_TIME;
    iron.visible = t > a - 0.9 && t < b + 0.8;
    if (!iron.visible) return;
    const i = Math.max(0, SOLDER.findLastIndex((at) => t >= at)), j = Math.min(2, i + 1);
    const u = t < a ? 0 : span(t, SOLDER[i] + SOLDER_TIME, SOLDER[j]);
    tip.set(...lead(i)).lerp(next.set(...lead(j)), i === j ? 0 : smooth(u));
    const lift = i === j ? 0 : 2.2 * Math.sin(Math.PI * smooth(u));
    iron.position.copy(tip).addScaledVector(reach, 0.5 + lift + 110 * (1 - settle(span(t, a - 0.9, a))) + 120 * smooth(span(t, b, b + 0.8)));
  }

  // The encoder: the magnet disc on the motor's back shaft, its poles shown in amber, passes two sensors, a
  // quarter of a cycle apart; each switches as a pole goes by and sends its pulses down its own wire. It
  // really turns about seven times a flap; here it is slowed so it can be followed.
  const POLES = 14, SPIN = 1.1, FLOW = 0.42; // disc turns, and wire lengths, per flap
  const poles = new THREE.Group();
  for (let k = 0; k < POLES; k += 2) {
    const o = new THREE.Mesh(new THREE.RingGeometry(1.5, 4.35, 8, 1, (k * 2 * Math.PI) / POLES, (2 * Math.PI) / POLES),
      new THREE.MeshBasicMaterial({ color: '#ff9a1f', side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    poles.add(o);
  }
  poles.position.z = 0.72;
  parts.motor.add(poles);
  const discGlow = halo(parts.motor, 17, amber);
  discGlow.position.set(0, 0, 0.6);
  const channels = ['ENC_A', 'ENC_B'].map((net, k) => {
    const curve = new THREE.CatmullRomCurve3(wirePaths().find((w) => w.net === net).points.map((v) => new THREE.Vector3(...v)));
    const sensor = halo(parts.motor, 7);
    sensor.position.set(-3, k ? -4.6 : 4.6, 4.4);
    return { curve, sensor, late: k * 0.25, beads: Array.from({ length: 6 }, () => halo(model.root, 4.2)) };
  });
  function encoder(t) {
    const on = Math.min(span(t, COUNTING[0], COUNTING[1]), 1 - span(t, COUNTING[2], COUNTING[3])), flapsOn = drumAt(t) - EDGE;
    poles.visible = discGlow.visible = on > 0;
    poles.rotation.z = -2 * Math.PI * SPIN * flapsOn;
    for (const o of poles.children) o.material.opacity = 0.85 * on;
    discGlow.material.opacity = 0.35 * on;
    for (const { curve, sensor, late, beads: run } of channels) {
      const wave = Math.cos(2 * Math.PI * ((SPIN * flapsOn * POLES) / 2 + late));
      sensor.visible = on > 0; sensor.material.opacity = 0.9 * on * smooth(wave * 1.5 + 0.5);
      run.forEach((b, j) => {
        const u = (((FLOW * flapsOn + (j + late) / run.length) % 1) + 1) % 1;
        b.visible = on > 0;
        curve.getPointAt(u, b.position);
        b.material.opacity = 0.5 * on * Math.min(1, u * 12, (1 - u) * 12);
      });
    }
    return on;
  }

  const wireMeshes = parts.wires.children[0].children;
  let wiresKey = '';
  const homeward = { motor: new THREE.Vector3(), hall: new THREE.Vector3() }; // the two parts' places, bar their way over from the layout
  /** `cable(id)`: { fly: mm still to go, open: mm its part's end is off, out: mm its plug is out }. */
  function placeWires(cable) {
    const paths = [], plugs = [];
    for (const [id, c] of Object.entries(CABLES)) {
      const { fly, boardFly, open, out } = cable(id);
      const end = homeward[id].toArray().map((v, k) => v + fly[k] - (k ? 0 : open));
      const board = parts.board.position.toArray().map((v, k) => v + (boardFly || fly)[k]);
      paths.push(...wirePaths({ offsets: { [id]: end, board }, plugOut: { [c.ref]: out } }).filter((w) => w.wire === id).map((w) => ({
        // While its plug is out, the cable comes out with it, so the wires still go in at the plug's face.
        ...w, points: w.points.map((v, k, all) => (k && k < all.length - 1 ? [v[0] + (k < all.length - 2 ? (1.6 * out * k) / (all.length - 2) : 0.45 * out), v[1], v[2]] : v)), shown: true })));
      plugs.push({ at: [board[0] + out, board[1], board[2]], shown: true });
      if (id === 'motor') { motorPlug.position.set(end[0] - 14.6, end[1], end[2] + 3.85); }
    }
    paths.forEach((path, i) => { wireMeshes[i].visible = path.shown; });
    wireMeshes.slice(-CONNECTORS_COUNT).forEach((o, i) => { o.position.set(...plugs[i].at); o.visible = plugs[i].shown; });
    const k = JSON.stringify(paths.map((path) => path.points));
    if (k === wiresKey) return;
    wiresKey = k;
    paths.forEach((path, i) => { wireMeshes[i].geometry.dispose(); wireMeshes[i].geometry = wireGeometry(path); });
  }
  const CONNECTORS_COUNT = Object.keys(CONNECTORS).length;

  // The flaps going on, in drum order: blank, A to Z, 0 to 9, signs, colours. Each grows as it sets off.
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), size = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
  function loadFlaps(t, alpha) {
    if (t > flapAt(FLAPS - 1) + FLAP_TIME) return;
    for (let k = 0; k < FLAPS; k++) {
      const u = span(t, flapAt(k), flapAt(k) + FLAP_TIME), [x, y, d] = flapApproach(k, REST + k * STEP - alpha, u);
      p.set(x, y, 0);
      q.setFromAxisAngle(zAxis, d);
      model.flaps.setMatrixAt(k, m4.compose(p, q, size.setScalar(Math.max(1e-4, smooth(u * 5)))));
    }
    model.flaps.instanceMatrix.needsUpdate = true;
  }
  const everyFace = () => true;

  // The opening's layout: each part's middle, measured where it was built, goes to its place in the rows.
  const root = model.root, facing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), straight = new THREE.Quaternion();
  root.updateMatrixWorld(true);
  const toModule = root.matrixWorld.clone().invert();
  const middles = new Map(LAID_OUT.map(([id]) => {
    const o = id === 'rotor' ? parts.rotor.children.find((c) => !c.isInstancedMesh) : parts[id], at = parts[id].position.clone();
    return [id, new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).applyMatrix4(toModule).sub(at)];
  }));
  const target = new THREE.Vector3(), middle = new THREE.Vector3();
  function layOut(t) {
    const on = t < PUT_AWAY[1], away = smooth(span(t, ...PUT_AWAY));
    for (const [id, x, y, turned] of LAID_OUT) {
      const o = parts[id];
      o.quaternion.copy(on && turned ? facing : straight);
      if (!on) continue;
      o.visible = true;
      target.set(x - 200 * away, y, 0).applyMatrix4(toModule);
      o.position.copy(target).sub(middle.copy(middles.get(id)).applyQuaternion(o.quaternion));
    }
    if (!on) return;
    for (let k = 0; k < FLAPS; k++) {
      // Standing, its front to us: hinge at the bottom. A flap's middle is 23.9 along the drum's axis.
      target.set(FLAP_GRID.x + (k % FLAP_ROW) * FLAP_GRID.dx, FLAP_GRID.y - Math.floor(k / FLAP_ROW) * FLAP_GRID.dy + 170 * away, 0).applyMatrix4(toModule);
      p.copy(target).sub(parts.rotor.position); p.z -= 23.9;
      model.flaps.setMatrixAt(k, m4.compose(p, q.setFromAxisAngle(zAxis, Math.PI / 2), size.setScalar(1)));
    }
    model.flaps.instanceMatrix.needsUpdate = true;
  }

  function place(t) {
    const turned = drumAt(t);
    rig.set({ explode: 0, alpha: turned * STEP, pair: false });
    rig.place();
    const aside = ASIDE * (1 - smooth(span(t, ...TOGETHER)));
    for (const [id, from, a, b] of MOVES) {
      const u = span(t, a, b), away = 1 - settle(u), o = parts[id];
      const wired = WIRED.includes(id), arrive = ARRIVE[id];
      o.visible = wired || t >= a;
      // Into line with its place first, then straight in.
      const across = wired ? 1 - smooth(u / 0.35) : away;
      o.position.set(from[0] * across, from[1] * across, from[2] * away);
      if (wired) o.position.z += aside;
      if (arrive) homeward[id].copy(o.position);
      if (arrive) { const f = 1 - settle(span(t, arrive[0], arrive[1])); o.position.x += arrive[2][0] * f; o.position.y += arrive[2][1] * f; o.position.z += arrive[2][2] * f; }
    }
    placePieces((k, start) => span(t, start, start + PIECE_TIME));
    placeWires((id) => {
      const c = CABLES[id], away = 1 - settle(span(t, ...c.in));
      return { fly: c.from.map((v) => v * away), open: 9 * (1 - smooth(span(t, ...c.partEnd))), out: 9 * (1 - smooth(span(t, ...c.boardEnd))) };
    });
    solder(t);
    const drumZ = DRUM_WAIT * (1 - smooth(span(t, ...DRUM_IN))) + 230 * (1 - settle(span(t, ...DRUM_ON)));
    for (const id of ['rotor', 'drumFlange']) { parts[id].visible = t >= DRUM_ON[0]; parts[id].position.set(0, 0, drumZ); }
    loadFlaps(t, turned * STEP);
    layOut(t);
    // Mid-fall, in slow motion, the flap that is falling and the half it lands on keep their printing too.
    if (t < 27.9) showFaces(model.flaps, everyFace, everyFace); // until they are out of sight, from the motor side
    else if (turned % 1 > 0.5) {
      const s = shownIndex(turned * STEP), rest = restingFaces(s), before = (n) => (s + FLAPS - n) % FLAPS;
      showFaces(model.flaps, (k) => rest.front(k) || k === before(1), (k) => rest.back(k) || k === before(2));
    }

    // Glass until the flap has landed; the retainer clears for the sensor's close-up.
    const swept = (a, b) => (t < a ? FAR : t >= b ? -FAR : 34 - 72 * smooth(span(t, a, b)));
    shell.set(swept(...SOLID)); cap.set(swept(...SOLID));
    bar.set(t < 25.9 || t >= SOLID[1] ? -FAR : t < 27.1 ? 6 + 24 * smooth(span(t, 25.9, 27.1)) : t < SOLID[0] ? FAR : swept(...SOLID));

    // The signal.
    const run = span(t, ...PULSE);
    beads.forEach((b, k) => {
      const u = run - k * 0.014;
      b.visible = run > 0 && run < 1 && u > 0;
      if (b.visible) { output.getPointAt(u, b.position); b.material.opacity = 0.6 * (1 - k / TAIL); }
    });
    const sense = Math.min(span(t, EDGE_AT, EDGE_AT + 0.12), 1 - span(t, EDGE_AT + 1.0, EDGE_AT + 1.6));
    sensorGlow.visible = sense > 0; sensorGlow.material.opacity = 0.75 * sense;
    const think = Math.min(span(t, PULSE[1], PULSE[1] + 0.15), 1 - span(t, PULSE[1] + 0.4, PULSE[1] + 1.2));
    const count = encoder(t), busy = Math.max(0.9 * think, 0.45 * count);
    chipGlow.visible = busy > 0; chipGlow.material.opacity = busy;
    const marked = Math.min(span(t, 27.5, 28.0), 1 - span(t, 31.7, 32.4));
    magnetGlow.visible = marked > 0; magnetGlow.material.opacity = 0.9 * marked;
    for (const led of leds) { led.emissive.set('#ff3a24'); led.emissiveIntensity = t >= POWER ? 2.4 : 0; }

    for (const w of wall) {
      const a = wallIn(w.r, w.c), land = wallLands(w.r, w.c);
      w.holder.visible = t >= a;
      if (!w.holder.visible) continue;
      const x = ALONG * w.c;
      w.holder.position.set(x + 190 * (1 - settle(span(t, a, a + 1.1))), -ROW_PITCH * w.r, 0);
      const n = wallDrum(t, w.target, land);
      rig.pose(w.mdl, n * STEP);
      const done = span(t, land + 0.05, land + 0.75);
      const sweep = done <= 0 ? FAR : done >= 1 ? -FAR : x + 34 - 72 * smooth(done);
      w.shell.set(sweep); w.cap.set(sweep);
      w.flash.visible = done <= 0 && hallActive(n * STEP);
      w.flash.material.opacity = 0.8;
    }
    for (const c of endCaps) {
      c.holder.visible = t >= c.a;
      c.holder.position.set(-190 * (1 - settle(span(t, c.a, c.a + 1.2))), -ROW_PITCH * c.r, 0);
      const done = span(t, c.solid, c.solid + 0.7);
      c.shell.set(done <= 0 ? FAR : done >= 1 ? -FAR : 34 - 72 * smooth(done));
    }
    rig.floor.position.y = -37.45 - ROW_PITCH * smooth(span(t, 41.0, 42.3));
  }

  function aim([az, el, x, y, z, radius], shift, lift = 0) {
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el), v = THREE.MathUtils.degToRad(camera.fov) / 2;
    const dist = radius / Math.sin(Math.min(v, Math.atan(Math.tan(v) * aspect)));
    const at = new THREE.Vector3(x, y, z);
    camera.position.copy(at).addScaledVector(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), dist);
    camera.lookAt(at);
    if (aspect >= 1 && shift > 0.001) camera.setViewOffset(1000 * aspect, 1000, -1000 * aspect * shift, 0, 1000 * aspect, 1000);
    else if (aspect < 1 && lift > 0.001) camera.setViewOffset(1000, (1000 / aspect) * (1 + lift), 0, (1000 / aspect) * lift, 1000, 1000 / aspect);
    else camera.clearViewOffset();
    camera.near = Math.max(5, dist * 0.05); camera.far = dist * 10;
    camera.updateProjectionMatrix();
  }

  function shot(t) {
    // On a tall frame the picture sits high, clear of the captions below it, until the wall builds.
    // On a wide one it sits a little right of the middle, clear of the captions at the lower left.
    aim(camera0.map((f) => f(t)), 0.1 * smooth(span(t, -0.9, 0.9)) * (1 - smooth(span(t, 40.4, 42.7))), 0.26 * (1 - smooth(span(t, 40.6, 43.1))));
  }

  // ---- the landing loop: laid out, together all at once, solid, the wall and its messages, laid out again ----
  function startLanding() {
    const FROM = 1.3, ALL = 4.35, APART = [26.7, 28.4], LOOP = 28.8; // going together; coming apart; the loop's length
    const LEFT = { drumFlange: [-176, 3, true], rotor: [-122, 3, false], cap: [-72, 18, true], nuts: [-72, -14, true] };
    const RIGHT = { retainer: [286, -2, true], retainerScrews: [312, -2, false], boardScrew: [326, -2, false] };
    const off = -30; // the electronics start this far right of where they wait
    // Each part swings from its place in the rows on to the line it goes in along: [the line's start, from, to].
    const WAYS = {
      cap: [[0, 0, 100], 0.2, 1.5], nuts: [[0, 0, 100], 0.6, 1.9],
      motor: [[0, 0, -75], 0.9, 2.3], hall: [[0, -4, -75], 1.05, 2.5], board: [[0, 0, -75], 1.35, 3.0],
      retainer: [[0, 0, -100], 2.3, 3.6], retainerScrews: [[0, 0, -110], 2.7, 3.95], boardScrew: [[-80, 0, 0], 2.6, 3.9],
      drumFlange: [[0, 0, DRUM_WAIT + 40], 0, 0.75], rotor: [[0, 0, DRUM_WAIT + 20], 0, 0.75],
    };
    const LOAD = [0.1, 3.4], IN = [3.42, ALL];
    // Each module's turns, one a message: always forward, as far as its next flap.
    const FAST = 24, SLOW = 0.4;
    const turnTime = (far) => (far / FAST + SLOW / 2 > SLOW ? far / FAST + SLOW / 2 : Math.sqrt((2 * far * SLOW) / FAST));
    const turnBy = (t, at, far) => {
      const left0 = turnTime(far);
      const left = Math.max(0, Math.min(left0, at + left0 - t));
      return far - (left < SLOW ? (FAST * left * left) / (2 * SLOW) : FAST * (left - SLOW / 2));
    };
    const drums = Array.from({ length: COLS * 3 }, (_, i) => {
      const hero = i === 0, wait = 0.03 * (i % COLS) + 0.09 * Math.floor(i / COLS), turns = [];
      const across = (i % COLS) + Math.floor(i / COLS), wave = 0.045 * across; // from the top left corner
      const flapFor = (text) => (text ? ITEMS.indexOf(text[i] === ' ' ? '' : text[i]) : FLAPS - 6 + (Math.floor(across / 2) % 6));
      const far0 = 30 + ((i * 7) % 17), begin = hero ? 1 : FLAPS + flapFor(SAYS[0][1]) - far0;
      let at = begin;
      SAYS.forEach(([t, text], n) => {
        const far = n || hero ? (flapFor(text) - (at % FLAPS) + FLAPS) % FLAPS : far0;
        // The colours land in order, so each module sets off in time for its own; the words follow the same way.
        const begins = !text ? t + wave - turnTime(far) : SAYS[n - 1] && !SAYS[n - 1][1] ? t + wave : t + wait;
        turns.push([hero && !n ? FROM + ALL + 0.1 : begins, far]);
        at += far;
      });
      return (t) => turns.reduce((sum, [a, far]) => sum + (far ? turnBy(t, a, far) : 0), begin);
    });
    const HERO_SOLID = [FROM + ALL - 0.05, FROM + ALL + 0.75], GONE = [APART[0] - 0.35, APART[0] + 0.7];
    const MID = 70 + 3.5 * ALONG, LOW = -1.02 * ROW_PITCH; // the board's middle
    const VIEW = [
      [0, -3, 6, 66, 50, 0, 153], [FROM, -3, 6, 66, 50, 0, 153], [FROM + 0.9, -9, 9, 40, 48, 0, 150], [FROM + 2.4, -20, 13, -14, 4, 0, 100], [FROM + 4.0, -25, 13, -12, 0, 0, 76],
      [FROM + 4.9, -8, 9, 4, -2, 0, 62], [7.6, -15, 10, MID - 20, LOW + 6, 0, 190], [9.0, -13, 8, MID, LOW, 0, 180], [13, -8, 6, MID, LOW, 0, 173], [GONE[0], 7, 4, MID, LOW, 0, 170],
      [APART[0] + 0.7, -13, 10, 10, 8, 0, 110], [APART[1] + 0.15, -3, 6, 66, 50, 0, 153], [LOOP, -3, 6, 66, 50, 0, 153]];
    const view = VIEW[0].slice(1).map((_, k) => through(VIEW.map((key) => [key[0], key[k + 1]])));
    const spin = new THREE.Quaternion(), home = new THREE.Vector3(), from = new THREE.Vector3(), line = new THREE.Vector3(), at = new THREE.Vector3();
    const places = { ...LEFT, ...RIGHT };
    /** Along a curve from `from` that ends straight down `line` at `home`. */
    const along = (u) => at.copy(from).multiplyScalar((1 - u) ** 2).addScaledVector(line, 2 * u * (1 - u)).addScaledVector(home, u * u);

    /** The module, `s` seconds into going together (0: laid out; ALL: together), its drum turned `turned` flaps. */
    function assemble(s, turned) {
      const first = (Math.round(turned) - 1) % FLAPS; // the flap in slot 0
      // Empty, the drum always starts from the same angle, so the loop meets itself.
      rig.set({ explode: 0, alpha: (s < IN[0] ? 1 + ((turned - 1) % FLAPS) * smooth(s / 0.75) : turned) * STEP, pair: false });
      rig.place();
      for (const [id, [way, a, b]] of Object.entries(WAYS)) {
        const o = parts[id], u = smooth(span(s, a, b));
        o.visible = true;
        if (places[id]) {
          const [x, y, turnedToUs] = places[id], mid = middles.get(id);
          home.set(0, 0, id === 'rotor' || id === 'drumFlange' ? DRUM_WAIT : 0).add(mid);
          line.set(...way).add(mid);
          from.set(x, y, 0).applyMatrix4(toModule);
          o.quaternion.copy(straight);
          if (turnedToUs) o.quaternion.slerpQuaternions(facing, straight, smooth(u * 1.5));
          o.position.copy(along(u)).sub(middle.copy(mid).applyQuaternion(o.quaternion));
        } else {
          const w = WAIT[id], arrive = ARRIVE[id]?.[2] || [0, 0, 0];
          homeward[id]?.set(w[0], w[1], w[2] + off);
          from.set(w[0] + arrive[0], w[1] + arrive[1], w[2] + arrive[2] + off); line.set(...way); home.set(0, 0, 0);
          o.position.copy(along(u)); o.quaternion.copy(straight);
        }
      }
      if (s >= IN[0]) for (const id of ['rotor', 'drumFlange']) parts[id].position.set(0, 0, DRUM_WAIT * (1 - smooth(span(s, ...IN))));
      placePieces((k) => span(s, k * 0.02, k * 0.02 + 0.75));
      // The cables: from their places in the rows to their two ends, which are on the move themselves.
      const boardFrom = [WAIT.board[0], WAIT.board[1], WAIT.board[2] + off];
      placeWires((id) => {
        const c = smooth(span(s, id === 'motor' ? 0 : 0.15, id === 'motor' ? 1.1 : 1.25)), plug = smooth(span(s, 1.1, 1.45));
        const rest = homeward[id].toArray().map((v, k) => v + CABLES[id].from[k]), now = parts[id].position.toArray();
        const boardNow = parts.board.position.toArray();
        homeward[id].fromArray(rest.map((v, k) => v + (now[k] - v) * c));
        const start = boardFrom.map((v, k) => v + CABLES[id].from[k]);
        return { fly: [0, 0, 0], boardFly: start.map((v, k) => (v - boardNow[k]) * (1 - c)), open: 9 * (1 - plug), out: 9 * (1 - plug) };
      });
      if (s < IN[0]) {
        const time = ((s - LOAD[0]) / (LOAD[1] - LOAD[0])) * (TRANSFER + LOAD_TIME);
        for (let slot = 0; slot < FLAPS; slot++) {
          const k = (slot + first) % FLAPS, [x, y, d, z] = flapFlight(slot, gridPlace(k, DRUM_WAIT), time, first);
          // Still in the rows while the drum comes over to where they will meet it.
          p.set(x, y, z + DRUM_WAIT).sub(parts.rotor.position);
          model.flaps.setMatrixAt(k, m4.compose(p, q.setFromAxisAngle(zAxis, d), size.setScalar(1)));
        }
        model.flaps.instanceMatrix.needsUpdate = true;
      }
    }

    caption.remove();
    Object.assign(key.shadow.camera, { left: -620, right: 620, top: 620, bottom: -620, far: 1400 });
    key.shadow.camera.updateProjectionMatrix();
    for (const { drop } of drops) { drop.visible = true; drop.scale.set(1.5, 0.6, 0.6); drop.material.emissiveIntensity = 0; }
    iron.visible = false;
    const sweepAt = (x, u) => (u <= 0 ? FAR : u >= 1 ? -FAR : x + 34 - 72 * smooth(u));

    function placeAll(t) {
      const apart = t >= APART[0], turned = apart ? Math.round(drums[0](t)) : drums[0](t);
      const s = apart ? ALL * (1 - smooth(span(t, ...APART))) : t - FROM;
      assemble(Math.min(ALL, s), t < FROM + ALL ? 1 : turned);
      if (t < HERO_SOLID[0] || apart) showFaces(model.flaps, everyFace, everyFace);
      const solid = apart ? 1 - span(t, APART[0] - 0.05, APART[0] + 0.35) : span(t, ...HERO_SOLID);
      shell.set(sweepAt(0, solid)); cap.set(sweepAt(0, solid)); bar.set(-FAR);
      const lit = span(s, 3.6, 3.7);
      for (const led of leds) { led.emissive.set('#ff3a24'); led.emissiveIntensity = 2.4 * lit; }

      const gone = span(t, ...GONE), leave = 820 * gone * gone;
      for (const w of wall) {
        const i = w.r * COLS + w.c, a = 6.3 + 0.075 * w.c + 0.13 * w.r, x = ALONG * w.c;
        w.holder.visible = t >= a && gone < 1;
        w.flash.visible = false;
        if (!w.holder.visible) continue;
        w.holder.position.set(x + 210 * (1 - settle(span(t, a, a + 0.95))) + leave * (1 + 0.12 * w.c), -ROW_PITCH * w.r, 0);
        rig.pose(w.mdl, drums[i](t) * STEP);
        const lit0 = 8.1 + 0.045 * (w.c + w.r * 2), sweep = sweepAt(x, span(t, lit0, lit0 + 0.65));
        w.shell.set(sweep); w.cap.set(sweep);
      }
      for (const c of endCaps) {
        const a = 7.0 + 0.2 * c.r;
        c.holder.visible = t >= a && gone < 1;
        c.holder.position.set(-190 * (1 - settle(span(t, a, a + 1.0))) - 0.35 * leave, -ROW_PITCH * c.r, 0);
        c.shell.set(sweepAt(0, span(t, 8.0 + 0.14 * c.r, 8.65 + 0.14 * c.r)));
      }
      rig.floor.position.y = -37.45 - 2 * ROW_PITCH * (smooth(span(t, 6.3, 7.4)) - smooth(span(t, GONE[0] + 0.2, GONE[1])));
    }
    return {
      ready: true, fps: FPS, frames: Math.round(LOOP * FPS),
      frame(i, draw = true) { const t = i / FPS; placeAll(t); aim(view.map((f) => f(t)), 0); if (draw) rig.draw(); },
    };
  }

  function captionAt(t) {
    const c = CAPTIONS.find(([a, b]) => t >= a && t <= b);
    if (!c) { caption.style.opacity = '0'; return; }
    const [a, b, text, small] = c, o = Math.min(smooth((t - a) / 0.4), smooth((b - t) / 0.4));
    title.textContent = text;
    sub.textContent = typeof small === 'function' ? small(t) : small || '';
    caption.style.opacity = String(o);
    caption.style.transform = `translateY(${(1 - o) * 1.2}vh)`;
  }

  if (cut === 'landing') return startLanding();
  return {
    ready: true, fps: FPS, frames: Math.round((LEAD + END) * FPS),
    frame(i, draw = true) {
      const t = i / FPS - LEAD;
      place(t); shot(t); captionAt(t);
      if (draw) rig.draw();
    },
  };
}
