import { num, score } from "./numbers.js";
// View builders shared by the league demos. A view is { g: group, label, title, build() } where build
// returns body frames (`rows`, or `frames` for a sequence) and the header row (`header`, or `hframes`).
// finishViews() puts the header row on top of every frame for the engine.

export const BLANK = ["", "", ""];
export const DIVIDER = ["|divider", "|divider", "|divider"];
export const fill = c => [c, c, c];
export const team = name => [name, "", ""];
export const COLOUR_CYCLE = ["c:red", "c:orange", "c:yellow", "c:green", "c:blue", "c:white"];

export const pad = (rows, bodyRows) => { while (rows.length < bodyRows) rows.push(["", "", ""]); return rows; };

// A score on both digit modules (tens left, units right), blank before kick-off; for sports that pass 19.
export const bigScore = s => s == null ? ["", ""] : num(s);

// One game as status, first and second team rows. `when` is the status digits, or a "tHH:MM" start time.
// `fmt` places a score on the digit modules: `score` (right module only) or `bigScore`.
export function gameBlock(status, when, home, hs, away, as, time, fmt = score) {
  return [[status, ...(typeof when === "string" ? time(when) : when)], [home, ...fmt(hs)], [away, ...fmt(as)]];
}

// The first n games of [status, when, team, score, team, score] at 2, 3 (status row) or 4 (plus divider) rows each.
export function gameRows(games, n, perGame, { bodyRows, time, fmt = score }) {
  const rows = [];
  games.slice(0, n).forEach((g, i) => {
    if (perGame === 4 && i > 0) rows.push(DIVIDER);
    const [status, home, away] = gameBlock(...g.slice(0, 6), time, fmt);
    if (perGame >= 3) rows.push(status);
    rows.push(home, away);
  });
  return pad(rows, bodyRows);
}

// A standings view: one row per team from table(), with the value columns from val(row, index).
export const standings = (table, label, title, header, val, caption) => ({ g: "stand", label, title, seasonal: true,
  build: () => ({ header: typeof header === "function" ? header() : header, rows: table().map((r, i) => [r[0], ...val(r, i)]), caption }) });

// Standings, then rows in a coloured zone turn fully into their colour and back.
export const zoneFlash = (table, zone, header, caption) => ({ g: "pat", label: "Zone flash", title: "Pattern: zone flash", seasonal: true,
  build: () => {
    const t = table().map(r => [r[0], ...num(r[1])]);
    const z = table().map((r, i) => { const c = zone(i + 1); return c ? fill(c) : [r[0], ...num(r[1])]; });
    return { header, frames: [t, z], still: 1, ms: 2200, caption };
  } });

// Title clinched: the board goes yellow, the champions appear mid-board with the trophy, then the final table.
export const champions = ({ bodyRows, champion, header, finalTable, caption }) => ({ g: "pat", label: "Champions", title: "Pattern: champions",
  build: () => {
    const Y = Array.from({ length: bodyRows }, () => fill("c:yellow"));
    const YH = fill("c:yellow"), T = [champion, "", "#trophy"];
    const f2 = Y.map((r, i) => i === Math.floor(bodyRows / 2) - 1 ? T : r);
    const f3 = finalTable.map(r => [r[0], ...num(r[1])]); f3[0] = T;
    return { header, hframes: [YH, YH, header, header], frames: [Y, f2, f2, f3], still: 1, ms: 1500, caption };
  } });

// A red band rolls down the board, then one game sits mid-board on a red field (rows: event, home, away).
// The header shows `header` while the band rolls and `holdHeader` (red by default) while the game holds.
export const scoreWave = ({ bodyRows, header, hold, caption, holdHeader = fill("c:red"),
  label = "Goal wave", title = "Pattern: goal wave" }) => ({ g: "pat", label, title,
  build: () => {
    const fr = [];
    for (let k = 0; k < bodyRows; k += 2) fr.push(Array.from({ length: bodyRows }, (_, i) => (i >= k && i < k + 3) ? fill("c:red") : ["", "", ""]));
    const field = Array.from({ length: bodyRows }, () => fill("c:red"));
    const mid = Math.floor(bodyRows / 2) - 2;
    hold.forEach((row, i) => { field[mid + i] = row; });
    const wave = fr.length;
    fr.push(field, field, field);
    const RD = fill("c:red");
    return { header, hframes: fr.map((_, k) => k === 0 ? RD : k >= wave ? holdHeader : header), frames: fr, still: wave, ms: 450, caption };
  } });

export const rainbow = ({ bodyRows }) => ({ g: "pat", label: "Rainbow", title: "Pattern: rainbow bands",
  build: () => {
    const P = COLOUR_CYCLE;
    const fr = P.map((_, f) => Array.from({ length: bodyRows }, (_, i) => fill(P[(i + 6 - f) % 6])));
    return { header: fill("c:red"), frames: fr, hframes: P.map((_, f) => fill(P[(11 - f) % 6])), ms: 900,
      caption: "All six colours in repeating bands, scrolling down a row each step. Needs all six colours on the name drum." };
  } });

export const checker = ({ bodyRows }) => ({ g: "pat", label: "Checker", title: "Pattern: checker",
  build: () => {
    const f = sh => Array.from({ length: bodyRows }, (_, i) => { const a = (i + sh) % 2 ? "c:red" : "c:white", b = (i + sh) % 2 ? "c:white" : "c:red"; return [a, b, a]; });
    return { header: ["", "", ""], frames: [f(0), f(1)], ms: 1200,
      caption: "Alternating colours across the three columns. The wide name column dominates, so vertical patterns look lopsided; horizontal bands work better." };
  } });

// Horizontal colour bands down the board, top to bottom ("" is a black band of blank flaps).
export const bands = (colours, bodyRows) => Array.from({ length: bodyRows }, (_, i) => fill(colours[Math.min(colours.length - 1, Math.floor(i * colours.length / bodyRows))]));

// The star (my-team) flap on a team's rows wherever its left digit module is free. Takes finished views.
export function starTeam(views, name) {
  const star = row => row[0] === name && row[1] === "" ? [row[0], "#star", row[2]] : row;
  return Object.fromEntries(Object.entries(views).map(([id, view]) => [id, {
    ...view, build() { const model = view.build(); return { ...model, frames: model.frames.map(frame => frame.map(star)) }; },
  }]));
}

// Prepend the header row to every body frame, as the engine expects.
export function finishViews(views) {
  return Object.fromEntries(Object.entries(views).map(([id, view]) => [id, {
    ...view, build() {
      const model = view.build();
      const rows = model.frames || [model.rows];
      return { ...model, frames: rows.map((frame, index) => [model.hframes?.[index] || model.header, ...frame]) };
    },
  }]));
}
