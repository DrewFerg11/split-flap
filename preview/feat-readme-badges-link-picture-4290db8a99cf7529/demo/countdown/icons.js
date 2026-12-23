// Mockup symbols for the icon drum: plain line drawings.
const S = (body, extra = '') => '<svg viewBox="0 0 24 24" fill="none" stroke="#f1eee6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + extra + '>' + body + '</svg>';
export const icons = {
  '#headphones': S('<path d="M4 15v-3a8 8 0 0116 0v3"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/>'),
  '#bell': S('<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15zM10 20.5a2 2 0 004 0"/>'),
  '#coffee': S('<path d="M5 9h11v5a5 5 0 01-5 5h-1a5 5 0 01-5-5z"/><path d="M16 10.5h1.5a2.5 2.5 0 010 5H16M8 3.5c0 1.5 1.5 1.5 1.5 3M11.5 3.5c0 1.5 1.5 1.5 1.5 3"/>'),
  '#plane': S('<path d="M10.5 3.5h1.5l3.5 7h4a1.5 1.5 0 010 3h-4l-3.5 7h-1.5l1.5-7H8l-1.5 2H4.5l1-3.5-1-3.5h2L8 10.5h4z"/>'),
  '#cake': S('<path d="M4.5 20.5h15v-8h-15zM4.5 15.5c2 1.5 3.5 1.5 5 0s3.5-1.5 5 0 3.5 1.5 5 0M12 12.5v-4M12 4.5v.5"/>'),
  '#star': '<svg viewBox="0 0 24 24"><path fill="#f1eee6" d="M12 2.2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17.1l-6.1 3.5 1.5-6.8L2.2 9.2l6.9-.7z"/></svg>',
  '#ball': S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l4 3-1.5 4.5h-5L8 10.5zM12 3.5v4M16 10.5l4-1.5M14.5 15l2.5 3.5M9.5 15L7 18.5M8 10.5L4 9"/>'),
  '#heart': S('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.4 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"/>'),
  '#house': S('<path d="M3.5 11.5L12 4l8.5 7.5M6 10v9.5h12V10M10 19.5V14h4v5.5"/>'),
  '#rocket': S('<path d="M12 2.5c3 2.5 4.5 6 4.5 10l-2 3h-5l-2-3c0-4 1.5-7.5 4.5-10zM9.5 15.5l-3 3 .5-4.5M14.5 15.5l3 3-.5-4.5M12 18v3"/><circle cx="12" cy="9.5" r="1.5"/>'),
  '#gift': S('<path d="M4 10h16v3H4zM5.5 13v7.5h13V13M12 10v10.5M12 10c-1.5-3-5-4-5-1.5S10 10 12 10zM12 10c1.5-3 5-4 5-1.5S14 10 12 10z"/>'),
  '#calendar': S('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
};
