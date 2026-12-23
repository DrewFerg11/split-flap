// Turns the home board's flaps. Narrow flaps carry one letter and step forward through the alphabet to
// reach the next one; wide flaps carry a whole word and get there in one turn.
const LETTERS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Letters on a wide flap shrink once the word is longer than it can hold at full height (`fits`, in letters:
 *  a 200 mm flap by default, or the number in the flap's data-wide). */
export const wideScale = (text, fits = 10.5) => Math.min(1, fits / Math.max(1, text.length)).toFixed(3);

function half(text, scale, side) {
  const el = document.createElement('span');
  el.className = 'nb-half nb-' + side;
  const face = document.createElement('span');
  face.className = 'nb-face';
  face.style.setProperty('--k', scale);
  face.textContent = text;
  el.append(face);
  return el;
}

/** One turn: the top half falls, showing the next flap's bottom half on its back. */
export function turn(flap, text, ms) {
  const face = flap.querySelector(':scope > .nb-face');
  const old = face.textContent, oldScale = face.style.getPropertyValue('--k') || 1;
  const scale = flap.dataset.wide === undefined ? 1 : wideScale(text, Number(flap.dataset.wide) || undefined);
  const bottom = half(old, oldScale, 'bottom');
  const leaf = document.createElement('span');
  leaf.className = 'nb-leaf';
  leaf.append(half(old, oldScale, 'top'), half(text, scale, 'back'));
  face.textContent = text;
  face.style.setProperty('--k', scale);
  flap.append(bottom, leaf);
  const falling = leaf.animate([{ transform: 'rotateX(0)' }, { transform: 'rotateX(-180deg)' }],
    { duration: ms, easing: ms > 200 ? 'cubic-bezier(.45,.05,.75,.6)' : 'linear', fill: 'forwards' });
  return falling.finished.catch(() => {}).then(() => { bottom.remove(); leaf.remove(); });
}

async function spell(flap, letter) {
  let at = LETTERS.indexOf(flap.querySelector(':scope > .nb-face').textContent || ' ');
  const to = LETTERS.indexOf(letter);
  while (at !== to) {
    at = (at + 1) % LETTERS.length;
    await turn(flap, LETTERS[at], 62);
  }
}

export function mountNightBoard(root) {
  const letters = [...root.querySelectorAll('[data-letter]')], word = root.querySelector('[data-word]');
  const rows = [...root.querySelectorAll('[data-details]')].map((row) => ({
    row, flap: row.querySelector('[data-detail]'), words: JSON.parse(row.dataset.details), at: 0, busy: false,
  }));
  const messages = JSON.parse(root.dataset.messages);
  const button = root.querySelector('[data-pause]');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let message = 0, tick = 0, running = !still, seen = false, busy = false;

  const next = async (r) => {
    if (r.busy) return;
    r.busy = true;
    r.at = (r.at + 1) % r.words.length;
    await turn(r.flap, r.words[r.at], 420);
    r.busy = false;
  };
  if (still) { button.hidden = true; return; }

  // Pointing at a row turns its wide flap.
  for (const r of rows) r.row.addEventListener('pointerenter', () => next(r));

  const step = async () => {
    if (!running || !seen || document.hidden || busy) return;
    busy = true;
    if (tick % 2 === 0) {
      message = (message + 1) % messages.length;
      const [narrow, wide] = messages[message];
      await Promise.all([turn(word, wide, 480), ...letters.map((flap, i) => spell(flap, narrow[i] || ' '))]);
    } else await next(rows[((tick - 1) / 2) % rows.length]);
    tick++;
    busy = false;
  };
  button.hidden = false;
  button.addEventListener('click', () => {
    running = !running;
    button.setAttribute('aria-label', running ? 'Pause the board' : 'Play the board');
    button.toggleAttribute('data-paused', !running);
  });
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; }, { threshold: 0.3 }).observe(root);
  setInterval(step, 2300);
}
