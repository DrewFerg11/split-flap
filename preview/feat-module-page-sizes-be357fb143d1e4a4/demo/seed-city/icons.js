// The twelve Seed City scenes: line drawings across the whole 5U face (viewBox 200 × 42, scaled to fit, ground at 37).
// Stand-ins for the final artwork, drawn for this project.
const INK = '#f1eee6';
// Cropped to the drawing (x 46–154) and sized by height, so each scene fills the flap from top to bottom.
const svg = body => '<svg viewBox="46 0 108 42" style="width:auto;height:96%" fill="none" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M8 37h184" stroke-width=".8"/>' + body + '</svg>';
const leaf = (x, y, dir) => `<path d="M${x} ${y}q${6 * dir} -4 ${10 * dir} 0q${-4 * dir} 4 ${-10 * dir} 0z" fill="${INK}"/>`;
const tower = (x, base, h, w = 4) => `<path d="M${x} ${base}v${-h}h${w}v${h}"/>` +
  Array.from({ length: Math.floor(h / 4) - 1 }, (_, i) => `<path d="M${x + 1.2} ${base - 3 - i * 4}h${w - 2.4}" stroke-width=".7"/>`).join('');
const canopy = '<ellipse cx="100" cy="20" rx="34" ry="12"/>';
const trunk = '<path d="M98 37V28M102 37V28"/><path d="M98 28l-10-5M102 28l10-5" stroke-width=".9"/>';

export const icons = {
  '#scene-seed': svg('<ellipse cx="100" cy="34.5" rx="3.2" ry="2.2" fill="' + INK + '"/><path d="M96 37.5q4 2 8 0" stroke-width=".7"/>'),
  '#scene-sprout': svg('<ellipse cx="100" cy="35" rx="2.6" ry="1.8" fill="' + INK + '"/><path d="M100 34V24"/>' + leaf(100, 26, 1) + leaf(100, 29, -1)),
  '#scene-roots': svg('<path d="M100 37V14"/><path d="M100 37q-6 2-12 4M100 37q5 2 11 4M100 37v4" stroke-width=".8"/>' +
    leaf(100, 16, 1) + leaf(100, 20, -1) + leaf(100, 25, 1)),
  '#scene-stem-stairs': svg('<path d="M100 37V5"/><path d="M100 32h5v-4h5M100 22h-5v-4h-5M100 12h5v-4h5" stroke-width=".9"/>' +
    leaf(100, 6, 1) + leaf(100, 9, -1)),
  '#scene-ladder-tree': svg('<path d="M97 37V8M103 37V8"/>' +
    Array.from({ length: 7 }, (_, i) => `<path d="M97 ${33 - i * 4}h6" stroke-width=".8"/>`).join('') +
    '<path d="M97 14l-14-6M103 12l15-6M97 22l-10-3" stroke-width=".9"/>' + leaf(83, 8, -1) + leaf(118, 6, 1)),
  '#scene-window-tree': svg(trunk + canopy + [84, 94, 104, 114].map(x => `<rect x="${x}" y="17" width="4" height="5" stroke-width=".8"/>`).join('')),
  '#scene-tree-house': svg(trunk + canopy + '<path d="M90 21h14v-8l-7-5-7 5z" fill="#1b1d22"/><rect x="95" y="15" width="4" height="6" stroke-width=".8"/>'),
  '#scene-roof-garden': svg(trunk + canopy + '<path d="M86 10h12v-6h-12zM102 10h14v-8h-14z"/>' +
    '<path d="M88 4q1-3 2 0M93 4q1-3 2 0M105 2q1-3 2 0M111 2q1-3 2 0" stroke-width=".8"/>'),
  '#scene-branch-towers': svg(trunk + canopy + tower(84, 12, 8) + tower(98, 9, 9) + tower(112, 12, 7)),
  '#scene-tree-city': svg(trunk + canopy + tower(74, 17, 10) + tower(80, 12, 9) + tower(87, 9, 8, 5) + tower(94, 9, 8) +
    tower(100, 8, 8, 5) + tower(107, 9, 7) + tower(113, 12, 9) + tower(120, 17, 10)),
  '#scene-falling-city': svg(trunk + '<ellipse cx="100" cy="22" rx="30" ry="9" stroke-dasharray="3 2"/>' +
    '<g transform="rotate(-12 86 14)">' + tower(84, 15, 8) + '</g><g transform="rotate(9 112 14)">' + tower(110, 15, 8) + '</g>' +
    [[60, 20, 1], [70, 30, -1], [136, 18, 1], [146, 29, -1], [52, 33, 1], [150, 34, 1]].map(([x, y, d]) => leaf(x, y, d)).join('')),
  '#scene-seed-fall': svg('<path d="M98 37V24M102 37V24M98 24l-12-8M102 24l12-8M100 24v-10" stroke-width="1"/>' +
    '<ellipse cx="124" cy="27" rx="2.6" ry="1.8" fill="' + INK + '"/><path d="M120 18l2 5M126 17l-1 5M123 15v5" stroke-width=".6"/>'),
};
