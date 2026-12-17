// "Inside a module": a simplified 3D model of one 33 mm module, assembled or pulled apart, turning its
// drum forward one flap at a time and homing on the hall sensor. Proportions and part sizes are the
// module's; the shapes are plain boxes and cylinders, not the printed parts.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Millimetres. x runs along the drum axis (motor side +x), y up, z toward the viewer.
const FLAPS = 52;
const STEP = (2 * Math.PI) / FLAPS;
const CPR = 10856; // encoder counts per drum turn (firmware default)
const AFTER_HALL = 39; // the blank comes 39 flaps after the hall edge
const PIVOT_R = 17.6; // flap hinge circle
const FLAP_W = 33, FLAP_L = 21, FLAP_T = 0.48; // width, pivot to edge, thickness
const FLAP_X = -3; // flap centre along the axis
const REST = 0.5 * STEP; // the showing flap's hinge sits just above the front
const FALL = 0.45 * STEP; // drum travel while a released flap falls
const HALL_AT = (-120 * Math.PI) / 180; // where the hall sensor sits on the motor wall
const MAGNET_R = 14;
// The magnet passes the hall sensor 39 flaps before the blank, as on every drum.
const MAGNET_AT = HALL_AT + (FLAPS - AFTER_HALL) * STEP;

// The message board's character drum: blank, A–Z, 0–9, nine marks, six colours.
const COLOURS = { yellow: '#f2c230', blue: '#1f5fbf', orange: '#ee7a1f', green: '#23a05a', red: '#c8231f', white: '#eeeeea' };
const ITEMS = ['', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?\'-:/&', ...Object.keys(COLOURS).map((c) => 'c:' + c)];
const label = (item) => (item === '' ? 'blank' : item.startsWith('c:') ? item.slice(2) : item);
const PLAY = ['H', 'E', 'L', 'L', 'O', ''];

const SPEEDS = { slow: 1.5 * STEP, quick: 14 * STEP }; // radians per second
const tau = 2 * Math.PI;
const wrap = (a) => ((a % tau) + tau) % tau;
const deg = (d) => (d * Math.PI) / 180;

/** Which way a flap points (angle from +z toward +y) for its hinge angle: standing, falling, hanging, stacked. */
function flapAngle(phi) {
  const p = Math.atan2(Math.sin(phi), Math.cos(phi)); // -π..π
  if (p > STEP && p <= Math.PI / 2) return deg(90) + 0.8 * (p - STEP);
  if (p > 0 && p <= STEP) return deg(90); // the showing flap, held by the stop
  if (p > -FALL && p <= 0) { const t = -p / FALL; return deg(90) - deg(180) * t * t; } // falling forward
  if (p <= -FALL) return deg(-90); // hanging: the lower half of the character
  const top = deg(90) + 0.8 * (Math.PI / 2 - STEP); // back of the drum, rising: lifting over the top
  return top + (deg(270) - top) * ((p - Math.PI / 2) / (Math.PI / 2));
}

function faceTexture(item, half, font) {
  const px = 8, w = FLAP_W * px, h = FLAP_L * px;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (half === 'bottom') { ctx.translate(w, h); ctx.rotate(Math.PI); } // seen upside down once it has fallen
  ctx.fillStyle = item.startsWith('c:') ? COLOURS[item.slice(2)] : '#111214';
  ctx.fillRect(0, 0, w, h);
  if (item && !item.startsWith('c:')) {
    ctx.font = font.size + 'px "League Gothic", sans-serif';
    ctx.fillStyle = '#f1eee6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // Letters are 38 mm tall, centred on the split (this face's bottom edge, or top edge for the lower half).
    const baseline = (half === 'top' ? h : 0) + font.capHeight / 2;
    ctx.fillText(item, w / 2, baseline);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

async function fontMetrics() {
  await document.fonts.load('100px "League Gothic"');
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '100px "League Gothic", sans-serif';
  const cap = ctx.measureText('H').actualBoundingBoxAscent || 72;
  const capHeight = 38 * 8; // 38 mm at 8 px/mm
  return { size: (100 * capHeight) / cap, capHeight };
}

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.05, ...extra });
/** A box from its min and max corners. */
function box(material, [x0, y0, z0], [x1, y1, z1]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return mesh;
}
/** A disc or ring on the drum axis from x0 to x1. */
function disc(material, r, x0, x1, hole = 0) {
  const shape = new THREE.Shape().absarc(0, 0, r, 0, tau, false);
  if (hole) shape.holes.push(new THREE.Path().absarc(0, 0, hole, 0, tau, true));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false, curveSegments: 48 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.y = Math.PI / 2; // extrude along +x
  mesh.position.x = x0;
  return mesh;
}
function tube(material, r, x0, x1, segments = 48) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, x1 - x0, segments, 1, true), material);
  mesh.rotation.z = Math.PI / 2;
  mesh.position.x = (x0 + x1) / 2;
  return mesh;
}
function rod(material, r, x0, x1) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, x1 - x0, 32), material);
  mesh.rotation.z = Math.PI / 2;
  mesh.position.x = (x0 + x1) / 2;
  return mesh;
}
const onAxis = (r, angle) => [r * Math.sin(angle), r * Math.cos(angle)]; // [y, z]

function buildModel(font) {
  const root = new THREE.Group();
  root.position.set(0, 2, 16);

  // Enclosure: one printed part, about 49 wide, 74 tall and 73 deep, open on the far side (a neighbour's
  // motor wall or the row's end cap closes it). Drawn see-through.
  const shell = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: '#9aa4b2', transparent: true, opacity: 0.16, depthWrite: false, roughness: 0.4, side: THREE.DoubleSide });
  const yTop = 34.95, yBot = -39.5, zFront = 20, zBack = -53, xNear = -24.5, xMotor = 24.5;
  for (const part of [
    box(glass, [18, yBot, zBack], [xMotor, yTop, zFront]), // motor wall
    box(glass, [xNear, yTop - 1.5, zBack], [xMotor, yTop, zFront]), // top
    box(glass, [xNear, yBot, zBack], [xMotor, yBot + 1.5, zFront]), // bottom
    box(glass, [xNear, yBot, zBack], [xMotor, yTop, zBack + 1.5]), // back wall
    box(glass, [xNear, 22.5, zFront - 1.5], [18, yTop - 1.5, zFront]), // bezel above the window
    box(glass, [xNear, yBot + 1.5, zFront - 1.5], [18, -22.5, zFront]), // bezel below
  ]) {
    shell.add(part);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry), new THREE.LineBasicMaterial({ color: '#8b95a3', transparent: true, opacity: 0.55 }));
    edges.position.copy(part.position);
    shell.add(edges);
  }
  root.add(shell);

  // Drum and flaps (the rotor): far disc, tube, near disc with a bore for the motor.
  const rotor = new THREE.Group();
  const spin = new THREE.Group();
  const drumMat = mat('#8d939c');
  spin.add(disc(drumMat, 18.5, -21.25, -19.5), disc(drumMat, 18.5, 13.5, 15.25, 11), tube(drumMat, 16.7, -19.5, 13.5), tube(drumMat, 10.3, -19.5, 13.5));
  spin.add(box(mat('#5b6068'), [-21.6, 13, -1.5], [-21.25, 17.5, 1.5])); // a mark on the far disc, to see it turn
  rotor.add(spin);

  const edge = mat('#1b1c1f');
  const flaps = ITEMS.map((item, k) => {
    const front = new THREE.MeshStandardMaterial({ map: faceTexture(item, 'top', font), roughness: 0.55 });
    const back = new THREE.MeshStandardMaterial({ map: faceTexture(ITEMS[(k + 1) % FLAPS], 'bottom', font), roughness: 0.55 });
    const geometry = new THREE.BoxGeometry(FLAP_W, FLAP_L, FLAP_T);
    geometry.translate(0, FLAP_L / 2, 0); // hinge on the local x axis
    const mesh = new THREE.Mesh(geometry, [edge, edge, edge, edge, front, back]);
    mesh.position.x = FLAP_X;
    rotor.add(mesh);
    return mesh;
  });
  root.add(rotor);

  // Near flange, glued to the drum, carrying the 3 × 1 mm magnet.
  const flange = new THREE.Group();
  const flangeSpin = new THREE.Group();
  flangeSpin.add(disc(mat('#4f7fe0'), 18.5, 15.25, 17.0, 11));
  const magnet = rod(mat('#d7dbe2', { metalness: 0.6, roughness: 0.3 }), 1.5, 16.2, 17.15);
  const [my, mz] = onAxis(MAGNET_R, MAGNET_AT);
  magnet.position.y = my; magnet.position.z = mz;
  flangeSpin.add(magnet);
  flange.add(flangeSpin);
  root.add(flange);

  // A3144 hall sensor on the inside of the motor wall, facing the magnet's path.
  const hall = new THREE.Group();
  const hallMat = mat('#232427', { emissive: '#000000' });
  const hallBody = box(hallMat, [17.25, -2, -1.5], [18.75, 2, 1.5]);
  hall.add(hallBody);
  const [hy, hz] = onAxis(MAGNET_R, HALL_AT);
  hall.position.set(0, hy, hz);
  hall.rotation.x = Math.PI / 2 - HALL_AT;
  root.add(hall);

  // N20 gear motor with its encoder, on the drum axis inside the drum.
  const motor = new THREE.Group();
  motor.add(rod(mat('#c9ccd2', { metalness: 0.5, roughness: 0.35 }), 1.5, -21.25, -16.1)); // shaft Ø3
  motor.add(box(mat('#bda66b', { metalness: 0.4, roughness: 0.4 }), [-16.1, -6, -5], [-7.1, 6, 5])); // gearbox 12 × 10 × 9
  const can = rod(mat('#c9ccd2', { metalness: 0.55, roughness: 0.35 }), 6, -7.1, 14.0);
  can.scale.set(1, 1, 10 / 12); // the can's flats: 12 × 10
  motor.add(can);
  motor.add(box(mat('#1f5b3d'), [14.0, -9.25, -6], [15.6, 9.25, 6])); // encoder board 18.5 × 12
  motor.add(rod(mat('#3d3f44'), 4.6, 15.6, 17.0)); // encoder magnet Ø9.2
  root.add(motor);

  // Module board, 32 × 54, at the back.
  const board = new THREE.Group();
  board.add(box(mat('#1c5c3a'), [-16, -27, -48.8], [16, 27, -47.2]));
  board.add(box(mat('#222326'), [-3, 4, -47.2], [3, 10, -46.2])); // microcontroller
  board.add(box(mat('#e8e2d0'), [-12, -26, -47.2], [-2, -20, -42.5])); // bus connectors
  board.add(box(mat('#e8e2d0'), [2, -26, -47.2], [12, -20, -42.5]));
  board.add(box(mat('#e8e2d0'), [9, 16, -47.2], [14, 20, -43.5])); // hall connector
  board.add(box(mat('#2a2b2e'), [-12, -8, -47.2], [-4, -2, -46.0])); // motor driver
  root.add(board);

  // Wall plate: screwed to the wall; the enclosure's two lugs slide onto it.
  const plate = new THREE.Group();
  const plateMat = mat('#6b7280');
  plate.add(box(plateMat, [-20, -32, -57], [20, 28, -54]));
  plate.add(box(plateMat, [-6, 18, -54], [6, 24, -53]), box(plateMat, [-6, -26, -54], [6, -20, -53]));
  root.add(plate);

  return { root, shell, rotor, spin, flaps, flange, flangeSpin, magnet, hall, hallMat, motor, board, plate };
}

const PARTS = [
  ['enclosure', 'Enclosure (motor wall)', () => [24.5, 30, -10]],
  ['rotor', 'Drum', (m) => [m.rotor.position.x - 21, -14, -12]],
  ['flaps', '52 flaps', (m) => [m.rotor.position.x + FLAP_X, 24, 14]],
  ['flange', 'Flange with magnet', (m) => [m.flange.position.x + 16, 19, 0]],
  ['hall', 'Hall sensor', (m) => [m.hall.position.x + 18, m.hall.position.y - 4, m.hall.position.z]],
  ['motor', 'N20 motor and encoder', (m) => [m.motor.position.x + 4, 7, 0]],
  ['board', 'Module board', (m) => [0, 30 + m.board.position.y, -48]],
  ['plate', 'Wall plate', (m) => [0, -34 + m.plate.position.y, -55.5 + m.plate.position.z]],
];

/** Mount the viewer in `root` (see ModuleExplained.astro for the markup). Returns a dispose function. */
export async function mountModule(root) {
  const stage = root.querySelector('[data-stage]');
  const canvas = root.querySelector('canvas');
  const labelLayer = root.querySelector('[data-labels]');
  const readout = root.querySelector('[data-readout]');
  const status = root.querySelector('[data-status]');
  const explodeInput = root.querySelector('[data-explode]');
  const enclosureInput = root.querySelector('[data-enclosure]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    root.querySelector('[data-fallback]').hidden = false;
    return () => {};
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#40444c', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(80, 120, 140);
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#ffffff', 0.6);
  fill.position.set(-120, 30, -60);
  scene.add(fill);

  const model = buildModel(await fontMetrics());
  scene.add(model.root);

  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 1, 2000);
  const target = new THREE.Vector3(0, 0, 0);
  camera.position.set(80, 60, 210); // front right: the window, and the parts spread across the view
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.update();

  const labels = PARTS.map(([id, text]) => {
    const el = document.createElement('span');
    el.className = 'mx-label';
    el.textContent = text;
    el.dataset.part = id;
    labelLayer.append(el);
    return el;
  });

  let alpha = 0, goal = 0, speed = 'slow', explode = 0, dirty = true;
  let playing = false, playIndex = 0, dwell = 0, homing = null;

  // The showing flap is the one whose hinge is next above the front; it changes as the flap before it falls.
  const shownIndex = () => ((Math.floor((alpha - REST + 1e-6) / STEP) + 1) % FLAPS + FLAPS) % FLAPS;
  const hallActive = () => {
    const d = Math.atan2(Math.sin(MAGNET_AT - alpha - HALL_AT), Math.cos(MAGNET_AT - alpha - HALL_AT));
    return Math.abs(d) < deg(6);
  };

  function say(text) { status.textContent = text; }

  function layout() {
    const e = explode * explode * (3 - 2 * explode); // smooth step
    model.rotor.position.x = -40 * e;
    model.flange.position.x = -16 * e;
    model.hall.position.x = -6 * e;
    model.motor.position.x = 50 * e;
    model.board.position.y = 50 * e; // out through the top
    model.plate.position.y = -66 * e; // and the wall plate below
    model.plate.position.z = -12 * e;
    model.spin.rotation.x = alpha;
    model.flangeSpin.rotation.x = alpha;
    model.flaps.forEach((flap, k) => {
      const phi = REST + k * STEP - alpha;
      const [y, z] = onAxis(PIVOT_R, phi);
      flap.position.y = y; flap.position.z = z;
      flap.rotation.x = Math.PI / 2 - flapAngle(phi);
    });
    model.hallMat.emissive.set(hallActive() ? '#23a05a' : '#000000');
    model.shell.visible = enclosureInput.checked;
    // Back the camera off as the parts spread out.
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, 220 + 170 * e);
    camera.updateMatrixWorld();
  }

  const point = new THREE.Vector3();
  function placeLabels() {
    const e = explode;
    const show = Math.max(0, Math.min(1, (e - 0.25) / 0.3));
    const w = stage.clientWidth, h = stage.clientHeight;
    PARTS.forEach(([, , at], i) => {
      const [x, y, z] = at(model);
      point.set(x, y, z);
      model.root.localToWorld(point);
      point.project(camera);
      const el = labels[i];
      el.style.opacity = String(show);
      el.style.transform = `translate(${((point.x + 1) / 2) * w}px, ${((1 - point.y) / 2) * h}px) translate(-50%, -50%)`;
    });
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }

  function updateReadout() {
    const k = shownIndex();
    const counts = Math.round((wrap(alpha) / tau) * CPR);
    readout.textContent = `Showing ${label(ITEMS[k])} · flap ${k} of ${FLAPS} · encoder ${counts} of ${CPR} counts · hall ${hallActive() ? 'MAGNET' : '–'}`;
  }

  // Forward-only: every move turns the drum the same way, never back.
  function goTo(index) {
    const from = Math.floor((alpha + 1e-6) / STEP);
    const ahead = (((index - from) % FLAPS) + FLAPS) % FLAPS;
    goal = (from + ahead) * STEP;
  }

  function nextFlap() {
    stopPlay();
    homing = null;
    goal = (Math.floor((goal + 1e-6) / STEP) + 1) * STEP;
    say('Next flap: the drum turns 1/52 of a turn and the top flap falls.');
  }

  function stopPlay() {
    playing = false;
    root.querySelector('[data-act="play"]').setAttribute('aria-pressed', 'false');
  }

  function play() {
    if (playing) { stopPlay(); say('Paused.'); return; }
    homing = null;
    playing = true;
    root.querySelector('[data-act="play"]').setAttribute('aria-pressed', 'true');
    playIndex = 0;
    dwell = 0;
    goTo(ITEMS.indexOf(PLAY[0]));
    say('Spelling HELLO: each letter is reached by turning forward, so E after H goes nearly all the way round.');
  }

  function home() {
    stopPlay();
    homing = { phase: 'search' };
    goal = alpha + 2 * tau; // turn until the magnet passes the hall sensor
    say('Homing: turning until the magnet passes the hall sensor…');
  }

  function crossedHall(from, to) {
    const edge = (FLAPS - AFTER_HALL) * STEP; // drum angle when the magnet reaches the sensor
    return Math.floor((from - edge) / tau) !== Math.floor((to - edge) / tau);
  }

  let last = performance.now();
  let frame = 0;
  let visible = true;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!visible) return;
    let moving = alpha < goal - 1e-9;
    if (moving) {
      const from = alpha;
      alpha = reduced.matches ? goal : Math.min(goal, alpha + SPEEDS[speed] * dt);
      if (homing?.phase === 'search' && crossedHall(from, alpha)) {
        const edge = (FLAPS - AFTER_HALL) * STEP;
        const at = from + (wrap(edge - from));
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
  onResize.observe(stage);
  const onView = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; dirty = true; });
  onView.observe(stage);
  controls.addEventListener('change', () => { dirty = true; });

  const actions = { next: nextFlap, play, home };
  const onClick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.act) actions[button.dataset.act]();
    if (button.dataset.speed) {
      speed = button.dataset.speed;
      root.querySelectorAll('[data-speed]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    }
  };
  root.addEventListener('click', onClick);
  const onExplode = () => { explode = Number(explodeInput.value); dirty = true; };
  explodeInput.addEventListener('input', onExplode);
  const onEnclosure = () => { dirty = true; };
  enclosureInput.addEventListener('change', onEnclosure);

  resize();
  updateReadout();
  say('Assembled. Drag to turn the model; use the slider to pull it apart.');
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    onResize.disconnect();
    onView.disconnect();
    controls.dispose();
    root.removeEventListener('click', onClick);
    explodeInput.removeEventListener('input', onExplode);
    enclosureInput.removeEventListener('change', onEnclosure);
    renderer.dispose();
  };
}
