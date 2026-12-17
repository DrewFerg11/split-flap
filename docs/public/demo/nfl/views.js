import { MY_TEAM, DIVISIONS, RECORDS, GAMES, RESULTS, SCHEDULE, BYES, SUPER_BOWL } from "./data.js";
import { num, clockTime } from "../league/numbers.js";
import { BLANK, DIVIDER, fill, team, pad as padTo, bigScore, gameBlock, gameRows, scoreWave, rainbow, checker, finishViews } from "../league/views.js";

// "t13:00" Eastern -> [hour flap, minute flap] on a 12-hour clock, Eastern or Pacific.
export const kickoff = (t, zone) => clockTime(t, { shift: zone === "pt" ? -3 : 0, twelveHour: true });

// The star (my-team) flap on the followed team's rows wherever the left digit module is free.
export function starMyTeam(views) {
  const star = row => row[0] === MY_TEAM && row[1] === "" ? [row[0], "#star", row[2]] : row;
  return Object.fromEntries(Object.entries(views).map(([id, view]) => [id, {
    ...view, build() { const model = view.build(); return { ...model, frames: model.frames.map(frame => frame.map(star)) }; },
  }]));
}

export function createViews(state, bodyRows) {
  const time = t => kickoff(t, state.zone);
  const pad = rows => padTo(rows, bodyRows);
  const record = name => RECORDS[state.season][name];
  // Wins on the left digit module, losses on the right: 12 and 5 read 12–5.
  const wl = name => record(name).map(String);
  const byWins = names => [...names].sort((a, b) => record(b)[0] - record(a)[0]);

  // A conference page: each division word, then its four teams in order.
  const standings = conf => Object.entries(DIVISIONS[conf]).flatMap(([division, teams]) =>
    [team(division), ...byWins(teams).map(name => [name, ...wl(name)])]);
  // Seeds 1–4 are the division winners by record, 5–7 the best of the rest.
  function seeds(conf) {
    const ranked = Object.values(DIVISIONS[conf]).map(byWins);
    const leaders = byWins(ranked.map(teams => teams[0]));
    const rest = byWins(ranked.flatMap(teams => teams.slice(1)));
    return { seeded: [...leaders, ...rest.slice(0, 3)], hunt: rest.slice(3, 6), leaders };
  }
  const playoffColour = (conf, name) => {
    const { seeded, leaders } = seeds(conf);
    if (name === seeded[0]) return "c:yellow";
    if (leaders.includes(name)) return "c:blue";
    if (seeded.includes(name)) return "c:green";
    return "";
  };

  const conference = conf => ({ g: "stand", label: conf, title: "Standings: " + conf, seasonal: true,
    build: () => ({ header: [conf, "W", "L"], rows: standings(conf),
      caption: "The conference in the header with W and L over the digit columns, then each division word and its four teams: 4 × 5 rows fill the board. Wins go on the left digit module and losses on the right, using the squeezed 10–17 flaps." }) });

  const VIEWS = {
    afc: conference("AFC"),
    nfc: conference("NFC"),
    picture: { g: "stand", label: "Playoff picture", title: "Playoff picture", seasonal: true,
      build: () => {
        const page = conf => { const { seeded, hunt } = seeds(conf); return pad([...seeded.map((name, i) => [name, "", String(i + 1)]), DIVIDER, ...hunt.map(team)]); };
        return { header: ["AFC", "", ""], hframes: [["AFC", "", ""], ["NFC", "", ""]], frames: [page("AFC"), page("NFC")], ms: 3500,
          caption: "Seeds 1–7 with the seed on the right digit, then the next three teams in the hunt below a divider. The two conferences alternate; the header says which." };
      } },
    race: { g: "stand", label: "Playoff colours", title: "Standings: playoff colours", seasonal: true,
      build: () => {
        const plain = standings("AFC");
        const coloured = plain.map(row => { const c = playoffColour("AFC", row[0]); return c ? [row[0], c, c] : row; });
        return { header: ["AFC", "W", "L"], frames: [plain, coloured], still: 1, ms: 2500,
          caption: "The standings, then the playoff teams' records turn to colour: yellow for the top seed's bye, blue for division leaders, green for wild cards. Switch to End of season for the final picture." };
      } },

    live: { g: "live", label: "6 games", title: "Live: 6 games, 3 rows each",
      build: () => ({ header: ["LIVE", "", ""], rows: gameRows(GAMES, 6, 3, { bodyRows, time, fmt: bigScore }),
        caption: "Status row (QTR and the quarter on the digits, HALFTIME, OT, FINAL), then the away and home teams with their scores. Scores to 199 fit; the time left in the quarter doesn't." }) },
    slate: { g: "live", label: "Full slate", title: "Live: the 1 pm slate, two pages",
      build: () => {
        const page = from => gameRows(GAMES.slice(from), 6, 3, { bodyRows, time, fmt: bigScore });
        return { header: ["LIVE", "", ""], frames: [page(0), page(6)], ms: 4000,
          caption: "A Sunday afternoon has more games than six, so the board pages through them. The second page ends with the late games' kick-off times." };
      } },
    l4: { g: "live", label: "5 games + dividers", title: "Live: 4 rows per game",
      build: () => ({ header: ["LIVE", "", ""], rows: gameRows(GAMES, 5, 4, { bodyRows, time, fmt: bigScore }),
        caption: "A divider between games costs one game per page: 5 instead of 6." }) },
    res: { g: "live", label: "Results", title: "Results",
      build: () => ({ header: ["RESULTS", "", "9"], rows: pad(RESULTS.flatMap(([away, as, home, hs]) => [[away, ...num(as)], [home, ...num(hs)]])),
        caption: "Last week's finals, away above home, 2 rows per game: 10 games fill the board. The header digit is the week." }) },
    sched: { g: "live", label: "Schedule", title: "Sunday schedule",
      build: () => ({ header: ["SUNDAY", "", ""], rows: pad(SCHEDULE.flatMap(([away, home, t]) => [[away, ...time(t)], team(home)])),
        caption: "Each game as away (with the kick-off time) and home. Toggle Pacific to see the same slate three hours earlier: 1 :00 becomes 10 :00." }) },

    bye: { g: "other", label: "Bye week", title: "Bye week",
      build: () => ({ header: ["BYE WEEK", "1", "0"], rows: pad(BYES.map(team)),
        caption: "The teams not playing this week. The header digits make it BYE WEEK 10." }) },
    sb: { g: "other", label: "Super Bowl", title: "Super Bowl",
      build: () => { const [away, as, home, hs, winner] = SUPER_BOWL;
        return { header: ["SUPER BOWL", "", ""], rows: pad([...gameBlock("FINAL", ["", ""], away, as, home, hs, time, bigScore), DIVIDER, [winner, "", "#trophy"]]),
          caption: "The final score, then the champions with the trophy flap." }; } },
    off: { g: "other", label: "Off-season", title: "Off-season countdown", seasonal: true,
      build: () => ({ header: ["SEASON STARTS IN", "8", "7"], rows: standings("AFC"),
        caption: "A countdown in days over last season's standings. The header digits count to 99; the conference could alternate with the NFC." }) },

    td: scoreWave({ bodyRows, label: "Touchdown", title: "Pattern: touchdown", header: ["LIVE", "", ""], holdHeader: ["TOUCHDOWN", "", ""],
      hold: [["QTR", "", "4"], ["TEXANS", ...num(17)], [MY_TEAM, ...num(31)]],
      caption: "A red band rolls down the board, then the scoring game sits in the middle under TOUCHDOWN in the header. The real speed depends on how fast the drums turn." }),
    champ: { g: "pat", label: "Champions", title: "Pattern: champions",
      build: () => {
        const winner = SUPER_BOWL[4], T = [winner, "", "#trophy"], Y = Array.from({ length: bodyRows }, () => fill("c:yellow"));
        const mid = Y.map((r, i) => i === Math.floor(bodyRows / 2) - 1 ? T : r);
        const YH = fill("c:yellow"), SB = ["SUPER BOWL", "", ""];
        return { header: SB, hframes: [YH, YH, SB], frames: [Y, mid, pad([T, BLANK, ...gameBlock("FINAL", ["", ""], ...SUPER_BOWL.slice(0, 4), time, bigScore).slice(1)])], still: 1, ms: 1500,
          caption: "The board goes yellow, the champions appear with the trophy, then settle above the final score." };
      } },
    rain: rainbow({ bodyRows }),
    check: checker({ bodyRows }),
  };

  return starMyTeam(finishViews(VIEWS));
}
