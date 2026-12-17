// Moon pictures for the moon drum, northern hemisphere (the waxing moon lit on the right), plus nothing else.
const DARK = '#3a3e47', LIT = '#f1eee6';
const moon = lit => '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="' + DARK + '"/>' +
  (lit ? '<path fill="' + LIT + '" d="' + lit + '"/>' : '') + '<circle cx="12" cy="12" r="9" fill="none" stroke="' + LIT + '" stroke-width=".6"/></svg>';
export const icons = {
  '#moon-new': moon(''),
  '#moon-waxing-crescent': moon('M12 3A9 9 0 0 1 12 21A5 9 0 0 0 12 3Z'),
  '#moon-first-quarter': moon('M12 3A9 9 0 0 1 12 21Z'),
  '#moon-waxing-gibbous': moon('M12 3A9 9 0 0 1 12 21A5 9 0 0 1 12 3Z'),
  '#moon-full': moon('M12 3A9 9 0 0 1 12 21A9 9 0 0 1 12 3Z'),
  '#moon-waning-gibbous': moon('M12 3A9 9 0 0 0 12 21A5 9 0 0 0 12 3Z'),
  '#moon-last-quarter': moon('M12 3A9 9 0 0 0 12 21Z'),
  '#moon-waning-crescent': moon('M12 3A9 9 0 0 0 12 21A5 9 0 0 1 12 3Z'),
};
