// How the 33 mm module's flaps fly on to the drum in the films, worked out so that no two ever cross. No
// three.js here, so it can be measured in Node. Module coordinates (see module-data.js): a flap is its
// hinge's x, y, the way it points from there, and how far it is along the drum's axis.
import { STEP, PIN_R, REST, flapDirection } from './module-data.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const settle = (x) => 1 - (1 - clamp01(x)) ** 3;

export const FLAP_TIME = 0.85, FLAP_FROM = 95; // seconds and mm of the last stretch
/** When each flap starts that stretch: the last ten, the colours among them, at an easier pace. */
export const flapStart = (slot) => slot * 0.05 + Math.max(0, slot - 42) * 0.13;
export const LOAD_TIME = flapStart(51) + FLAP_TIME;
// Each flap slides home in the plane it will lie in, so it never passes through the ones already on. Under
// the drum, where those planes meet, its way in bends: [slot, by (degrees), from, over (mm from home)].
// Worked out flap by flap; changing these or the times needs the crossings measured again.
const BENDS = Object.fromEntries([[40, 7.5, 0, 30], [41, 15, 0, 30], [42, 22.5, 0, 30], [43, 22.5, 0, 30], [44, 22.5, 0, 30], [45, 52.5, 0, 30],
  [46, 52.5, 0, 30], [47, 52.5, 0, 30], [48, 60, 0, 30], [49, 82.5, 0, 60], [50, 82.5, 8, 60], [51, 82.5, 21, 60]].map(([k, ...bend]) => [k, bend]));

/** A flap `u` (0 to 1) of the way along its last stretch, its hinge going to `theta`: [x, y, direction]. */
export function flapApproach(slot, theta, u) {
  const way = FLAP_FROM * (1 - settle(u)), lie = flapDirection(theta), [by, from, over] = BENDS[slot] || [0, 0, 1];
  const heading = (d) => lie + (by * Math.PI / 180) * smooth((d - from) / over);
  let x = PIN_R * Math.cos(theta), y = PIN_R * Math.sin(theta);
  const n = by ? 48 : 1;
  for (let i = 0; i < n; i++) { const h = heading((way * (i + 0.5)) / n); x += (way / n) * Math.cos(h); y += (way / n) * Math.sin(h); }
  return [x, y, heading(way)];
}

/** Where slot `slot`'s hinge sits when the flap in slot 0 has just gone by the front. */
export const slotAngle = (slot) => REST + (slot - 1) * STEP;

// From a layout: each flap leaves its place (standing, front to us), swings out in front, and meets the
// start of its last stretch already going the right way. `out` is how far it swings (mm), `lead` how far
// ahead it lines up, `across` how early it moves along to the drum, `takes` how long it is about it (s); flaps that would brush another, or the parts below, get their own. Solved for the landing film's
// two cases: flap 0 in slot 0 (going together) and flap 51 in slot 0 (coming apart, with a blank showing).
export const TRANSFER = 0.9;
const SWINGS = {
  0: { 2: [130, 170, 0.5, 0.9], 3: [95, 170, 1.4, 0.8], 5: [60, 40, 0, 0.8], 6: [30, 40, 1.4, 0.9], 7: [30, 80, 0, 0.9], 8: [95, 170, 1.4, 0.65], 9: [60, 170, 0, 0.8], 11: [95, 170, 0, 0.9], 12: [60, 170, 0, 0.8], 13: [60, 170, 0, 0.9], 14: [30, 120, 0.5, 1.05], 15: [30, 170, 0, 1.25], 16: [30, 170, 1.4, 1.25], 17: [30, 170, 0.5, 1.25], 18: [30, 170, 1, 1.05], 19: [30, 80, 1, 0.8], 20: [60, 120, 1.4, 0.65], 21: [30, 40, 1.4, 0.65], 22: [30, 40, 1.4, 0.65], 23: [260, 120, 1.4, 1.05], 24: [260, 170, 1.4, 0.65], 25: [210, 170, 1.4, 0.9], 26: [260, 80, 0, 1.25], 27: [170, 120, 0.5, 0.9], 28: [260, 170, 0.5, 1.25], 29: [260, 170, 0.5, 1.25], 30: [60, 40, 0.5, 1.25], 31: [260, 120, 0, 1.25], 32: [170, 120, 0, 1.25], 42: [170, 170, 0, 0.9], 43: [95, 170, 0, 0.65] },
  51: { 0: [60, 170, 1.4, 0.65], 1: [95, 120, 1.4, 0.65], 2: [60, 170, 1, 0.8], 3: [60, 40, 1, 0.65], 4: [95, 120, 1, 0.9], 5: [30, 120, 1, 0.8], 6: [95, 80, 0, 0.9], 7: [60, 170, 0, 0.9], 8: [30, 170, 0, 0.9], 9: [30, 120, 0, 0.9], 10: [30, 170, 0, 0.65], 11: [60, 120, 0.5, 0.9], 13: [60, 120, 0.5, 0.65], 14: [60, 120, 0, 0.8], 15: [60, 170, 0, 0.9], 16: [60, 120, 0, 0.8], 17: [30, 170, 0.5, 1.25], 18: [30, 170, 0.5, 1.05], 19: [95, 170, 1.4, 0.65], 20: [60, 120, 1.4, 0.65], 21: [60, 120, 1.4, 0.65], 22: [60, 120, 1.4, 0.65], 23: [260, 80, 1.4, 1.25], 24: [260, 120, 1.4, 1.25], 25: [170, 120, 1.4, 1.05], 26: [130, 120, 1.4, 1.25], 27: [210, 120, 0, 1.25], 29: [260, 120, 1, 1.25], 30: [260, 170, 1, 1.25], 31: [210, 120, 1, 1.25], 32: [95, 120, 0.5, 1.25], 34: [95, 120, 0.5, 0.8], 44: [95, 80, 0.5, 0.9], 49: [95, 120, 1, 0.65] },
};
/** Flap `k`'s place in the layout: 13 to a row, in the landing film's scene (x, y), as module x, y, z. */
export const GRID = { across: 13, x: -157, y: 142, dx: 36.4, dy: 26.5, front: 34 };
export const gridPlace = (k, drumZ) => [GRID.front, GRID.y - Math.floor(k / GRID.across) * GRID.dy - 3, 21 - (GRID.x + (k % GRID.across) * GRID.dx) - 23.9 - drumZ];
/** Slot `slot`'s flap, `t` seconds after the first one leaves the layout: [x, y, direction, z from the drum]. */
export function flapFlight(slot, grid, t, first = 0, swing = SWINGS[first][slot] || [95, 120, 0, 0.9]) {
  const start = TRANSFER + flapStart(slot);
  if (t >= start) return [...flapApproach(slot, slotAngle(slot), (t - start) / FLAP_TIME), 0];
  const [out, lead, across, takes] = swing;
  const [x, y, d] = flapApproach(slot, slotAngle(slot), 0), u = clamp01((t - start + takes) / takes);
  const v = u * u * (2 - u), a = 1 - v; // sets off gently, still moving at the end
  const mix = (p0, p1, p2, p3) => a * a * a * p0 + 3 * a * a * v * p1 + 3 * a * v * v * p2 + v * v * v * p3;
  const up = Math.PI / 2, turn = d > up + Math.PI ? d - 2 * Math.PI : d; // the short way round
  return [mix(grid[0], grid[0] + out, x + lead * Math.cos(d), x), mix(grid[1], grid[1], y + lead * Math.sin(d), y), up + (turn - up) * smooth(v), mix(grid[2], grid[2] * (1 - across), 0, 0)];
}
