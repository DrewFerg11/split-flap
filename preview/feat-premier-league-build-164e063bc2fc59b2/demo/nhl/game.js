import { app as full } from "./config.js";
import { MY_TEAM, POINTS, CUP_FINAL } from "./data.js";
import { faceoff, starMyTeam } from "./views.js";
import { createMatchApp } from "../league/match.js";
import { COLOUR_CYCLE, bigScore } from "../league/views.js";
import { num } from "../league/numbers.js";
// Single-game boards for the followed team's game, on the full board's main drums. Invented samples.

function createViews(state, { by, live, sc, team, fill, BLANK, rowCount }) {
  const time = t => faceoff(t, state.zone);
  const AWAY = "STARS", HOME = MY_TEAM;
  const V = (g, label, title, build, extra = {}) => ({ g, label, title, build, ...extra });
  // The followed team's colour for its scoring flash.
  const flash = fill("c:blue");

  return starMyTeam({
    pre: V("game", "Pre-game", "Before face-off", () => ({
      frames: by([[team(AWAY), team(HOME)], [["FACEOFF", ...time("t20:00")], BLANK]], [[["FACEOFF", ...time("t20:00")], team(AWAY), team(HOME)]]),
      ms: 2500,
      caption: by("Away above home, then the face-off time on the first row for a moment. Toggle Central for the home time zone.",
        "FACEOFF and the time over the two teams, away first. The star marks the followed team while its digits are free.") })),
    live: V("game", "Second period", "Live: second period", () => ({
      frames: live("PERIOD", ["", "2"], sc(AWAY, 1, HOME, 2)), ms: 2500,
      caption: by("The score, then PERIOD 2 on the first row for a moment. With two rows the board shows one or the other.",
        "PERIOD and its number on top, away and home with their scores below: the full board's 3-rows-per-game block.") })),
    int: V("game", "Intermission", "Second intermission", () => ({
      frames: live("INT", ["", "2"], sc(AWAY, 1, HOME, 2)), ms: 2500,
      caption: by("The score alternates with INT 2.", "INT 2 over the score.") })),
    goal: V("game", "Goal", "Goal", () => ({
      frames: by([[flash, flash], sc(AWAY, 1, HOME, 3)], [[flash, flash, flash], [["PERIOD", "", "3"], ...sc(AWAY, 1, HOME, 3)]]),
      still: 1, ms: 1800,
      caption: "The board flashes the team's colour (blue for the Blues), then shows the new score. GOAL is a header flap, so these boards, which only use the main drums, flash instead." })),
    ot: V("game", "Overtime", "Overtime", () => ({
      frames: live("OT", ["", ""], sc(AWAY, 3, HOME, 3)), ms: 2500,
      caption: by("The tied score alternates with OT.", "OT over the tied score.") })),
    so: V("game", "Shootout final", "Final after a shootout", () => ({
      frames: live("FINAL", ["", "SO"], sc(AWAY, 3, HOME, 4)), ms: 2500,
      caption: by("The final score alternates with FINAL SO: the SO is a squeezed flap on the right digit.", "FINAL with SO on the right digit, over the final score.") })),

    pts: V("other", "Points", "Both teams' points", () => ({
      frames: [[...by([], [BLANK]), [AWAY, ...num(POINTS[state.season][AWAY])], [HOME, ...num(POINTS[state.season][HOME])]]],
      caption: "Points for the two teams. Nothing on the main drums labels them, so this suits the days between games." }), { seasonal: true }),

    pchamp: V("pat", "Champions", "Pattern: champions", () => {
      const Y = fill("c:yellow"), T = [CUP_FINAL[4], "", "#trophy"];
      return { frames: by([[Y, Y], [T, Y], [T, BLANK]], [[Y, Y, Y], [Y, T, Y], [BLANK, T, BLANK]]), still: 2, ms: 1500,
        caption: "The Cup won: the board goes yellow, then the champions appear with the trophy." };
    }),
    prain: V("pat", "Rainbow", "Pattern: rainbow", () => {
      const P = COLOUR_CYCLE;
      return { frames: P.map((_, f) => Array.from({ length: rowCount }, (_, i) => fill(P[(i + 6 - f) % 6]))), ms: 900,
        caption: "All six colours rolling down the board, a row per step." };
    }),
  });
}

export const createGameApp = ({ statusRow }) => createMatchApp({
  full, statusRow, id: "nhl-game", createViews, teams: "away and home", fmt: bigScore,
  describe: "the followed team's game, on the same modules and printed drums as the full board's team rows. All scores are invented samples.",
  defaults: { view: "live", season: "mid", zone: "et", zoom: "fit", anim: "on", marks: "on" },
  groups: [["game", "Game night"], ["other", "Between games"], ["pat", "Colour patterns"]],
  notes: () => [{
    title: "Compared with the full board",
    text: statusRow
      ? "One game only: no standings, other games or schedule. Every row uses the main name and digit drums, so the top row is the full board's status row (PERIOD, INT, FACEOFF and the time), not a header: GOAL, days and labels are only on the header drums."
      : "One game only: no standings, other games or schedule, and no status row, so the period and face-off time share the first row with the score by alternating.",
  }],
});
