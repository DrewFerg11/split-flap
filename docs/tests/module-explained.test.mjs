import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FLAPS, STEP, CPR, AFTER_HALL, REST, HALL_EDGE, EXPLODE, EXPLODES, BOARD, FOOTPRINTS, SLOT, FLAP, FACE,
  flapDirection, hallActive, shownIndex, explodeOffset, boardYZ, faceLayout,
} from '../src/lib/module-data.js';
import art from '../src/lib/module-board-art.js';
import { boardArt } from '../scripts/board-art.mjs';

const deg = (r) => (r * 180) / Math.PI;
const off = (r, d) => Math.abs(deg(Math.atan2(Math.sin(r - (d * Math.PI) / 180), Math.cos(r - (d * Math.PI) / 180))));

test('module model: the showing flap stands, the one before it hangs', () => {
  assert(off(flapDirection(REST), 90) < 2, 'standing at the top of the window');
  assert(off(flapDirection(-REST), -90) < 2, 'hanging below the front');
  assert(off(flapDirection(0), 90) < 2, 'still standing as its pin reaches the front');
  assert(off(flapDirection(-REST / 2), 45) < 2, 'a quarter of the way through its fall');
});

test('module model: every flap moves smoothly as the drum turns (no jumps, the fall included)', () => {
  let prev = flapDirection(0);
  for (let i = 1; i <= 36000; i++) {
    const theta = (i / 36000) * 2 * Math.PI;
    const now = flapDirection(theta);
    const d = Math.atan2(Math.sin(now - prev), Math.cos(now - prev));
    assert(Math.abs(deg(d)) < 2, `jump of ${deg(d).toFixed(2)}° at ${deg(theta).toFixed(2)}°`);
    prev = now;
  }
});

test('module model: homing lands on the blank, with the firmware numbers', () => {
  assert.equal(Math.round((AFTER_HALL * CPR) / FLAPS), 8142);
  assert(hallActive(HALL_EDGE), 'the magnet is over the sensor at the hall edge');
  assert(!hallActive(HALL_EDGE + 2 * STEP));
  assert.equal(shownIndex(HALL_EDGE + AFTER_HALL * STEP), 0, 'blank after counting on from the edge');
  assert.equal(shownIndex(0), 0);
  assert.equal(shownIndex(STEP), 1);
});

test('module model: parts sit assembled at 0 and come out by the end of the slider, both sizes', () => {
  for (const table of Object.values(EXPLODES)) {
    for (const id of Object.keys(table)) {
      assert.deepEqual(explodeOffset(id, 0, table), [0, 0, 0], id);
      const end = explodeOffset(id, 1, table);
      assert(Math.hypot(...end) > 10, id);
      assert.deepEqual(explodeOffset(id, 1.5, table), end, `${id} holds still past the end`);
    }
  }
  // The 200 mm drum comes out clear of the far end (lugs to z 216) and lifts above its flaps (tips at
  // r ≈ 43), which stay below; the end cap stays level, past the flaps' far end (z 207.6).
  const w = EXPLODES[200];
  assert(explodeOffset('drumFlange', 1, w)[2] + 7.3 > 216, 'drum-near clear of the far end');
  for (const id of ['drumFlange', 'drumRing']) assert(explodeOffset(id, 1, w)[1] - 22.3 > 43, `${id} above the flaps`);
  assert(explodeOffset('drumFar', 1, w)[1] - 22.3 > 43, 'drum-far above the flaps');
  assert.equal(explodeOffset('rotor', 1, w)[1], 0, 'the flaps stay down');
  const cap = explodeOffset('endCap', 1, w);
  assert(cap[1] === 0 && cap[2] + 208.4 > 207.6 + explodeOffset('rotor', 1, w)[2] + 20, 'the end cap level, past the flaps');
  assert(!('plate' in w), 'no wall plate on the 200 mm module');
});

test('module model: the access slot sits over the programming pads, which show on the board’s back', () => {
  const j6 = art.B.pads.filter(([x, y]) => Math.abs(x - 2.2) < 0.01 && y >= 17.9 && y <= 33.3);
  assert.equal(j6.length, 7, 'J6: seven through-hole pads, on the back face too');
  for (const [x, y] of j6) {
    const [my, mz] = boardYZ(x, y);
    assert(my > SLOT.y0 + 0.8 && my < SLOT.y1 - 0.8 && mz > SLOT.z0 + 0.8 && mz < SLOT.z1 - 0.8, `pad at ${x}, ${y}`);
  }
});

test('module model: the board art matches its KiCad file', () => {
  const fresh = boardArt(readFileSync(new URL('../../pcb/module-board/split-flap-module-board.kicad_pcb', import.meta.url), 'utf8'));
  assert.deepEqual(JSON.parse(JSON.stringify(fresh)), art, 'run node docs/scripts/board-art.mjs');
  const xs = art.outline.map((p) => p[0]), ys = art.outline.map((p) => p[1]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [-6.43, 33.14, 0, 54]);
  assert(art.F.text.some((t) => t.s.includes('v0.3')) && art.B.text.length > 0, 'silkscreen on both sides');
});

test('module model: every lug stays inside its outline, with its pilot hole open', async () => {
  const { LUGS, lugWithHole } = await import('../src/lib/module-model.js');
  // Inside, or on an edge of, the polygon.
  const inside = (poly, [x, y]) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      const t = ((x - xi) * (xj - xi) + (y - yi) * (yj - yi)) / ((xj - xi) ** 2 + (yj - yi) ** 2);
      const cx = xi + Math.max(0, Math.min(1, t)) * (xj - xi), cy = yi + Math.max(0, Math.min(1, t)) * (yj - yi);
      if (Math.hypot(x - cx, y - cy) < 1e-4) return true; // on an edge (vertices are float32)
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  for (const [outline, hx] of LUGS) {
    for (const geometry of lugWithHole(outline, hx)) {
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        assert(z >= 42 - 1e-6 && z <= 49 + 1e-6, `lug at ${hx}: z ${z}`);
        assert(inside(outline, [x, y]), `lug at ${hx}: (${x.toFixed(3)}, ${y.toFixed(3)}) is outside its outline`);
        if (Math.abs(z - 45.5) < 1.2) assert(Math.hypot(x - hx, z - 45.5) > 1.0, `lug at ${hx}: material in the hole at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
  }
});

test('module model: colour stops at the black band by the free edge; characters fit', () => {
  const band = FACE.band / FLAP.length;
  const front = faceLayout(false), back = faceLayout(true);
  // Front: tip at the top of the cell; back (seen once the flap hangs): tip at the bottom.
  assert.deepEqual(front.colour, [0, 1 - band], 'front: colour from the split up to the band');
  assert.deepEqual(back.colour, [band, 1], 'back: colour from the band up to the split');
  assert(Math.abs(band * FLAP.length - 3.25) < 1e-9, 'a 3.25 mm black band');
  assert.equal(front.split, 0);
  assert.equal(back.split, 1);
  assert(FACE.letter / 2 <= FLAP.length - FACE.band + 0.2, 'half a character fits between the split and the band');
});

test('module model: board parts lie on the 32 × 54 board', () => {
  for (const [ref, , x, y] of FOOTPRINTS) {
    assert(x >= 0 && x <= BOARD.w && y >= 0 && y <= BOARD.h, ref);
  }
});
