import { CLUBS, EARLY, END, GAMES, FIXTURES, EUROPE } from './data.js';
import { icons } from '../premier-league/icons.js';
import flapSets from './flap-sets.generated.js';
import { loadDrums } from '../league/flaps.js';
import { COLOURS, TYPOGRAPHY, DISPLAY_OPTIONS, boardLayout, liveLayoutsNote } from '../league/board.js';
import { createFootballViews } from '../league/football.js';

// The league board with Ligue 1 flaps: a header plus one row per club.
export const bodyRows = CLUBS.length;
export const drums = loadDrums(flapSets, { colours: COLOURS, icons });
export const layout = boardLayout(bodyRows);

export const league = {
  name: "LIGUE 1", matchday: 'MATCHDAY', played: 34,
  data: { EARLY, END, GAMES, FIXTURES },
  zone(pos, season) {
    if (season === 'end' && pos === 1) return 'c:yellow';
    if (pos >= 1 && pos <= 4) return 'c:blue'; if (pos >= 5 && pos <= 5) return 'c:orange'; if (pos >= 6 && pos <= 6) return 'c:green'; if (pos >= 16 && pos <= 16) return 'c:white'; if (pos >= 17 && pos <= 18) return 'c:red';
    return '';
  },
  zones: "Champions League blue (1–4), Europa orange (5), Conference green (6), the relegation play-off white (16), relegation red (17–18), and the champions (1st) in yellow at the end of the season.",
  cup: { name: "COUPE DE FRANCE", final: "COUPE DE FRANCE FINAL", title: "Coupe de France", short: "Coupe" },
  europe: EUROPE,
  flag: {"name": "French", "colours": ["blue", "white", "red"], "vertical": true},
};

export const app = {
  id: 'ligue-1',
  description: 'A header plus ' + bodyRows + ' club rows, at the real modules’ proportions. All numbers are invented samples. Each module can show only its printed flaps and turns forward through its drum.',
  drums, layout, colours: COLOURS, icons, stepMs: 35, typography: TYPOGRAPHY,
  defaults: { view: 'pts', season: 'early', clock: '24', zoom: 'fit', anim: 'on', marks: 'on' },
  groups: [['stand', 'Standings'], ['live', 'Matchday'], ['cups', 'Cups, Europe'], ['other', 'Other'], ['pat', 'Colour patterns']],
  options: [
    { id: 'season', label: 'Samples', values: [['early', 'Early season'], ['end', 'End of season']] },
    { id: 'clock', label: 'Kick-off times', values: [['24', '24-hour local'], ['12', '12-hour US Eastern']] },
    ...DISPLAY_OPTIONS,
  ],
  createViews: (state) => createFootballViews(state, bodyRows, league),
  notes: [
    liveLayoutsNote(bodyRows),
    {
      title: 'Planned flap sets',
      text: 'The same layout as the Premier League sets: 18 clubs, the match states, days and Europa/Conference rows on the main name drum; the league, cup, European rounds and stat labels on the header name drum; the Premier League digit sets with the league-logo slot open. Club names are the 2025–26 season\'s. Motion is illustrative, not a calibrated motor-speed simulation.',
    },
  ],
};
