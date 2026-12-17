import { loadDrums as loadLeagueDrums } from '../league/flaps.js';

// The league board's drum loader, with the PL lion symbol drawn by the demo's #lion placeholder.
export const loadDrums = (source, options) => loadLeagueDrums(source, { symbols: { 'pl-lion': 'lion' }, ...options });
