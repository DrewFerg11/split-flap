// The Why page's small figures: see WhyFigure.astro.
import { MODULE_SIZES } from './module-data.js';
import { turn } from './night-board.js';

// The widths on show, in units, each with the words on its flaps, in pairs that make three rows of seven units.
// `built` ones are built and tested; the rest are in test.
export const WIDTHS = [
  { n: 1, built: true, words: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], every: 1 },
  { n: 6, words: ['EUROPA LEAGUE', 'KITCHEN', 'HAPPY BIRTHDAY', 'GOOD MORNING'], every: 4 },
  { n: 2, words: ['24', '25', '26', '27'], every: 2 },
  { n: 5, words: ['LONDON', 'ARRIVED', 'DINNER', 'THURSDAY'], every: 3 },
  { n: 3, words: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], every: 3 },
  { n: 4, words: ['ON TIME', 'LATE', 'SUNNY', 'GOAL'], every: 4 },
];
/** How many letters a flap of `n` units holds at full height. */
export const fits = (n) => (MODULE_SIZES[n - 1].flap / MODULE_SIZES[0].flap) * 1.75;

// Each row lists its modules as [units, text]. Every layout is made from the same set of modules.
export const LAYOUTS = [
  { name: 'A departures board', rows: [
    [[2, '09'], [2, '15'], [5, 'LONDON'], [1, '2'], [4, 'ON TIME']],
    [[2, '09'], [2, '30'], [5, 'OXFORD'], [1, '5'], [4, 'LATE']],
    [[2, '09'], [2, '48'], [5, 'BATH'], [1, '1'], [4, 'ON TIME']]] },
  { name: 'A scoreboard', rows: [
    [[5, 'HOME'], [1, '2']],
    [[5, 'AWAY'], [1, '1']],
    [[4, '2ND HALF'], [2, '67']]] },
  { name: 'A family calendar', rows: [
    [[5, 'THURSDAY'], [2, '24'], [4, 'DEC']],
    [[2, '7'], [2, 'PM'], [5, 'DINNER'], [2, '']],
    [[4, 'SUNNY'], [2, '21'], [5, 'NO RAIN']]] },
];
/** What the controller looks after, each on a flap of its own. */
export const CONTROLLER = [
  { name: 'Firmware', words: ['UP TO DATE', 'NEW VERSION', 'INSTALLING'] },
  { name: 'League app', words: ['KICK OFF', 'GOAL', 'HALF TIME', 'FULL TIME'] },
  { name: 'Home Assistant', words: ['DOOR LOCKED', 'LIGHTS OFF', 'WASH DONE'] },
];
export const COLUMNS = 14;
const SET = { 1: 3, 2: 6, 4: 3, 5: 3 };

/** Where each module of the set goes in a layout, in units and rows; the spare ones fade out.
 *  @returns {{ x: number, y: number, n: number, text: string, on: boolean }[]} */
export function place(layout) {
  /** @type {Record<string, any[]>} */
  const by = Object.fromEntries(Object.keys(SET).map((n) => [n, []]));
  layout.rows.forEach((row, y) => {
    let x = (COLUMNS - row.reduce((sum, [n]) => sum + n, 0)) / 2;
    for (const [n, text] of row) { by[n].push({ x, y, n, text, on: true }); x += n; }
  });
  for (const [n, count] of Object.entries(SET)) {
    while (by[n].length < count) by[n].push({ x: (COLUMNS - n) / 2, y: 1, n: Number(n), text: '', on: false });
  }
  return Object.values(by).flat();
}

const text = (flap) => flap.querySelector(':scope > .nb-face').textContent;
const change = (flap, to, ms) => (text(flap) === to ? Promise.resolve() : turn(flap, to, ms));

// Each figure is a loop of steps. `wait` resolves after that long on screen and unpaused.
const FIGURES = {
  async widths(root, wait) {
    const flaps = [...root.querySelectorAll('[data-width]')];
    for (let i = 1; ; i++) {
      await wait(800);
      await Promise.all(WIDTHS.map(({ words, every, n }, k) => (i % every ? null : turn(flaps[k], words[(i / every) % words.length], 240 + n * 30))));
    }
  },

  async layouts(root, wait) {
    const modules = [...root.querySelectorAll('[data-module]')], name = root.querySelector('[data-name]');
    for (let i = 1; ; i++) {
      await wait(2600);
      const layout = LAYOUTS[i % LAYOUTS.length];
      place(layout).forEach((m, k) => {
        modules[k].style.setProperty('--x', m.x);
        modules[k].style.setProperty('--y', m.y);
        modules[k].style.opacity = m.on ? 1 : 0;
      });
      await wait(950);
      name.textContent = layout.name;
      await Promise.all(place(layout).map((m, k) => change(modules[k], m.text, 380)));
    }
  },

  async motor(root, wait) {
    const drum = root.querySelector('[data-drum]'), count = root.querySelector('[data-count]'), state = root.querySelector('[data-state]');
    const spokes = [...root.querySelectorAll('[data-spoke]')];
    const face = count.querySelector('.nb-face');
    let at = 17; // counted from the magnet, which is flap 1's
    const show = () => {
      // Spokes lean forward by 0.5 rad, so flap n's tip is at the pointer after turning back by both.
      drum.setAttribute('transform', `rotate(${-(at * 360) / 52 - (0.5 * 180) / Math.PI})`);
      spokes.forEach((s, i) => s.toggleAttribute('data-on', i === at % 52));
      face.textContent = String((at % 52) + 1);
    };
    show();
    for (let i = 0; ; i++) {
      const target = [52, 91, 104, 121][i % 4];
      if (i && i % 4 === 0) at -= 104;
      await wait(1500);
      state.textContent = target % 52 ? 'Counting to flap ' + ((target % 52) + 1) : 'Looking for the magnet';
      while (at < target) { await wait(45); at++; show(); }
      state.textContent = target % 52 ? 'Stopped at flap ' + ((target % 52) + 1) : 'Magnet found: flap 1';
    }
  },

  async updates(root, wait) {
    const flaps = [...root.querySelectorAll('[data-job]')], at = flaps.map(() => 0);
    for (let i = 0; ; i++) {
      await wait(1100);
      const k = i % flaps.length, { words } = CONTROLLER[k];
      at[k] = (at[k] + 1) % words.length;
      await turn(flaps[k], words[at[k]], 400);
    }
  },

  async controllers(root, wait) {
    // Once only: the boards fill in, one module after another.
    root.setAttribute('data-armed', '');
    await wait(300);
    for (const board of root.querySelectorAll('.wf-mini')) {
      const cells = [...board.querySelectorAll('i')];
      cells.forEach((cell, i) => { cell.style.transitionDelay = Math.round((i / cells.length) * 1400) + 'ms'; });
    }
    root.setAttribute('data-run', '');
  },

  async numbering(root, wait) {
    const flaps = [...root.querySelectorAll('[data-number]')], wires = [...root.querySelectorAll('[data-wire]')];
    for (;;) {
      await wait(2400);
      wires.forEach((w) => w.removeAttribute('data-on'));
      await Promise.all(flaps.map((f) => change(f, '', 260)));
      await wait(600);
      for (let i = 0; i < flaps.length; i++) {
        wires[i].setAttribute('data-on', '');
        await wait(160);
        await turn(flaps[i], String(i + 1), 300);
      }
    }
  },
};

export function mountWhyFigure(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // the still says it already
  const button = root.querySelector('[data-pause]');
  let paused = false, seen = false, started = false;
  const wait = (ms) => new Promise((resolve) => {
    let left = ms, last = performance.now();
    const tick = (now) => {
      if (seen && !paused) left -= now - last;
      last = now;
      if (left <= 0) resolve(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  if (button) {
    button.hidden = false;
    button.addEventListener('click', () => {
      paused = !paused;
      button.toggleAttribute('data-paused', paused);
      button.setAttribute('aria-label', paused ? 'Play the animation' : 'Pause the animation');
    });
  }
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen && !started) { started = true; FIGURES[root.dataset.whyFigure](root, wait); }
  }, { threshold: 0.4 }).observe(root);
}
