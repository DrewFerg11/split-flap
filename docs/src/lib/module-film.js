// The 33 mm module film, rendered frame by frame by scripts/record-film.mjs: the module assembled, pulled
// apart with the camera going round to each group of parts as it comes out, rewound, then joined to a
// second module, and at the end a wall of 27 modules spelling BUILD ME!. The flaps flip all the way through. Each frame is set from its time; the camera eases
// from frame to frame, so the frames are taken in order.
import { STEP, PITCH } from './module-data.js';
import { ITEMS } from './module-model.js';

export const FPS = 60;
const END = 53.5;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const span = (t, a, b) => clamp01((t - a) / (b - a));

// The explode slider over time: out over 20 s (nearly even, easing at the ends), held, rewound fast.
function explodeAt(t) {
  if (t < 3) return 0;
  if (t < 23) { const u = span(t, 3, 23); return 0.45 * u + 0.55 * smooth(u); }
  if (t < 26.5) return 1;
  return 1 - smooth(span(t, 26.5, 28.3));
}
// The second module comes in once the first is back together. It stops PAUSE_GAP short, its 5-pin header
// (J1) lined up with this module's socket (J2), slides slowly home, then gets its tab screws.
const PAIR_AT = 28.3;
const START_GAP = 240, PAUSE_GAP = 20;
const gapAt = (t) => (t < 32.2 ? START_GAP - (START_GAP - PAUSE_GAP) * smooth(span(t, 29, 32.2))
  : PAUSE_GAP * (1 - smooth(span(t, 33.4, 35.6))));
const joinAt = (t) => 0.6 + 0.4 * span(t, 37, 39.4); // from 0.6 on, only the tab screws move
// The drum steps on a flap every 0.6 s, each step taking 0.32 s, all the way through.
function alphaAt(t) {
  const n = Math.floor(t / 0.6), f = clamp01((t - n * 0.6) / 0.32);
  return STEP * (n + (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2));
}

// The finale: a wall of modules, rows touching, BUILD ME! between two mirrored rainbow stripes: 3 rows of 9
// for the wide film, 4 rows of 5 (BUILD over ME!) for the tall one (?film&vertical, for phones). The two
// joined modules are the first two of the second row; they change to the character drum (blank, A–Z, 0–9,
// signs, colours) while small in frame, mid-flip. The rest slide in: the top row down from above, the
// bottom row up from below, the rows between from the right. All flip in time until CUE, then each runs
// on (forward only, at RUN flaps a second) to its own face, so they land one after another, and the wall holds.
const ROW_PITCH = 74.4; // enclosure height, y -40.4 to 34
const VERTICAL = new URLSearchParams(location.search).has('vertical');
const colours = (...c) => c.map((x) => 'c:' + x);
const text = (s) => [...s].map((ch) => (ch === ' ' ? '' : ch));
const WALL_ROWS = VERTICAL
  ? [colours('red', 'orange', 'yellow', 'orange', 'red'), text('BUILD'), text(' ME! '), colours('red', 'orange', 'yellow', 'orange', 'red')]
  : [colours('red', 'orange', 'yellow', 'green', 'blue', 'green', 'yellow', 'orange', 'red'), text('BUILD ME!'),
    colours('red', 'orange', 'yellow', 'green', 'blue', 'green', 'yellow', 'orange', 'red')]; // top to bottom
const COLS = WALL_ROWS[0].length, ROWS = WALL_ROWS.length;
const SWAP_AT = 40.36; // mid-flip (the step at 40.2 s): the character drum on the first two, the joint's glow off
const SLIDE = 0.9, SLIDE_FROM = 130;
const slideStart = (r, c) => (r === 1 ? 40.6 + 0.22 * (c - 2) : r === 0 ? 41.9 + 0.18 * c : r === ROWS - 1 ? 42.3 + 0.18 * c : 41.2 + 0.2 * c);
const CUE = 45, RUN = 22, N0 = Math.round(CUE / 0.6); // CUE falls on a step (75 x 0.6 s)
function finalAlpha(t, target) {
  if (t < CUE) return alphaAt(t);
  let d = (((target - N0) % 52) + 52) % 52;
  if (d < 12) d += 52; // every module turns a good way
  const tau = t - CUE, ramp = 0.3;
  const run = tau < ramp ? (RUN * tau * tau) / (2 * ramp) : RUN * (tau - ramp / 2);
  return STEP * (N0 + Math.min(d, run));
}

// Camera keys: [time, azimuth (0 = front, 90 = motor side), elevation, what to frame, zoom (1 = fits it)].
// The azimuth keeps turning one way, so the camera goes once round the module as it comes apart.
// EXPLODED, HOME and JOINED are fixed boxes (worked out once: pulled apart, assembled, two joined), so the
// camera holds steady while the parts rush back together and while the next module comes in.
// HEADER looks straight along the gap between the modules to the boards at the back.
const ALL = 'all', PAIR = 'pair', HEADER = 'header', JOINT_TOP = 'jointTop', EXPLODED = 'exploded', HOME = 'home', JOINED = 'joined', WALL = 'wall';
const KEYS = [
  [0, -58, 12, ALL, 1.05],
  [3, -38, 18, ALL, 0.95],
  [5, -120, 24, ['plate', 'tabScrews', 'tabScrewBottom', 'enclosure'], 0.85],
  [8, -165, 30, ['plate', 'tabScrews', 'tabScrewBottom', 'retainerScrews', 'enclosure'], 0.9],
  [10.5, -225, 22, ['retainer', 'retainerScrews', 'enclosure', 'motor'], 0.85],
  // From the front and a little low, so the retainer bar (out past the motor) doesn't hide the hall sensor.
  [13.5, -300, 14, ['motor', 'hall', 'board', 'wires'], 1.15],
  [16.5, -322, 18, ['board', 'wires', 'motor', 'hall'], 1.1],
  [19.5, -345, 24, ['rotor', 'drumFlange', 'cap', 'enclosure'], 0.9],
  [22, -385, 22, ['rotor', 'nuts', 'drumFlange', 'cap'], 0.9],
  [24.5, -390, 20, EXPLODED, 0.85],
  [26.5, -375, 18, EXPLODED, 0.95],
  [28.3, -395, 18, HOME, 1.05],
  [29.2, -375, 15, HOME, 1.1],
  [31, -345, 12, JOINED, 1.3],
  [33.2, -360, 9, HEADER, 1],
  [35.5, -360, 9, HEADER, 1],
  [37, -366, 18, JOINED, 0.95],
  [38.4, -385, 44, JOINT_TOP, 1.3],
  [40, -392, 20, JOINED, 1],
  [42.6, -372, 12, WALL, 1.4],
  [46, -362, 6, WALL, 1.28],
  [END, -360, 5, WALL, 1.28],
];

// Captions: [from, to, text, smaller line].
const CAPTIONS = [
  [0.4, 2.8, 'Split-flap module', '33 mm'],
  [4, 7.8, 'Wall plate and tab screws'],
  [9, 12.5, 'Retainer bar and screws'],
  [13, 16.5, 'Motor, hall sensor and module board'],
  [17.5, 22, 'Drum and flaps'],
  [30, 33, 'Modules connect together'],
  [33.2, 36.3, '5-pin header links module boards'],
];

export const STYLE = `
html, body { overflow: hidden !important; }
body * { visibility: hidden; }
[data-film-stage], [data-film-stage] canvas, .mx-film-caption, .mx-film-caption * { visibility: visible; }
[data-film-stage] {
  position: fixed !important; inset: 0; width: 100vw !important; height: 100vh !important;
  aspect-ratio: auto !important; max-height: none !important; z-index: 2147483000; margin: 0 !important;
  background: radial-gradient(120% 95% at 50% 40%, #2b303b 0%, #161a21 58%, #0b0d11 100%);
}
[data-film-stage] .mx-labels, [data-film-stage] .mx-leaders, [data-film-stage] .mx-loading { display: none !important; }
.mx-film-caption {
  position: absolute; left: 6.5vw; bottom: 8.5vh; color: #f3f5f8; font-family: var(--sl-font, system-ui, sans-serif);
  text-shadow: 0 2px 18px rgba(0, 0, 0, 0.55); pointer-events: none;
}
.mx-film-caption strong { display: block; font-size: 3.1vh; font-weight: 600; letter-spacing: 0.02em; }
.mx-film-caption span { display: block; margin-top: 0.7vh; font-size: 1.9vh; color: #b9c0cc; letter-spacing: 0.04em; }
.mx-film-tall .mx-film-caption { bottom: 24vh; left: 7vw; right: 7vw; }
.mx-film-tall .mx-film-caption strong { font-size: 5.4vw; }
.mx-film-tall .mx-film-caption span { font-size: 3.4vw; }
.mx-film-caption::before {
  content: ''; position: absolute; left: -1.6vw; top: 0.4vh; bottom: 0.4vh; width: 0.28vh; border-radius: 1px; background: #ff9a1f;
}
`;

export async function startFilm(rig) {
  const { THREE, stageEl, camera, key, parts } = rig;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  // On <body>, so the fixed stage fills the window whatever its old parents do.
  stageEl.dataset.filmStage = '';
  document.body.append(stageEl);
  const caption = document.createElement('div');
  caption.className = 'mx-film-caption';
  caption.innerHTML = '<strong></strong><span></span>';
  stageEl.append(caption);
  const [title, sub] = caption.children;

  // Room in the shadow for two modules, and a finer shadow map.
  Object.assign(key.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, far: 900 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.map?.dispose();
  key.shadow.map = null;

  const next = await rig.loadNext();
  rig.resize();
  // A tall frame gets a wider lens, so its width sees about what the wide frame's height does.
  const aspect = stageEl.clientWidth / stageEl.clientHeight;
  if (aspect < 1) { camera.fov = 46; camera.updateProjectionMatrix(); document.body.classList.add('mx-film-tall'); }
  let gapNow = START_GAP;

  const box = new THREE.Box3(), tmp = new THREE.Box3(), sphere = new THREE.Sphere();
  const frameOf = (what) => {
    if (fixed[what]) return { centre: fixed[what].centre.clone(), radius: fixed[what].radius };
    // Straight down the gap to the header's pins and the socket at the back, by the boards (x -40): aimed
    // at the module's middle with the camera about 95 mm from the pins, so pulling out is a dolly back.
    if (what === HEADER) return { centre: parts.enclosure.localToWorld(new THREE.Vector3(-13, 9.5, 41 + gapNow / 2)), radius: 16 };
    if (what === JOINT_TOP) return { centre: parts.enclosure.localToWorld(new THREE.Vector3(-16, 30, 43)), radius: 44 };
    box.makeEmpty();
    const ids = what === ALL || what === PAIR ? Object.keys(parts) : what;
    for (const id of ids) if (parts[id]?.visible) box.union(tmp.setFromObject(parts[id]));
    if (what === PAIR && next.holder.visible) box.union(tmp.setFromObject(next.holder));
    box.getBoundingSphere(sphere);
    return { centre: sphere.center.clone(), radius: sphere.radius };
  };
  const fixed = {};
  const settle = (s) => { rig.set(s); rig.place(); parts.enclosure.parent.updateMatrixWorld(true); next.holder.updateMatrixWorld(true); };
  settle({ explode: 1, pair: false, join: 0 }); fixed[EXPLODED] = frameOf(ALL);
  settle({ explode: 0, pair: false, join: 0 }); fixed[HOME] = frameOf(ALL);
  settle({ explode: 0, pair: true, join: 1 }); fixed[JOINED] = frameOf(PAIR);
  // The wall: COLS modules wide from the second module (one pitch left of this one), ROWS high from the row
  // above this one. Its half width and height, and the radius that fits it in the frame.
  const halfW = (COLS * PITCH + 12) / 2, halfH = (ROWS * ROW_PITCH) / 2;
  fixed[WALL] = {
    centre: fixed[HOME].centre.clone().add(new THREE.Vector3(PITCH * ((COLS - 1) / 2 - 1), ROW_PITCH * (1 - (ROWS - 1) / 2), 0)),
    radius: 1.08 * (aspect >= 1 ? Math.max(halfH, halfW / aspect) : Math.max(halfW, halfH * aspect)),
  };

  // The finale's modules: copies of one module with the character drum, each with its own flaps' faces.
  // Inside each, the parts nobody can see are left out, except on the right-hand end, whose motor wall shows.
  const chars = await rig.makeModule();
  const numberFaces = [rig.model.flaps, next.flaps].map((f) => ({ f, material: f.material, set: f.userData.flapSet }));
  const wall = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const target = ITEMS.indexOf(WALL_ROWS[r][c]);
      if (r === 1 && c < 2) { wall.push({ mdl: c === 0 ? next : rig.model, target, fixed: true }); continue; }
      const root = chars.root.clone();
      const rotor = root.children.find((o) => o.name === 'rotor');
      const flaps = rotor.children.find((o) => o.isInstancedMesh);
      flaps.geometry = flaps.geometry.clone();
      const mdl = { flaps, spin: rotor.children.find((o) => !o.isInstancedMesh), flangeSpin: root.children.find((o) => o.name === 'drumFlange').children[0] };
      if (c < COLS - 1) for (const o of root.children) if (['board', 'wires', 'motor', 'hall', 'nuts', 'boardScrew'].includes(o.name)) o.visible = false;
      const holder = new THREE.Group();
      holder.add(root);
      holder.visible = false;
      rig.scene.add(holder);
      wall.push({ mdl, holder, r, c, target });
    }
  }
  function placeWall(t) {
    const chars0 = chars.flaps;
    for (const { f, material, set } of numberFaces) {
      f.material = t < SWAP_AT ? material : [chars0.material[0], chars0.material[1], material[2]];
      f.userData.flapSet = t < SWAP_AT ? set : chars0.userData.flapSet;
    }
    for (const w of wall) {
      if (w.fixed) { if (t >= CUE) rig.pose(w.mdl, finalAlpha(t, w.target)); continue; }
      const t0 = slideStart(w.r, w.c);
      w.holder.visible = t >= t0;
      if (!w.holder.visible) continue;
      const out = SLIDE_FROM * (1 - smooth((t - t0) / SLIDE));
      const fromSide = w.r > 0 && w.r < ROWS - 1;
      w.holder.position.set(PITCH * (w.c - 1) + (fromSide ? out : 0), ROW_PITCH * (1 - w.r) + (w.r === 0 ? out : w.r === ROWS - 1 ? -out : 0), 0);
      rig.pose(w.mdl, finalAlpha(t, w.target));
    }
    // The floor's shadow goes down under the bottom row as the wall builds.
    rig.floor.position.y = -37.45 - ROW_PITCH * (ROWS - 2) * smooth(span(t, SWAP_AT, 42.6));
  }
  // Catmull-Rom through the keys' numbers, so the camera never stops at a key; from the join on, a key
  // repeated holds the camera still, and it eases into and out of the hold.
  const curve = (i, u, col) => {
    const k = (j) => KEYS[Math.max(0, Math.min(KEYS.length - 1, j))][col];
    const p0 = k(i - 1), p1 = k(i), p2 = k(i + 1), p3 = k(i + 2);
    if (KEYS[i][0] >= 31 && (p0 === p1 || p2 === p3 || p1 === p2)) return p1 + (p2 - p1) * smooth(u);
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  };

  let eased = null, lastFrame = -1;
  function shot(t, dt) {
    let i = KEYS.findIndex(([at], j) => j === KEYS.length - 1 || KEYS[j + 1][0] > t);
    i = Math.max(0, Math.min(KEYS.length - 2, i));
    const u = span(t, KEYS[i][0], KEYS[i + 1][0]);
    const az = THREE.MathUtils.degToRad(curve(i, u, 1)), el = THREE.MathUtils.degToRad(curve(i, u, 2)), zoom = curve(i, u, 4);
    const a = frameOf(KEYS[i][3]), b = frameOf(KEYS[i + 1][3]), w = smooth(u);
    const want = { centre: a.centre.lerp(b.centre, w), radius: THREE.MathUtils.lerp(a.radius, b.radius, w) * zoom };
    // Ease toward what to frame (about half a second), so a part setting off doesn't jolt the camera.
    if (!eased || dt === null) eased = want;
    else {
      const k = 1 - Math.exp(-dt / 0.45);
      eased = { centre: eased.centre.lerp(want.centre, k), radius: THREE.MathUtils.lerp(eased.radius, want.radius, k) };
    }
    // Fit to the narrower of the frame's two angles (the width, on a tall frame).
    const half = Math.min(THREE.MathUtils.degToRad(camera.fov) / 2, Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * aspect));
    const dist = eased.radius / Math.sin(half);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    camera.position.copy(eased.centre).addScaledVector(dir, dist);
    camera.lookAt(eased.centre);
    // On a tall frame the picture sits high, clear of the captions below it, until the wall builds (no caption).
    if (aspect < 1) {
      const lift = 0.26 * (1 - smooth(span(t, 40.4, 42.6)));
      if (lift > 0.001) camera.setViewOffset(1000, 1000 / aspect * (1 + lift), 0, (1000 / aspect) * lift, 1000, 1000 / aspect);
      else camera.clearViewOffset();
    }
    camera.near = Math.max(5, dist * 0.05);
    camera.far = dist * 10;
    camera.updateProjectionMatrix();
  }

  function captionAt(t) {
    const c = CAPTIONS.find(([a, b]) => t >= a && t <= b);
    if (!c) { caption.style.opacity = '0'; return; }
    const [a, b, text, small] = c;
    const o = Math.min(smooth((t - a) / 0.4), smooth((b - t) / 0.4));
    title.textContent = text;
    sub.textContent = small || '';
    caption.style.opacity = String(o);
    caption.style.transform = `translateY(${(1 - o) * 1.2}vh)`;
  }

  return {
    ready: true,
    fps: FPS,
    frames: Math.round(END * FPS),
    /** Set frame i (in order from 0); `draw` false skips the render, to reach a later frame quickly. */
    frame(i, draw = true) {
      const t = i / FPS;
      gapNow = gapAt(t);
      rig.set({ explode: explodeAt(t), alpha: alphaAt(t), pair: t >= PAIR_AT, gap: gapNow, join: t < 36.5 ? 0 : joinAt(t), jointLit: t < SWAP_AT });
      rig.place();
      placeWall(t);
      camera.parent?.updateMatrixWorld();
      parts.enclosure.parent.updateMatrixWorld(true);
      next.holder.updateMatrixWorld(true);
      shot(t, i === lastFrame + 1 ? 1 / FPS : null);
      lastFrame = i;
      captionAt(t);
      if (draw) rig.draw();
    },
  };
}
