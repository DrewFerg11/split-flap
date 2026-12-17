import { app as full } from "./config.js";
import { MY_TEAM, DIVISIONS, RECORDS, GAMES, SCHEDULE, RESULTS } from "./data.js";
import { firstPitch, starMyTeam, gamesBack } from "./views.js";
import { boardLayout } from "../league/board.js";
import { team, pad as padTo, bigScore, gameBlock, scoreWave, rainbow, finishViews } from "../league/views.js";
import { num } from "../league/numbers.js";
// The team board: a header plus 5 rows, on the full board's drums, following one team. An MLB division
// has five teams. Invented samples.

export const bodyRows = 5;
const [LEAGUE, DIVISION] = Object.entries(DIVISIONS).flatMap(([league, divisions]) =>
  Object.entries(divisions).filter(([, teams]) => teams.includes(MY_TEAM)).map(([division]) => [league, division]))[0];
const DIVISION_HEADER = (LEAGUE === "NATIONAL" ? "NL " : "AL ") + DIVISION;
const involves = game => game.includes(MY_TEAM);

function createViews(state) {
  const time = t => firstPitch(t, state.zone);
  const pad = rows => padTo(rows, bodyRows);
  const record = name => RECORDS[state.season][name];
  const division = () => [...DIVISIONS[LEAGUE][DIVISION]].sort((a, b) => record(b)[0] - record(a)[0]);
  const gb = (leader, name) => ((record(leader)[0] - record(name)[0]) + (record(name)[1] - record(leader)[1])) / 2;
  const block = (status, when, away, as, home, hs) => gameBlock(status, when, away, as, home, hs, time, bigScore);
  const game = GAMES.find(involves), next = SCHEDULE.find(involves), last = RESULTS.find(involves);

  return starMyTeam(finishViews({
    div: { g: "team", label: "Division", title: "Division standings", seasonal: true,
      build: () => ({ header: [DIVISION_HEADER, "", ""], rows: division().map(name => [name, ...num(record(name)[0])]),
        caption: "The team's division fills the five rows: the division in the header, then the teams with their wins." }) },
    gb: { g: "team", label: "Games back", title: "Division: games back", seasonal: true,
      build: () => { const ranked = division();
        return { header: ["GAMES BACK", "", ""], rows: ranked.map(name => [name, ...gamesBack(gb(ranked[0], name))]),
          caption: "Games behind the division leader, with the ½ flap for half games." }; } },
    live: { g: "team", label: "Live", title: "Live: the team's game",
      build: () => ({ header: ["LIVE", "", ""], rows: pad(block(...game)),
        caption: "The half-inning, away and home: the full board's 3-row game block, with two rows free." }) },
    next: { g: "team", label: "Next game", title: "Next game",
      build: () => { const [away, home, t] = next;
        return { header: ["SATURDAY", "", ""], rows: pad([["FIRST PITCH", ...time(t)], team(away), team(home)]),
          caption: "The day in the header, the first-pitch time, then away and home. Toggle Central for the home time zone." }; } },
    last: { g: "team", label: "Last result", title: "Last result",
      build: () => { const [away, as, home, hs] = last;
        return { header: ["RESULTS", "", ""], rows: pad(block("FINAL", ["", ""], away, as, home, hs)),
          caption: "Yesterday's final, away above home." }; } },
    hr: scoreWave({ bodyRows, label: "Home run", title: "Pattern: home run", header: ["LIVE", "", ""], holdHeader: ["HOME RUN", "", ""],
      hold: [["BOT", "", "7"], ["CUBS", ...bigScore(3)], [MY_TEAM, ...bigScore(7)]],
      caption: "A red band rolls down the five rows, then the game holds under HOME RUN in the header." }),
    rain: rainbow({ bodyRows }),
  }));
}

export const app = {
  id: "mlb-team",
  description: "A header plus " + bodyRows + " rows following one team: its division, its game, its next game. Same modules and printed drums as the full board. All records and scores are invented samples.",
  drums: full.drums, layout: boardLayout(bodyRows), colours: full.colours, icons: full.icons, stepMs: full.stepMs, typography: full.typography,
  defaults: { view: "div", season: "mid", zone: "et", zoom: "fit", anim: "on", marks: "on" },
  groups: [["team", MY_TEAM.charAt(0) + MY_TEAM.slice(1).toLowerCase()], ["pat", "Colour patterns"]],
  options: full.options,
  createViews,
  notes: [{
    title: "Compared with the full board",
    text: "18 modules instead of 57: the team's division, game, next game and last result, but no league standings or other games. The followed team is one setting in the demo's data (the Cardinals here).",
  }],
};
