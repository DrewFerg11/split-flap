// Read the module board's KiCad layout and write what the 3D model draws on the board's two faces:
// silkscreen (both sides), copper tracks and pours, pads, vias and the outline, in board millimetres
// (x right, y down from the top edge, as KiCad shows the front).
//
//   node docs/scripts/board-art.mjs   → docs/src/lib/module-board-art.js
//
// Run it again whenever pcb/module-board/split-flap-module-board.kicad_pcb changes.
import { readFileSync, writeFileSync } from 'node:fs';

const source = new URL('../../pcb/module-board/split-flap-module-board.kicad_pcb', import.meta.url);
const target = new URL('../src/lib/module-board-art.js', import.meta.url);

/** S-expression to nested arrays (atoms stay strings; quoted strings lose their quotes). */
export function parse(text) {
  const stack = [[]];
  const re = /\s*(\(|\)|"(?:[^"\\]|\\.)*"|[^\s()"]+)/gy;
  let m;
  while ((m = re.exec(text))) {
    const t = m[1];
    if (t === '(') stack.push([]);
    else if (t === ')') { const done = stack.pop(); stack.at(-1).push(done); }
    else stack.at(-1).push(t.startsWith('"') ? t.slice(1, -1).replace(/\\"/g, '"') : t);
  }
  return stack[0][0];
}

const kids = (node, name) => node.filter((c) => Array.isArray(c) && c[0] === name);
const kid = (node, name) => kids(node, name)[0];
const num = (v) => Number(v);
const r2 = (v) => Math.round(v * 100) / 100;
const layerOf = (node) => kid(node, 'layer')?.[1];
const strokeWidth = (node) => num(kid(kid(node, 'stroke') || [], 'width')?.[1] ?? kid(node, 'width')?.[1] ?? 0.12);

/** Douglas–Peucker, so the copper pours stay small. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0], [bx, by] = points.at(-1);
  let worst = 0, index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const dx = bx - ax, dy = by - ay;
    const d = Math.abs(dy * px - dx * py + bx * ay - by * ax) / (Math.hypot(dx, dy) || 1);
    if (d > worst) { worst = d; index = i; }
  }
  if (worst <= tolerance) return [points[0], points.at(-1)];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

/** Points along the arc through a, m and b. */
function arcPoints(a, m, b, step = 0.25) {
  const [ax, ay] = a, [bx, by] = m, [cx, cy] = b;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, ay - uy);
  const t0 = Math.atan2(ay - uy, ax - ux), tm = Math.atan2(by - uy, bx - ux), t1 = Math.atan2(cy - uy, cx - ux);
  // Go from a to b the way that passes m.
  const ccw = (x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let sweep = ccw(t1 - t0);
  if (ccw(tm - t0) > sweep) sweep -= 2 * Math.PI;
  const n = Math.max(2, Math.ceil((Math.abs(sweep) * r) / step));
  return Array.from({ length: n + 1 }, (_, i) => [ux + r * Math.cos(t0 + (sweep * i) / n), uy + r * Math.sin(t0 + (sweep * i) / n)]);
}

/** Join the outline's pieces end to end into one closed loop. */
function chain(pieces) {
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;
  const rest = pieces.slice(1);
  const loop = [...pieces[0]];
  while (rest.length) {
    const end = loop.at(-1);
    const i = rest.findIndex((p) => near(p[0], end) || near(p.at(-1), end));
    if (i < 0) break;
    const [p] = rest.splice(i, 1);
    loop.push(...(near(p[0], end) ? p : p.slice().reverse()).slice(1));
  }
  return loop.slice(0, -1);
}

export function boardArt(text) {
  const pcb = parse(text);
  const side = () => ({ silk: [], text: [], tracks: [], pours: [], pads: [] });
  const art = { title: '', outline: [], vias: [], F: side(), B: side() };
  art.title = kid(kid(pcb, 'title_block') || [], 'title')?.[1] ?? '';
  const sideOf = (layer) => (layer?.startsWith('B.') ? 'B' : 'F');

  // Board-level drawings.
  const edges = [];
  const xy = (n) => [num(n[1]), num(n[2])];
  for (const g of [...kids(pcb, 'gr_line'), ...kids(pcb, 'gr_rect'), ...kids(pcb, 'gr_poly'), ...kids(pcb, 'gr_arc')]) {
    const layer = layerOf(g);
    let pts;
    if (g[0] === 'gr_poly') pts = kids(kid(g, 'pts'), 'xy').map(xy);
    else if (g[0] === 'gr_rect') { const [s, e] = [xy(kid(g, 'start')), xy(kid(g, 'end'))]; pts = [s, [e[0], s[1]], e, [s[0], e[1]], s]; }
    else if (g[0] === 'gr_arc') pts = arcPoints(xy(kid(g, 'start')), xy(kid(g, 'mid')), xy(kid(g, 'end')));
    else pts = [xy(kid(g, 'start')), xy(kid(g, 'end'))];
    if (layer === 'Edge.Cuts') edges.push(pts);
    else if (layer?.endsWith('SilkS')) art[sideOf(layer)].silk.push({ w: r2(strokeWidth(g)), pts: pts.map((p) => p.map(r2)) });
  }
  art.outline = chain(edges).map((p) => p.map(r2));
  for (const t of kids(pcb, 'gr_text')) {
    const layer = layerOf(t);
    if (!layer?.endsWith('SilkS')) continue;
    const at = kid(t, 'at');
    const font = kid(kid(kid(t, 'effects'), 'font') || [], 'size');
    art[sideOf(layer)].text.push({ s: t[1], x: r2(num(at[1])), y: r2(num(at[2])), a: num(at[3] ?? 0), h: num(font?.[1] ?? 1) });
  }

  // Copper.
  for (const s of kids(pcb, 'segment')) {
    const layer = layerOf(s);
    if (layer !== 'F.Cu' && layer !== 'B.Cu') continue;
    const [a, b] = [kid(s, 'start'), kid(s, 'end')];
    art[sideOf(layer)].tracks.push([r2(num(a[1])), r2(num(a[2])), r2(num(b[1])), r2(num(b[2])), r2(num(kid(s, 'width')[1]))]);
  }
  for (const v of kids(pcb, 'via')) {
    const at = kid(v, 'at');
    art.vias.push([r2(num(at[1])), r2(num(at[2])), r2(num(kid(v, 'size')[1])), r2(num(kid(v, 'drill')[1]))]);
  }
  for (const z of kids(pcb, 'zone')) {
    for (const fp of kids(z, 'filled_polygon')) {
      const layer = layerOf(fp);
      if (layer !== 'F.Cu' && layer !== 'B.Cu') continue;
      const pts = kids(kid(fp, 'pts'), 'xy').map((p) => [num(p[1]), num(p[2])]);
      art[sideOf(layer)].pours.push(simplify(pts, 0.04).map((p) => p.map(r2)));
    }
  }

  // Footprints: pads and silkscreen, placed and turned with their footprint.
  for (const f of kids(pcb, 'footprint')) {
    const at = kid(f, 'at');
    const [fx, fy, fr] = [num(at[1]), num(at[2]), num(at[3] ?? 0)];
    const c = Math.cos((-fr * Math.PI) / 180), s = Math.sin((-fr * Math.PI) / 180);
    const place = ([x, y]) => [r2(fx + x * c - y * s), r2(fy + x * s + y * c)];
    const ref = kids(f, 'property').find((p) => p[1] === 'Reference');
    if (ref && layerOf(ref)?.endsWith('SilkS') && !kid(ref, 'hide') && !ref.includes('hide')) {
      const rat = kid(ref, 'at');
      const font = kid(kid(kid(ref, 'effects') || [], 'font') || [], 'size');
      const [x, y] = place([num(rat[1]), num(rat[2])]);
      art[sideOf(layerOf(ref))].text.push({ s: ref[2], x, y, a: num(rat[3] ?? 0), h: num(font?.[1] ?? 1) });
    }
    for (const g of [...kids(f, 'fp_line'), ...kids(f, 'fp_rect'), ...kids(f, 'fp_circle'), ...kids(f, 'fp_poly')]) {
      const layer = layerOf(g);
      if (!layer?.endsWith('SilkS')) continue;
      const w = r2(strokeWidth(g));
      if (g[0] === 'fp_circle') {
        const [cx, cy] = [num(kid(g, 'center')[1]), num(kid(g, 'center')[2])];
        const r = Math.hypot(num(kid(g, 'end')[1]) - cx, num(kid(g, 'end')[2]) - cy);
        const fill = kid(g, 'fill')?.[1] === 'yes' || kid(g, 'fill')?.[1] === 'solid';
        art[sideOf(layer)].silk.push({ w, circle: [...place([cx, cy]), r2(r)], fill });
        continue;
      }
      let pts;
      if (g[0] === 'fp_poly') pts = kids(kid(g, 'pts'), 'xy').map((p) => [num(p[1]), num(p[2])]);
      else if (g[0] === 'fp_rect') { const [a, b] = [kid(g, 'start'), kid(g, 'end')].map((n) => [num(n[1]), num(n[2])]); pts = [a, [b[0], a[1]], b, [a[0], b[1]], a]; }
      else pts = [kid(g, 'start'), kid(g, 'end')].map((n) => [num(n[1]), num(n[2])]);
      const fill = g[0] === 'fp_poly' && kid(g, 'fill')?.[1] !== 'no';
      art[sideOf(layer)].silk.push({ w, pts: pts.map(place), fill });
    }
    for (const p of kids(f, 'pad')) {
      const pat = kid(p, 'at');
      const [x, y] = place([num(pat[1]), num(pat[2])]);
      const angle = num(pat[3] ?? fr);
      const size = kid(p, 'size');
      const layers = kid(p, 'layers').slice(1);
      const shape = p[3];
      const drill = kid(p, 'drill');
      const pad = [x, y, r2(num(size[1])), r2(num(size[2])), angle, shape === 'circle' ? 'c' : shape === 'oval' ? 'o' : shape === 'rect' ? 'r' : 'rr', drill ? r2(num(drill[1])) : 0];
      // A pad shows on a side when it has copper and an opening in the mask there.
      for (const sd of ['F', 'B']) {
        const copper = layers.some((l) => l === `${sd}.Cu` || l === '*.Cu');
        const mask = layers.some((l) => l === `${sd}.Mask` || l === '*.Mask');
        if (copper && mask) art[sd].pads.push(pad);
      }
    }
  }
  return art;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/scripts/board-art.mjs')) {
  const art = boardArt(readFileSync(source, 'utf8'));
  const body = JSON.stringify(art);
  writeFileSync(target, '// Generated by docs/scripts/board-art.mjs from pcb/module-board/split-flap-module-board.kicad_pcb; do not edit.\n'
    + 'export default ' + body + ';\n');
  console.log(`wrote ${target.pathname} (${(body.length / 1024).toFixed(1)} KB): F ${art.F.silk.length} silk, ${art.F.text.length} text, ${art.F.pads.length} pads; B ${art.B.silk.length} silk, ${art.B.text.length} text, ${art.B.pads.length} pads; ${art.vias.length} vias`);
}
