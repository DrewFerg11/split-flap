// The 33 mm module film, rendered frame by frame by scripts/record-film.mjs: the module assembled, pulled
// apart with the camera going round to each group of parts as it comes out, rewound, then joined to a
// second module. The flaps flip all the way through. Each frame is set from its time; the camera eases
// from frame to frame, so the frames are taken in order.
import { STEP } from './module-data.js';

export const FPS = 60;
const END = 45.6;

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

// Camera keys: [time, azimuth (0 = front, 90 = motor side), elevation, what to frame, zoom (1 = fits it)].
// The azimuth keeps turning one way, so the camera goes once round the module as it comes apart.
// EXPLODED, HOME and JOINED are fixed boxes (worked out once: pulled apart, assembled, two joined), so the
// camera holds steady while the parts rush back together and while the next module comes in.
// HEADER looks straight along the gap between the modules to the boards at the back.
const ALL = 'all', PAIR = 'pair', HEADER = 'header', JOINT_TOP = 'jointTop', EXPLODED = 'exploded', HOME = 'home', JOINED = 'joined';
const KEYS = [
  [0, -58, 12, ALL, 1.05],
  [3, -38, 18, ALL, 0.95],
  [5, -120, 24, ['plate', 'tabScrews', 'tabScrewBottom', 'enclosure'], 0.85],
  [8, -165, 30, ['plate', 'tabScrews', 'tabScrewBottom', 'retainerScrews', 'enclosure'], 0.9],
  [10.5, -225, 22, ['retainer', 'retainerScrews', 'enclosure', 'motor'], 0.85],
  // From the front and a little low, so the retainer bar (out past the motor) doesn't hide the hall sensor.
  [13.5, -292, 12, ['motor', 'hall', 'board'], 1.05],
  [15, -298, 8, ['hall', 'motor'], 0.7],
  [16.5, -312, 30, ['board', 'wires', 'motor', 'hall'], 1.1],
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
  [42.4, -360, 6, JOINED, 0.92],
  [END, -360, 6, JOINED, 0.92],
];

// Captions: [from, to, text, smaller line].
const CAPTIONS = [
  [0.4, 2.8, 'Split-flap module', '33 mm'],
  [4, 7.8, 'Wall plate and tab screws'],
  [9, 12.5, 'Retainer bar, screws and motor'],
  [13, 16.5, 'Hall sensor and module board'],
  [17.5, 22, 'Drum, flaps and drum-flange'],
  [23.5, 26.2, 'Every part, pulled apart'],
  [30, 33, 'The next module slides on'],
  [33.2, 36.3, 'The 5-pin header', 'its pins go into the next board’s socket as the lugs go home'],
  [37.4, 39.7, 'Three M3 tab screws'],
  [40.4, 45.2, 'Two modules, one row'],
];

const STYLE = `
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
    const dist = eased.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    camera.position.copy(eased.centre).addScaledVector(dir, dist);
    camera.lookAt(eased.centre);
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
      rig.set({ explode: explodeAt(t), alpha: alphaAt(t), pair: t >= PAIR_AT, gap: gapNow, join: t < 36.5 ? 0 : joinAt(t) });
      rig.place();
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
