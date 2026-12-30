import { app as full } from "./config.js";
import { MY_TEAM, DIVISIONS, RECORDS, GAMES, SCHEDULE, RESULTS } from "./data.js";
import { kickoff, starMyTeam } from "./views.js";
import { boardLayout } from "../league/board.js";
import { BLANK, team, pad as padTo, bigScore, gameBlock, scoreWave, rainbow, finishViews } from "../league/views.js";
// The team board: a header plus 4 rows, on the full board's drums, following one team. Invented samples.

export const bodyRows = 4;
const [CONF, DIVISION] = Object.entries(DIVISIONS).flatMap(([conf, divisions]) =>
  Object.entries(divisions).filter(([, teams]) => teams.includes(MY_TEAM)).map(([division]) => [conf, division]))[0];
const involves = game => game.includes(MY_TEAM);

function createViews(state) {
  const time = t => kickoff(t, state.zone);
  const pad = rows => padTo(rows, bodyRows);
  const record = name => RECORDS[state.season][name];
  const division = () => [...DIVISIONS[CONF][DIVISION]].sort((a, b) => record(b)[0] - record(a)[0]);
  const game = GAMES.find(involves), next = SCHEDULE.find(involves), last = RESULTS.find(involves);
  const block = (status, when, away, as, home, hs) => gameBlock(status, when, away, as, home, hs, time, bigScore);

  return starMyTeam(finishViews({
    div: { g: "team", label: "Division", title: "Division standings", seasonal: true,
      build: () => ({ header: [CONF + " " + DIVISION, "W", "L"], rows: division().map(name => [name, ...record(name).map(String)]),
        caption: "The team's division fills the four rows: the division in the header with W and L over the digits, then the teams with their records." }) },
    live: { g: "team", label: "Live", title: "Live: the team's game",
      build: () => ({ header: ["LIVE", "", ""], rows: pad(block(...game)),
        caption: "Status, away and home: the full board's 3-row game block, with the fourth row free." }) },
    td: scoreWave({ bodyRows, label: "Touchdown", title: "Pattern: touchdown", header: ["LIVE", "", ""], holdHeader: ["TOUCHDOWN", "", ""],
      hold: [["QTR", "", "4"], ["TEXANS", ...bigScore(17)], [MY_TEAM, ...bigScore(31)]],
      caption: "A red band rolls down the four rows, then the game holds under TOUCHDOWN in the header." }),
    next: { g: "team", label: "Next game", title: "Next game",
      build: () => { const [away, home, t] = next;
        return { header: ["SUNDAY", "", ""], rows: pad([["KICKOFF", ...time(t)], team(away), team(home)]),
          caption: "The day in the header, the kick-off time, then away and home. Toggle Pacific for the West Coast time." }; } },
    last: { g: "team", label: "Last result", title: "Last result",
      build: () => { const [away, as, home, hs] = last;
        return { header: ["RESULTS", "", ""], rows: pad(block("FINAL", ["", ""], away, as, home, hs)),
          caption: "Last week's final, away above home." }; } },
    rain: rainbow({ bodyRows }),
  }));
}

export const app = {
  id: "nfl-team",
  description: "A header plus " + bodyRows + " rows following one team: its division, its live game, its next game. Same modules and printed drums as the full board. All records and scores are invented samples.",
  drums: full.drums, layout: boardLayout(bodyRows), colours: full.colours, icons: full.icons, stepMs: full.stepMs, typography: full.typography,
  defaults: { view: "div", season: "mid", zone: "et", zoom: "fit", anim: "on", marks: "on" },
  groups: [["team", MY_TEAM.charAt(0) + MY_TEAM.slice(1).toLowerCase()], ["pat", "Colour patterns"]],
  options: full.options,
  createViews,
  notes: [{
    title: "Compared with the full board",
    text: "Fifteen modules instead of 63: the team's division, game, next game and last result, but no conference standings or other games. The followed team is one setting in the demo's data (the Colts here).",
  }],
};
