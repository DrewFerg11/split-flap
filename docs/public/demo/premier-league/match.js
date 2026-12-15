import { app as full } from "./config.js";
import { EARLY, END } from "./data.js";
import { num, kickoff } from "./views.js";
// Single-game boards built from the full board's main modules and drums: home and away rows,
// optionally under a status row (the full board's 3-rows-per-game block). Invented samples.

const BLANK = ["", "", ""];
const club = name => [name, "", ""];
const sc = (home, hs, away, as) => [[home, "", String(hs)], [away, "", String(as)]];
const fill = c => [c, c, c];

export function createMatchApp({ statusRow }) {
  const rowCount = statusRow ? 3 : 2;
  const { colours, icons, typography, stepMs } = full;
  const drums = { name: full.drums.name, digit: full.drums.digit };
  const modules = () => [{ type: "name", drum: "name" }, { type: "digit", drum: "digit" }, { type: "digit", drum: "digit" }];
  const layout = { ...full.layout, rows: Array.from({ length: rowCount }, (_, i) => ({ label: String(i + 1), modules: modules() })) };

  function createViews(state) {
    const time = t => kickoff(t, state.clock);
    const table = () => state.season === "early" ? EARLY : END;
    const row = name => table().findIndex(r => r[0] === name);
    const LIV = "LIVERPOOL", ARS = "ARSENAL";
    // Pick the 2-row or 3-row version of frames or captions.
    const by = (two, three) => statusRow ? three : two;
    // A state with its score: on 3 rows the status row and score show together;
    // on 2 rows the score alternates with the status on the home row.
    const live = (status, minute, body) => by([body, [[status, ...minute], BLANK]], [[[status, ...minute], ...body]]);
    const V = (g, label, title, build, extra = {}) => ({ g, label, title, build, ...extra });

    return {
      pre: V("live", "Pre-match", "Before kick-off", () => ({
        frames: by([[club("SATURDAY"), ["KICK OFF", ...time("t17:30")]], [club(LIV), club(ARS)]],
          [[club("SATURDAY"), club(LIV), club(ARS)], [["KICK OFF", ...time("t17:30")], club(LIV), club(ARS)]]),
        still: 1, ms: 2500,
        caption: by("The day and kick-off time, then the two clubs, home first. Toggle the clock to see 12-hour Eastern times.",
          "The status row alternates between the day and the kick-off time above the two clubs. Toggle the clock to see 12-hour Eastern times.") })),
      live: V("live", "Second half", "Live: second half", () => ({
        frames: live("2ND HALF", ["6", "7"], sc(LIV, 2, ARS, 1)), ms: 2500,
        caption: by("The score, then the status and minute on the home row for a moment. With two rows the board shows one or the other, not both.",
          "Status and minute on the top row, home and away with scores below: the full board's 3-rows-per-game block. Added time keeps counting (2ND HALF 93 = 90+3).") })),
      ht: V("live", "Half time", "Half time", () => ({
        frames: live("HALF TIME", ["", ""], sc(LIV, 1, ARS, 1)), ms: 2500,
        caption: by("The score alternates with HALF TIME.", "HALF TIME on the status row, the score below.") })),
      goal: V("live", "Goal", "Goal", () => ({
        frames: by([[fill("c:red"), fill("c:red")], [["GOAL!", "6", "7"], club(LIV)], sc(LIV, 2, ARS, 1)],
          [[fill("c:red"), fill("c:red"), fill("c:red")], [["GOAL!", "6", "7"], ...sc(LIV, 2, ARS, 1)], [["2ND HALF", "6", "7"], ...sc(LIV, 2, ARS, 1)]]),
        still: 2, ms: 1800,
        caption: by("The board flashes red, shows GOAL!, the minute and the scoring club, then settles on the new score.",
          "The board flashes red, the status row shows GOAL! and the minute over the new score, then goes back to 2ND HALF.") })),
      var: V("live", "VAR check", "VAR check, no goal", () => ({
        frames: by([[["GOAL!", "8", "0"], club(ARS)], [["VAR CHECK", "8", "0"], club(ARS)], [["NO GOAL", "8", "1"], club(ARS)], sc(LIV, 2, ARS, 1)],
          [[["GOAL!", "8", "0"], ...sc(LIV, 2, ARS, 2)], [["VAR CHECK", "8", "0"], ...sc(LIV, 2, ARS, 2)],
            [["NO GOAL", "8", "1"], ...sc(LIV, 2, ARS, 1)], [["2ND HALF", "8", "1"], ...sc(LIV, 2, ARS, 1)]]),
        still: 3, ms: 2000,
        caption: "Arsenal score, VAR checks it, the goal is ruled out and the score goes back to 2–1." })),
      red: V("live", "Red card", "Red card", () => ({
        frames: by([[["RED CARD", "5", "8"], club(ARS)], sc(LIV, 1, ARS, 1)],
          [[["RED CARD", "5", "8"], club(ARS), BLANK], [["2ND HALF", "5", "8"], ...sc(LIV, 1, ARS, 1)]]),
        still: 1, ms: 2500,
        caption: "Event, minute and club, then back to the score. Printed flaps can't show player names." })),
      ft: V("live", "Full time", "Full time", () => ({
        frames: live("FULL TIME", ["", ""], sc(LIV, 2, ARS, 1)), ms: 2500,
        caption: by("The final score alternates with FULL TIME.", "FULL TIME over the final score.") })),

      et: V("cups", "Extra time", "FA Cup: extra time", () => ({
        frames: live("EXTRA TIME", ["10", "4"], sc(LIV, 2, "OPPONENT", 2)), ms: 2500,
        caption: "Minute 104 uses the 10 flap on the left digit. Non-EPL opponents show as OPPONENT; the board can't name the competition." })),
      pens: V("cups", "Penalties", "FA Cup: penalties", () => ({
        frames: by([sc(LIV, 2, "OPPONENT", 2), [["PENALTIES", "", ""], BLANK], sc(LIV, 4, "OPPONENT", 3)],
          [[["EXTRA TIME", "12", "0"], ...sc(LIV, 2, "OPPONENT", 2)], [["PENALTIES", "", ""], ...sc(LIV, 4, "OPPONENT", 3)]]),
        still: by(2, 1), ms: 2200,
        caption: "The 120-minute score, then the shootout score under PENALTIES. Once the shootout starts, the match score isn't visible." })),
      final: V("cups", "Cup final", "FA Cup final", () => ({
        frames: by([[["FULL TIME", "", ""], BLANK], sc("MAN CITY", 1, "CHELSEA", 1), [["PENALTIES", "", ""], BLANK], sc("MAN CITY", 4, "CHELSEA", 5), [["CHELSEA", "", "#trophy"], BLANK]],
          [[["FULL TIME", "", ""], ...sc("MAN CITY", 1, "CHELSEA", 1)], [["PENALTIES", "", ""], ...sc("MAN CITY", 4, "CHELSEA", 5)], [BLANK, ["CHELSEA", "", "#trophy"], BLANK]]),
        still: by(4, 2), ms: 2200,
        caption: "Full time, the shootout, then the winner with the trophy flap." })),
      agg: V("cups", "Two legs", "Two-legged tie, 2nd leg", () => ({
        frames: by([sc(ARS, 1, "OPPONENT", 0), [["2ND HALF", "7", "8"], BLANK], [["AGGREGATE", "", ""], BLANK], sc(ARS, 3, "OPPONENT", 2)],
          [[["2ND HALF", "7", "8"], ...sc(ARS, 1, "OPPONENT", 0)], [["AGGREGATE", "", ""], ...sc(ARS, 3, "OPPONENT", 2)]]),
        ms: 2200,
        caption: by("Tonight's score and minute, then AGGREGATE and the score over both legs.",
          "Tonight's score under the minute, then the aggregate score over both legs under AGGREGATE.") })),

      pts: V("other", "Points", "Both clubs' points", () => ({
        frames: [[...by([], [BLANK]), ...[LIV, ARS].map(name => [name, ...num(table()[row(name)][1])])]],
        caption: "League points for the two clubs. Nothing on the main drums says these are points, so this works best between matches." }), { seasonal: true }),
      pos: V("other", "Position", "League positions", () => ({
        frames: [[...by([], [BLANK]), ...[LIV, ARS].map(name => [name, ...num(row(name) + 1)])]],
        caption: "League positions for the two clubs. Without a label these read the same as points." }), { seasonal: true }),

      pchamp: V("pat", "Champions", "Pattern: champions", () => {
        const Y = fill("c:yellow"), T = ["LIVERPOOL", "", "#trophy"];
        return { frames: by([[Y, Y], [T, Y], [T, BLANK]], [[Y, Y, Y], [Y, T, Y], [BLANK, T, BLANK]]), still: 2, ms: 1500,
          caption: "Title clinched: the board goes yellow, then the champions appear with the trophy." };
      }),
      prain: V("pat", "Rainbow", "Pattern: rainbow", () => {
        const P = ["c:red", "c:orange", "c:yellow", "c:green", "c:blue", "c:white"];
        return { frames: P.map((_, f) => Array.from({ length: rowCount }, (_, i) => fill(P[(i + 6 - f) % 6]))), ms: 900,
          caption: "All six colours rolling down the board, a row per step." };
      }),
    };
  }

  return {
    id: "premier-league-match-" + rowCount,
    description: (statusRow ? "A status row plus home and away rows" : "Home and away rows only") +
      ": one game at a time, on the same modules and printed drums as the full board's club rows. All numbers are invented samples.",
    drums, layout, colours, icons, stepMs, typography,
    defaults: { view: "live", season: "early", clock: "24", zoom: "fit", anim: "on", marks: "on" },
    groups: [["live", "Matchday"], ["cups", "Cups, Europe"], ["other", "Between games"], ["pat", "Colour patterns"]],
    options: full.options,
    createViews,
    notes: [{
      title: "Compared with the full board",
      text: statusRow
        ? "One game only: no league table, multi-game matchday, fixture list or event log. Every row uses the main name and digit drums, so the top row is the full board's status row (status, minute, kick-off time), not a header: competition names, rounds and stat labels are only on the header drums."
        : "One game only: no league table, multi-game matchday, fixture list or event log, and no status row, so status words and the minute share the home row with the score by alternating.",
    }],
  };
}
