import { MY_TEAM, DIVISIONS, RECORDS, GAMES, RESULTS, SCHEDULE, FIRST_ROUND, FINALS } from "./data.js";
import { num, clockTime, gamesBack } from "../league/numbers.js";
import { BLANK, DIVIDER, fill, team, pad as padTo, bigScore, gameRows, scoreWave, rainbow, checker, finishViews, starTeam } from "../league/views.js";

// "t19:30" Eastern -> [hour flap, minute flap] on a 12-hour clock, Eastern or Pacific.
export const tipOff = (t, zone) => clockTime(t, { shift: zone === "pt" ? -3 : 0, twelveHour: true });

// The star (my-team) flap on the followed team's rows wherever the left digit module is free.
export const starMyTeam = views => starTeam(views, MY_TEAM);

export function createViews(state, bodyRows) {
  const time = t => tipOff(t, state.zone);
  const pad = rows => padTo(rows, bodyRows);
  const record = name => RECORDS[state.season][name];
  // A conference ranked by win percentage, as NBA standings are.
  const ranked = conf => Object.values(DIVISIONS[conf]).flat()
    .sort((a, b) => record(b)[0] / (record(b)[0] + record(b)[1]) - record(a)[0] / (record(a)[0] + record(a)[1]));
  const gb = (leader, name) => ((record(leader)[0] - record(name)[0]) + (record(name)[1] - record(leader)[1])) / 2;
  // Seed 1 yellow, 2–6 blue (playoffs), 7–10 orange (play-in).
  const seedColour = i => i === 0 ? "c:yellow" : i < 6 ? "c:blue" : i < 10 ? "c:orange" : "";
  const series = rows => rows.flatMap(([a, aw, b, bw]) => [[a, ...bigScore(aw)], [b, ...bigScore(bw)]]);

  const conference = (conf, label) => ({ g: "stand", label, title: "Standings: " + label + " Conference", seasonal: true,
    build: () => ({ header: [conf, "", ""], rows: ranked(conf).map(name => [name, ...num(record(name)[0])]),
      caption: "The conference ranked 1–15 by record, one team per row with its wins: 15 rows, so the board is sized to one conference." }) });

  const VIEWS = {
    east: conference("EASTERN", "Eastern"),
    west: conference("WESTERN", "Western"),
    gb: { g: "stand", label: "Games back", title: "Standings: games back", seasonal: true,
      build: () => { const teams = ranked("EASTERN");
        return { header: ["GAMES BACK", "", ""], rows: teams.map(name => [name, ...gamesBack(gb(teams[0], name))]),
          caption: "Each team's games behind the conference leader: − for the leader, and the ½ flap for half games (8 and ½ read 8½). This page is the East's; it could alternate with the West." }; } },
    race: { g: "stand", label: "Playoff colours", title: "Standings: playoff and play-in", seasonal: true,
      build: () => {
        const teams = ranked("EASTERN"), plain = teams.map(name => [name, ...num(record(name)[0])]);
        const coloured = plain.map((row, i) => { const c = seedColour(i); return c ? [row[0], c, c] : row; });
        return { header: ["EASTERN", "", ""], frames: [plain, coloured], still: 1, ms: 2500,
          caption: "The standings, then the places turn to colour: yellow for the top seed, blue for seeds 2–6 (straight into the playoffs), orange for 7–10 (the play-in)." };
      } },

    live: { g: "live", label: "5 games", title: "Live: 5 games, 3 rows each",
      build: () => ({ header: ["LIVE", "", ""], rows: gameRows(GAMES, 5, 3, { bodyRows, time, fmt: bigScore }),
        caption: "Status row (QTR and the quarter, HALFTIME, OT, FINAL), then the away and home teams with their points. Scores past 99 use the squeezed 10–19 flaps on the left module: 11 and 2 read 112." }) },
    night: { g: "live", label: "Full night", title: "Live: tonight, two pages",
      build: () => {
        const page = from => gameRows(GAMES.slice(from), 5, 3, { bodyRows, time, fmt: bigScore });
        return { header: ["TONIGHT", "", ""], frames: [page(0), page(5)], ms: 4000,
          caption: "A full night has more games than five, so the board pages through them: double overtime (OT 2), an overtime final (FINAL OT), and the West Coast tip-off times." };
      } },
    res: { g: "live", label: "Results", title: "Results",
      build: () => ({ header: ["RESULTS", "", ""], rows: pad(RESULTS.flatMap(([away, as, home, hs]) => [[away, ...num(as)], [home, ...num(hs)]])),
        caption: "Last night's finals, away above home, 2 rows per game: 7 games fill 14 of the 15 rows." }) },
    sched: { g: "live", label: "Schedule", title: "Tomorrow's schedule",
      build: () => ({ header: ["FRIDAY", "", ""], rows: pad(SCHEDULE.flatMap(([away, home, t]) => [[away, ...time(t)], team(home)])),
        caption: "Each game as away (with the tip-off time) and home. Toggle Pacific to see the same games three hours earlier." }) },

    r1: { g: "other", label: "First round", title: "Playoffs: first round, East",
      build: () => ({ header: ["FIRST ROUND", "", ""], rows: pad(series(FIRST_ROUND)),
        caption: "The East's four first-round series, two rows each with series wins on the right digit. The first to 4 goes through; the West would be the next page." }) },
    finals: { g: "other", label: "NBA Finals", title: "NBA Finals",
      build: () => { const [a, aw, b, bw, winner] = FINALS;
        return { header: ["NBA FINALS", "", ""], rows: pad([...series([[a, aw, b, bw]]), DIVIDER, [winner, "", "#trophy"]]),
          caption: "The series score, then the champions with the trophy flap." }; } },
    off: { g: "other", label: "Off-season", title: "Off-season countdown", seasonal: true,
      build: () => ({ header: ["SEASON STARTS IN", "8", "7"], rows: ranked("EASTERN").map(name => [name, ...num(record(name)[0])]),
        caption: "A countdown in days over last season's standings. The header digits count to 99." }) },

    buzzer: scoreWave({ bodyRows, label: "Buzzer beater", title: "Pattern: buzzer beater", header: ["LIVE", "", ""], holdHeader: ["BUZZER BEATER", "", ""],
      hold: [["FINAL", "", ""], ["CELTICS", ...bigScore(105)], [MY_TEAM, ...bigScore(107)]],
      caption: "A red band rolls down the board, then the game sits in the middle under BUZZER BEATER in the header. The real speed depends on how fast the drums turn." }),
    champ: { g: "pat", label: "Champions", title: "Pattern: champions",
      build: () => {
        const [a, aw, b, bw, winner] = FINALS, T = [winner, "", "#trophy"], Y = Array.from({ length: bodyRows }, () => fill("c:yellow"));
        const mid = Y.map((r, i) => i === Math.floor(bodyRows / 2) - 1 ? T : r);
        const YH = fill("c:yellow"), H = ["NBA FINALS", "", ""];
        return { header: H, hframes: [YH, YH, H], frames: [Y, mid, pad([T, BLANK, ...series([[a, aw, b, bw]])])], still: 1, ms: 1500,
          caption: "The board goes yellow, the champions appear with the trophy, then settle above the series score." };
      } },
    rain: rainbow({ bodyRows }),
    check: checker({ bodyRows }),
  };

  return starMyTeam(finishViews(VIEWS));
}
