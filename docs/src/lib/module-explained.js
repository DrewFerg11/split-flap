// "Inside a module": one module in 3D, 1U to 6U, assembled or pulled apart, turning its drum forward one
// flap at a time and homing on its hall sensor. The modules are built in module-units.js from the design's
// dimensions, with the parts in module-model.js; the numbers and the kinematics are in module-data.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildModule, pocketLinings, wireGeometry, showFaces, restingFaces, inEnclosureColour } from './module-model.js';
import { buildUnit, unitPocketLinings } from './module-units.js';
import {
  FLAPS, STEP, CPR, AFTER_HALL, PIN_R, REST, HALL_EDGE, EXPLODE as FILM_EXPLODE, UNIT, unitExplode, unitReach, unitFaces, PITCH, JOIN_GAP, TAB_OUT, JOIN, stage, flapDirection, hallActive, shownIndex, explodeOffset, wirePaths,
} from './module-data.js';

const tau = 2 * Math.PI;
const wrap = (a) => ((a % tau) + tau) % tau;
const label = (item) => (item === '' ? 'blank' : item.startsWith('c:') ? item.slice(2) : item);
// The flaps are numbered 1 to 52 as in the build steps (spelled out on the 4U to 6U); Play turns to a
// few of them, each reached by turning forward.
const PLAY_AT = [7, 26, 3, 52, 1];
const PLAY_SAYS = 'Turning to 7, 26, 3 and 52: each is reached by turning forward, so 3 after 26 goes nearly all the way round.';
const SPEEDS = { slow: 1.5 * STEP, quick: 14 * STEP }; // radians per second

// The version engraved on the parts: the one the public release starts at.
const VERSION = 'v1.0';

// Labels: part, text, anchor (module coordinates, moves with the part), and one line on what it does.
// First the motor end's, the same on every size.
const LABELS = [
  ['cap', 'Socket cap', [0, 9.3, 32], 'Glued onto the end of the motor boss inside the drum; two keys fit it one way.'],
  ['hall', 'Hall sensor', [-1.4, -14.9, 5.4], 'A3144 in a pocket in the motor wall. It switches as the magnet passes; its leads run back in a channel.'],
  ['motor', 'N20 motor and encoder', [0, 6, 14], '12 V gear motor on the drum axis, driving it directly. The magnetic encoder on its back shaft counts its turns.'],
  ['retainer', 'Retainer bar', [-9.5, 16.2, 1], 'Holds the motor in its slot. Its two arms close the motor’s wire slot and the hall leads’ channel from outside, a block on its inside stands in the leads’ channel, and a pad on the block holds the hall sensor in its pocket.'],
  ['retainerScrews', 'M3 screws', [-9.52, -23.73, 0.24], 'Two M3 × 6 countersunk screws through the retainer bar and the wall into the nuts on the inside.'],
  ['nuts', 'M3 nuts', [-9.52, 15.1, 5.9], 'Two M3 hex nuts, captive in hex traps on the inside face of the motor wall, so the retainer bar’s screws pull it tight.'],
  ['tabScrews', 'Tab screws', [-41.45, 34, 4.5], 'Three M3 × 8 countersunk screws, two from the top and one from below, go through this module’s motor-wall pockets into the lugs of the module before it.'],
  ['wires', 'Wires', [-30, -27, 12], 'The hall sensor’s three leads run back in their channel to a JST PH plug in J5; the motor’s six wires run through the motor slot to a JST ZH plug in J3.'],
  ['board', 'Module board', [-42, 12, 17], 'PY32F003 microcontroller, DRV8870 motor driver and RS-485 transceiver on a 32 × 54 mm board, drawn from its KiCad layout front and back. Its 5-pin header plugs into the next module’s board.'],
  ['slot', 'Access slot', [-47.9, -7.07, 31.37], 'Access slot: reach the programming header (J6) to flash the board in place, without taking the module apart.'],
  ['boardScrew', 'Board screw', [-48, 18.6, 17.6], 'One M3 screw through the back wall holds the board in its rails.'],
];

/** All the labels of a module of n units. */
function unitLabels(n) {
  const far = UNIT * n, flap = far - 8, middle = n === 1 ? 30 : far / 2, ringed = n >= 4;
  const enclosure = n === 1
    ? 'One printed part: the motor wall, the body round the flaps and the board, and three lugs that plug into the next module.'
    : `One printed part, ${far + 8} mm long with its lugs: the same motor wall and board bay as the 1U, a longer body with an opening in the back wall, and three lugs that plug into the next module.`;
  const drum = n === 1 ? 'Turns on the motor boss, driven by the motor shaft in its hub; the holes round its end disc hold the flaps’ tabs.'
    : 'One piece: turns on the motor boss, driven by the motor shaft in its hub. Its far end is hollow, so the end cap’s pin can hold it in line.';
  return [
    ['enclosure', 'Enclosure', [8, 34, middle], enclosure],
    ['flaps', '52 flaps', [21.5, 12, middle], `Each ${flap} mm flap is 0.48 mm thick, with the top half of one ${n < 4 ? 'character' : 'word'} on its front and the bottom half of the next on its back.${ringed ? ' A knuckle at the middle snaps into the drum-ring.' : ''}`],
    ...(ringed ? [
      ['rotor', 'Drum-far', [0, -21, far - 0.3], 'The far half of the drum: its keyed square plug goes through the drum-ring into drum-near, and its far disc carries the other 52 pin holes. Its end is hollow, so the end cap’s pin can hold it in line.'],
      ['drumRing', 'Drum-ring', [0, 22.3, far / 2 + 4.2], 'Sits between the drum’s halves; a slot for each flap’s knuckle holds the flaps’ middles.'],
      ['drumFlange', 'Drum-near and magnet', [0, 22, 8], 'The motor-side half of the drum: its disc has 52 pin holes, a mark and the Ø3 × 1 mm magnet that marks one point per turn; the motor shaft drives its hub.'],
    ] : [
      ['rotor', 'Drum', [0, -21, far - 0.3], drum],
      ['drumFlange', 'Drum-flange and magnet', [0, 22, 8], 'Glued to the drum’s motor-side end (a key fits it one way only): the other 52 pin holes, a mark lined up with the drum’s, and a Ø3 × 1 mm magnet that marks one point per turn.'],
    ]),
    ...LABELS,
    ['plate', n === 1 ? 'Wall plate' : 'Wall plates', [-53.8, 30, 20], `${n === 1 ? 'Screwed to the wall.' : 'Two, one at each end, screwed to the wall.'} Teeth along the plate’s two grooves grip the enclosure’s rails, each over half its length; slid sideways by half that, the rails sit in the open halves and the enclosure comes straight off.`],
    ['endCap', 'End cap', [8, 34, far + 9.6], `Closes the last module in a row: its pockets go over the lugs.${n === 1 ? '' : ' Its pin holds the far end of the drum in line.'}`],
    ['endCapScrews', 'End cap screws', [15.5, 34, far + 4.5], 'Three M3 × 8 countersunk screws through the end cap into the lugs: two from the top, one from below.'],
  ];
}

/**
 * The page's look: soft black, as the modules are printed and as the videos show them, matte enough that no
 * face glares as the model turns. The engraved labels are lighter than the plastic, so they can be read.
 */
function softBlack(unit) {
  for (const id of ['enclosure', 'cap', 'plate', 'retainer', 'drum', 'flange']) {
    unit.materials[id].color.set('#26272a');
    unit.materials[id].roughness = 0.72;
  }
  unit.root.traverse((o) => { if (o.material?.name === 'engraving') o.material.color.set('#85888e'); });
  for (const face of unit.flaps.material.slice(0, 2)) { face.roughness = 0.85; face.envMapIntensity = 0.45; }
}

const VIEWS = {
  threequarter: { dir: [-0.62, 0.42, 0.66], explode: null },
  front: { dir: [0, 0.08, 1], explode: null },
  side: { dir: [1, 0.12, 0.08], explode: null },
  far: { dir: [-0.78, 0.32, 0.54], explode: null },
  exploded: { dir: [-0.3, 0.42, 0.86], explode: 1 },
};

/**
 * Mount the viewer in `root` (markup in ModuleExplained.astro), showing the size in its data-size (1 to 6
 * units). The view, speed, enclosure and slider start as the controls stand. Returns a dispose function.
 */
export async function mountModule(root) {
  // ?film hands the viewer to a film: module-film.js, or with ?film=league, build, landing or lineup another. The
  // films are made with module-model.js's 33 mm module, so they keep it.
  const film = new URLSearchParams(location.search).get('film');
  const n = film !== null ? 1 : Number(root.dataset.size) || 1, far = UNIT * n, reach = unitReach(n);
  const EXPLODE = film !== null ? FILM_EXPLODE : unitExplode(n);
  const ITEMS = unitFaces(n), PLAY = PLAY_AT.map((k) => ITEMS[k - 1]);
  const SHOWN_LABELS = unitLabels(n);
  const makeOne = async () => {
    if (film !== null) return buildModule({ faces: ITEMS });
    const unit = await buildUnit(n, { faces: ITEMS, version: VERSION, complete: true, atlas: 4096 });
    softBlack(unit);
    unit.root.matrix.setPosition(far / 2, 3, 13); // centred on the origin along the axis
    return unit;
  };
  const stageEl = root.querySelector('[data-stage]');
  const canvas = root.querySelector('canvas');
  const labelLayer = root.querySelector('[data-labels]');
  const leaders = root.querySelector('[data-leaders]');
  const readout = root.querySelector('[data-readout]');
  const status = root.querySelector('[data-status]');
  const info = root.querySelector('[data-info]');
  const explodeInput = root.querySelector('[data-explode]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    root.querySelector('[data-fallback]').hidden = false;
    return () => {};
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envMap;
  scene.environmentIntensity = 0.7;
  const key = new THREE.DirectionalLight('#fff6ea', 2.0);
  key.position.set(-90, 170, 120);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const span = 130 + far; // half of what it covers pulled apart
  key.shadow.camera.left = -span; key.shadow.camera.right = span;
  key.shadow.camera.top = span; key.shadow.camera.bottom = -span;
  key.shadow.camera.near = 10; key.shadow.camera.far = 430 + span;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.4;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = film !== null ? new THREE.DirectionalLight('#dfe8ff', 0.7) : new THREE.DirectionalLight('#ffffff', 0.9);
  rim.position.set(140, 60, -120);
  scene.add(rim);

  const model = await makeOne();
  scene.add(model.root);
  const { parts, spin, materials } = model;
  inEnclosureColour(materials);
  // Pulled apart, the drum (drum-far on the 4U to 6U) leaves its flaps: it moves in its own group in the rotor.
  const drum = new THREE.Group();
  parts.rotor.add(drum); drum.add(spin);
  const placed = (id) => (id === 'drum' ? drum : parts[id]);

  // A soft shadow on an invisible floor under the module.
  const floorMat = new THREE.ShadowMaterial({ opacity: 0.35, depthWrite: false });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -37.6;
  floor.receiveShadow = true;
  scene.add(floor);
  const theme = () => {
    const dark = document.documentElement.dataset.theme !== 'light';
    floorMat.opacity = dark ? 0.55 : 0.22;
    dirty = true;
  };
  const themeWatch = new MutationObserver(theme);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // Each part gets its own copy of its materials, so a highlight touches only that part.
  const partMaterials = {};
  for (const [id, group] of Object.entries(parts)) {
    partMaterials[id] = [];
    group.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const swap = (mat) => { const c = mat.clone(); partMaterials[id].push(c); return c; };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
  }
  // Where two modules join, lit while two are shown: in orange, this module's lugs and the next module's
  // motor-wall pockets they go into; in red, the next module's J1 header, which reaches through its motor
  // wall, and this board's J2 socket it plugs into.
  const TABS = '#ff9a1f', PINS = '#ff3b3b';
  const named = (obj, name) => { const out = []; obj.traverse((o) => { if (o.name === name) o.traverse((c) => { if (c.isMesh) out.push(c); }); }); return out; };
  const glow = (meshes, colour) => meshes.map((o) => {
    const light = (mat) => {
      const c = mat.clone();
      c.emissive?.set(colour);
      c.emissiveIntensity = 0.85;
      c.transparent = false; c.opacity = 1; c.depthWrite = true;
      return c;
    };
    return { o, plain: o.material, lit: Array.isArray(o.material) ? o.material.map(light) : light(o.material) };
  });
  const joint = [...glow(named(parts.enclosure, 'lug'), TABS), ...glow(named(parts.board, 'J2'), PINS)];
  const hallMaterial = partMaterials.hall.find((mat) => mat.color.getHexString() === materials.hall.color.getHexString());

  const camera = new THREE.PerspectiveCamera(28, 4 / 3, 5, 3000);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = true; // right-drag (or two fingers) moves the model; the views and steps re-centre it
  controls.screenSpacePanning = true;
  // The scroll wheel or a pinch over the model zooms it.
  controls.enableZoom = true;
  controls.zoomSpeed = 1;
  controls.minDistance = 35;
  controls.maxDistance = 1200;
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.rotateSpeed = 0.8;

  // Labels and their leader lines.
  const SVG = 'http://www.w3.org/2000/svg';
  const labelEls = SHOWN_LABELS.map(([id, text]) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'mx-label';
    el.textContent = text;
    el.dataset.part = id;
    el.tabIndex = -1;
    labelLayer.append(el);
    const line = document.createElementNS(SVG, 'line');
    leaders.append(line);
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('r', '2.2');
    leaders.append(dot);
    return { el, line, dot };
  });

  const chosen = (name) => root.querySelector(`[data-${name}][aria-pressed="true"]`)?.dataset[name];
  let alpha = 0, goal = 0, speed = chosen('speed') || 'slow', explode = film === null ? Number(explodeInput.value) : 0, dirty = true;
  let playing = false, playIndex = 0, dwell = 0, homing = null;
  let enclosureMode = chosen('enclosure') || 'solid', hovered = null, selected = null;
  let fly = null; // camera transition
  // Two modules: the next one in the row joins this one's far side; the slider then joins them.
  let pair = false, join = 1, joining = false, next = null, nextLoading = null, joinGap = JOIN_GAP;
  let jointLit = true; // the film turns the joint's glow off once the modules are joined

  const say = (text) => { status.textContent = text; };
  // The flaps travel with the drum; the access slot is part of the enclosure.
  const partOf = (id) => (id === 'flaps' ? 'rotor' : id === 'slot' ? 'enclosure' : id);
  // One label for all three tab screws (at the motor wall, or the end cap's).
  const labelOf = (id) => (id === 'tabScrewBottom' ? 'tabScrews' : id === 'endCapScrewBottom' ? 'endCapScrews' : id);
  const lit = (id, other) => other != null && (partOf(id) === partOf(other) || labelOf(id) === labelOf(other));

  function fitDistance() {
    const aspect = camera.aspect || 4 / 3;
    const e = explode * explode * (3 - 2 * explode);
    // Assembled, the 1U is about 100 across and the 6U 290 long. Pulled apart, the parts reach from the
    // retainer's screws, 110 out on the motor side, to the end cap, and from the bottom tab screw to the
    // wall plates. Two modules leave room for the next one to slide on from JOIN_GAP away.
    const width = pair ? 112 + PITCH + JOIN_GAP : film !== null ? 112 + 250 * e : 128 + 0.95 * (far - UNIT) + e * (far * 0.05 + 1.15 * reach.cap + 60);
    const height = pair ? 118 : film !== null ? 112 + 104 * e : 128 + 118 * e;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const fitH = height / 2 / Math.tan(vFov / 2);
    const fitW = width / 2 / (Math.tan(vFov / 2) * aspect);
    return Math.max(fitH, fitW);
  }
  // The model's centre drifts as parts move apart (the drum goes further than the motor), so aim between.
  const centre = () => {
    if (pair) return new THREE.Vector3(-(PITCH + JOIN_GAP) / 2, 0, 0);
    const e = explode * explode * (3 - 2 * explode);
    return new THREE.Vector3((film !== null ? -20 : 40 - 0.58 * reach.cap) * e, (film !== null ? 2 : 27) * e, -6 * e);
  };

  function setView(name, animate = !reduced.matches) {
    const view = VIEWS[name];
    if (view.explode !== null) { explode = view.explode; explodeInput.value = String(explode); }
    const target = centre();
    const to = target.clone().addScaledVector(new THREE.Vector3(...view.dir).normalize(), fitDistance());
    root.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
    if (!animate) { camera.position.copy(to); controls.target.copy(target); controls.update(); dirty = true; return; }
    fly = { t: 0, fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toPos: to, toTarget: target };
    if (view.explode !== null) say('Exploded: every part pulled apart along the way it goes in.');
  }

  // Turn a module's drum to alpha. Every flap hangs from its pin; which way it lies depends on where the
  // pin is, not on the drum.
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const zAxis = new THREE.Vector3(0, 0, 1);
  function poseDrum(mdl, a = alpha) {
    mdl.spin.rotation.z = -a;
    mdl.flangeSpin.rotation.z = -a;
    if (mdl.ringSpin) mdl.ringSpin.rotation.z = -a;
    for (let k = 0; k < FLAPS; k++) {
      const theta = REST + k * STEP - a;
      p.set(PIN_R * Math.cos(theta), PIN_R * Math.sin(theta), 0);
      q.setFromAxisAngle(zAxis, flapDirection(theta));
      mdl.flaps.setMatrixAt(k, m4.compose(p, q, one));
    }
    mdl.flaps.instanceMatrix.needsUpdate = true;
    // Only the faces that can show keep their printing (see restingFaces), so none peeks out from behind.
    const faces = restingFaces(shownIndex(a));
    showFaces(mdl.flaps, faces.front, faces.back);
  }

  // The next module in the row: the same model again. Its enclosure gets its own materials for See-through.
  async function loadNext() {
    const b = await makeOne();
    inEnclosureColour(b.materials);
    // Its wall plate's key (z -1.9 to 1.1) sits in this plate's far-end notch (z 38.9 to 42), so the plates lock.
    b.enclosureMaterials = [];
    b.parts.enclosure.traverse((o) => {
      if (!o.isMesh) return;
      const swap = (mat) => { const c = mat.clone(); b.enclosureMaterials.push(c); return c; };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    b.joint = glow(named(b.parts.board, 'J1'), PINS);
    const pockets = new THREE.Mesh(film !== null ? pocketLinings() : unitPocketLinings(), materials.enclosure);
    pockets.name = 'pockets';
    b.parts.enclosure.add(pockets);
    // Double-sided, so the pocket's walls light inside it, not only its rim.
    b.joint.push(...glow([pockets], TABS).map((g) => { g.lit.side = THREE.DoubleSide; return g; }));
    b.pockets = pockets;
    b.holder = new THREE.Group();
    b.holder.add(b.root);
    scene.add(b.holder);
    return b;
  }
  const sliderEnds = root.querySelectorAll('.mx-slider > span');
  // The latest choice wins: a Two modules click still loading the second module is dropped if One module is
  // chosen meanwhile. A failed load goes back to one module and can be tried again.
  let pairRequest = 0;
  async function setPair(on) {
    const request = ++pairRequest;
    root.querySelectorAll('[data-modules]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.modules === '2') === on)));
    if (on && !next) {
      say('Loading the second module…');
      try {
        next = await (nextLoading ||= loadNext());
      } catch (error) {
        nextLoading = null;
        console.error(error);
        if (request === pairRequest) { setPair(false); say('The second module didn’t load. Try Two modules again.'); }
        return;
      }
      if (request !== pairRequest) return;
    }
    pair = on;
    explode = 0;
    join = on ? 0 : 1;
    joining = on && !reduced.matches;
    if (on && reduced.matches) join = 1;
    explodeInput.value = String(on ? join : 0);
    explodeInput.setAttribute('aria-label', on ? 'Join the two modules' : 'Pull the module apart');
    [sliderEnds[0].textContent, sliderEnds[1].textContent] = on ? ['Apart', 'Joined'] : ['Assembled', 'Exploded'];
    root.querySelector('[data-view="exploded"]').disabled = on;
    setView('threequarter');
    say(on ? joinSays() : 'One module. Drag to turn it; use the slider or Exploded to pull it apart.');
    dirty = true;
  }
  const joinSays = () => (join < JOIN.slide[1]
    ? 'Joining (the joint lit in orange): the next module slides onto this one’s far side. This module’s three lugs go into its motor-wall pockets, this far rim over its stepped wall, and its 5-pin header (J1) plugs into this board’s socket (J2).'
    : join < 1 ? 'Three M3 tab screws, two from the top and one from below, go through the next module’s motor-wall pockets into this module’s lugs (lit).'
      : 'Joined: the two modules locked together by three tab screws. Next flap, Play and Home turn both drums.');

  let wiresKey = '';
  function layout() {
    for (const id of Object.keys(EXPLODE)) placed(id).position.set(...explodeOffset(id, explode, EXPLODE));
    const drop = parts.plate.position.y; // the floor stays under the lowest part
    floor.position.y = -37.45 + (drop < -0.01 ? drop - 2 : 0);
    // The cables stay plugged in: redrawn from the motor, the hall sensor and the board where they are.
    const offsets = { motor: parts.motor.position.toArray(), hall: parts.hall.position.toArray(), board: parts.board.position.toArray() };
    const key = JSON.stringify(offsets);
    if (key !== wiresKey) {
      wiresKey = key;
      const meshes = parts.wires.children[0].children;
      wirePaths({ offsets }).forEach((path, i) => { meshes[i].geometry.dispose(); meshes[i].geometry = wireGeometry(path); });
      for (const plug of meshes.slice(-2)) plug.position.set(...offsets.board);
    }
    poseDrum(model);
    hallMaterial.emissive.set(hallActive(alpha) ? '#2bd46a' : '#000000');
    hallMaterial.emissiveIntensity = hallActive(alpha) ? 1.4 : 0;
    const see = enclosureMode === 'glass';
    const clear = (mat) => { mat.transparent = see; mat.opacity = see ? 0.2 : 1; mat.depthWrite = !see; };
    parts.enclosure.visible = enclosureMode !== 'hidden';
    for (const mat of partMaterials.enclosure) clear(mat);
    parts.enclosure.traverse((o) => { if (o.isMesh) o.castShadow = !see; });
    for (const { o, plain, lit } of joint) o.material = pair && jointLit ? lit : plain;
    // A row's end cap closes its last module, so it is off while two are shown.
    for (const id of ['endCap', 'endCapScrews', 'endCapScrewBottom']) for (const mdl of [model, next]) if (mdl?.parts[id]) mdl.parts[id].visible = !pair;
    if (next) {
      // The next module, PITCH along the axis (to the left), slides on and then gets its tab screws.
      next.holder.visible = pair;
      next.holder.position.x = -(PITCH + joinGap * (1 - stage(join, JOIN.slide)));
      const out = TAB_OUT * (1 - stage(join, JOIN.screws));
      next.parts.tabScrews.position.y = out;
      next.parts.tabScrewBottom.position.y = -out;
      poseDrum(next);
      for (const { o, plain, lit } of next.joint) o.material = jointLit ? lit : plain;
      next.pockets.visible = jointLit;
      next.parts.enclosure.visible = enclosureMode !== 'hidden';
      for (const mat of next.enclosureMaterials) clear(mat);
      next.parts.enclosure.traverse((o) => { if (o.isMesh) o.castShadow = !see; });
    }
    for (const [id, mats] of Object.entries(partMaterials)) {
      const on = lit(id, hovered) || lit(id, selected);
      for (const mat of mats) if (mat !== hallMaterial && mat.emissive) { mat.emissive.set(on ? '#c98f24' : '#000000'); mat.emissiveIntensity = on ? 0.35 : 0; }
    }
  }

  const point = new THREE.Vector3();
  const toScreen = (v, w, h) => { v.project(camera); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; };
  function placeLabels() {
    const w = stageEl.clientWidth, h = stageEl.clientHeight;
    const narrow = w < 520;
    const show = Math.max(0, Math.min(1, (explode - 0.6) / 0.3));
    const [cx, cy] = toScreen(controls.target.clone(), w, h);
    // Each label sits out from the model's centre past its part, then overlapping labels push apart.
    const items = SHOWN_LABELS.map(([id, , at], i) => {
      point.set(...at);
      (id === 'rotor' ? drum : parts[partOf(id)]).localToWorld(point);
      const [x, y] = toScreen(point, w, h);
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
      const reach = (narrow ? 26 : 46) + 0.12 * d;
      const { el } = labelEls[i];
      return { id, i, x, y, lx: x + (dx / d) * reach, ly: y + (dy / d) * reach * 0.8, bw: el.offsetWidth + 6, bh: el.offsetHeight + 4 };
    });
    for (let pass = 0; pass < 24; pass++) {
      let moved = false;
      for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
        const A = items[a], B = items[b];
        const ox = (A.bw + B.bw) / 2 - Math.abs(A.lx - B.lx), oy = (A.bh + B.bh) / 2 - Math.abs(A.ly - B.ly);
        if (ox > 0 && oy > 0) {
          const push = oy / 2 + 0.5, s = A.ly <= B.ly ? 1 : -1;
          A.ly -= s * push; B.ly += s * push;
          moved = true;
        }
      }
      if (!moved) break;
    }
    for (const it of items) {
      const { el, line, dot } = labelEls[it.i];
      const lx = Math.max(it.bw / 2 + 2, Math.min(w - it.bw / 2 - 2, it.lx)), ly = Math.max(it.bh / 2 + 2, Math.min(h - it.bh / 2 - 2, it.ly));
      const focus = it.id === labelOf(hovered) || it.id === labelOf(selected);
      const o = !parts[partOf(it.id)].visible ? 0 : focus ? 1 : narrow ? 0 : show;
      el.style.opacity = String(o);
      el.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
      el.classList.toggle('mx-focus', focus);
      el.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -50%)`;
      line.setAttribute('x1', it.x); line.setAttribute('y1', it.y); line.setAttribute('x2', lx); line.setAttribute('y2', ly);
      line.style.opacity = dot.style.opacity = String(o * 0.85);
      dot.setAttribute('cx', it.x); dot.setAttribute('cy', it.y);
    }
  }

  function resize() {
    const w = stageEl.clientWidth, h = stageEl.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    leaders.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, fitDistance());
    dirty = true;
  }

  function updateReadout() {
    const k = shownIndex(alpha);
    const counts = Math.round((wrap(alpha) / tau) * CPR);
    readout.textContent = `Showing ${label(ITEMS[k])} · flap ${k + 1} of ${FLAPS} · encoder ${counts} of ${CPR} counts · hall ${hallActive(alpha) ? 'MAGNET' : '–'}`;
  }

  // Forward-only: every move turns the drum the same way, never back.
  function goTo(index) {
    const from = Math.floor((alpha + 1e-6) / STEP);
    const ahead = (((index - from) % FLAPS) + FLAPS) % FLAPS;
    goal = (from + ahead) * STEP;
  }
  function stopPlay() {
    playing = false;
    root.querySelector('[data-act="play"]').setAttribute('aria-pressed', 'false');
  }
  function nextFlap() {
    stopPlay();
    homing = null;
    goal = (Math.floor((goal + 1e-6) / STEP) + 1) * STEP;
    say('Next flap: the drum turns 1/52 of a turn; the top flap tips past the front and falls.');
  }
  function play() {
    if (playing) { stopPlay(); say('Paused.'); return; }
    homing = null;
    playing = true;
    root.querySelector('[data-act="play"]').setAttribute('aria-pressed', 'true');
    playIndex = 0;
    dwell = 0;
    goTo(ITEMS.indexOf(PLAY[0]));
    say(PLAY_SAYS);
  }
  function home() {
    stopPlay();
    homing = { phase: 'search' };
    goal = alpha + 2 * tau; // turn until the magnet passes the hall sensor
    say('Homing: turning until the magnet passes the hall sensor…');
  }
  const crossedHall = (from, to) => Math.floor((from - HALL_EDGE) / tau) !== Math.floor((to - HALL_EDGE) / tau);

  // Picking: hover (or tap) a part to highlight it and read what it does.
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pickables = Object.values(parts);
  function pick(event) {
    const r = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hits = ray.intersectObjects(pickables.filter((p) => p.visible && !(p === parts.enclosure && enclosureMode !== 'solid')), true);
    for (const hit of hits) {
      let o = hit.object;
      while (o && !(o.parent === model.root)) o = o.parent;
      if (!o) continue;
      return o === parts.rotor && hit.object.isInstancedMesh ? 'flaps' : o.name;
    }
    return null;
  }
  const describe = (id) => {
    const entry = SHOWN_LABELS.find(([lid]) => lid === labelOf(id));
    info.textContent = entry ? `${entry[1]}: ${entry[3]}` : 'Hover over or tap a part to see what it does.';
  };
  let downAt = null;
  const onMove = (event) => {
    if (event.pointerType !== 'mouse' || event.buttons) return;
    const id = pick(event);
    if (id !== hovered) { hovered = id; describe(hovered || selected); dirty = true; }
  };
  const onDown = (event) => { downAt = [event.clientX, event.clientY]; };
  const onUp = (event) => {
    if (!downAt || Math.hypot(event.clientX - downAt[0], event.clientY - downAt[1]) > 6) return;
    selected = pick(event);
    describe(selected);
    dirty = true;
  };
  const onLeave = () => { if (hovered) { hovered = null; describe(selected); dirty = true; } };
  const onLabel = (event) => {
    const el = event.target.closest('.mx-label');
    if (!el) return;
    selected = el.dataset.part;
    describe(selected);
    dirty = true;
  };

  let last = performance.now();
  let frame = 0;
  let visible = true;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!visible) return;
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 0.7);
      const e = fly.t * fly.t * (3 - 2 * fly.t);
      controls.target.lerpVectors(fly.fromTarget, fly.toTarget, e);
      // Swing round the target rather than cutting through the model.
      const a = fly.fromPos.clone().sub(fly.fromTarget), b = fly.toPos.clone().sub(fly.toTarget);
      const len = THREE.MathUtils.lerp(a.length(), b.length(), e);
      const dir = a.normalize().lerp(b.normalize(), e).normalize();
      camera.position.copy(controls.target).addScaledVector(dir, len);
      if (fly.t >= 1) fly = null;
      dirty = true;
    }
    if (controls.update()) dirty = true;
    if (joining) {
      const was = joinSays();
      join = Math.min(1, join + dt / 4.5);
      explodeInput.value = String(join);
      if (join >= 1) joining = false;
      if (joinSays() !== was) say(joinSays());
      dirty = true;
    }
    if (alpha < goal - 1e-9) {
      const from = alpha;
      alpha = reduced.matches ? goal : Math.min(goal, alpha + SPEEDS[speed] * dt);
      if (homing?.phase === 'search' && crossedHall(from, alpha)) {
        const at = from + wrap(HALL_EDGE - from);
        homing = { phase: 'count' };
        goal = at + AFTER_HALL * STEP;
        if (alpha > goal) alpha = goal;
        say(`Hall edge found. Counting ${AFTER_HALL} flaps (${Math.round((AFTER_HALL * CPR) / FLAPS)} encoder counts) on to the blank…`);
      }
      if (alpha >= goal - 1e-9) {
        alpha = goal;
        if (homing?.phase === 'count') { homing = null; say('Home: the blank flap is showing, and every later move counts from here.'); }
      }
      dirty = true;
    } else if (playing) {
      dwell += dt;
      if (dwell > 0.9) {
        dwell = 0;
        playIndex = (playIndex + 1) % PLAY.length;
        goTo(ITEMS.indexOf(PLAY[playIndex]));
      }
    }
    if (dirty) {
      layout();
      renderer.render(scene, camera);
      placeLabels();
      updateReadout();
      dirty = false;
    }
  }

  const onResize = new ResizeObserver(resize);
  onResize.observe(stageEl);
  const onView = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; dirty = true; });
  onView.observe(stageEl);
  controls.addEventListener('change', () => { dirty = true; });

  const actions = { next: nextFlap, play, home };
  const onClick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.act) actions[button.dataset.act]();
    if (button.dataset.modules) { setPair(button.dataset.modules === '2'); return; }
    if (button.dataset.speed) {
      speed = button.dataset.speed;
      root.querySelectorAll('[data-speed]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    }
    if (button.dataset.view) setView(button.dataset.view);
    if (button.dataset.enclosure) {
      enclosureMode = button.dataset.enclosure;
      root.querySelectorAll('[data-enclosure]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      dirty = true;
    }
  };
  root.addEventListener('click', onClick);
  const onExplode = () => {
    if (pair) {
      join = Number(explodeInput.value);
      joining = false;
      say(joinSays());
      dirty = true;
      return;
    }
    explode = Number(explodeInput.value);
    const dir = camera.position.clone().sub(controls.target).normalize();
    controls.target.copy(centre());
    camera.position.copy(controls.target).addScaledVector(dir, fitDistance());
    say(explode === 0 ? 'Assembled. Drag to turn the model.'
      : explode === 1 ? 'Exploded: every part pulled apart along the way it goes in. Hover over or tap a part to see what it does.'
        : 'Pulling apart, outside in: screws, wall plate, end cap, retainer, motor, board, then the drum and its flaps.');
    dirty = true;
  };
  explodeInput.addEventListener('input', onExplode);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  labelLayer.addEventListener('click', onLabel);

  theme();
  resize();
  setView(chosen('view') || 'threequarter', false);
  updateReadout();
  describe(null);
  say(`${explode ? 'Pulled apart' : 'Assembled'}. Drag to turn the model; use the slider or Exploded to pull it apart.`);
  // A film sets every frame itself.
  if (film !== null) {
    const { startFilm } = await (film === 'league' ? import('./league-film.js') : film === 'lineup' ? import('./lineup-film.js') : film === 'build' || film === 'landing' ? import('./build-film.js') : import('./module-film.js'));
    controls.enabled = false;
    window.mxFilm = await startFilm({
      THREE, renderer, root, stageEl, camera, key, rim, floor, parts,
      set(s) {
        if ('explode' in s) explode = s.explode;
        if ('alpha' in s) alpha = s.alpha;
        if ('pair' in s) pair = s.pair;
        if ('join' in s) join = s.join;
        if ('gap' in s) joinGap = s.gap;
        if ('jointLit' in s) jointLit = s.jointLit;
      },
      loadNext: async () => (next = await (nextLoading ||= loadNext())),
      // A module with the real character drum (blank, A–Z, 0–9, signs, colours), for the film's finale.
      makeModule: async (options = {}) => { const c = await buildModule(options); inEnclosureColour(c.materials); return c; },
      model, scene, pose: poseDrum,
      place: layout,
      draw: () => renderer.render(scene, camera),
      resize,
    }, film);
  } else frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    // Leave the controls as the next size starts: one module, not playing. Two modules may be picked and still
    // loading; this drops that too.
    stopPlay();
    if (chosen('modules') === '2') setPair(false);
    onResize.disconnect();
    onView.disconnect();
    themeWatch.disconnect();
    controls.dispose();
    root.removeEventListener('click', onClick);
    explodeInput.removeEventListener('input', onExplode);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointerleave', onLeave);
    labelLayer.removeEventListener('click', onLabel);
    envMap.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // frees the model and its textures; a canvas can't have a second context
    canvas.replaceWith(canvas.cloneNode());
    labelLayer.replaceChildren();
    leaders.replaceChildren();
  };
}
