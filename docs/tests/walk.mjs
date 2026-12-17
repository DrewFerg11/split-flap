// Walk a drum forward through a sequence of targets the way the firmware will: from its current position to
// the nearest copy of each target ahead of it. Returns the flaps turned for each target (0 if already there).
export function walk(flaps, targets, start = 0) {
  let position = start;
  return targets.map((target) => {
    for (let turn = 0; turn < flaps.length; turn++) {
      if (flaps[(position + turn) % flaps.length] === target) {
        position = (position + turn) % flaps.length;
        return turn;
      }
    }
    throw new Error('Not on the drum: ' + target);
  });
}

// How many times each turn size happens: { 1: 47, 5: 1 }.
export const tally = (turns) => turns.reduce((counts, t) => ({ ...counts, [t]: (counts[t] || 0) + 1 }), {});
