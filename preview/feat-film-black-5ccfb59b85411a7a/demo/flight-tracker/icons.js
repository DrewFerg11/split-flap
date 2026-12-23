// Aircraft cards for the 200 mm drum: a plan-view silhouette (nose to the right) and the type code.
// Generic shapes drawn for this project, not traced from any aircraft drawing.
const INK = '#f1eee6';
const card = (shape, label) => '<svg class="wide" viewBox="0 0 200 42">' +
  '<g fill="' + INK + '" stroke="' + INK + '" stroke-width=".6" stroke-linejoin="round">' + shape + '</g>' +
  '<text x="190" y="31" text-anchor="end" font-family="League Gothic, sans-serif" font-size="27" fill="' + INK + '">' + label + '</text></svg>';

// A fixed-wing aircraft seen from below. len: fuselage length; span: half span; sweep: how far the wing tip
// sits behind the root; engines: wing engine positions as fractions of the half span; rear: engines on the tail.
function plane({ x = 12, y = 21, len = 92, w = 4.4, span = 16, sweep = 12, chord = 11, tip = 4, tail = 7, engines = [], props = false, rear = false, tTail = false }) {
  const xw = x + len * 0.42, nose = x + len;
  let d = `M${x} ${y - w / 2}H${nose - 7}Q${nose} ${y} ${nose - 7} ${y + w / 2}H${x}Z`;
  for (const s of [-1, 1]) {
    d += `M${xw + chord} ${y + s * w / 2}L${xw + chord - sweep} ${y + s * span}L${xw + chord - sweep - tip} ${y + s * span}L${xw} ${y + s * w / 2}Z`;
    const tx = tTail ? x + 1 : x + 2;
    d += `M${tx + 11} ${y + s * w / 2}L${tx + 5} ${y + s * tail}L${tx + 1} ${y + s * tail}L${tx} ${y + s * w / 2}Z`;
  }
  let extra = '';
  for (const e of engines) for (const s of [-1, 1]) {
    const ex = xw + chord - sweep * e, ey = y + s * span * e;
    extra += props ? `<rect x="${ex - 3}" y="${ey - 1.2}" width="6" height="2.4"/><path d="M${ex + 3.5} ${ey - 4}v8" stroke-width="1"/>`
      : `<rect x="${ex - 4}" y="${ey - 1.4}" width="8" height="2.8" rx="1.2"/>`;
  }
  if (rear) for (const s of [-1, 1]) extra += `<rect x="${x + 14}" y="${y + s * 4 - 1.4}" width="8" height="2.8" rx="1.2"/>`;
  if (props && engines.length === 0) extra += `<path d="M${nose + 1} ${y - 5}v10" stroke-width="1"/>`;
  return `<path d="${d}"/>` + extra;
}

const SHAPES = {
  narrowbody: plane({ engines: [0.38] }),
  widebody: plane({ len: 100, w: 5.6, span: 18, sweep: 15, chord: 14, tail: 8, engines: [0.36] }),
  'four-engine': plane({ len: 104, w: 6, span: 18, sweep: 16, chord: 14, tail: 8, engines: [0.32, 0.62] }),
  'regional-jet': plane({ len: 78, w: 3.8, span: 13, sweep: 7, chord: 8, tail: 6, rear: true, tTail: true }),
  turboprop: plane({ len: 78, w: 3.8, span: 16, sweep: 0, chord: 7, tip: 5, tail: 6, engines: [0.36], props: true, tTail: true }),
  'business-jet': plane({ len: 62, w: 3.4, span: 11, sweep: 7, chord: 7, tail: 5, rear: true, tTail: true }),
  'light-aircraft': plane({ len: 52, w: 3.6, span: 15, sweep: 0, chord: 6, tip: 6, tail: 5, props: true }),
  helicopter: '<ellipse cx="64" cy="21" rx="9" ry="5"/><path d="M55 20.2H22v1.6H55z"/><path d="M22 17v8" stroke-width="1.4"/>' +
    '<circle cx="64" cy="21" r="17" fill="none" stroke-dasharray="4 3"/>',
  unknown: '<text x="60" y="33" text-anchor="middle" font-family="League Gothic, sans-serif" font-size="34" stroke="none">?</text>',
  'clear-sky': '<path d="M52 27h22a5 5 0 000-10 7 7 0 00-13-2 5 5 0 00-9 5 4 4 0 000 7z" fill="none" stroke-width="1.2"/>',
};

const TYPES = {
  narrowbody: ['A320', 'A321', 'B737', 'B738', 'B739'], widebody: ['B77W', 'B789', 'A350', 'A330', 'B763'],
  'four-engine': ['B744', 'B748'], 'regional-jet': ['E175', 'CRJ9', 'CRJ7'], turboprop: ['DH8D', 'AT76'],
  'business-jet': ['C680', 'GLF5'], 'light-aircraft': ['C172', 'PA28'], helicopter: ['H60', 'EC35'],
  unknown: ['UNKNOWN'], 'clear-sky': ['CLEAR SKY'],
};

export const icons = Object.fromEntries(Object.entries(TYPES).flatMap(([shape, types]) =>
  types.map(type => ['#' + shape + '-' + type.toLowerCase().replace(/ /g, '-'), card(SHAPES[shape], type)])));
