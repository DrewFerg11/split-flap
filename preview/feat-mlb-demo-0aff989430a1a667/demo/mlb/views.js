import { MY_TEAM, DIVISIONS, RECORDS, GAMES, RESULTS, SCHEDULE, DIVISION_SERIES, WORLD_SERIES } from "./data.js";
import { num, clockTime } from "../league/numbers.js";
import { BLANK, DIVIDER, fill, team, pad as padTo, bigScore, gameRows, scoreWave, rainbow, checker, finishViews, starTeam } from "../league/views.js";

// "t19:10" Eastern -> [hour flap, minute flap] on a 12-hour clock, Eastern or Central.
export const firstPitch = (t, zone) => clockTime(t, { shift: zone === "ct" ? -1 : 0, twelveHour: true });

// The star (my-team) flap on the followed team's rows wherever the left digit module is free.
export const starMyTeam = views => starTeam(views, MY_TEAM);

// Games back on the two digit modules: the leader shows −, a half game uses the ½ flap (3 and ½ read 3½).
export function gamesBack(gb) {
  if (gb === 0) return ["", "−"];
  const whole = Math.floor(gb);
  if (gb === whole) return num(whole);
  return whole === 0 ? ["", "½"] : whole < 20 ? [String(whole), "½"] : ["", "?"];
}

export const LEAGUE_NAMES = { NATIONAL: "NATIONAL LEAGUE", AMERICAN: "AMERICAN LEAGUE" };

export function createViews(state, bodyRows) {
  const time = t => firstPitch(t, state.zone);
  const pad = rows => padTo(rows, bodyRows);
  const record = name => RECORDS[state.season][name];
  const byWins = names => [...names].sort((a, b) => record(b)[0] - record(a)[0]);
  const gb = (leader, name) => ((record(leader)[0] - record(name)[0]) + (record(name)[1] - record(leader)[1])) / 2;

  // A league page: each division word, then its five teams, with value(teams in order, name) on the digits.
  const standings = (league, value) => Object.entries(DIVISIONS[league]).flatMap(([division, teams]) => {
    const ranked = byWins(teams);
    return [team(division), ...ranked.map(name => [name, ...value(ranked, name)])];
  });
  const wins = league => standings(league, (_, name) => num(record(name)[0]));
  // Division winners: the best two get a bye (yellow), the third is blue; the next three are wild cards (green).
  function playoffColour(league, name) {
    const ranked = Object.values(DIVISIONS[league]).map(byWins);
    const leaders = byWins(ranked.map(teams => teams[0]));
    const wildCards = byWins(ranked.flatMap(teams => teams.slice(1))).slice(0, 3);
    if (leaders.slice(0, 2).includes(name)) return "c:yellow";
    if (leaders[2] === name) return "c:blue";
    if (wildCards.includes(name)) return "c:green";
    return "";
  }
  const series = rows => rows.flatMap(([a, aw, b, bw]) => [[a, ...bigScore(aw)], [b, ...bigScore(bw)]]);

  const league = (id, label) => ({ g: "stand", label, title: "Standings: " + LEAGUE_NAMES[id].toLowerCase().replace(/\b\w/g, c => c.toUpperCase()), seasonal: true,
    build: () => ({ header: [LEAGUE_NAMES[id], "", ""], rows: wins(id),
      caption: "The league in the header, then each division word and its five teams with their wins: 3 × 6 rows fill the board. Wins pass 99 for the best teams; the squeezed 10–19 flaps on the left module take them to 199." }) });

  const VIEWS = {
    nl: league("NATIONAL", "National"),
    al: league("AMERICAN", "American"),
    gb: { g: "stand", label: "Games back", title: "Standings: games back", seasonal: true,
      build: () => ({ header: ["GAMES BACK", "", ""], rows: standings("NATIONAL", (ranked, name) => gamesBack(gb(ranked[0], name))),
        caption: "Each team's games behind its division leader: − for the leader, and the ½ flap for half games (3 and ½ read 3½). The header names the stat, so this page is the National League's; it could alternate with the American." }) },
    race: { g: "stand", label: "Playoff colours", title: "Standings: playoff colours", seasonal: true,
      build: () => {
        const plain = wins("NATIONAL");
        const coloured = plain.map(row => { const c = playoffColour("NATIONAL", row[0]); return c ? [row[0], c, c] : row; });
        return { header: ["NATIONAL LEAGUE", "", ""], frames: [plain, coloured], still: 1, ms: 2500,
          caption: "The standings, then the postseason places turn to colour: yellow for the two division winners with a bye, blue for the third, green for the three wild cards. Switch to End of season for the final race." };
      } },

    live: { g: "live", label: "6 games", title: "Live: 6 games, 3 rows each",
      build: () => ({ header: ["LIVE", "", ""], rows: gameRows(GAMES, 6, 3, { bodyRows, time, fmt: bigScore }),
        caption: "Status row (TOP, MID, BOT or END with the inning, DELAYED, FINAL), then the away and home teams with their runs." }) },
    day: { g: "live", label: "Full day", title: "Live: today, two pages",
      build: () => {
        const page = from => gameRows(GAMES.slice(from), 6, 3, { bodyRows, time, fmt: bigScore });
        return { header: ["TODAY", "", ""], frames: [page(0), page(6)], ms: 4000,
          caption: "A full day has more games than six, so the board pages through them: extra innings (TOP 12), a final after ten (FINAL 10), and the evening games' first-pitch times." };
      } },
    res: { g: "live", label: "Results", title: "Results",
      build: () => ({ header: ["RESULTS", "", ""], rows: pad(RESULTS.flatMap(([away, as, home, hs]) => [[away, ...num(as)], [home, ...num(hs)]])),
        caption: "Yesterday's finals, away above home, 2 rows per game: 9 games fill the board." }) },
    sched: { g: "live", label: "Schedule", title: "Tomorrow's schedule",
      build: () => ({ header: ["SATURDAY", "", ""], rows: pad(SCHEDULE.flatMap(([away, home, t]) => [[away, ...time(t)], team(home)])),
        caption: "Each game as away (with the first-pitch time) and home. Toggle Central to see the same games an hour earlier." }) },

    ds: { g: "other", label: "Division series", title: "Postseason: division series",
      build: () => ({ header: ["DIVISION SERIES", "", ""], rows: pad(series(DIVISION_SERIES)),
        caption: "The four division series, NL then AL, two rows each with series wins on the right digit. The first to 3 goes through." }) },
    ws: { g: "other", label: "World Series", title: "World Series",
      build: () => { const [a, aw, b, bw, winner] = WORLD_SERIES;
        return { header: ["WORLD SERIES", "", ""], rows: pad([...series([[a, aw, b, bw]]), DIVIDER, [winner, "", "#trophy"]]),
          caption: "The series score, then the champions with the trophy flap." }; } },
    off: { g: "other", label: "Off-season", title: "Off-season countdown", seasonal: true,
      build: () => ({ header: ["OPENING DAY IN", "8", "7"], rows: wins("NATIONAL"),
        caption: "A countdown in days over last season's standings. The header digits count to 99." }) },

    hr: scoreWave({ bodyRows, label: "Home run", title: "Pattern: home run", header: ["LIVE", "", ""], holdHeader: ["HOME RUN", "", ""],
      hold: [["BOT", "", "7"], ["CUBS", ...bigScore(3)], [MY_TEAM, ...bigScore(7)]],
      caption: "A red band rolls down the board, then the game sits in the middle under HOME RUN in the header. The real speed depends on how fast the drums turn." }),
    champ: { g: "pat", label: "Champions", title: "Pattern: champions",
      build: () => {
        const [a, aw, b, bw, winner] = WORLD_SERIES, T = [winner, "", "#trophy"], Y = Array.from({ length: bodyRows }, () => fill("c:yellow"));
        const mid = Y.map((r, i) => i === Math.floor(bodyRows / 2) - 1 ? T : r);
        const YH = fill("c:yellow"), H = ["WORLD SERIES", "", ""];
        return { header: H, hframes: [YH, YH, H], frames: [Y, mid, pad([T, BLANK, ...series([[a, aw, b, bw]])])], still: 1, ms: 1500,
          caption: "The board goes yellow, the champions appear with the trophy, then settle above the series score." };
      } },
    rain: rainbow({ bodyRows }),
    check: checker({ bodyRows }),
  };

  return starMyTeam(finishViews(VIEWS));
}
