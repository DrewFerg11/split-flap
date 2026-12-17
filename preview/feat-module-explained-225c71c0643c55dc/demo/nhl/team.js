import { app as full } from "./config.js";
import { MY_TEAM, DIVISIONS, POINTS, GAMES, SCHEDULE, RESULTS } from "./data.js";
import { faceoff, starMyTeam } from "./views.js";
import { boardLayout } from "../league/board.js";
import { DIVIDER, team, pad as padTo, bigScore, gameBlock, scoreWave, rainbow, finishViews } from "../league/views.js";
import { num } from "../league/numbers.js";
// The team board: a header plus 8 rows, on the full board's drums, following one team. An NHL division
// has eight teams, so the board is twice the NFL team board's four rows. Invented samples.

export const bodyRows = 8;
const [CONF, DIVISION] = Object.entries(DIVISIONS).flatMap(([conf, divisions]) =>
  Object.entries(divisions).filter(([, teams]) => teams.includes(MY_TEAM)).map(([division]) => [conf, division]))[0];
const involves = game => game.includes(MY_TEAM);

function createViews(state) {
  const time = t => faceoff(t, state.zone);
  const pad = rows => padTo(rows, bodyRows);
  const points = name => POINTS[state.season][name];
  const division = () => [...DIVISIONS[CONF][DIVISION]].sort((a, b) => points(b) - points(a));
  const block = (status, when, away, as, home, hs) => gameBlock(status, when, away, as, home, hs, time, bigScore);
  const game = GAMES.find(involves);
  // Another game from the same division, to fill the rows under the team's own.
  const rival = GAMES.find(g => !involves(g) && DIVISIONS[CONF][DIVISION].includes(g[2]));
  const next = SCHEDULE.find(involves), last = RESULTS.find(involves);

  return starMyTeam(finishViews({
    div: { g: "team", label: "Division", title: "Division standings", seasonal: true,
      build: () => ({ header: [DIVISION, "", ""], rows: division().map(name => [name, ...num(points(name))]),
        caption: "The team's division fills the eight rows: the division in the header, then the teams with their points." }) },
    live: { g: "team", label: "Live", title: "Live: the team's game",
      build: () => ({ header: ["LIVE", "", ""], rows: pad([...block(...game), DIVIDER, ...block(...rival)]),
        caption: "The team's game, then a divisional rival's game below a divider: 3 rows each." }) },
    next: { g: "team", label: "Next game", title: "Next game",
      build: () => { const [away, home, t] = next;
        return { header: ["SUNDAY", "", ""], rows: pad([["FACEOFF", ...time(t)], team(away), team(home)]),
          caption: "The day in the header, the face-off time, then away and home. Toggle Central for the home time zone." }; } },
    last: { g: "team", label: "Last result", title: "Last result",
      build: () => { const [away, as, home, hs] = last;
        return { header: ["RESULTS", "", ""], rows: pad(block("FINAL", ["", ""], away, as, home, hs)),
          caption: "Last night's final, away above home." }; } },
    goal: scoreWave({ bodyRows, label: "Goal", title: "Pattern: goal", header: ["LIVE", "", ""], holdHeader: ["GOAL", "", ""],
      hold: [["PERIOD", "", "2"], ["STARS", ...bigScore(1)], [MY_TEAM, ...bigScore(3)]],
      caption: "A red band rolls down the eight rows, then the game holds under GOAL in the header." }),
    rain: rainbow({ bodyRows }),
  }));
}

export const app = {
  id: "nhl-team",
  description: "A header plus " + bodyRows + " rows following one team: its division, its game, its next game. Same modules and printed drums as the full board. All points and scores are invented samples.",
  drums: full.drums, layout: boardLayout(bodyRows), colours: full.colours, icons: full.icons, stepMs: full.stepMs, typography: full.typography,
  defaults: { view: "div", season: "mid", zone: "et", zoom: "fit", anim: "on", marks: "on" },
  groups: [["team", MY_TEAM.charAt(0) + MY_TEAM.slice(1).toLowerCase()], ["pat", "Colour patterns"]],
  options: full.options,
  createViews,
  notes: [{
    title: "Compared with the full board",
    text: "27 modules instead of 57: the team's division, game, next game and last result, but no conference standings or other nights' games. The followed team is one setting in the demo's data (the Blues here).",
  }],
};
