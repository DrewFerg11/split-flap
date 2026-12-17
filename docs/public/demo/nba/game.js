import { app as full } from "./config.js";
import { MY_TEAM, RECORDS, FINALS } from "./data.js";
import { tipOff, starMyTeam } from "./views.js";
import { createMatchApp } from "../league/match.js";
import { COLOUR_CYCLE, bigScore } from "../league/views.js";
import { num } from "../league/numbers.js";
// Single-game boards for the followed team's game, on the full board's main drums. Invented samples.

function createViews(state, { by, live, sc, team, fill, BLANK, rowCount }) {
  const time = t => tipOff(t, state.zone);
  const AWAY = "CELTICS", HOME = MY_TEAM;
  const V = (g, label, title, build, extra = {}) => ({ g, label, title, build, ...extra });
  // The followed team's colour for its big-moment flash.
  const flash = fill("c:yellow");

  return starMyTeam({
    pre: V("game", "Pre-game", "Before tip-off", () => ({
      frames: by([[team(AWAY), team(HOME)], [["TIP-OFF", ...time("t19:00")], BLANK]], [[["TIP-OFF", ...time("t19:00")], team(AWAY), team(HOME)]]),
      ms: 2500,
      caption: by("Away above home, then the tip-off time on the first row for a moment. Toggle Pacific for the West Coast time.",
        "TIP-OFF and the time over the two teams, away first. The star marks the followed team while its digits are free.") })),
    live: V("game", "Fourth quarter", "Live: fourth quarter", () => ({
      frames: live("QTR", ["", "4"], sc(AWAY, 98, HOME, 104)), ms: 2500,
      caption: by("The score, then QTR 4 on the first row for a moment. Scores past 99 use the squeezed 10–19 flaps: 10 and 4 read 104.",
        "QTR and the quarter on top, away and home with their points below. Scores past 99 use the squeezed 10–19 flaps: 10 and 4 read 104.") })),
    half: V("game", "Halftime", "Halftime", () => ({
      frames: live("HALFTIME", ["", ""], sc(AWAY, 52, HOME, 56)), ms: 2500,
      caption: by("The score alternates with HALFTIME.", "HALFTIME over the score.") })),
    buzzer: V("game", "Buzzer beater", "Buzzer beater", () => ({
      frames: by([[flash, flash], sc(AWAY, 105, HOME, 107)], [[flash, flash, flash], [["FINAL", "", ""], ...sc(AWAY, 105, HOME, 107)]]),
      still: 1, ms: 1800,
      caption: "The board flashes the team's colour (gold for the Pacers), then shows the final score. BUZZER BEATER is a header flap, so these boards, which only use the main drums, flash instead." })),
    ot: V("game", "Overtime", "Double overtime", () => ({
      frames: live("OT", ["", "2"], sc(AWAY, 119, HOME, 119)), ms: 2500,
      caption: by("The tied score alternates with OT 2: the second overtime.", "OT 2 over the tied score: the second overtime.") })),
    final: V("game", "Final", "Final in overtime", () => ({
      frames: live("FINAL", ["", "OT"], sc(AWAY, 124, HOME, 127)), ms: 2500,
      caption: by("The final score alternates with FINAL OT: OT is a squeezed flap on the right digit.", "FINAL with OT on the right digit, over the final score.") })),

    wins: V("other", "Wins", "Both teams' wins", () => ({
      frames: [[...by([], [BLANK]), [AWAY, ...num(RECORDS[state.season][AWAY][0])], [HOME, ...num(RECORDS[state.season][HOME][0])]]],
      caption: "Wins for the two teams. Nothing on the main drums labels them, so this suits the days between games." }), { seasonal: true }),

    pchamp: V("pat", "Champions", "Pattern: champions", () => {
      const Y = fill("c:yellow"), T = [FINALS[4], "", "#trophy"];
      return { frames: by([[Y, Y], [T, Y], [T, BLANK]], [[Y, Y, Y], [Y, T, Y], [BLANK, T, BLANK]]), still: 2, ms: 1500,
        caption: "NBA Finals won: the board goes yellow, then the champions appear with the trophy." };
    }),
    prain: V("pat", "Rainbow", "Pattern: rainbow", () => {
      const P = COLOUR_CYCLE;
      return { frames: P.map((_, f) => Array.from({ length: rowCount }, (_, i) => fill(P[(i + 6 - f) % 6]))), ms: 900,
        caption: "All six colours rolling down the board, a row per step." };
    }),
  });
}

export const createGameApp = ({ statusRow }) => createMatchApp({
  full, statusRow, id: "nba-game", createViews, teams: "away and home", fmt: bigScore,
  describe: "the followed team's game, on the same modules and printed drums as the full board's team rows. All scores are invented samples.",
  defaults: { view: "live", season: "mid", zone: "et", zoom: "fit", anim: "on", marks: "on" },
  groups: [["game", "Game night"], ["other", "Between games"], ["pat", "Colour patterns"]],
  notes: () => [{
    title: "Compared with the full board",
    text: statusRow
      ? "One game only: no standings, other games or schedule. Every row uses the main name and digit drums, so the top row is the full board's status row (QTR, HALFTIME, TIP-OFF and the time), not a header: BUZZER BEATER, days and labels are only on the header drums."
      : "One game only: no standings, other games or schedule, and no status row, so the quarter and tip-off time share the first row with the score by alternating.",
  }],
});
