import { app as full } from "./config.js";
import { MY_TEAM, RECORDS, SUPER_BOWL } from "./data.js";
import { kickoff, starMyTeam } from "./views.js";
import { createMatchApp } from "../league/match.js";
import { COLOUR_CYCLE, bigScore } from "../league/views.js";
// Single-game boards for the followed team's game, on the full board's main drums. Invented samples.

function createViews(state, { by, live, sc, team, fill, BLANK, rowCount }) {
  const time = t => kickoff(t, state.zone);
  const AWAY = "TEXANS", HOME = MY_TEAM;
  const record = name => RECORDS[state.season][name].map(String);
  const V = (g, label, title, build, extra = {}) => ({ g, label, title, build, ...extra });
  // The followed team's colour for its scoring flash.
  const flash = fill("c:blue");

  return starMyTeam({
    pre: V("game", "Pre-game", "Before kickoff", () => ({
      frames: by([[team(AWAY), team(HOME)], [["KICKOFF", ...time("t13:00")], BLANK]], [[["KICKOFF", ...time("t13:00")], team(AWAY), team(HOME)]]),
      ms: 2500,
      caption: by("Away above home, then the kick-off time on the first row for a moment. Toggle Pacific for the West Coast time.",
        "KICKOFF and the time over the two teams, away first. The star marks the followed team while its digits are free.") })),
    live: V("game", "Fourth quarter", "Live: fourth quarter", () => ({
      frames: live("QTR", ["", "4"], sc(AWAY, 17, HOME, 24)), ms: 2500,
      caption: by("The score, then QTR 4 on the first row for a moment. With two rows the board shows one or the other.",
        "QTR and the quarter on top, away and home with their scores below: the full board's 3-rows-per-game block.") })),
    ht: V("game", "Halftime", "Halftime", () => ({
      frames: live("HALFTIME", ["", ""], sc(AWAY, 10, HOME, 14)), ms: 2500,
      caption: by("The score alternates with HALFTIME.", "HALFTIME over the score.") })),
    td: V("game", "Touchdown", "Touchdown", () => ({
      frames: by([[flash, flash], sc(AWAY, 17, HOME, 31)], [[flash, flash, flash], [["QTR", "", "4"], ...sc(AWAY, 17, HOME, 31)]]),
      still: 1, ms: 1800,
      caption: "The board flashes the team's colour (blue for the Colts), then shows the new score. TOUCHDOWN is a header flap, so these boards, which only use the main drums, flash instead." })),
    ot: V("game", "Overtime", "Overtime", () => ({
      frames: live("OT", ["", ""], sc(AWAY, 27, HOME, 27)), ms: 2500,
      caption: by("The tied score alternates with OT.", "OT over the tied score.") })),
    final: V("game", "Final", "Final", () => ({
      frames: live("FINAL", ["", ""], sc(AWAY, 17, HOME, 31)), ms: 2500,
      caption: by("The final score alternates with FINAL.", "FINAL over the final score.") })),

    rec: V("other", "Records", "Both teams' records", () => ({
      frames: [[...by([], [BLANK]), [AWAY, ...record(AWAY)], [HOME, ...record(HOME)]]],
      caption: "Wins on the left digit, losses on the right, for the two teams. Nothing on the main drums labels them, so this suits the days between games." }), { seasonal: true }),

    pchamp: V("pat", "Champions", "Pattern: champions", () => {
      const Y = fill("c:yellow"), T = [SUPER_BOWL[4], "", "#trophy"];
      return { frames: by([[Y, Y], [T, Y], [T, BLANK]], [[Y, Y, Y], [Y, T, Y], [BLANK, T, BLANK]]), still: 2, ms: 1500,
        caption: "Super Bowl won: the board goes yellow, then the champions appear with the trophy." };
    }),
    prain: V("pat", "Rainbow", "Pattern: rainbow", () => {
      const P = COLOUR_CYCLE;
      return { frames: P.map((_, f) => Array.from({ length: rowCount }, (_, i) => fill(P[(i + 6 - f) % 6]))), ms: 900,
        caption: "All six colours rolling down the board, a row per step." };
    }),
  });
}

export const createGameApp = ({ statusRow }) => createMatchApp({
  full, statusRow, id: "nfl-game", createViews, teams: "away and home", fmt: bigScore,
  describe: "the followed team's game, on the same modules and printed drums as the full board's team rows. All scores are invented samples.",
  defaults: { view: "live", season: "mid", zone: "et", zoom: "fit", anim: "on", marks: "on" },
  groups: [["game", "Game day"], ["other", "Between games"], ["pat", "Colour patterns"]],
  notes: () => [{
    title: "Compared with the full board",
    text: statusRow
      ? "One game only: no standings, other games or schedule. Every row uses the main name and digit drums, so the top row is the full board's status row (QTR, HALFTIME, KICKOFF and the time), not a header: TOUCHDOWN, days and labels are only on the header drums."
      : "One game only: no standings, other games or schedule, and no status row, so the quarter and kick-off time share the first row with the score by alternating.",
  }],
});
