// The league board film, rendered frame by frame by scripts/record-film.mjs (--film league --rows N): one
// 33 mm digit module, the second digit module and the 200 mm name module join it into a row, the other rows
// slide in, and the camera comes round to the front and flattens to a straight-on view while every module
// runs on to its blank. ?rows=2 and ?rows=3 are the match boards (body rows only, main drums); ?rows=21 is
// the full table (a header row on the header drums, then 20 club rows). ?rows=grow is all three in one
// film, the board growing: the 2-row board is built and plays, a status row slides on above it and the
// 3-row board plays, then the header and 17 more club rows come in and the full table plays. Each frame
// is set from its time; the camera eases from frame to frame, so the frames are taken in order.
import { STEP, FLAPS, PITCH } from './module-data.js';
import { STYLE } from './module-film.js';

export const FPS = 60;
const params = new URLSearchParams(location.search);
const GROW = params.get('rows') === 'grow';
const ROWS = GROW ? 21 : Math.max(1, Math.round(Number(params.get('rows')) || 21));
const HEADER = ROWS > 3; // the full table has a header row; the match boards don't
// Growing, the board starts as the 2-row board on rows 2 and 3 of the full one (its status row goes on
// row 1, the header on row 0); otherwise it is built from row 0.
const BUILD_ROWS = GROW ? 2 : ROWS, FIRST_R = GROW ? 2 : 0;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const span = (t, a, b) => clamp01((t - a) / (b - a));

// A row from the right: digit, digit, name. Each module's motor wall is on its right, and the next module
// along a row goes on its far (left) side, PITCH on; the 200 mm name module comes last, its end cap closing
// the row. Its root is centred on its own length, so its motor wall is at x 21 + extra / 2 in its holder.
const ROW_PITCH = 74.4; // enclosure height
const EXTRA = { digit: 0, name: 167 };
const wallX = (c) => 21 - PITCH * c; // motor wall of the c-th module from the right
const holderX = (c, type) => wallX(c) - (21 + EXTRA[type] / 2);
const ROW = [['digit', 0], ['digit', 1], ['name', 2]];
const ROW_LEFT = wallX(2) - (41 + EXTRA.name) - 9.6; // the end cap's outer face (z 218)
const ROW_RIGHT = 21 + 1.2; // the retainer bar on the right-hand motor wall

// Timeline (seconds).
const DIGIT2 = [1.6, 3.0], NAME = [3.4, 5.4]; // the first row joins: slide on from DIGIT2_FROM, NAME_FROM away
const DIGIT2_FROM = 150, NAME_FROM = 330;
const ROWS_AT = 5.8, STAGGER = BUILD_ROWS > 3 ? 0.2 : 0.45, SLIDE = 0.9, ROW_FROM = 420;
const BUILT = ROWS_AT + Math.max(0, BUILD_ROWS - 2) * STAGGER + SLIDE;
const RUN = 22; // flaps a second, running to the blank
// The camera comes round to the front and the lens flattens; on a small board the rows are in early, so
// it waits until a second after the key before it (ROWS_AT + 1.2), keeping the keys in order.
const FRONT0 = Math.max(BUILT - 0.6, ROWS_AT + 2.2), FRONT = [FRONT0, FRONT0 + 3.2];
const onStep = (t) => Math.ceil(t / 0.6) * 0.6; // a time on a flap step
const CUE = onStep(FRONT0 + 1);
// Then the board plays scenes: every module turns forward to its target, as the demo's motion controller
// sends it, and once the last one lands the frame holds a while before the next. A scene is [frame, seconds
// it holds], a frame one array of [name, digit, digit] per row; or ['view', id, [holds]], the frames of
// one of the demo's own views (each frame its hold, the last repeating).
const SCENES_AT = FRONT[1] + 1;
const HOLD = 2.5;
const LIV = 'LIVERPOOL', ARS = 'ARSENAL';
const club = (name, left = '', score = '') => [name, left, score];
const status = (text, a = '', b = '') => [text, a, b];
// The minute ticking on at about 4 a second, a frame a minute (a rollover to 0 is a lap of the drum).
const ticks = (text, from, to, home, away) => Array.from({ length: to - from + 1 }, (_, i) => {
  const m = String(from + i);
  return [[status(text, m[0], m[1]), club(LIV, ...home), club(ARS, ...away)], 0.08];
});
// A goal: GOAL! and the minute; the scorer's spare left digit runs on to the boot, then steps to the ball
// and the net, and the score goes up with the net.
const goal = (minute, scorer, score) => {
  const m = String(minute);
  const rows = (icon, up) => [status('GOAL!', m[0], m[1]),
    club(LIV, scorer === LIV ? icon : '', String(score[0] - (scorer === LIV && !up ? 1 : 0))),
    club(ARS, scorer === ARS ? icon : '', String(score[1] - (scorer === ARS && !up ? 1 : 0)))];
  return [[rows('#boot', false), 0.4], [rows('#ball', false), 0.4], [rows('#net', true), HOLD]];
};
const SCRIPTS = {
  3: [
    [[status('SATURDAY'), club(LIV), club(ARS)], HOLD],
    [[status('KICK OFF', '17', ':30'), club(LIV), club(ARS)], HOLD],
    [[status('1ST HALF', '1', '2'), club(LIV, '', '0'), club(ARS, '', '0')], 1.5],
    ...ticks('1ST HALF', 13, 22, ['', '0'], ['', '0']),
    ...goal(23, LIV, [1, 0]),
    [[status('HALF TIME'), club(LIV, '', '1'), club(ARS, '', '0')], HOLD],
    [[status('2ND HALF', '5', '8'), club(LIV, '', '1'), club(ARS, '', '0')], 1.5],
    ...ticks('2ND HALF', 59, 60, ['', '1'], ['', '0']),
    ...goal(61, ARS, [1, 1]),
    ...ticks('2ND HALF', 61, 83, ['', '1'], ['', '1']),
    ...goal(84, LIV, [2, 1]),
    [[status('FULL TIME'), club(LIV, '', '2'), club(ARS, '', '1')], HOLD],
    // Other results that day.
    [[status('FULL TIME'), club('CHELSEA', '', '2'), club('TOTTENHAM', '', '2')], HOLD],
    [[status('FULL TIME'), club('NEWCASTLE', 'c:red', '0'), club('SUNDERLAND', '', '1')], HOLD], // a red card for Newcastle
    [[status('FULL TIME'), club('IPSWICH TOWN', '', '6'), club('MAN UNITED', '', '0')], 3.5],
  ],
  // Two rows, no status row and no minutes: only what happens. Aston Villa 0-1 Brentford, one of the same
  // Saturday's 3 pm games on the full table. A status takes the top row for a moment
  // and the clubs come back for the score.
  2: (() => {
    const AV = 'ASTON VILLA', BRE = 'BRENTFORD', off = ['', '', ''];
    return [
      [[status('SATURDAY'), status('KICK OFF', '15', ':00')], HOLD],
      [[club(AV), club(BRE)], HOLD],
      [[club(AV, 'c:yellow', '0'), club(BRE, '', '0')], HOLD], // a yellow card for Villa
      [[club(AV, '', '0'), club(BRE, '', '0')], 1], // the card turns back to blank
      [[status('HALF TIME'), off], HOLD],
      [[club(AV, '', '0'), club(BRE, '', '0')], HOLD],
      // The goal: GOAL! on the top row while Brentford's digit modules show boot + ball (the kick), then
      // ball + net (in); then the score.
      [[status('GOAL!'), club(BRE, '#boot', '#ball')], 0.4],
      [[status('GOAL!'), club(BRE, '#ball', '#net')], HOLD],
      [[club(AV, '', '0'), club(BRE, '', '1')], HOLD],
      [[status('FULL TIME'), off], HOLD],
      [[club(AV, '', '0'), club(BRE, '', '1')], 3.5],
    ];
  })(),
  // The full table: one Saturday. The table before it, the fixtures, the 3 pm games live, their results,
  // then the table re-sorted from those results, with each club's movement, and the zones.
  21: ({ EARLY }) => {
    const num = (n) => (n < 10 ? ['', String(n)] : [String(n)[0], String(n)[1]]);
    const fill = (c) => [c, c, c];
    const games = [ // the 3 pm games: home, away, and the score at 23', half time, 67', 88', full time
      ['CHELSEA', 'TOTTENHAM', [[1, 0], [1, 1], [2, 1], [2, 2], [2, 2]]],
      ['NEWCASTLE', 'SUNDERLAND', [[0, 0], [0, 0], [0, 1], [0, 1], [0, 1]], 'c:red'],
      ['IPSWICH TOWN', 'MAN UNITED', [[1, 0], [2, 0], [4, 0], [5, 0], [6, 0]]],
      ['MAN CITY', 'BRIGHTON', [[0, 0], [1, 0], [2, 1], [3, 1], [3, 1]]],
      ['ASTON VILLA', 'BRENTFORD', [[0, 0], [0, 0], [0, 0], [0, 1], [0, 1]], null, 'c:yellow'], // as on the 2-row board
    ];
    const late = [['LIVERPOOL', 'ARSENAL', '17', ':30', [2, 1]]]; // later on Saturday (the 3-row board's game)
    const played = [...games.map(([h, a, sc]) => [h, a, sc[4]]), ...late.map(([h, a, , , sc]) => [h, a, sc])];
    const sunday = [['CRYSTAL PALACE', 'BOURNEMOUTH', '14', ':00'], ['LEEDS UNITED', "NOTT'M FOREST", '16', ':30']];
    const pad = (rows) => [...rows, ...Array.from({ length: 20 - rows.length }, () => ['', '', ''])];
    const table = (rows, mw, val) => [['MATCHWEEK', ...num(mw)], ...rows.map((r, i) => [r[0], ...val(r, i)])];
    // Live: three rows a game (status and minute, home, away), the stage's scores.
    const STAGES = [['1ST HALF', '2', '3'], ['HALF TIME', '', ''], ['2ND HALF', '6', '7'], ['2ND HALF', '8', '8'], ['FULL TIME', '', '']];
    // Four rows a game (status, home, away, then a divider before the next game), five games.
    const DIV = ['|divider', '|divider', '|divider'], BLANK = ['', '', ''];
    const live = (k) => [['LIVE', '', ''], ...pad(games.flatMap(([h, a, sc, card, early], i) => [
      [...STAGES[k]], [h, k >= 2 && card ? card : k === 0 && early ? early : '', String(sc[k][0])], [a, '', String(sc[k][1])], ...(i < games.length - 1 ? [DIV] : [])]))];
    // The table after the 3 pm games: points (3 a win, 1 a draw) and goal difference from the results,
    // sorted by points, goal difference, then goals for; each club's places gained or lost.
    const after = EARLY.map(([name, pts, gd, gf]) => {
      const g = played.find(([h, a]) => h === name || a === name);
      if (!g) return [name, pts, gd, gf];
      const [h, a] = g[2], mine = g[0] === name ? h : a, theirs = g[0] === name ? a : h;
      return [name, pts + (mine > theirs ? 3 : mine === theirs ? 1 : 0), gd + mine - theirs, gf + mine];
    }).sort((x, y) => y[1] - x[1] || y[2] - x[2] || y[3] - x[3]);
    const moved = (name, i) => { const d = EARLY.findIndex((r) => r[0] === name) - i; return d > 0 ? ['↑', String(d)] : d < 0 ? ['↓', String(-d)] : ['=', '']; };
    const zone = (i) => (i < 4 ? 'c:blue' : i === 4 ? 'c:orange' : i === 5 ? 'c:green' : i >= 17 ? 'c:red' : '');
    return [
      [table(EARLY, 8, (r) => num(r[1])), 3],
      // Saturday's games, a divider, then Sunday's.
      [[['FIXTURES', '', ''], ...pad([['SATURDAY', '', ''],
        ...games.flatMap(([h, a]) => [[h, '15', ':00'], [a, '', '']]),
        ...late.flatMap(([h, a, hh, mm]) => [[h, hh, mm], [a, '', '']]),
        DIV, ['SUNDAY', '', ''], ...sunday.flatMap(([h, a, hh, mm]) => [[h, hh, mm], [a, '', '']])])], 3],
      ...STAGES.map((_, k) => [live(k), k === STAGES.length - 1 ? 3 : HOLD]),
      // A blank row between results.
      [[['RESULTS', '', ''], ...pad(played.flatMap(([h, a, sc], i) => [[h, '', String(sc[0])], [a, '', String(sc[1])], ...(i < played.length - 1 ? [BLANK] : [])]))], 3],
      [table(after, 9, (r) => num(r[1])), HOLD],
      [table(after, 9, (r, i) => moved(r[0], i)), 3],
      [table(after, 9, (r, i) => (zone(i) ? [zone(i), zone(i)] : num(r[1]))), HOLD],
      [table(after, 9, (r) => num(r[1])), 3.5],
    ];
  },
};

// Every drum steps a flap every 0.6 s (each step 0.32 s), k0 flaps on, until its cue (CUE, or after its
// rows come on, growing); then each runs on to its blank. k0 is chosen so the runs get longer down and across the board: the modules
// land in a ripple from the top left.
const stepsAt = (t) => { const n = Math.floor(t / 0.6), f = clamp01((t - n * 0.6) / 0.32); return n + (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2); };
const runOf = (r, c) => 12 + Math.round((ROWS > 3 ? 2 : 6) * r + 4 * (2 - c));
function alphaOf(t, m) {
  if (t < m.cue) return STEP * (m.k0 + stepsAt(t));
  const tau = t - m.cue, ramp = 0.3;
  const run = tau < ramp ? (RUN * tau * tau) / (2 * ramp) : RUN * (tau - ramp / 2);
  return STEP * (m.k0 + Math.round(m.cue / 0.6) + Math.min(m.run, run));
}
// A module's cue, and k0 so that it lands on flap 0, the blank, m.run flaps after it.
const cueAt = (m, cue) => { m.cue = cue; m.k0 = (((-Math.round(cue / 0.6) - m.run) % FLAPS) + FLAPS) % FLAPS; };

// Camera keys: [time, azimuth (0 = front, negative = toward the name module's end), elevation, what to frame,
// zoom (1 = fits it; bigger is wider), lens (vertical field of view, degrees)].
const FIRST = 'first', ROW0 = 'row0', TOP = 'top', BOARD = 'board';
const BUILD_KEYS = [
  [0, -50, 16, FIRST, 1.25, 28],
  [1.6, -42, 15, FIRST, 1.4, 28],
  [3.4, -32, 14, ROW0, 1.25, 28],
  [5.6, -26, 13, ROW0, 1.2, 28],
  [ROWS_AT + 1.2, -24, 13, TOP, 1.1, 28],
  [FRONT[0], -18, 10, BOARD, 1.05, 24],
  [FRONT[1], 0, 0, BOARD, 1.1, 4],
];

// Captions: [from, to, text, smaller line ('\n' breaks it)].
const ROW_LINE = 'Row: one 200 mm module and two 33 mm modules';
const CAPTION = {
  21: ['Premier League - Table', ROW_LINE + '\nBoard: a header and 20 club rows'],
  3: ['Premier League - Status, Home and Away', ROW_LINE + '\nBoard: a header and 2 club rows'],
  2: ['Premier League - Home and Away', ROW_LINE + '\nBoard: 2 club rows'],
};

// Where a module is on its drum (flaps turned, counting on from 0 at the start, never back) during a move
// that set off at T from p0 and goes dist flaps: up to speed over 0.3 s, then RUN flaps a second.
const runFrom = (tau) => (tau <= 0 ? 0 : tau < 0.3 ? (RUN * tau * tau) / 0.6 : RUN * (tau - 0.15));
const runTime = (dist) => (dist <= RUN * 0.15 ? Math.sqrt((0.6 * dist) / RUN) : dist / RUN + 0.15); // its inverse

export async function startFilm(rig) {
  const { THREE, stageEl, camera, key, floor } = rig;
  const style = document.createElement('style');
  style.textContent = STYLE + '.mx-film-caption span, .mx-film-caption strong { white-space: pre-line; } .mx-film-caption span { line-height: 1.45; }';
  document.head.append(style);
  stageEl.dataset.filmStage = '';
  document.body.append(stageEl);
  const caption = document.createElement('div');
  caption.className = 'mx-film-caption';
  caption.innerHTML = '<strong></strong><span></span>';
  stageEl.append(caption);
  const [title, sub] = caption.children;

  rig.model.root.visible = false; // the viewer's own module (numbered flaps) is not in this film
  rig.resize();
  const aspect = stageEl.clientWidth / stageEl.clientHeight;
  if (aspect < 1) document.body.classList.add('mx-film-tall');

  // Shadows over the whole board: the light moved back along its own direction, its shadow box round it.
  const boardH = ROWS * ROW_PITCH;
  key.position.set(-90, 170, 120).normalize().multiplyScalar(1600);
  const reach = Math.max(420, boardH * 0.75);
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 200, far: 4000 });
  key.target.position.set((ROW_LEFT + ROW_RIGHT) / 2, -boardH / 2, 0);
  rig.scene.add(key.target);
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.map?.dispose();
  key.shadow.map = null;

  // The demo's own app (the full table, or the match board with or without its status row): its drums give
  // the 3D flaps their faces, in drum order, and its views the scenes.
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'demo/';
  const load = (path) => import(/* @vite-ignore */ base + path);
  const [{ forwardPath }, { icons }] = await Promise.all([load('engine/drums.js'), load('premier-league/icons.js')]);
  const app = ROWS > 3 ? (await load('premier-league/config.js')).app
    : (await load('premier-league/match.js')).createMatchApp({ statusRow: ROWS === 3 });
  const views = app.createViews({ ...app.defaults });
  // The printed digit flaps' own outlines, when the recorder supplies them (scripts/record-film.mjs --art):
  // each face drawn as printed. Without them, faces are drawn from text and the demo's icons. The PL lion
  // flap keeps the demo's LION placeholder (no league logo on film).
  const ALIAS = { '↑': 'UP', '↓': 'DOWN', '#trophy': 'TROPHY', '#boot': 'BOOT', '#ball': 'BALL', '#net': 'NET', '#star': 'STAR', '|divider': '[DIVIDER]' };
  let printed = {};
  try {
    const res = await fetch(base + 'film-art/digits.json');
    if (res.ok) printed = Object.fromEntries((await res.json()).items.filter((it) => it.contours.length && it.name !== 'PL LION').map((it) => [it.name, it.contours.map((c) => c.pts)]));
  } catch { /* no art: text and icons */ }
  const artFor = (flaps) => Object.fromEntries(flaps.map((t) => [t, printed[ALIAS[t] || t]]).filter(([, a]) => a));
  const make = (size, drum) => rig.makeModule({ size, faces: app.drums[drum].flaps, faceWidth: size === '33' ? 30 : undefined,
    icons, iconScale: 0.85, art: size === '33' ? artFor(app.drums[drum].flaps) : undefined }); // icons a little larger than the demo's, to read on video
  const proto = { digit: await make('33', 'digit'), name: await make('200', 'name') };
  if (HEADER) Object.assign(proto, { hdigit: await make('33', 'hdigit'), hname: await make('200', 'hname') });
  // Printed flaps are matte: less shine, so a blank reads black from straight on.
  for (const p of Object.values(proto)) for (const mat of p.flaps.material.slice(0, 2)) { mat.roughness = 0.85; mat.envMapIntensity = 0.45; }
  const INSIDE = ['board', 'wires', 'motor', 'hall', 'nuts', 'boardScrew'];
  function copy(p, { inside }) {
    const root = p.root.clone();
    const find = (name) => root.children.find((o) => o.name === name);
    const rotor = find('rotor');
    const flaps = rotor.children.find((o) => o.isInstancedMesh);
    flaps.geometry = flaps.geometry.clone(); // each copy shows its own faces
    flaps.userData.flapSet = p.flaps.userData.flapSet;
    for (const o of root.children) if (o.name === 'plate' || (!inside && INSIDE.includes(o.name))) o.visible = false;
    // The board's 5-pin header (J1) reaches out through the motor wall into the next module's board; at the
    // right-hand end of a row nothing is there, so it is left out.
    root.traverse((o) => { if (o.name === 'J1') o.visible = false; });
    const holder = new THREE.Group();
    holder.add(root);
    rig.scene.add(holder);
    return { holder, flaps, spin: rotor.children.find((o) => !o.isInstancedMesh), flangeSpin: find('drumFlange').children[0], ringSpin: find('drumRing')?.children[0] || null };
  }
  // The first row is built up close, so it keeps its insides; the rest show only what can be seen. Each
  // module has its board (phase; growing, 0 is the 2-row board, 1 its status row, 2 the rest) and the time
  // its row starts sliding on (the first row's modules join one by one instead).
  const phaseOf = (r) => (!GROW || r === 2 || r === 3 ? 0 : r === 1 ? 1 : 2);
  const modules = [];
  for (let r = 0; r < ROWS; r++) {
    const header = HEADER && r === 0;
    for (const [type, c] of ROW) {
      const drum = header ? 'h' + type : type;
      const m = copy(proto[drum], { inside: r === FIRST_R });
      m.r = r; m.c = c; m.type = type; m.phase = phaseOf(r);
      m.drum = { id: drum, flaps: app.drums[drum].flaps };
      m.moves = [];
      m.run = runOf(r, c);
      m.arrive = r === FIRST_R ? 0 : m.phase === 0 ? ROWS_AT + (r - FIRST_R - 1) * STAGGER : Infinity;
      cueAt(m, CUE);
      modules.push(m);
    }
  }

  // The scenes: each frame's targets, from the moment it is shown, worked out once for the whole film.
  const posOf = (t, m) => {
    const move = m.moves.findLast((mv) => mv.T <= t);
    return move ? move.p0 + Math.min(move.dist, runFrom(t - move.T)) : alphaOf(t, m) / STEP;
  };
  const data = await load('premier-league/data.js');
  const scenesOf = (rows) => {
    const script = typeof SCRIPTS[rows] === 'function' ? SCRIPTS[rows](data) : SCRIPTS[rows] || [];
    return script.flatMap((scene) => (scene[0] !== 'view' ? [scene]
      : views[scene[1]].build().frames.map((frame, f) => [frame, scene[2][Math.min(f, scene[2].length - 1)]])));
  };
  // A board's scenes from T, its frames' first row on board row `top`; the modules of later boards are not
  // there yet. Returns when the last frame's hold ends.
  const cues = [];
  const play = (scenes, T, top, phase) => {
    for (const [frame, hold] of scenes) {
      let landed = T;
      for (const m of modules) {
        if (m.phase > phase) continue;
        const p = posOf(T, m), at = Math.ceil(p - 1e-6); // a flap part way over finishes falling
        const path = forwardPath(m.drum, ((at % FLAPS) + FLAPS) % FLAPS, frame[m.r - top]?.[2 - m.c] ?? '');
        if (path === null) continue; // not on this drum: it holds what it shows, as the demo does
        const dist = at + path.length - p;
        if (dist > 1e-6) { m.moves.push({ T, p0: p, dist }); landed = Math.max(landed, T + runTime(dist)); }
      }
      cues.push({ at: T, landed, frame }); // for lining music up with the scenes
      T = landed + hold;
    }
    return T;
  };
  // Growing: after each board, the next one's rows slide on (from the top row down) while the camera pulls
  // back, run on to their blanks, and the camera comes back to the front before the next board plays.
  const keys = [...BUILD_KEYS], CAPTIONS = [[0.4, 6, ...CAPTION[GROW ? 2 : ROWS]]], chapters = [[0, GROW ? 2 : ROWS]];
  let T = play(scenesOf(GROW ? 2 : ROWS), SCENES_AT, FIRST_R, 0);
  if (GROW) {
    // clear: the rows already there run on to their blanks too, with the new rows, so the next board starts
    // blank all over.
    const grow = (phase, rows, top, view, pullBack, clear = false) => {
      const G = T, newRows = modules.filter((m) => m.phase === phase);
      const order = [...new Set(newRows.map((m) => m.r))].sort((a, b) => a - b);
      const cue = onStep(G + 0.8 + order.length * 0.15 + 1.4);
      for (const m of newRows) {
        m.arrive = G + 0.8 + order.indexOf(m.r) * 0.15;
        cueAt(m, cue);
      }
      let landed = Math.max(...newRows.map((m) => m.cue + runTime(m.run)));
      if (clear) landed = Math.max(landed, play([[[], 0]], cue, top, phase - 1)); // an empty frame: every module to its blank
      const front = Math.max(landed, G + 4.2);
      keys.push([G, ...keys.at(-1).slice(1)], ...pullBack(G), [front, 0, 0, view, 1.1, 4]);
      CAPTIONS.push([G + 0.6, G + 6, ...CAPTION[rows]]);
      chapters.push([G, rows]);
      T = play(scenesOf(rows), front + 0.6, top, phase);
    };
    grow(1, 3, 1, 'grow3', (G) => [[G + 1.8, -18, 8, 'grow3', 1.3, 22]], true);
    grow(2, 21, 0, 'grow21', (G) => [[G + 1.6, -22, 10, 'grow21top', 1.15, 26], [G + 4.4, -18, 10, 'grow21', 1.05, 24]], true);
  }
  keys.push([1e6, ...keys.at(-1).slice(1)]); // held to the end
  const END = Math.max(T, SCENES_AT) + 1.2;

  function placeModules(t) {
    for (const m of modules) {
      let dx = 0, shown = true;
      if (m.r === FIRST_R) {
        if (m.c === 1) dx = -DIGIT2_FROM * (1 - smooth(span(t, ...DIGIT2)));
        if (m.c === 2) dx = -NAME_FROM * (1 - smooth(span(t, ...NAME)));
        shown = m.c === 0 || t >= (m.c === 1 ? DIGIT2[0] : NAME[0]);
      } else {
        dx = ROW_FROM * (1 - smooth((t - m.arrive) / SLIDE));
        shown = t >= m.arrive;
      }
      m.holder.visible = shown;
      if (!shown) continue;
      m.holder.position.set(holderX(m.c, m.type) + dx, -ROW_PITCH * m.r, 0);
      rig.pose(m, STEP * posOf(t, m));
    }
    // The floor's shadow goes down under the bottom row as the rows come in (eased, frame to frame).
    const bottom = Math.max(FIRST_R, ...modules.filter((m) => m.holder.visible).map((m) => m.r - 1 + clamp01((t - m.arrive) / SLIDE)));
    floorY = floorY === null ? bottom : floorY + (bottom - floorY) * 0.06;
    floor.position.y = -37.45 - ROW_PITCH * floorY;
  }
  let floorY = null;

  // What each key frames: a centre and the half width and height of a box to fit. A row's ends measured
  // from the first row's visible parts in their places (a narrow tall frame fits the board's width tightly).
  const rowBox = new THREE.Box3(), partBox = new THREE.Box3();
  for (const m of modules.filter((x) => x.r === FIRST_R)) {
    m.holder.position.set(holderX(m.c, m.type), -ROW_PITCH * m.r, 0);
    m.holder.updateMatrixWorld(true);
    m.holder.traverseVisible((o) => { if (o.isMesh && !o.isInstancedMesh) rowBox.union(partBox.setFromObject(o)); });
  }
  const midX = (rowBox.min.x + rowBox.max.x) / 2, halfRow = (rowBox.max.x - rowBox.min.x) / 2;
  // Rows lo to hi, whole.
  const rows = (lo, hi) => ({ centre: new THREE.Vector3(midX, -ROW_PITCH * (lo + hi) / 2 - 3.2, 0), halfW: halfRow + 8, halfH: ((hi - lo + 1) * ROW_PITCH) / 2 + 4 });
  const y0 = -ROW_PITCH * FIRST_R, top = Math.min(BUILD_ROWS, 5);
  const boxes = {
    [FIRST]: { centre: new THREE.Vector3(0, y0, 8), halfW: 40, halfH: 42 },
    [ROW0]: { centre: new THREE.Vector3(midX, y0, 8), halfW: halfRow + 8, halfH: 42 },
    [TOP]: { ...rows(FIRST_R, FIRST_R + top - 1), centre: new THREE.Vector3(midX, y0 - (ROW_PITCH * (top - 1)) / 2, 0) },
    [BOARD]: rows(FIRST_R, FIRST_R + BUILD_ROWS - 1),
    grow3: rows(1, 3), grow21top: rows(0, 7), grow21: rows(0, 20),
  };
  const KEYS = keys;
  const curve = (i, u, col) => {
    const k = (j) => KEYS[Math.max(0, Math.min(KEYS.length - 1, j))][col];
    const p0 = k(i - 1), p1 = k(i), p2 = k(i + 1), p3 = k(i + 2);
    if (p1 === p2) return p1;
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  };
  let eased = null, lastFrame = -1;
  // ?cam=azimuth,elevation,first row,last row,zoom,lens: one fixed camera on those rows, for stills
  // (thumbnails), instead of the film's camera keys.
  const CAM = params.get('cam')?.split(',').map(Number);
  function shot(t, dt) {
    if (CAM) {
      const [az, el, lo, hi, zoom, fov] = CAM;
      return place(THREE.MathUtils.degToRad(az), THREE.MathUtils.degToRad(el), fov, (({ centre, halfW, halfH }) => ({ centre, halfW: halfW * zoom, halfH: halfH * zoom }))(rows(lo, hi)), t);
    }
    let i = KEYS.findIndex(([at], j) => j === KEYS.length - 1 || KEYS[j + 1][0] > t);
    i = Math.max(0, Math.min(KEYS.length - 2, i));
    const u = span(t, KEYS[i][0], KEYS[i + 1][0]), w = smooth(u);
    const az = THREE.MathUtils.degToRad(curve(i, u, 1)), el = THREE.MathUtils.degToRad(curve(i, u, 2));
    const zoom = curve(i, u, 4);
    const a = boxes[KEYS[i][3]], b = boxes[KEYS[i + 1][3]];
    const want = {
      centre: a.centre.clone().lerp(b.centre, w),
      halfW: THREE.MathUtils.lerp(a.halfW, b.halfW, w) * zoom,
      halfH: THREE.MathUtils.lerp(a.halfH, b.halfH, w) * zoom,
    };
    if (!eased || dt === null) eased = want;
    else {
      const k = 1 - Math.exp(-dt / 0.45);
      eased = { centre: eased.centre.lerp(want.centre, k), halfW: THREE.MathUtils.lerp(eased.halfW, want.halfW, k), halfH: THREE.MathUtils.lerp(eased.halfH, want.halfH, k) };
    }
    // The lens narrows on a smooth step (the Catmull-Rom would overshoot below the last value).
    place(az, el, THREE.MathUtils.lerp(KEYS[i][5], KEYS[i + 1][5], w), eased, t);
  }
  // The camera at azimuth az and elevation el (radians), lens fov, far enough back that the box fits both ways.
  function place(az, el, fov, eased, t) {
    camera.fov = fov;
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tanH = tanV * aspect;
    const dist = Math.max(eased.halfH / tanV, eased.halfW / tanH) + 40;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    camera.position.copy(eased.centre).addScaledVector(dir, dist);
    camera.lookAt(eased.centre);
    // On a tall frame the picture sits high, clear of the captions below it, until the rows come in.
    if (aspect < 1) {
      const lift = 0.3 * (1 - smooth(span(t, ROWS_AT, ROWS_AT + 1.5)));
      if (lift > 0.001) camera.setViewOffset(1000, (1000 / aspect) * (1 + lift), 0, (1000 / aspect) * lift, 1000, 1000 / aspect);
      else camera.clearViewOffset();
    }
    camera.near = Math.max(5, dist - 1500);
    camera.far = dist + 1500;
    camera.updateProjectionMatrix();
  }

  function captionAt(t) {
    const c = !params.has('clean') && CAPTIONS.find(([a, b]) => t >= a && t <= b); // ?clean: no captions (stills for thumbnails)
    if (!c) { caption.style.opacity = '0'; return; }
    const [a, b, text, small] = c;
    const o = Math.min(smooth((t - a) / 0.4), smooth((b - t) / 0.4));
    title.textContent = aspect < 1 ? text.replace(' - ', '\n') : text; // tall: the league over the board's name
    sub.textContent = small || '';
    caption.style.opacity = String(o);
    caption.style.transform = `translateY(${(1 - o) * 1.2}vh)`;
  }

  return {
    ready: true,
    fps: FPS,
    frames: Math.round(END * FPS),
    chapters: chapters.map(([at, rows]) => ({ at, title: CAPTION[rows][0] })), // for the video's description
    // Each frame's time and when its last module lands, with what it shows: for lining music up.
    cues: cues.map(({ at, landed, frame }) => ({ at: +at.toFixed(2), landed: +landed.toFixed(2),
      rows: frame.map((r) => r.filter(Boolean).join(' ')).filter(Boolean).slice(0, 3).join(' / ') })),
    frame(i, draw = true) {
      const t = i / FPS;
      placeModules(t);
      for (const m of modules) m.holder.updateMatrixWorld(true);
      shot(t, i === lastFrame + 1 ? 1 / FPS : null);
      lastFrame = i;
      captionAt(t);
      if (draw) rig.draw();
    },
  };
}
