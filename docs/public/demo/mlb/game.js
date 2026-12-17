import { app as full } from "./config.js";
import { MY_TEAM, RECORDS, WORLD_SERIES } from "./data.js";
import { firstPitch, starMyTeam } from "./views.js";
import { createMatchApp } from "../league/match.js";
import { COLOUR_CYCLE, bigScore } from "../league/views.js";
import { num } from "../league/numbers.js";
// Single-game boards for the followed team's game, on the full board's main drums. Invented samples.

function createViews(state, { by, live, sc, team, fill, BLANK, rowCount }) {
  const time = t => firstPitch(t, state.zone);
  const AWAY = "CUBS", HOME = MY_TEAM;
  const V = (g, label, title, build, extra = {}) => ({ g, label, title, build, ...extra });
  // The followed team's colour for its home-run flash.
  const flash = fill("c:red");

  return starMyTeam({
    pre: V("game", "Pre-game", "Before first pitch", () => ({
      frames: by([[team(AWAY), team(HOME)], [["FIRST PITCH", ...time("t20:15")], BLANK]], [[["FIRST PITCH", ...time("t20:15")], team(AWAY), team(HOME)]]),
      ms: 2500,
      caption: by("Away above home, then the first-pitch time on the first row for a moment. Toggle Central for the home time zone.",
        "FIRST PITCH and the time over the two teams, away first. The star marks the followed team while its digits are free.") })),
    live: V("game", "Top of the 7th", "Live: top of the 7th", () => ({
      frames: live("TOP", ["", "7"], sc(AWAY, 3, HOME, 5)), ms: 2500,
      caption: by("The score, then TOP 7 on the first row for a moment. With two rows the board shows one or the other.",
        "The half-inning and its number on top, away and home with their runs below: the full board's 3-rows-per-game block.") })),
    mid: V("game", "Middle of the 7th", "Seventh-inning stretch", () => ({
      frames: live("MID", ["", "7"], sc(AWAY, 3, HOME, 5)), ms: 2500,
      caption: by("The score alternates with MID 7.", "MID 7 over the score.") })),
    hr: V("game", "Home run", "Home run", () => ({
      frames: by([[flash, flash], sc(AWAY, 3, HOME, 7)], [[flash, flash, flash], [["BOT", "", "7"], ...sc(AWAY, 3, HOME, 7)]]),
      still: 1, ms: 1800,
      caption: "The board flashes the team's colour (red for the Cardinals), then shows the new score. HOME RUN is a header flap, so these boards, which only use the main drums, flash instead." })),
    extra: V("game", "Extra innings", "Extra innings", () => ({
      frames: live("BOT", ["", "10"], sc(AWAY, 7, HOME, 7)), ms: 2500,
      caption: by("The tied score alternates with BOT 10: innings past 9 use the squeezed 10–19 flaps.", "BOT 10 over the tied score: innings past 9 use the squeezed 10–19 flaps.") })),
    final: V("game", "Final", "Final in ten", () => ({
      frames: live("FINAL", ["", "10"], sc(AWAY, 7, HOME, 8)), ms: 2500,
      caption: by("The final score alternates with FINAL 10, a walk-off in the tenth.", "FINAL 10 over the final score: a walk-off in the tenth.") })),
    delay: V("game", "Rain delay", "Rain delay", () => ({
      frames: live("DELAYED", ["", "4"], sc(AWAY, 1, HOME, 0)), ms: 2500,
      caption: by("The score alternates with DELAYED and the inning it stopped in.", "DELAYED and the inning over the score.") })),

    wins: V("other", "Wins", "Both teams' wins", () => ({
      frames: [[...by([], [BLANK]), [AWAY, ...num(RECORDS[state.season][AWAY][0])], [HOME, ...num(RECORDS[state.season][HOME][0])]]],
      caption: "Wins for the two teams. Nothing on the main drums labels them, so this suits the days between series." }), { seasonal: true }),

    pchamp: V("pat", "Champions", "Pattern: champions", () => {
      const Y = fill("c:yellow"), T = [WORLD_SERIES[4], "", "#trophy"];
      return { frames: by([[Y, Y], [T, Y], [T, BLANK]], [[Y, Y, Y], [Y, T, Y], [BLANK, T, BLANK]]), still: 2, ms: 1500,
        caption: "World Series won: the board goes yellow, then the champions appear with the trophy." };
    }),
    prain: V("pat", "Rainbow", "Pattern: rainbow", () => {
      const P = COLOUR_CYCLE;
      return { frames: P.map((_, f) => Array.from({ length: rowCount }, (_, i) => fill(P[(i + 6 - f) % 6]))), ms: 900,
        caption: "All six colours rolling down the board, a row per step." };
    }),
  });
}

export const createGameApp = ({ statusRow }) => createMatchApp({
  full, statusRow, id: "mlb-game", createViews, teams: "away and home", fmt: bigScore,
  describe: "the followed team's game, on the same modules and printed drums as the full board's team rows. All scores are invented samples.",
  defaults: { view: "live", season: "mid", zone: "et", zoom: "fit", anim: "on", marks: "on" },
  groups: [["game", "Game day"], ["other", "Between games"], ["pat", "Colour patterns"]],
  notes: () => [{
    title: "Compared with the full board",
    text: statusRow
      ? "One game only: no standings, other games or schedule. Every row uses the main name and digit drums, so the top row is the full board's status row (the half-inning, FIRST PITCH and the time), not a header: HOME RUN, days and labels are only on the header drums."
      : "One game only: no standings, other games or schedule, and no status row, so the inning and first-pitch time share the first row with the score by alternating.",
  }],
});
