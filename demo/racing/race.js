import { TYPES } from '../league/board.js';
import { num } from '../league/numbers.js';
import { fill, pad } from '../league/views.js';
import { travel } from '../league/travel.js';
export { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS } from '../league/board.js';
export { loadDrums } from '../league/flaps.js';
// Running-order boards: a header row plus one row per position, each a 200 mm driver module and two 33 mm
// digit modules for the car number. The row number is the position. IndyCar and NASCAR share these.

export const RACE_DRUMS = [['driver', 'name', 'Driver'], ['digit', 'digit', 'Digit'], ['header_name', 'hname', 'Header name']];

const rowModules = (header) => [{ type: 'name', drum: header ? 'hname' : 'name' }, { type: 'digit', drum: 'digit' }, { type: 'digit', drum: 'digit' }];

/** The header row (on the same digit drum as the body), then bodyRows positions. */
export const raceLayout = (bodyRows) => ({ rowHeight: 74, padding: 12, types: TYPES,
  rows: [{ label: 'H', header: true, modules: rowModules(true) },
    ...Array.from({ length: bodyRows }, (_, i) => ({ label: String(i + 1), modules: rowModules(false) }))] });

/** A car number on the two digit modules: 7 shows on the right alone, 48 as 4 and 8. */
export const car = (n) => (n < 10 ? ['', String(n)] : [String(Math.floor(n / 10)), String(n % 10)]);

/** Places gained or lost since the start: ↑ 3, ↓ 12, − for none (the squeezed 10–19 flaps go on the right). */
export const moved = (gain) => (gain === 0 ? ['', '−'] : [gain > 0 ? '↑' : '↓', Math.abs(gain) < 20 ? String(Math.abs(gain)) : '?']);

/** A new running order after passes: each listed position (1-based) takes the place of the car ahead. */
export function pass(order, ...positions) {
  const next = [...order];
  for (const p of positions) [next[p - 2], next[p - 1]] = [next[p - 1], next[p - 2]];
  return next;
}

/** The order with the listed drivers dropped to just behind position `rejoin` (in the listed order). */
export function pitCycle(order, pitted, rejoin) {
  const stayed = order.filter((name) => !pitted.includes(name));
  return [...stayed.slice(0, rejoin), ...pitted, ...stayed.slice(rejoin)];
}

/** Rows for an order: each driver with their car number. */
export const rows = (order, cars, bodyRows) => pad(order.slice(0, bodyRows).map((name) => [name, ...car(cars[name])]), bodyRows);

/** Pages of a full field, `bodyRows` positions each; the header digits show the first position on the page. */
export function pages(order, cars, bodyRows, word) {
  const count = Math.ceil(order.length / bodyRows);
  return Array.from({ length: count }, (_, p) => ({ header: [word, ...num(p * bodyRows + 1)],
    rows: rows(order.slice(p * bodyRows), cars, bodyRows) }));
}

/** Whole-board checker in white, shifted by one row per step: the finish pattern. */
export const checker = (bodyRows, shift) => Array.from({ length: bodyRows }, (_, i) =>
  (i + shift) % 2 ? ['c:white', '', 'c:white'] : ['', 'c:white', '']);

/** Per-step motion through whole-board frames ([header, ...rows]), as caption text; labels name steps 2, 3, … */
export function travelText(frames, layout, drums, labels) {
  const steps = travel(frames, layout, drums).slice(1);
  return steps.map((s, i) => labels[i] + ': ' + s.moved + ' modules turn ' + s.total + ' flaps in all, the longest ' + s.longest).join('; ') + '.';
}

/**
 * The views every race board shares, before finishViews() adds the header row. `grid` is the starting
 * order, `mid` the order with `toGo` laps left, `final` the finishing order; `pitWord` titles the pit view.
 */
export function raceViews({ bodyRows, layout, drums, cars, grid, mid, toGo, final, pitWord, pitStop }) {
  const order = (names) => rows(names, cars, bodyRows);
  const laps = (n) => ['LAPS TO GO', ...num(n)];
  const whole = (headers, frames) => frames.map((frame, i) => [headers[i], ...frame]);

  // Four laps of passing: one pass, then two, then one.
  const passing = [mid, pass(mid, 4)];
  passing.push(pass(passing[1], 2, 9), pass(pass(passing[1], 2, 9), 6));
  const passHeaders = passing.map((_, i) => laps(toGo - i));

  // Three cars pit together and rejoin behind the leaders.
  const pitted = [mid[2], mid[6], mid[9]];
  const afterPits = pitCycle(mid, pitted, 8);
  const inPits = order(mid).map((row) => (pitted.includes(row[0]) ? [row[0], '#pit', String(pitStop)] : row));

  const R = fill('c:red'), Y = fill('c:yellow'), board = (row) => Array.from({ length: bodyRows }, () => row);
  const [winner] = final;

  return {
    order: { g: 'race', label: 'Running order', title: 'Running order',
      build: () => ({ header: laps(toGo), rows: order(mid),
        caption: 'The top ' + bodyRows + ': the row number is the position, then the driver and the car number. Laps to go count down in the header; the squeezed 10–19 flaps take it to 199.' }) },
    passes: { g: 'race', label: 'Passing', title: 'Passing: four laps',
      build: () => {
        const frames = passing.map(order);
        return { hframes: passHeaders, header: passHeaders[0], frames, ms: 2600,
          caption: 'Every pass changes two rows: both names and the car numbers. The drums only turn forward, so the two name modules that swap turn once round the drum between them (52 flaps), however the names are ordered. Lap by lap, counting the header’s laps to go: ' +
            travelText(whole(passHeaders, frames), layout, drums, ['one pass', 'two passes', 'one pass']) };
      } },
    pits: { g: 'race', label: 'Pit stops', title: 'Pit stops',
      build: () => ({ header: [pitWord, '', ''], hframes: [laps(toGo), [pitWord, '', ''], laps(toGo - 2)], frames: [order(mid), inPits, order(afterPits)], ms: 2600,
        caption: 'Three cars pit on the same lap: their car numbers turn to the pit symbol and the stop count, then they rejoin behind the leaders and everyone below moves up.' }) },
    movers: { g: 'race', label: 'Movers', title: 'Places gained since the start',
      build: () => ({ header: ['MOVERS', '', ''], rows: pad(mid.slice(0, bodyRows).map((name) => [name, ...moved(grid.indexOf(name) - mid.indexOf(name))]), bodyRows),
        caption: 'The same order with places gained or lost since the start instead of car numbers: ↑ 3, ↓ 1, − for none.' }) },
    field: { g: 'field', label: 'Full field', title: 'The whole field, ' + Math.ceil(mid.length / bodyRows) + ' pages',
      build: () => { const p = pages(mid, cars, bodyRows, 'POSITIONS');
        return { header: p[0].header, hframes: p.map((page) => page.header), frames: p.map((page) => page.rows), ms: 4000,
          caption: 'All ' + mid.length + ' cars, ' + bodyRows + ' to a page; the header digits show the first position on the page.' }; } },

    green: { g: 'flags', label: 'Green flag', title: 'Green flag',
      build: () => ({ header: ['GREEN FLAG', '', ''], hframes: [fill('c:green'), ['GREEN FLAG', '', '']], frames: [order(grid), order(grid)], still: 1, ms: 2200,
        caption: 'The header turns green for the start, then reads GREEN FLAG over the starting order.' }) },
    caution: { g: 'flags', label: 'Caution', title: 'Caution',
      build: () => ({ header: Y, hframes: [Y, ['CAUTION', ...num(toGo - 3)]], frames: [order(mid), order(mid)], ms: 2200,
        caption: 'The header turns yellow, then reads CAUTION with the laps to go; the order holds behind the safety car.' }) },
    red: { g: 'flags', label: 'Red flag', title: 'Red flag',
      build: () => ({ header: R, hframes: [R, ['RED FLAG', ...num(toGo - 5)]], frames: [board(R), order(mid)], ms: 2200,
        caption: 'The race is stopped: the whole board turns red, then the order comes back under RED FLAG.' }) },
    finish: { g: 'flags', label: 'Finish', title: 'White flag, checkered flag, winner',
      build: () => {
        const W = ['WHITE FLAG', ...num(1)], C = ['CHECKERED FLAG', '', ''], V = ['WINNER', '', ''];
        const top = order(final); top[0] = [winner, '', '#trophy'];
        return { header: W, hframes: [W, C, C, V], frames: [order(final), checker(bodyRows, 0), checker(bodyRows, 1), top], still: 3, ms: 1600,
          caption: 'One lap to go under the white flag, a checker of white flaps for the finish, then the winner with the trophy over the finishing order.' };
      } },
  };
}

export { fill, pad };
