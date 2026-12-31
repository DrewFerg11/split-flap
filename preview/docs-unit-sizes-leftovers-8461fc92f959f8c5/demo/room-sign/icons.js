// Mockup symbols for the icon drum: plain line drawings.
const S = (body, extra = '') => '<svg viewBox="0 0 24 24" fill="none" stroke="#f1eee6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + extra + '>' + body + '</svg>';
export const icons = {
  '#check': S('<path d="M4.5 12.5l5 5L19.5 7"/>', ' stroke-width="2.4"'),
  '#hand': S('<path d="M8 12V6.5a1.5 1.5 0 013 0V11M11 10.5V5a1.5 1.5 0 013 0v5.5M14 10V6.5a1.5 1.5 0 013 0V14a6 6 0 01-6 6h-.5a5.5 5.5 0 01-4.4-2.2L4 14.6a1.6 1.6 0 012.4-2L8 14"/>'),
  '#phone': S('<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 006 6l1.5-2 4 1.5v3a2 2 0 01-2 2A16 16 0 014.5 5.5a2 2 0 012-2z"/>'),
  '#mic': S('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21M8.5 21h7"/>'),
  '#people': S('<circle cx="8.5" cy="8" r="3"/><circle cx="16" cy="9" r="2.5"/><path d="M3 19a5.5 5.5 0 0111 0M13.5 19a4.5 4.5 0 017.5-3.2"/>'),
  '#headphones': S('<path d="M4 15v-3a8 8 0 0116 0v3"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/>'),
  '#clock': S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'),
  '#coffee': S('<path d="M5 9h11v5a5 5 0 01-5 5h-1a5 5 0 01-5-5z"/><path d="M16 10.5h1.5a2.5 2.5 0 010 5H16M8 3.5c0 1.5 1.5 1.5 1.5 3M11.5 3.5c0 1.5 1.5 1.5 1.5 3"/>'),
  '#sun': S('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'),
  '#house': S('<path d="M3.5 11.5L12 4l8.5 7.5M6 10v9.5h12V10M10 19.5V14h4v5.5"/>'),
  '#moon': S('<path d="M19 14.5A8 8 0 019.5 5a8 8 0 109.5 9.5z"/>'),
  '#star': '<svg viewBox="0 0 24 24"><path fill="#f1eee6" d="M12 2.2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17.1l-6.1 3.5 1.5-6.8L2.2 9.2l6.9-.7z"/></svg>',
};
