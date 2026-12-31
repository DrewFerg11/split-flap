// Translate application flap-set JSON into the shared renderer's token format.
// The league board has four drums: main name and digit, and the header row's name and digit.
export const LEAGUE_DRUMS = [['name', 'name', 'Main name'], ['digit', 'digit', 'Main digit'],
  ['header_name', 'hname', 'Header name'], ['header_digit', 'hdigit', 'Header digit']];

// symbols: JSON symbol id -> icon name, where they differ (e.g. 'pl-lion' -> 'lion').
// wildcards: per JSON drum key, the icon names for its `wildcard` symbols, in order.
export function loadDrums(source, { colours, icons, wildcards = {}, symbols = {}, drums = LEAGUE_DRUMS }) {
  if (!Number.isInteger(source.flaps) || source.flaps < 1) throw new Error('Invalid flap count');
  return Object.fromEntries(drums.map(([key, id, label]) => {
    const entries = source.drums?.[key];
    if (!Array.isArray(entries) || entries.length !== source.flaps) throw new Error('Invalid drum: ' + key);
    let wildcard = 0;
    const flaps = entries.map((entry) => {
      switch (entry.kind) {
        case 'blank': return '';
        case 'open': return '@open';
        case 'divider': return '|divider';
        case 'text':
          if (typeof entry.text === 'string' && entry.text.length) return entry.text;
          break;
        case 'colour':
          if (Object.hasOwn(colours, entry.colour)) return 'c:' + entry.colour;
          break;
        case 'symbol': {
          const symbol = entry.symbol === 'wildcard' ? wildcards[key]?.[wildcard++] : symbols[entry.symbol] ?? entry.symbol;
          if (Object.hasOwn(icons, '#' + symbol)) return '#' + symbol;
          break;
        }
      }
      throw new Error('Unsupported flap in ' + key + ': ' + JSON.stringify(entry));
    });
    return [id, { label, flaps }];
  }));
}
