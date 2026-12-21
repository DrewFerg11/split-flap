// How far the modules turn through a sequence of whole-board frames, starting from home, the way the firmware
// will walk them: each module goes forward to the nearest copy of its target. A target not on the drum holds
// the module where it is. Returns, per frame, the modules that moved, the flaps turned in all, and the longest.
export function travel(frames, layout, drums) {
  const modules = layout.rows.flatMap((row, r) => row.modules.map((module, c) => {
    const flaps = drums[module.drum].flaps;
    return { r, c, flaps, at: Math.max(0, flaps.indexOf('')) };
  }));
  return frames.map((frame) => {
    let moved = 0, total = 0, longest = 0;
    for (const module of modules) {
      const target = frame[module.r]?.[module.c] ?? '';
      const steps = module.flaps.findIndex((_, s) => module.flaps[(module.at + s) % module.flaps.length] === target);
      if (steps <= 0) continue;
      module.at = (module.at + steps) % module.flaps.length;
      moved++; total += steps; longest = Math.max(longest, steps);
    }
    return { moved, total, longest };
  });
}
