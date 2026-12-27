import { num, score, clockTime } from "./numbers.js";
import { BLANK, DIVIDER, fill, team, pad as padTo, gameBlock, gameRows, standings, zoneFlash, champions, scoreWave, rainbow, checker, bands, finishViews } from "./views.js";
import { rowsLayout } from "./board.js";
import { createMatchApp } from "./match.js";
// A European football league on the league board: one club per row, a name module and two digit modules.
// A league supplies its clubs and samples (data), its header words, zones, cups and flag; the views and
// captions here are shared. The Premier League demo has its own views; these follow the same layouts.
//
// league = {
//   name: "LA LIGA",                       header for the table
//   matchday: "MATCHDAY",                  header word before the round number
//   data: { EARLY, END, GAMES, FIXTURES }  EARLY/END rows: [club, points, goal difference, goals for, movement]
//                                          GAMES: [status, digits | "tHH:MM", home, hs, away, as, final home, final away]
//   zone(pos, season): "c:blue" ...        table colour for a position ("" for none)
//   zones: "caption text"                  what the zone colours mean in this league
//   cup: { name, final, rounds: { live, draw } }   domestic cup headers ("COPA DEL REY", "COPA DEL REY FINAL")
//   europe: [[club, position], ...]        clubs in the Champions League league phase
//   flag: { colours, vertical, name }      national flag for the international-break pattern
//   played: matches in a season
// }

// Kick-off times are local (24-hour); the 12-hour option shows US Eastern, six hours earlier.
export const kickoff = (t, clock) => clockTime(t, clock === "12" ? { shift: -6, twelveHour: true } : {});

export function createFootballViews(state, bodyRows, league) {
  const { EARLY, END, GAMES, FIXTURES } = league.data;
  const time = t => kickoff(t, state.clock);
  const pad = rows => padTo(rows, bodyRows);
  const table = () => state.season === "early" ? EARLY : END;
  const round = () => state.season === "early" ? ["", "8"] : num(league.played);
  const zone = pos => league.zone(pos, state.season);
  const live = (n, perGame) => gameRows(GAMES, n, perGame, { bodyRows, time });
  const blk = (st, d, h, hs, a, as) => gameBlock(st, d, h, hs, a, as, time);
  const stand = (...args) => standings(table, ...args);
  const [first, second, third] = EARLY.map(r => r[0]);
  const H = word => [word, "", ""];
  const header = H(league.name);
  const cup = league.cup;
  const games = Math.floor(bodyRows / 2);

  const VIEWS = {
    pts: stand("Points", "Standings: points", () => [league.matchday, ...round()], r => num(r[1]),
      "The everyday view. The header shows the matchday; each row shows a club and its points."),
    gd: stand("Goal difference", "Standings: goal difference", H("GOAL DIFFERENCE"), r => num(r[2]),
      "Negative values use the − flap (−1 to −9) or the squeezed −5 … −1 tens flaps (−10 to −59); below −59 a row shows ?."),
    gf: stand("Goals for", "Standings: goals for", H("GOALS FOR"), r => num(r[3]),
      "Goals scored. 100+ would use the 10 flap on the left module."),
    ga: stand("Goals against", "Standings: goals against", H("GOALS AGAINST"), r => num(r[3] - r[2]),
      "Goals conceded, in table order, so the numbers rise towards the bottom."),
    mov: stand("Movement", "Standings: movement", () => [league.matchday, ...round()], r => r[4] === "=" ? ["=", ""] : [r[4][0], r[4].slice(1)],
      "Places gained or lost since the last matchday: arrow on the left module, places on the right."),
    zones: stand("Zones", "Standings: zones", header, (_, i) => { const z = zone(i + 1); return [z, z]; },
      "Colour flaps on both digit modules: " + league.zones + " Points are hidden while this shows, so it suits a short flash between views."),

    l1: { g: "live", label: "1 game", title: "Live: one game with its events",
      build: () => ({ header: H("LIVE"), rows: pad([
        ...blk("2ND HALF", ["6", "7"], first, 2, second, 1), DIVIDER,
        ["GOAL!", "2", "3"], team(first), ["GOAL!", "4", "1"], team(second), ["RED CARD", "5", "8"], team(second), ["GOAL!", "6", "4"], team(first),
        DIVIDER, ...blk("KICK OFF", time(GAMES.find(g => typeof g[1] === "string")[1]), GAMES[1][2], null, GAMES[1][4], null)]),
        caption: "One game, so the spare rows carry an event log: event and minute, then the club, 2 rows per event. Printed flaps can't show player names, so the log shows who and when, not the scorer." }) },
    l3: { g: "live", label: Math.floor(bodyRows / 3) + " games", title: "Live: 3 rows per game",
      build: () => ({ header: H("LIVE"), rows: live(Math.floor(bodyRows / 3), 3),
        caption: "Status row (status on the name, minute on the digits), then home and away with scores. The status row separates games, so no divider is needed." }) },
    l4: { g: "live", label: "With dividers", title: "Live: 4 rows per game",
      build: () => ({ header: H("LIVE"), rows: live(Math.floor((bodyRows + 1) / 4), 4),
        caption: "Adds a divider between games, at the cost of games per page." }) },
    l2: { g: "live", label: "All " + games + " games", title: "Live: 2 rows per game",
      build: () => ({ header: H("LIVE"), rows: live(games, 2),
        caption: "The whole matchday on one screen, but no minute or status per game. Works when every game is in the same state, with the header carrying it." }) },
    res: { g: "live", label: "Results", title: "Results",
      build: () => ({ header: H("RESULTS"), rows: pad(GAMES.slice(0, games).flatMap(g => [[g[2], ...score(g[6])], [g[4], ...score(g[7])]])),
        caption: "Full-time scores, 2 rows per game: the header says RESULTS, so the whole matchday fits." }) },
    fix: { g: "live", label: "Fixtures", title: "Fixtures",
      build: () => {
        const rows = []; FIXTURES.forEach(f => { if (f.length === 1) rows.push(team(f[0])); else { rows.push([f[0], ...time(f[2])]); rows.push(team(f[1])); } });
        return { header: H("FIXTURES"), rows: pad(rows.slice(0, bodyRows)),
          caption: "Day rows, then each fixture as home (with the local kick-off time) and away. Toggle the clock for 12-hour US Eastern times." };
      } },

    cup: { g: "cups", label: cup.short + " live", title: cup.title + ", live",
      build: () => ({ header: [cup.name, "R", "4"], rows: pad([
        ...blk("EXTRA TIME", ["10", "4"], first, 2, "OPPONENT", 2), ...blk("PENALTIES", ["", ""], second, 4, "OPPONENT", 3),
        ...blk("FULL TIME", ["", ""], third, 3, EARLY[12][0], 1), ...blk("KICK OFF", time("t21:00"), EARLY[3][0], null, "OPPONENT", null)].slice(0, bodyRows)),
        caption: "The header shows the competition and round. Clubs outside the league show as OPPONENT. Extra time reaches minute 104 with the 10 flap; during PENALTIES the digits show the shootout score." }) },
    cupfinal: { g: "cups", label: cup.short + " final", title: cup.title + " final",
      build: () => ({ header: H(cup.final), rows: pad([
        ...blk("FULL TIME", ["", ""], first, 1, second, 1), DIVIDER, ...blk("PENALTIES", ["", ""], first, 3, second, 4), DIVIDER, [second, "", "#trophy"]]),
        caption: "A one-off final: the score after extra time and the shootout as separate blocks, then the winner with the trophy flap." }) },
    ucl: { g: "cups", label: "UCL league phase", title: "Champions League: league phase",
      build: () => ({ header: ["UCL MATCHDAY", "", "6"], rows: pad(league.europe.map(([c, p]) => [c, ...num(p)])),
        caption: "Where each of the league's clubs sits in the 36-team league phase: 1–8 go straight to the last 16, 9–24 to the play-off, 25–36 are out." }) },
    ucl16: { g: "cups", label: "UCL last 16", title: "Champions League last 16, 2nd leg",
      build: () => ({ header: ["UCL LAST 16", "L", "2"], rows: pad([
        ...blk("2ND HALF", ["7", "8"], first, 1, "OPPONENT", 0), ...blk("AGGREGATE", ["", ""], first, 3, "OPPONENT", 2),
        ...blk("HALF TIME", ["", ""], second, 0, "OPPONENT", 1), ...blk("AGGREGATE", ["", ""], second, 2, "OPPONENT", 2)]),
        caption: "Each game followed by an AGGREGATE block: 6 rows per tie." }) },

    intl: { g: "other", label: "International break", title: "International break",
      build: () => ({ header: H("INTERNATIONAL BREAK"), rows: EARLY.map(r => [r[0], ...num(r[1])]),
        caption: "No club games for about two weeks, so the table stays up with a header that says why." }) },
    off: { g: "other", label: "Off-season", title: "Off-season countdown",
      build: () => ({ header: ["SEASON STARTS IN", "4", "2"], rows: END.map(r => [r[0], ...num(r[1])]),
        caption: "Last season's final table with a countdown in days." }) },

    pzone: zoneFlash(table, zone, header,
      "The table, then the zone rows turn fully into their colour and back. Switch to End of season for the champions' yellow."),
    pchamp: champions({ bodyRows, champion: END[0][0], header, finalTable: END,
      caption: "Title clinched: the board goes yellow, the champions appear in the middle with the trophy, then the final table." }),
    pgoal: scoreWave({ bodyRows, header: H("LIVE"), hold: [["GOAL!", "6", "7"], [first, "", "2"], [second, "", "1"]],
      caption: "A red band rolls down the board, then the game sits in the middle on a red field. The real speed depends on how fast the drums turn." }),
    prain: rainbow({ bodyRows }),
    pcheck: checker({ bodyRows }),
    pflag: { g: "pat", label: "Flag", title: "Pattern: " + league.flag.name + " flag",
      build: () => {
        const c = league.flag.colours.map(x => x ? "c:" + x : "");
        const rows = league.flag.vertical ? Array.from({ length: bodyRows }, () => [c[0], c[1], c[2]]) : bands(c, bodyRows);
        return { header: H("INTERNATIONAL BREAK"), rows,
          caption: league.flag.vertical
            ? "The " + league.flag.name + " flag across the three columns: a vertical tricolour is distorted by the wide name column, but reads from a distance."
            : "The " + league.flag.name + " flag in horizontal bands down the board." };
      } },
  };

  return finishViews(VIEWS);
}

// The single-game boards (2 or 3 rows on the main drums), for the league's two top clubs.
export function createFootballMatchApp({ full, statusRow, league }) {
  const [home, away] = league.data.EARLY.map(r => r[0]);
  const cup = league.cup;
  return createMatchApp({
    full, statusRow, id: full.id + "-match",
    describe: "one game at a time, on the same modules and printed drums as the full board's club rows. All numbers are invented samples.",
    defaults: { view: "live", season: "early", clock: "24", zoom: "fit", anim: "on", marks: "on" },
    groups: [["live", "Matchday"], ["cups", "Cups"], ["pat", "Colour patterns"]],
    createViews: (state, { by, live, sc, team: club, fill: colour, BLANK: blank }) => {
      const time = t => kickoff(t, state.clock);
      const V = (g, label, title, build) => ({ g, label, title, build });
      return {
        pre: V("live", "Pre-match", "Before kick-off", () => ({
          frames: by([[club("SATURDAY"), ["KICK OFF", ...time("t21:00")]], [club(home), club(away)]],
            [[club("SATURDAY"), club(home), club(away)], [["KICK OFF", ...time("t21:00")], club(home), club(away)]]),
          still: 1, ms: 2500, caption: "The day and kick-off time, then the two clubs, home first. Toggle the clock for 12-hour US Eastern times." })),
        live: V("live", "Second half", "Live: second half", () => ({
          frames: live("2ND HALF", ["6", "7"], sc(home, 2, away, 1)), ms: 2500,
          caption: by("The score, then the status and minute on the home row for a moment.", "Status and minute on the top row, home and away with scores below.") })),
        ht: V("live", "Half time", "Half time", () => ({ frames: live("HALF TIME", ["", ""], sc(home, 1, away, 1)), ms: 2500,
          caption: by("The score alternates with HALF TIME.", "HALF TIME on the status row, the score below.") })),
        goal: V("live", "Goal", "Goal", () => ({
          frames: by([[colour("c:red"), colour("c:red")], [["GOAL!", "6", "7"], club(home)], sc(home, 2, away, 1)],
            [[colour("c:red"), colour("c:red"), colour("c:red")], [["GOAL!", "6", "7"], ...sc(home, 2, away, 1)], [["2ND HALF", "6", "7"], ...sc(home, 2, away, 1)]]),
          still: 2, ms: 1800, caption: "The board flashes red, shows GOAL! and the minute, then settles on the new score." })),
        var: V("live", "VAR check", "VAR check, no goal", () => ({
          frames: by([[["GOAL!", "8", "0"], club(away)], [["VAR CHECK", "8", "0"], club(away)], [["NO GOAL", "8", "1"], club(away)], sc(home, 2, away, 1)],
            [[["GOAL!", "8", "0"], ...sc(home, 2, away, 2)], [["VAR CHECK", "8", "0"], ...sc(home, 2, away, 2)], [["NO GOAL", "8", "1"], ...sc(home, 2, away, 1)]]),
          still: by(3, 2), ms: 2000, caption: "The away side score, VAR checks it, the goal is ruled out and the score goes back." })),
        ft: V("live", "Full time", "Full time", () => ({ frames: live("FULL TIME", ["", ""], sc(home, 2, away, 1)), ms: 2500,
          caption: by("The final score alternates with FULL TIME.", "FULL TIME over the final score.") })),
        cupfinal: V("cups", cup.short + " final", cup.title + " final", () => ({
          frames: by([[["FULL TIME", "", ""], blank], sc(home, 1, away, 1), [["PENALTIES", "", ""], blank], sc(home, 4, away, 5), [[away, "", "#trophy"], blank]],
            [[["FULL TIME", "", ""], ...sc(home, 1, away, 1)], [["PENALTIES", "", ""], ...sc(home, 4, away, 5)], [blank, [away, "", "#trophy"], blank]]),
          still: by(4, 2), ms: 2200, caption: "Full time, the shootout, then the winner with the trophy flap. The main drums can't name the competition." })),
        pchamp: V("pat", "Champions", "Pattern: champions", () => {
          const Y = colour("c:yellow"), T = [home, "", "#trophy"];
          return { frames: by([[Y, Y], [T, Y], [T, blank]], [[Y, Y, Y], [Y, T, Y], [blank, T, blank]]), still: 2, ms: 1500,
            caption: "Title clinched: the board goes yellow, then the champions appear with the trophy." };
        }),
      };
    },
    notes: () => [{ title: "Compared with the full board",
      text: "One game only, on the main name and digit drums: no table, multi-game matchday or fixture list." + (statusRow ? " The top row is the full board's status row, not a header." : " Status words and the minute share the home row with the score by alternating.") }],
  });
}

export { rowsLayout, BLANK, fill };
