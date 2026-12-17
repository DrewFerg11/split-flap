// Mockup symbols for the icon drum: plain line drawings.
const S = (body, extra = '') => '<svg viewBox="0 0 24 24" fill="none" stroke="#f1eee6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + extra + '>' + body + '</svg>';
export const icons = {
  '#lock': S('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 018 0v3M12 14.5v2.5"/>'),
  '#unlock': S('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 017.6-1.7M12 14.5v2.5"/>'),
  '#door': S('<path d="M6 21V3.5h12V21M3.5 21h17"/><circle cx="14.8" cy="12.5" r=".9" fill="#f1eee6"/>'),
  '#garage': S('<path d="M3 20V9l9-5 9 5v11M6.5 20v-8h11v8M6.5 15h11M6.5 17.5h11"/>'),
  '#window': S('<rect x="4.5" y="3.5" width="15" height="17" rx="1"/><path d="M12 3.5v17M4.5 12h15"/>'),
  '#washer': S('<rect x="4.5" y="3" width="15" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M7.5 6h3M15.5 6h1"/>'),
  '#dishes': S('<circle cx="10" cy="12" r="6.5"/><circle cx="10" cy="12" r="3"/><path d="M19.5 4v16M17.5 4v4a2 2 0 004 0V4"/>'),
  '#bin': S('<path d="M5 7h14M9.5 7V4.5h5V7M6.5 7l1 13.5h9L17.5 7M10 10.5v7M14 10.5v7"/>'),
  '#sun': S('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'),
  '#battery': S('<rect x="3" y="7.5" width="16" height="9" rx="1.5"/><path d="M21 10.5v3M6 10.5v3M9 10.5v3M12 10.5v3"/>'),
  '#thermometer': S('<path d="M10 14.5V5a2 2 0 014 0v9.5a4 4 0 11-4 0z"/><path d="M12 9v7"/>'),
  '#drop': S('<path d="M12 3.5s6 6.8 6 11a6 6 0 01-12 0c0-4.2 6-11 6-11z"/>'),
  '#bell': S('<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15zM10 20.5a2 2 0 004 0"/>'),
  '#parcel': S('<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5L12 11.5l8.5-4M12 11.5v9M7.8 5.5l8.4 4"/>'),
  '#moon': S('<path d="M19 14.5A8 8 0 019.5 5a8 8 0 109.5 9.5z"/>'),
  '#check': S('<path d="M4.5 12.5l5 5L19.5 7"/>', ' stroke-width="2.4"'),
  '#warning': S('<path d="M12 3.5L21.5 20h-19zM12 9.5v5M12 17.3v.2"/>'),
};
