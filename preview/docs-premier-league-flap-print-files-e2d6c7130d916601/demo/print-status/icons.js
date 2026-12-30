// Mockup symbols for the icon drum: plain line drawings, no printer brand.
const S = (body, extra = '') => '<svg viewBox="0 0 24 24" fill="none" stroke="#f1eee6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + extra + '>' + body + '</svg>';
export const icons = {
  '#printer': S('<path d="M4 3.5h16v17H4zM4 8h16M9 8v4h6V8M7.5 17.5h9"/><path d="M12 12v2.5" stroke-width="1.4"/>'),
  '#thermometer': S('<path d="M10 14.5V5a2 2 0 014 0v9.5a4 4 0 11-4 0z"/><path d="M12 9v7" stroke-width="2.4"/>'),
  '#nozzle': S('<path d="M7 3.5h10v6H7zM9 9.5h6l-2 5h-2zM12 14.5v2M6 20.5h12"/>'),
  '#pause': S('<path d="M9 5.5v13M15 5.5v13" stroke-width="3"/>'),
  '#warning': S('<path d="M12 3.5l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5v.1" stroke-width="2.2"/>'),
  '#cross': S('<path d="M6 6l12 12M18 6L6 18" stroke-width="2.6"/>'),
  '#snowflake': S('<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>'),
  '#check': S('<path d="M4.5 12.5l5 5L19.5 7"/>', ' stroke-width="2.4"'),
  '#hand': S('<path d="M8 12V6.5a1.5 1.5 0 013 0V11M11 10.5V5a1.5 1.5 0 013 0v5.5M14 10V6.5a1.5 1.5 0 013 0V14a6 6 0 01-6 6h-.5a5.5 5.5 0 01-4.4-2.2L4 14.6a1.6 1.6 0 012.4-2L8 14"/>'),
  '#clock': S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'),
  '#magnifier': S('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>'),
  '#hourglass': S('<path d="M6.5 3.5h11M6.5 20.5h11M8 3.5c0 5 8 5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5-8 8.5s8 3.5 8 8.5"/>'),
};
