const M = "−";

// A number on two digit modules: [left flap, right flap]. The left module carries 1–19 (squeezed 10–19),
// − and the squeezed −1 … −5, so the pair shows −59 … 199; anything else shows ?.
export function num(n) {
  if (n < 0) { const a = -n; if (a < 10) return [M, String(a)]; if (a < 60) return [M + Math.floor(a / 10), String(a % 10)]; return ["", "?"]; }
  if (n < 10) return ["", String(n)];
  if (n < 200) return [String(Math.floor(n / 10)), String(n % 10)];
  return ["", "?"];
}

// Games back on the two digit modules: the leader shows −, a half game uses the ½ flap (3 and ½ read 3½).
export function gamesBack(gb) {
  if (gb === 0) return ["", M];
  const whole = Math.floor(gb);
  if (gb === whole) return num(whole);
  return whole === 0 ? ["", "½"] : whole < 20 ? [String(whole), "½"] : ["", "?"];
}

// A score on the right digit module only (blank before kick-off).
export const score = s => s == null ? ["", ""] : ["", String(s)];

// "t17:30" -> [hour flap, minute flap], shifted by whole hours and optionally on a 12-hour clock.
export function clockTime(t, { shift = 0, twelveHour = false } = {}) {
  let [h, m] = t.slice(1).split(":").map(Number);
  h = (h + shift + 24) % 24;
  if (twelveHour) h = h % 12 || 12;
  return [String(h), ":" + String(m).padStart(2, "0")];
}
