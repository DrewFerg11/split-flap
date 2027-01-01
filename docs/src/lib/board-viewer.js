// The Premier League board's viewer: turn it, hide or pull apart its parts, take a row off, and measure. The numbers are in
// board-data.js and the shapes in board-model.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { layout, dimensions, both, INFO, STATUS, LAYERS, VIEWS, SCREENS, SLIDE } from './board-data.js';
import { loadShapes, buildBoard } from './board-model.js';
import { STEP } from './module-data.js';

const SVG = 'http://www.w3.org/2000/svg';
const ACCENT = '#d98a5b';

/** Start the viewer in `root`. Resolves to { set(choices) }, which rebuilds the board for new choices. */
export async function mountBoard(root, choices) {
  const $ = (name) => root.querySelector(`[data-${name}]`), all = (name) => root.querySelectorAll(`[data-${name}]`);
  const canvas = root.querySelector('canvas'), stage = $('stage'), lines = $('lines'), labels = $('labels'), status = $('status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const say = (text) => { status.textContent = text; };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); // throws without WebGL
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // only when something has moved
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  const key = new THREE.DirectionalLight('#fff6ea', 2), fill = new THREE.DirectionalLight('#ffffff', 0.8);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 1;
  scene.add(key, key.target, fill);
  const camera = new THREE.PerspectiveCamera(26, 1, 8, 12000);
  const controls = new OrbitControls(camera, canvas);
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  controls.minDistance = 40;
  controls.maxDistance = 8000;
  controls.enableDamping = true;
  controls.dampingFactor = 0.14;
  controls.rotateSpeed = 0.8;

  const shapes = await loadShapes();
  const bounds = new THREE.Box3();
  let l, board, view = 'whole', hidden = new Set(), bodies = 'solid', apart = 0, off = 0, offRow = 2, selected = null;
  let showDims = false, byStatus = false, measuring = false, points = [], screen = 0, turning = false, fly = null, dirty = true, shadows = true, items = [];

  // ---- what is shown and where ---------------------------------------------------------------------
  const shown = (id) => !hidden.has(id) && !(bodies === 'hidden' && id === 'enclosure');
  const seeThrough = (id) => (bodies === 'glass' && (id === 'enclosure' || id === 'endCap')) || !!VIEWS[view].clear?.includes(id);
  function arrange() {
    for (const [id, k] of Object.entries(board.kinds)) {
      k.group.visible = shown(id);
      k.group.position.set(...k.pull.map((v) => v * apart));
      const glass = seeThrough(id);
      const tint = id === selected ? ACCENT : byStatus ? STATUS[INFO[id].status].colour : null;
      for (const mat of k.materials.values()) {
        if (mat.emissive && !mat.userData.glow) mat.userData.glow = [mat.emissive.clone(), mat.emissiveIntensity];
        if (mat.emissive) { if (tint) { mat.emissive.set(tint); mat.emissiveIntensity = id === selected ? 0.45 : 0.4; } else { mat.emissive.copy(mat.userData.glow[0]); mat.emissiveIntensity = mat.userData.glow[1]; } }
        if (['enclosure', 'endCap', 'rail'].includes(id)) { if (mat.transparent !== glass) mat.needsUpdate = true; mat.transparent = glass; mat.opacity = glass ? 0.2 : 1; mat.depthWrite = !glass; }
      }
      k.group.traverse((o) => { if (o.userData.pull) o.position.set(...o.userData.pull.map((v) => v * apart)); if (['enclosure', 'rail'].includes(id) && o.isMesh) o.castShadow = !glass; });
    }
    // The left cover has to come off before a row does.
    const { left } = board.sides;
    left.position.x -= Math.min(1, off * 4) * 130 * (1 - apart);
    // The other modules' insides are worth drawing only when something lets you see them.
    const open = bodies !== 'solid' || hidden.has('enclosure') || hidden.has('flaps') || apart > 0 || off > 0;
    for (const o of board.kinds.inside.deep) o.visible = open;
    bounds.max.z = apart > 0 || off > 0 ? 500 : 120;
    shadows = dirty = true;
  }
  /** A row comes off in two moves: left until it is free, then forward. */
  function takeOff() {
    const slide = Math.min(1, off / 0.35), out = Math.max(0, (off - 0.35) / 0.65);
    board.takeOff(offRow - 1, SLIDE * slide, 230 * out);
    arrange();
  }

  function showLayers() {
    for (const box of all('layer')) {
      const ids = LAYERS[Number(box.dataset.layer)][1], on = ids.filter((id) => !hidden.has(id)).length;
      box.checked = on > 0;
      box.indeterminate = on > 0 && on < ids.length;
    }
  }
  function describe() {
    const info = INFO[selected], s = info && STATUS[info.status];
    $('part').hidden = !info;
    $('hint').hidden = !!info;
    if (!info) return;
    $('title').textContent = info.title;
    $('state').textContent = `${s.label}: ${s.says}`;
    $('state').style.setProperty('--c', s.colour);
    $('text').textContent = info.text;
  }
  function select(id) { selected = id; describe(); arrange(); }

  // ---- camera --------------------------------------------------------------------------------------
  const fit = (w, h) => { const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); return Math.max(h / 2 / t, w / 2 / (t * camera.aspect)); };
  function goTo(name, animate = true) {
    view = name;
    const v = VIEWS[name], [target, w, h] = v.look(l), centre = new THREE.Vector3(...target);
    hidden = new Set(v.hide);
    if (name === 'holes' || name === 'behind') { apart = 0; $('apart').value = '0'; }
    for (const b of all('view')) b.setAttribute('aria-pressed', String(b.dataset.view === name));
    const to = centre.clone().addScaledVector(new THREE.Vector3(...v.dir).normalize(), fit(w, h));
    if (animate && !reduced.matches) fly = { began: performance.now(), t: 0, from: camera.position.clone(), aim: controls.target.clone(), to, centre };
    else { camera.position.copy(to); controls.target.copy(centre); controls.update(); }
    showLayers(); arrange(); drawDims();
  }

  // ---- measurements --------------------------------------------------------------------------------
  const V = (a) => new THREE.Vector3(...a);
  function drawDims() {
    lines.replaceChildren(); labels.replaceChildren(); items = [];
    const add = (from, to, out, text, className) => {
      const a = V(from).add(V(out)), b = V(to).add(V(out)), segments = [[a, b]];
      if (Math.hypot(...out) > 1) segments.push([V(from), a], [V(to), b]);
      const els = segments.map((_, i) => { const line = document.createElementNS(SVG, 'line'); if (i) line.classList.add('bm-ext'); if (className) line.classList.add(className); lines.append(line); return line; });
      const dots = [a, b].map(() => { const dot = document.createElementNS(SVG, 'circle'); dot.setAttribute('r', '2.6'); lines.append(dot); return dot; });
      const label = document.createElement('span');
      label.textContent = text;
      if (className) label.className = className;
      labels.append(label);
      items.push({ segments, els, dots, a, b, label });
    };
    if (showDims && apart === 0 && off === 0) for (const d of dimensions(l)[VIEWS[view].dims]) add(d.from, d.to, d.out, d.text);
    if (points.length === 2) add(points[0].toArray(), points[1].toArray(), [0, 0, 0], both(points[0].distanceTo(points[1])), 'bm-mine');
    if (points.length === 1) add(points[0].toArray(), points[0].toArray(), [0, 0, 0], 'from here', 'bm-mine');
    dirty = true;
  }
  const flat = new THREE.Vector3();
  function placeDims() {
    const w = stage.clientWidth, h = stage.clientHeight, taken = [];
    const project = (v) => { flat.copy(v).project(camera); return [((flat.x + 1) / 2) * w, ((1 - flat.y) / 2) * h, flat.z < 1]; };
    for (const it of items) {
      it.segments.forEach(([a, b], i) => {
        const [x1, y1, front1] = project(a), [x2, y2, front2] = project(b), el = it.els[i];
        el.setAttribute('x1', x1); el.setAttribute('y1', y1); el.setAttribute('x2', x2); el.setAttribute('y2', y2);
        el.style.display = front1 && front2 ? '' : 'none';
      });
      const [ax, ay, af] = project(it.a), [bx, by, bf] = project(it.b);
      it.dots.forEach((dot, i) => { dot.setAttribute('cx', i ? bx : ax); dot.setAttribute('cy', i ? by : ay); dot.style.display = (i ? bf : af) ? '' : 'none'; });
      // The label sits at the middle, or as near to it along the line as leaves the others readable.
      const bw = it.label.offsetWidth, bh = it.label.offsetHeight;
      let best = null;
      for (const t of [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95]) for (const lift of [0, -bh, bh]) {
        const x = ax + (bx - ax) * t, y = ay + (by - ay) * t + lift, box = [x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2];
        const hits = taken.filter((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]).length;
        if (!best || hits < best.hits) best = { hits, x, y, box };
        if (!hits) break;
      }
      taken.push(best.box);
      it.label.style.transform = `translate(${best.x}px, ${best.y}px) translate(-50%, -50%)`;
      it.label.style.visibility = af && bf ? '' : 'hidden';
    }
  }

  // ---- picking -------------------------------------------------------------------------------------
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  ray.firstHitOnly = true;
  THREE.Mesh.prototype.raycast = acceleratedRaycast; // as before for shapes without a search tree
  function pick(event) {
    const r = canvas.getBoundingClientRect();
    const targets = [];
    for (const k of Object.values(board.kinds)) {
      if (!k.group.visible || seeThrough(k.id)) continue;
      k.group.traverse((o) => { if (o.isMesh && o.visible) { targets.push(o); if (k.id !== 'flaps') o.geometry.boundsTree ||= new MeshBVH(o.geometry); } });
    }
    // Right at an edge a click can fall just outside the part, so look a few pixels round it as well.
    let hit;
    for (const [dx, dy] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [5, 5], [-5, 5], [5, -5], [-5, -5]]) {
      pointer.set(((event.clientX + dx - r.left) / r.width) * 2 - 1, 1 - ((event.clientY + dy - r.top) / r.height) * 2);
      ray.setFromCamera(pointer, camera);
      [hit] = ray.intersectObjects(targets, false);
      if (hit) break;
    }
    if (!hit) return null;
    let o = hit.object;
    while (!board.kinds[o.name]) o = o.parent;
    return { hit, id: o.name };
  }
  /** The hit's point, or the corner of the shape near it. */
  function snap(hit, event) {
    const r = canvas.getBoundingClientRect(), position = hit.object.geometry.getAttribute('position'), m = new THREE.Matrix4();
    if (hit.instanceId !== undefined) hit.object.getMatrixAt(hit.instanceId, m);
    m.premultiply(hit.object.matrixWorld);
    let best = hit.point.clone(), near = 14;
    for (const i of [hit.face.a, hit.face.b, hit.face.c]) {
      const v = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(m), s = v.clone().project(camera);
      const d = Math.hypot(((s.x + 1) / 2) * r.width - (event.clientX - r.left), ((1 - s.y) / 2) * r.height - (event.clientY - r.top));
      if (d < near) { near = d; best = v; }
    }
    return best;
  }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; fly = null; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const found = pick(e);
    if (!measuring) { select(found?.id || null); return; }
    if (!found) return;
    if (points.length === 2) points = [];
    points.push(snap(found.hit, e));
    drawDims();
    if (points.length === 1) { say('Now click the second point. A click near a corner takes the corner.'); return; }
    const d = points[1].clone().sub(points[0]), part = (v) => Math.abs(v).toFixed(1);
    say(`${both(d.length())} apart: ${part(d.x)} mm across, ${part(d.y)} up or down, ${part(d.z)} in depth. Click again to start another.`);
  });

  // ---- controls ------------------------------------------------------------------------------------
  const press = (name, value) => { for (const b of all(name)) b.setAttribute('aria-pressed', String(b.dataset[name] === value)); };
  const toggle = (button, on) => button.setAttribute('aria-pressed', String(on));
  const acts = {
    dims(b) { showDims = !showDims; toggle(b, showDims); say(showDims ? 'Each view shows its own measurements. They are taken with the board together.' : 'Measurements off.'); if (showDims && (apart || off)) together(); drawDims(); },
    measure(b) { measuring = !measuring; toggle(b, measuring); points = []; stage.classList.toggle('bm-measuring', measuring); drawDims(); say(measuring ? 'Click two points on the board to measure between them.' : 'Click a part to see what it is.'); },
    status(b) { byStatus = !byStatus; toggle(b, byStatus); $('key').hidden = !byStatus; arrange(); },
    screen() { screen = (screen + 1) % SCREENS.length; board.show(screen, reduced.matches); turning = true; shadows = dirty = true; say(`Turning to: ${SCREENS[screen].title.toLowerCase()}. The teams and numbers are samples.`); },
    hide() { hidden.add(selected); say(`${INFO[selected].title}: hidden. The switches bring it back.`); selected = null; describe(); showLayers(); arrange(); },
    only() { hidden = new Set(Object.keys(INFO).filter((id) => id !== selected)); showLayers(); arrange(); },
    all() { hidden.clear(); bodies = 'solid'; press('bodies', bodies); showLayers(); arrange(); },
    full() { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen?.(); },
  };
  function together() { apart = off = 0; $('apart').value = $('off').value = '0'; takeOff(); }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act) acts[b.dataset.act](b);
    if (b.dataset.view) { goTo(b.dataset.view); say('Drag to turn, right-drag to move, scroll to zoom. Click a part to see what it is.'); }
    if (b.dataset.bodies) { bodies = b.dataset.bodies; press('bodies', bodies); arrange(); }
  });
  for (const box of all('layer')) box.addEventListener('change', () => {
    for (const id of LAYERS[Number(box.dataset.layer)][1]) { if (box.checked) hidden.delete(id); else hidden.add(id); }
    showLayers(); arrange();
  });
  $('apart').addEventListener('input', (e) => { apart = Number(e.target.value); points = []; arrange(); drawDims(); });
  $('off').addEventListener('input', (e) => {
    off = Number(e.target.value); points = []; takeOff(); drawDims();
    say(off === 0 ? 'The row is on its plates.' : off < 0.35 ? `Left cover off, and row ${offRow} slides ${(SLIDE * Math.min(1, off / 0.35)).toFixed(1)} of ${SLIDE} mm to the left.` : `Row ${offRow} is free of its plates and the rail, and lifts forward.`);
  });
  $('row').addEventListener('change', (e) => { offRow = Math.max(1, Math.min(l.p.rows, Math.round(Number(e.target.value)) || 1)); e.target.value = String(offRow); takeOff(); });

  // ---- drawing -------------------------------------------------------------------------------------
  function light() {
    const { left, right, top, bottom, height } = l.board, x = (left + right) / 2, y = (top + bottom) / 2, half = height / 2 + 260;
    key.position.set(x - 500, y + 900, 1500); key.target.position.set(x, y, 0); fill.position.set(x + 900, y - 200, 700);
    Object.assign(key.shadow.camera, { left: -half * 0.6, right: half * 0.6, top: half, bottom: -half, near: 100, far: 4200 });
    key.shadow.camera.updateProjectionMatrix();
  }
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    lines.setAttribute('viewBox', `0 0 ${w} ${h}`);
    dirty = true;
  }
  let seen = true, last = performance.now();
  new ResizeObserver(() => { const before = camera.aspect; resize(); if (Math.abs(before - camera.aspect) > 0.2) goTo(view, false); }).observe(stage);
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; dirty = true; }).observe(stage);
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!seen) return;
    if (fly) {
      fly.t = Math.min(1, Math.max(0, now - fly.began) / 800);
      const e = fly.t * fly.t * (3 - 2 * fly.t), a = fly.from.clone().sub(fly.aim), b = fly.to.clone().sub(fly.centre), far = THREE.MathUtils.lerp(a.length(), b.length(), e);
      controls.target.lerpVectors(fly.aim, fly.centre, e);
      // Round the board, not through it.
      const dir = a.normalize().lerp(b.normalize(), e);
      if (dir.lengthSq() < 0.05) dir.x += 0.5;
      camera.position.copy(controls.target).addScaledVector(dir.normalize(), far);
      if (fly.t >= 1) fly = null;
      dirty = true;
    }
    if (controls.update()) dirty = true;
    if (turning) { turning = board.turn(9 * STEP * dt); dirty = true; if (!turning) shadows = true; }
    if (!dirty) return;
    if (shadows) { renderer.shadowMap.needsUpdate = true; shadows = false; }
    // Nearer than the board there is nothing to draw, and a tight range keeps thin parts from flickering.
    camera.near = Math.max(4, 0.6 * bounds.distanceToPoint(camera.position));
    camera.far = camera.position.distanceTo(controls.target) + 4000;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    placeDims();
    dirty = false;
  }

  function set(next) {
    if (board) { scene.remove(board.root); board.dispose(); }
    l = layout(next);
    board = buildBoard(shapes, l);
    scene.add(board.root);
    offRow = Math.min(offRow, l.p.rows);
    $('row').max = String(l.p.rows); $('row').value = String(offRow);
    points = [];
    board.show(screen, true);
    bounds.min.set(l.board.left - 260, l.board.bottom - 260, -260); bounds.max.set(l.board.right + 260, l.board.top + 60, 120);
    light(); takeOff(); drawDims();
  }
  set(choices);
  resize();
  goTo('whole', false);
  describe();
  say('Drag to turn, right-drag to move, scroll to zoom. Click a part to see what it is.');
  requestAnimationFrame(tick);
  return { set, look: { scene, camera, controls, renderer, get board() { return board; } } };
}
