import { MY_TEAM, DIVISIONS, POINTS, GAMES, RESULTS, SCHEDULE, ROUND_ONE, CUP_FINAL } from "./data.js";
import { num, clockTime } from "../league/numbers.js";
import { BLANK, DIVIDER, fill, team, pad as padTo, bigScore, gameRows, scoreWave, rainbow, checker, finishViews, starTeam } from "../league/views.js";

// "t19:00" Eastern -> [hour flap, minute flap] on a 12-hour clock, Eastern or Central.
export const faceoff = (t, zone) => clockTime(t, { shift: zone === "ct" ? -1 : 0, twelveHour: true });

// The star (my-team) flap on the followed team's rows wherever the left digit module is free.
export const starMyTeam = views => starTeam(views, MY_TEAM);

export function createViews(state, bodyRows) {
  const time = t => faceoff(t, state.zone);
  const pad = rows => padTo(rows, bodyRows);
  const points = name => POINTS[state.season][name];
  const byPoints = names => [...names].sort((a, b) => points(b) - points(a));

  // A conference page: each division word, then its eight teams with their points.
  const standings = conf => Object.entries(DIVISIONS[conf]).flatMap(([division, teams]) =>
    [team(division), ...byPoints(teams).map(name => [name, ...num(points(name))])]);
  // Top three in each division, then the two best of the rest as wild cards.
  function playoffColour(conf, name) {
    const ranked = Object.values(DIVISIONS[conf]).map(byPoints);
    const rest = byPoints(ranked.flatMap(teams => teams.slice(3)));
    if (ranked.some(teams => teams[0] === name)) return "c:yellow";
    if (ranked.some(teams => teams.slice(1, 3).includes(name))) return "c:blue";
    if (rest.slice(0, 2).includes(name)) return "c:green";
    return "";
  }
  const series = rows => rows.flatMap(([a, aw, b, bw]) => [[a, ...bigScore(aw)], [b, ...bigScore(bw)]]);

  const conference = conf => ({ g: "stand", label: conf.charAt(0) + conf.slice(1).toLowerCase(), title: "Standings: " + conf.charAt(0) + conf.slice(1).toLowerCase() + " Conference", seasonal: true,
    build: () => ({ header: [conf, "", ""], rows: standings(conf),
      caption: "The conference in the header, then each division word and its eight teams with their points: 2 × 9 rows fill the board. Points pass 99 late in the season; the squeezed 10–19 flaps on the left module take them to 199." }) });

  const VIEWS = {
    west: conference("WESTERN"),
    east: conference("EASTERN"),
    race: { g: "stand", label: "Playoff colours", title: "Standings: playoff colours", seasonal: true,
      build: () => {
        const plain = standings("WESTERN");
        const coloured = plain.map(row => { const c = playoffColour("WESTERN", row[0]); return c ? [row[0], c, c] : row; });
        return { header: ["WESTERN", "", ""], frames: [plain, coloured], still: 1, ms: 2500,
          caption: "The standings, then the playoff places turn to colour: yellow for division leaders, blue for the next two in each division, green for the two wild cards. Switch to End of season for the final race." };
      } },

    live: { g: "live", label: "6 games", title: "Live: 6 games, 3 rows each",
      build: () => ({ header: ["LIVE", "", ""], rows: gameRows(GAMES, 6, 3, { bodyRows, time, fmt: bigScore }),
        caption: "Status row (PERIOD or INT with its number, OT, SO, FINAL with OT or SO on the right digit), then the away and home teams with their scores." }) },
    night: { g: "live", label: "Full night", title: "Live: tonight, two pages",
      build: () => {
        const page = from => gameRows(GAMES.slice(from), 6, 3, { bodyRows, time, fmt: bigScore });
        return { header: ["TONIGHT", "", ""], frames: [page(0), page(6)], ms: 4000,
          caption: "A busy night has more games than six, so the board pages through them. The second page ends with the West Coast games' face-off times." };
      } },
    res: { g: "live", label: "Results", title: "Results",
      build: () => ({ header: ["RESULTS", "", ""], rows: pad(RESULTS.flatMap(([away, as, home, hs]) => [[away, ...num(as)], [home, ...num(hs)]])),
        caption: "Last night's finals, away above home, 2 rows per game: 9 games fill the board." }) },
    sched: { g: "live", label: "Schedule", title: "Tomorrow's schedule",
      build: () => ({ header: ["SUNDAY", "", ""], rows: pad(SCHEDULE.flatMap(([away, home, t]) => [[away, ...time(t)], team(home)])),
        caption: "Each game as away (with the face-off time) and home. Toggle Central to see the same games an hour earlier." }) },

    r1: { g: "other", label: "Playoffs", title: "Playoffs: first round",
      build: () => ({ header: ["ROUND", "", "1"], rows: pad(series(ROUND_ONE)),
        caption: "Eight first-round series, West then East, two rows each with series wins on the right digit. The first to 4 goes through." }) },
    cup: { g: "other", label: "Cup final", title: "Stanley Cup final",
      build: () => { const [a, aw, b, bw, winner] = CUP_FINAL;
        return { header: ["STANLEY CUP FINAL", "", ""], rows: pad([...series([[a, aw, b, bw]]), DIVIDER, [winner, "", "#trophy"]]),
          caption: "The final series score, then the champions with the trophy flap." }; } },
    off: { g: "other", label: "Off-season", title: "Off-season countdown", seasonal: true,
      build: () => ({ header: ["SEASON STARTS IN", "8", "7"], rows: standings("WESTERN"),
        caption: "A countdown in days over last season's standings. The header digits count to 99." }) },

    goal: scoreWave({ bodyRows, label: "Goal", title: "Pattern: goal", header: ["LIVE", "", ""], holdHeader: ["GOAL", "", ""],
      hold: [["PERIOD", "", "2"], ["STARS", ...bigScore(1)], [MY_TEAM, ...bigScore(3)]],
      caption: "A red band rolls down the board, then the scoring game sits in the middle under GOAL in the header. The real speed depends on how fast the drums turn." }),
    champ: { g: "pat", label: "Champions", title: "Pattern: champions",
      build: () => {
        const [a, aw, b, bw, winner] = CUP_FINAL, T = [winner, "", "#trophy"], Y = Array.from({ length: bodyRows }, () => fill("c:yellow"));
        const mid = Y.map((r, i) => i === Math.floor(bodyRows / 2) - 1 ? T : r);
        const YH = fill("c:yellow"), H = ["STANLEY CUP FINAL", "", ""];
        return { header: H, hframes: [YH, YH, H], frames: [Y, mid, pad([T, BLANK, ...series([[a, aw, b, bw]])])], still: 1, ms: 1500,
          caption: "The board goes yellow, the champions appear with the trophy, then settle above the series score." };
      } },
    rain: rainbow({ bodyRows }),
    check: checker({ bodyRows }),
  };

  return starMyTeam(finishViews(VIEWS));
}
