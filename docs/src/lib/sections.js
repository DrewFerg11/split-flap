// The site's areas, as the home board lists them. They are the project's four kinds of release, and each
// has the hue its release announcements use (tools/release/announce.py), softened for the site.
export const SECTIONS = [
  { id: 'hardware', n: '1', title: 'Hardware', detail: ['1U to 6U', 'See inside', 'Step by step'], href: 'guide/module/', label: 'Hardware: look inside a module, then see it go together' },
  { id: 'boards', n: '2', title: 'Boards', detail: ['One per module', 'Controllers'], href: 'guide/boards/', label: 'Boards: the module board and the controllers' },
  { id: 'firmware', n: '3', title: 'Firmware', detail: ['Web install', 'Over Wi-Fi'], href: 'guide/firmware/', label: 'Firmware: install it from your browser' },
  { id: 'apps', n: '4', title: 'Apps', detail: ['Premier League', 'Departures', 'Calendar', 'Golf'], href: 'demo/', label: 'Apps: try the demos on screen' },
];
/** Pages about the project as a whole: no number, and not on the board. */
export const PROJECT = { id: 'project', n: '', title: 'Project', href: 'guide/overview/' };
/** Whole displays, planned and built. Not a kind of release, so no number, and not on the board. */
export const BUILDS = { id: 'builds', n: '', title: 'Builds', href: 'guide/premier-league-board/' };

/** The area a page belongs to, from its address inside the site. */
export function sectionOf(path) {
  if (/^\/?demo(\/|$)/.test(path)) return SECTIONS[3];
  if (/^\/?guide\/firmware/.test(path)) return SECTIONS[2];
  if (/^\/?guide\/boards/.test(path)) return SECTIONS[1];
  if (/^\/?guide\/(module|assemble|planner)/.test(path)) return SECTIONS[0];
  if (/^\/?guide\/premier-league-board/.test(path)) return BUILDS;
  if (/^\/?guide\//.test(path)) return PROJECT;
}
