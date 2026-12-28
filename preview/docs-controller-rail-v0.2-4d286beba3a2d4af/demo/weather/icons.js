// Mockup symbols for the icon drum: plain line drawings.
const S = (body, extra = '') => '<svg viewBox="0 0 24 24" fill="none" stroke="#f1eee6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + extra + '>' + body + '</svg>';
const CLOUD = 'M7 18.5h10a4 4 0 00.4-8 5.5 5.5 0 00-10.6 1.2A3.4 3.4 0 007 18.5z';
const LOW = 'M7 14.5h10a3.5 3.5 0 00.3-7 5 5 0 00-9.6 1A3 3 0 007 14.5z';
export const icons = {
  '#sun': S('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'),
  '#moon': S('<path d="M19 14.5A8 8 0 019.5 5a8 8 0 109.5 9.5z"/>'),
  '#partly-cloudy': S('<circle cx="9" cy="8.5" r="3.2"/><path d="M9 2.5v1.3M3 8.5h1.3M4.8 4.3l.9.9M13.2 4.3l-.9.9"/><path d="' + CLOUD + '"/>'),
  '#cloud': S('<path d="' + CLOUD + '"/>'),
  '#fog': S('<path d="M4 9h16M3 13h18M5 17h14M7 21h10"/>'),
  '#rain': S('<path d="' + LOW + '"/><path d="M8.5 17.5l-1 2.5M12.5 17.5l-1 2.5M16.5 17.5l-1 2.5"/>'),
  '#storm': S('<path d="' + LOW + '"/><path d="M12.5 15.5l-2.5 3.5h3l-2 3.5"/>'),
  '#snow': S('<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 1.5 2-1.5M10 19.5l2-1.5 2 1.5"/>'),
  '#sleet': S('<path d="' + LOW + '"/><path d="M8.5 17.5l-1 2.5M15.5 17.5l-1 2.5"/><circle cx="12" cy="19" r=".8" fill="#f1eee6"/>'),
  '#wind': S('<path d="M3 9h11a2.5 2.5 0 10-2.5-2.5M3 13h15a2.5 2.5 0 11-2.5 2.5M3 17h7"/>'),
  '#hot': S('<path d="M10 14.5V5a2 2 0 014 0v9.5a4 4 0 11-4 0z"/><path d="M12 8.5v7.5M17.5 5.5h3M17.5 9h2"/>'),
  '#warning': S('<path d="M12 3.5L21.5 20h-19zM12 9.5v5M12 17.3v.2"/>'),
};
