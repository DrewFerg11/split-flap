// "Assemble a module": plays the steps in assembly-steps.js on the module model. Each frame asks
// evaluate(step, t) what the scene looks like and draws it, so any moment of any step can be shown.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { wireGeometry, wireMaterial, plugGeometry, showFaces, restingFaces, inEnclosureColour } from './module-model.js';
import { buildUnit, softBlack, VERSION } from './module-units.js';
import { STEP, PIN_R, UNIT, unitFaces, shownIndex, wirePaths } from './module-data.js';
import { STEPS_BY_SIZE, PART_IDS, CLAMP, CLAMP_FACES, evaluate, flapPose, wideFlapPose, clampJaws, createPlayback, cameraAt } from './assembly-steps.js';

const FLY = 0.8; // seconds for the camera to move to a step's view

/** Mount the guide in `root` (markup in AssemblyGuide.astro, its size in data-size). Returns a dispose function. */
export async function mountAssembly(root) {
  const size = root.dataset.size || '1', n = Number(size);
  const STEPS = STEPS_BY_SIZE[size];
  const stageEl = root.querySelector('[data-stage]');
  const canvas = stageEl.querySelector('canvas');
  const labelLayer = root.querySelector('[data-labels]');
  const leaders = root.querySelector('[data-leaders]');
  const scrub = root.querySelector('[data-scrub]');
  const playButton = root.querySelector('[data-act="play"]');
  const pauseButton = root.querySelector('[data-act="pause"]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    root.dataset.no3d = ''; // the component then writes every step out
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
  const reach = n > 1 ? 240 : 120; // a 5U is long, and its drum comes in from well past the far end
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 10, far: 500 + reach });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.4;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#ffffff', 0.9);
  rim.position.set(140, 60, -120);
  scene.add(rim);
  const floorMat = new THREE.ShadowMaterial({ opacity: 0.35, depthWrite: false });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -42; // just under the hanging flaps
  floor.receiveShadow = true;
  scene.add(floor);

  const model = await buildUnit(n, { faces: unitFaces(n), version: VERSION, complete: true, atlas: 4096, bend: true });
  softBlack(model);
  model.root.matrix.setPosition((UNIT * n) / 2, 3, 13); // centred on the origin along the axis
  inEnclosureColour(model.materials); // before the highlight copies below, so they share it
  scene.add(model.root);
  const { root: moduleRoot, parts, spin, flaps, flangeSpin, ringSpin, magnet } = model;

  // What each guide id draws.
  // The guide draws the cables itself (they move with the parts), so the model's fixed ones stay hidden.
  parts.wires.visible = false;
  const objects = { ...parts, drum: spin, flaps, magnet, wires: null };
  const magnetBase = magnet.position.clone();
  // The magnet's poles, coloured: north red, south blue.
  magnet.getObjectByName('north').material = new THREE.MeshStandardMaterial({ color: '#d63a32', roughness: 0.35, metalness: 0.3 });
  magnet.getObjectByName('south').material = new THREE.MeshStandardMaterial({ color: '#2f6fd6', roughness: 0.35, metalness: 0.3 });

  // Each id gets its own copies of its materials, so highlighting one part leaves the rest alone.
  const highlightMats = {};
  const magnetMeshes = new Set();
  magnet.traverse((o) => magnetMeshes.add(o)); // inside the drum-flange, but highlighted on its own
  for (const id of PART_IDS) {
    const object = objects[id];
    highlightMats[id] = [];
    if (!object) continue;
    object.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || (id !== 'magnet' && magnetMeshes.has(o))) return;
      const swap = (mat) => { const c = mat.clone(); highlightMats[id].push(c); return c; };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
  }
  // The flaps' faces use a shader tweak, so they get a highlight of their own: a soft glow on the edges.
  const flapEdge = flaps.material[2];

  // ---- props ----------------------------------------------------------------------------------------
  const glueMat = new THREE.MeshPhysicalMaterial({ color: '#f4f1d8', roughness: 0.05, transmission: 0.4, thickness: 0.5, clearcoat: 1 });
  function glueGroup(parent) {
    const g = new THREE.Group();
    parent.add(g);
    return g;
  }
  const glue = { glueDrum: glueGroup(spin), glueMagnet: glueGroup(flangeSpin), glueCap: glueGroup(moduleRoot) };

  // Cables and plugs, redrawn whenever the parts they join move.
  const cables = new THREE.Group();
  moduleRoot.add(cables);
  const plugMat = new THREE.MeshStandardMaterial({ color: '#ece6d6', roughness: 0.6 });
  const plugs = Object.fromEntries(['J3', 'J5'].map((ref) => {
    const m = new THREE.Mesh(plugGeometry(ref), plugMat);
    m.castShadow = true;
    moduleRoot.add(m);
    return [ref, m];
  }));
  let cableKey = '';
  function setWires(w) {
    cables.visible = !!w;
    for (const m of Object.values(plugs)) m.visible = !!w;
    if (!w) return;
    const b = w.offsets.board;
    plugs.J3.position.set(b[0] + w.plugOut.J3, b[1], b[2]);
    plugs.J5.position.set(b[0] + w.plugOut.J5, b[1], b[2]);
    const key = JSON.stringify(w);
    if (key === cableKey) return;
    cableKey = key;
    const paths = wirePaths(w);
    while (cables.children.length < paths.length) {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), wireMaterial(paths[cables.children.length].colour));
      m.castShadow = true;
      cables.add(m);
    }
    paths.forEach((path, i) => {
      const m = cables.children[i];
      m.geometry.dispose();
      m.geometry = wireGeometry(path);
    });
  }

  // Screws turn about their own axes as they drive in.
  const screwBases = new Map();
  function setTurn(object, turn) {
    const screws = object.children[0]?.children || [];
    for (const screw of screws) {
      if (!screwBases.has(screw)) screwBases.set(screw, screw.quaternion.clone());
      screw.quaternion.copy(screwBases.get(screw)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn || 0));
    }
  }
  function setGlue(id, prop) {
    const g = glue[id];
    g.visible = !!prop;
    if (!prop) return;
    while (g.children.length < prop.points.length) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), glueMat);
      drop.scale.z = 0.45;
      g.add(drop);
    }
    prop.points.forEach((p, i) => { g.children[i].position.set(...p); g.children[i].scale.set(prop.size, prop.size, 0.45 * prop.size); });
  }

  // Two spring clamps, either side of the drum, pressing the drum-flange onto it.
  const clampMat = new THREE.MeshStandardMaterial({ color: '#f08a24', roughness: 0.55 });
  const jawMat = new THREE.MeshStandardMaterial({ color: '#2b2d31', roughness: 0.7 });
  const clamps = [];
  for (const angle of [Math.PI * 0.62, Math.PI * 1.62]) {
    const holder = new THREE.Group();
    holder.rotation.z = angle;
    const body = new THREE.Group();
    const [nearFace, farFace] = CLAMP_FACES[size];
    const spine = new THREE.Mesh(new THREE.BoxGeometry(4, 5, farFace - nearFace + 12.4), clampMat);
    spine.position.set(31, 0, (nearFace + farFace) / 2);
    const near = new THREE.Group(), far = new THREE.Group();
    for (const [arm, sign] of [[near, -1], [far, 1]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(15, 4, 3), clampMat);
      bar.position.set(23.5, 0, 0);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 1.6, 20).rotateX(Math.PI / 2), jawMat);
      pad.position.set(CLAMP.padRadius, 0, -sign * CLAMP.padInset);
      arm.add(bar, pad);
    }
    body.add(spine, near, far);
    holder.add(body);
    moduleRoot.add(holder);
    for (const o of [spine, near, far]) o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    clamps.push({ holder, body, near, far });
  }
  function setClamp(prop) {
    for (const c of clamps) {
      c.holder.visible = !!prop;
      if (!prop) continue;
      c.body.position.x = (1 - prop.approach) * 40;
      const jaws = clampJaws(prop.closed, CLAMP_FACES[size]); // closed, the pads sit on the two faces
      c.near.position.z = jaws.nearArm;
      c.far.position.z = jaws.farArm;
    }
  }

  // Arrows: a shaft and a head, pointing from → to.
  const arrowMat = new THREE.MeshStandardMaterial({ color: '#ffb21e', emissive: '#7a4a00', roughness: 0.4 });
  const arrows = [];
  function arrow(i) {
    while (arrows.length <= i) {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1, 12), arrowMat);
      const head = new THREE.Mesh(new THREE.ConeGeometry(1.7, 4, 16), arrowMat);
      g.add(shaft, head);
      moduleRoot.add(g);
      arrows.push({ g, shaft, head });
    }
    return arrows[i];
  }
  const onDrum = (p, alpha) => {
    const c = Math.cos(-alpha), s = Math.sin(-alpha);
    return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
  };
  const up = new THREE.Vector3(0, 1, 0);
  function setArrows(list, alpha) {
    list.forEach((a, i) => {
      const { g, shaft, head } = arrow(i);
      const from = new THREE.Vector3(...(a.on === 'drum' ? onDrum(a.from, alpha) : a.from));
      const to = new THREE.Vector3(...(a.on === 'drum' ? onDrum(a.to, alpha) : a.to));
      const dir = to.clone().sub(from);
      const len = Math.max(0.01, dir.length() * a.grow);
      dir.normalize();
      g.visible = true;
      g.position.copy(from);
      g.quaternion.setFromUnitVectors(up, dir);
      shaft.scale.y = Math.max(0.01, len - 4);
      shaft.position.y = (len - 4) / 2;
      head.position.y = len - 2;
    });
    for (let i = list.length; i < arrows.length; i++) arrows[i].g.visible = false;
  }

  // Callouts: the diagram's white-text labels with a leader line.
  const SVG = 'http://www.w3.org/2000/svg';
  const callouts = [];
  function callout(i) {
    while (callouts.length <= i) {
      const el = document.createElement('span');
      el.className = 'ag-label';
      labelLayer.append(el);
      const line = document.createElementNS(SVG, 'line');
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('r', '2.4');
      leaders.append(line, dot);
      callouts.push({ el, line, dot });
    }
    return callouts[i];
  }

  // ---- camera ---------------------------------------------------------------------------------------
  const camera = new THREE.PerspectiveCamera(28, 4 / 3, 5, 3000);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = true; // right-drag (or two fingers) moves the model; the views and steps re-centre it
  controls.screenSpacePanning = true;
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.rotateSpeed = 0.8;
  controls.enableZoom = true; // the scroll wheel or a pinch over the model zooms it
  controls.zoomSpeed = 1;
  controls.minDistance = 35;
  controls.maxDistance = 900;
  const toScene = (p) => new THREE.Vector3(...p).applyMatrix4(moduleRoot.matrix);
  function pose(view) {
    const { dir, target, distance } = view;
    const fit = Math.max(1, (4 / 3) / (camera.aspect || 4 / 3)); // back off on tall, narrow screens
    const tgt = toScene(target);
    return { target: tgt, position: tgt.clone().addScaledVector(new THREE.Vector3(...dir).normalize(), distance * fit) };
  }
  let fly = null, shownView = null;

  // ---- state ----------------------------------------------------------------------------------------
  const pb = createPlayback({ reduced: () => reduced.matches, size });
  let dirty = true, visible = true;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qt = new THREE.Quaternion(), v = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3(0, 0, 0), zAxis = new THREE.Vector3(0, 0, 1);
  const lit = (mats, on) => { for (const mat of mats) if (mat.emissive) { mat.emissive.set(on ? '#c98f24' : '#000000'); mat.emissiveIntensity = on ? 0.4 : 0; } };

  function apply(state) {
    const alpha = state.drum * STEP;
    for (const id of PART_IDS) {
      const object = objects[id], s = state.parts[id];
      if (!object) continue;
      object.visible = s.visible;
      if (id === 'magnet') object.position.set(magnetBase.x + s.offset[0], magnetBase.y + s.offset[1], magnetBase.z + s.offset[2]);
      else if (id !== 'drum' && id !== 'flaps') object.position.set(...s.offset);
      lit(highlightMats[id], s.highlight);
      if (id === 'retainerScrews' || id === 'boardScrew' || id === 'endCapScrews' || id === 'endCapScrewBottom') setTurn(object, s.turn);
    }
    parts.rotor.visible = state.parts.drum.visible || state.parts.flaps.visible; // the group holding both
    spin.position.set(...state.parts.drum.offset);
    spin.rotation.z = -alpha;
    flangeSpin.rotation.z = -alpha;
    if (ringSpin) ringSpin.rotation.z = -alpha;
    flapEdge.emissive.set(state.parts.flaps.highlight ? '#c98f24' : '#000000');
    flapEdge.emissiveIntensity = state.parts.flaps.highlight ? 0.5 : 0;
    const lift = flaps.geometry.getAttribute('aLift'), liftDir = flaps.geometry.getAttribute('aLiftDir');
    state.flaps.forEach((f, k) => {
      if (lift) lift.setXYZ(k, 0, 0, 0);
      if (f.state === 'out') { flaps.setMatrixAt(k, m4.compose(zero, q.identity(), zero)); return; }
      const p = (state.flapMode === 'wide' ? wideFlapPose : flapPose)(k, state.drum, f.progress, state.flapSettle);
      // A wide flap going in bends off the drum: outward, in the flap's own axes.
      if (lift && p.lift) {
        const off = p.theta - (p.direction + p.tilt);
        liftDir.setXY(k, Math.cos(off), Math.sin(off));
        lift.setXYZ(k, p.lift.tilt, p.lift.bend, p.lift.bow);
      }
      const r = PIN_R + p.out;
      v.set(r * Math.cos(p.theta), r * Math.sin(p.theta), p.z || 0);
      q.setFromAxisAngle(zAxis, p.direction + p.tilt);
      flaps.setMatrixAt(k, m4.compose(v, q, one));
    });
    flaps.instanceMatrix.needsUpdate = true;
    if (lift) { lift.needsUpdate = true; liftDir.needsUpdate = true; }
    // Once the flaps are at rest only the faces that can show keep their printing (see restingFaces), so
    // none peeks out from behind; while the drum is being filled every face shows, as the flaps lie loose.
    const faces = restingFaces(shownIndex(alpha)), loose = state.flapSettle < 1;
    showFaces(flaps, (k) => loose || faces.front(k), (k) => loose || faces.back(k));
    setGlue('glueDrum', state.props.glueDrum);
    setGlue('glueMagnet', state.props.glueMagnet);
    setClamp(state.props.clamp);
    setGlue('glueCap', state.props.glueCap);
    setWires(state.wires);
    setArrows(state.arrows, alpha);
    return state;
  }

  function placeCallouts(state) {
    const w = stageEl.clientWidth, h = stageEl.clientHeight;
    const alpha = state.drum * STEP;
    const centre = controls.target.clone().project(camera);
    const placed = []; // the labels already down in this frame, so a later one can step clear
    state.callouts.forEach((c, i) => {
      const { el, line, dot } = callout(i);
      const p = toScene(c.on === 'drum' ? onDrum(c.anchor, alpha) : c.anchor).project(camera);
      const x = ((p.x + 1) / 2) * w, y = ((1 - p.y) / 2) * h;
      const dx = p.x - centre.x, dy = -(p.y - centre.y), d = Math.hypot(dx, dy) || 1;
      const reach = w < 520 ? 30 : 56;
      el.textContent = c.text;
      const bw = el.offsetWidth, bh = el.offsetHeight;
      const lx = Math.max(bw / 2 + 4, Math.min(w - bw / 2 - 4, x + (dx / d) * reach));
      const inside = (at) => Math.max(bh / 2 + 4, Math.min(h - bh / 2 - 4, at));
      let ly = inside(y + (dy / d) * reach);
      for (const o of placed) {
        const room = (bh + o.bh) / 2 + 6, below = o.ly + room;
        if (Math.abs(lx - o.lx) < (bw + o.bw) / 2 + 6 && Math.abs(ly - o.ly) < room) ly = inside(below) === below ? below : o.ly - room;
      }
      placed.push({ lx, ly, bw, bh });
      el.style.opacity = '1';
      el.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -50%)`;
      line.setAttribute('x1', x); line.setAttribute('y1', y); line.setAttribute('x2', lx); line.setAttribute('y2', ly);
      dot.setAttribute('cx', x); dot.setAttribute('cy', y);
      line.style.opacity = dot.style.opacity = '0.9';
    });
    for (let i = state.callouts.length; i < callouts.length; i++) {
      callouts[i].el.style.opacity = '0';
      callouts[i].line.style.opacity = callouts[i].dot.style.opacity = '0';
    }
  }

  // ---- controls -------------------------------------------------------------------------------------
  // Which step, how far in, and Play all live in the playback (assembly-steps.js); this draws it.
  let shown = -1;
  function sync({ animateCamera = !reduced.matches } = {}) {
    updatePlayButton();
    dirty = true;
    if (pb.index === shown) return;
    shown = pb.index;
    const index = pb.index;
    root.querySelectorAll('[data-go]').forEach((b) => b.setAttribute('aria-current', String(Number(b.dataset.go) === index ? 'step' : 'false')));
    root.querySelectorAll('[data-step-panel]').forEach((p) => { p.hidden = Number(p.dataset.stepPanel) !== index; });
    root.querySelector('[data-act="back"]').disabled = index === 0;
    root.querySelector('[data-act="next"]').disabled = index === STEPS.length - 1;
    shownView = cameraAt(index, pb.t, size);
    const to = pose(shownView);
    if (animateCamera) fly = { t: 0, fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toPos: to.position, toTarget: to.target };
    else { fly = null; camera.position.copy(to.position); controls.target.copy(to.target); controls.update(); }
  }
  function updatePlayButton() {
    playButton.setAttribute('aria-pressed', String(pb.running()));
    playButton.textContent = pb.running() ? 'Pause' : 'Play all';
    pauseButton.textContent = pb.playing ? 'Pause' : 'Play';
    pauseButton.setAttribute('aria-label', pb.playing ? 'Pause the animation' : 'Play the animation');
  }
  const actions = {
    back: () => { pb.stopAll().show(pb.index - 1); sync(); },
    next: () => { pb.stopAll().show(pb.index + 1); sync(); },
    replay: () => { pb.stopAll().show(pb.index); shown = -1; sync({ animateCamera: false }); },
    play: () => { pb.togglePlayAll(); sync(); },
    pause: () => { pb.togglePause(); sync(); },
  };
  const onClick = (event) => {
    const button = event.target.closest('button');
    if (!button || !root.contains(button)) return;
    if (button.dataset.act) actions[button.dataset.act]();
    if (button.dataset.go) { pb.stopAll().show(Number(button.dataset.go)); sync(); }
  };
  root.addEventListener('click', onClick);
  // Dragging the slider pauses the step at that moment (Play all stays on, paused); Play carries on.
  let scrubbing = false;
  const onScrub = () => {
    pb.seek((Number(scrub.value) / 1000) * STEPS[pb.index].duration);
    shownView = cameraAt(pb.index, pb.t, size);
    const to = pose(shownView);
    fly = null;
    camera.position.copy(to.position); controls.target.copy(to.target); controls.update();
    updatePlayButton();
    dirty = true;
  };
  const scrubStart = () => { scrubbing = true; };
  const scrubEnd = () => { scrubbing = false; };
  scrub.addEventListener('input', onScrub);
  scrub.addEventListener('pointerdown', scrubStart);
  scrub.addEventListener('pointerup', scrubEnd);
  scrub.addEventListener('change', scrubEnd);

  // ---- loop -----------------------------------------------------------------------------------------
  function resize() {
    const w = stageEl.clientWidth, h = stageEl.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    leaders.setAttribute('viewBox', `0 0 ${w} ${h}`);
    dirty = true;
  }
  const theme = () => { floorMat.opacity = document.documentElement.dataset.theme !== 'light' ? 0.55 : 0.22; dirty = true; };
  const themeWatch = new MutationObserver(theme);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  let last = performance.now(), frame = 0;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!visible) return;
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / FLY);
      const e = fly.t * fly.t * (3 - 2 * fly.t);
      controls.target.lerpVectors(fly.fromTarget, fly.toTarget, e);
      const a = fly.fromPos.clone().sub(fly.fromTarget), b = fly.toPos.clone().sub(fly.toTarget);
      camera.position.copy(controls.target).addScaledVector(a.normalize().lerp(b.normalize(), e).normalize(), THREE.MathUtils.lerp(fly.fromPos.distanceTo(fly.fromTarget), fly.toPos.distanceTo(fly.toTarget), e));
      if (fly.t >= 1) fly = null;
      dirty = true;
    }
    if (controls.update()) dirty = true;
    if (pb.playing) {
      const was = pb.index, running = pb.running();
      pb.tick(dt);
      if (pb.index !== was || pb.running() !== running || !pb.playing) sync(); // stopped at a step's end: the button says Play
      // A step with several views moves to the next one when its time comes.
      const view = cameraAt(pb.index, pb.t, size);
      if (view !== shownView && pb.index === shown) {
        shownView = view;
        const to = pose(view);
        if (reduced.matches) { camera.position.copy(to.position); controls.target.copy(to.target); controls.update(); }
        else fly = { t: 0, fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toPos: to.position, toTarget: to.target };
      }
      dirty = true;
    }
    if (dirty) {
      const state = apply(evaluate(pb.index, pb.t, size));
      renderer.render(scene, camera);
      placeCallouts(state);
      if (!scrubbing) scrub.value = String(Math.round((1000 * pb.t) / STEPS[pb.index].duration));
      dirty = false;
    }
  }
  const onResize = new ResizeObserver(resize);
  onResize.observe(stageEl);
  const onView = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; dirty = true; });
  onView.observe(stageEl);
  controls.addEventListener('change', () => { dirty = true; });

  theme();
  resize();
  pb.show(0, { play: false });
  sync({ animateCamera: false });
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    scrub.removeEventListener('input', onScrub);
    scrub.removeEventListener('pointerdown', scrubStart);
    scrub.removeEventListener('pointerup', scrubEnd);
    scrub.removeEventListener('change', scrubEnd);
    onResize.disconnect();
    onView.disconnect();
    themeWatch.disconnect();
    controls.dispose();
    root.removeEventListener('click', onClick);
    envMap.dispose();
    pmrem.dispose();
    renderer.dispose();
  };
}
