import { app as full } from "./config.js";
import { MY_TEAM, DIVISIONS, RECORDS, GAMES, SCHEDULE, RESULTS } from "./data.js";
import { tipOff, starMyTeam } from "./views.js";
import { boardLayout } from "../league/board.js";
import { team, pad as padTo, bigScore, gameBlock, scoreWave, rainbow, finishViews } from "../league/views.js";
import { num, gamesBack } from "../league/numbers.js";
// The team board: a header plus 5 rows, on the full board's drums, following one team. An NBA division
// has five teams. Invented samples.

export const bodyRows = 5;
const [CONF, DIVISION] = Object.entries(DIVISIONS).flatMap(([conf, divisions]) =>
  Object.entries(divisions).filter(([, teams]) => teams.includes(MY_TEAM)).map(([division]) => [conf, division]))[0];
const involves = game => game.includes(MY_TEAM);

function createViews(state) {
  const time = t => tipOff(t, state.zone);
  const pad = rows => padTo(rows, bodyRows);
  const record = name => RECORDS[state.season][name];
  const division = () => [...DIVISIONS[CONF][DIVISION]].sort((a, b) => record(b)[0] - record(a)[0]);
  const gb = (leader, name) => ((record(leader)[0] - record(name)[0]) + (record(name)[1] - record(leader)[1])) / 2;
  const block = (status, when, away, as, home, hs) => gameBlock(status, when, away, as, home, hs, time, bigScore);
  const game = GAMES.find(involves), next = SCHEDULE.find(involves), last = RESULTS.find(involves);

  return starMyTeam(finishViews({
    div: { g: "team", label: "Division", title: "Division standings", seasonal: true,
      build: () => ({ header: [DIVISION, "", ""], rows: division().map(name => [name, ...num(record(name)[0])]),
        caption: "The team's division fills the five rows: the division in the header, then the teams with their wins." }) },
    gb: { g: "team", label: "Games back", title: "Division: games back", seasonal: true,
      build: () => { const ranked = division();
        return { header: ["GAMES BACK", "", ""], rows: ranked.map(name => [name, ...gamesBack(gb(ranked[0], name))]),
          caption: "Games behind the division leader, with the ½ flap for half games." }; } },
    live: { g: "team", label: "Live", title: "Live: the team's game",
      build: () => ({ header: ["LIVE", "", ""], rows: pad(block(...game)),
        caption: "The quarter, away and home: the full board's 3-row game block, with two rows free." }) },
    next: { g: "team", label: "Next game", title: "Next game",
      build: () => { const [away, home, t] = next;
        return { header: ["FRIDAY", "", ""], rows: pad([["TIP-OFF", ...time(t)], team(away), team(home)]),
          caption: "The day in the header, the tip-off time, then away and home. Toggle Pacific for the West Coast time." }; } },
    last: { g: "team", label: "Last result", title: "Last result",
      build: () => { const [away, as, home, hs] = last;
        return { header: ["RESULTS", "", ""], rows: pad(block("FINAL", ["", ""], away, as, home, hs)),
          caption: "Last night's final, away above home." }; } },
    buzzer: scoreWave({ bodyRows, label: "Buzzer beater", title: "Pattern: buzzer beater", header: ["LIVE", "", ""], holdHeader: ["BUZZER BEATER", "", ""],
      hold: [["FINAL", "", ""], ["CELTICS", ...bigScore(105)], [MY_TEAM, ...bigScore(107)]],
      caption: "A red band rolls down the five rows, then the game holds under BUZZER BEATER in the header." }),
    rain: rainbow({ bodyRows }),
  }));
}

export const app = {
  id: "nba-team",
  description: "A header plus " + bodyRows + " rows following one team: its division, its game, its next game. Same modules and printed drums as the full board. All records and scores are invented samples.",
  drums: full.drums, layout: boardLayout(bodyRows), colours: full.colours, icons: full.icons, stepMs: full.stepMs, typography: full.typography,
  defaults: { view: "div", season: "mid", zone: "et", zoom: "fit", anim: "on", marks: "on" },
  groups: [["team", MY_TEAM.charAt(0) + MY_TEAM.slice(1).toLowerCase()], ["pat", "Colour patterns"]],
  options: full.options,
  createViews,
  notes: [{
    title: "Compared with the full board",
    text: "18 modules instead of 48: the team's division, game, next game and last result, but no conference standings or other games. The followed team is one setting in the demo's data (the Pacers here).",
  }],
};
