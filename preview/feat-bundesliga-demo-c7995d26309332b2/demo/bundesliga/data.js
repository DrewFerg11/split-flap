// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["AUGSBURG", "BAYERN MUNICH", "DORTMUND", "FRANKFURT", "FREIBURG", "HAMBURG", "HEIDENHEIM", "HOFFENHEIM", "KÖLN", "LEVERKUSEN", "M'GLADBACH", "MAINZ", "RB LEIPZIG", "ST. PAULI", "STUTTGART", "UNION BERLIN", "WERDER BREMEN", "WOLFSBURG"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["DORTMUND", 20, 6, 15, "↑2"],
  ["BAYERN MUNICH", 17, 6, 18, "↑2"],
  ["FRANKFURT", 16, 1, 13, "↑2"],
  ["FREIBURG", 15, 5, 15, "="],
  ["WERDER BREMEN", 15, 5, 12, "↓1"],
  ["STUTTGART", 15, 2, 17, "↑1"],
  ["LEVERKUSEN", 15, 1, 17, "↑1"],
  ["RB LEIPZIG", 14, 3, 14, "↓1"],
  ["UNION BERLIN", 14, 2, 15, "↑1"],
  ["HOFFENHEIM", 12, 3, 16, "="],
  ["AUGSBURG", 12, 1, 15, "↑1"],
  ["MAINZ", 12, -1, 12, "="],
  ["M'GLADBACH", 10, -2, 13, "↑2"],
  ["KÖLN", 10, -3, 10, "↓1"],
  ["HAMBURG", 6, -4, 11, "↓1"],
  ["WOLFSBURG", 6, -8, 11, "↓1"],
  ["ST. PAULI", 5, -7, 11, "↓2"],
  ["HEIDENHEIM", 5, -10, 10, "↓1"]
];
export const END = [
  ["BAYERN MUNICH", 82, 28, 70, "="],
  ["DORTMUND", 79, 24, 71, "="],
  ["LEVERKUSEN", 75, 20, 69, "="],
  ["RB LEIPZIG", 74, 20, 65, "="],
  ["STUTTGART", 67, 16, 62, "="],
  ["FRANKFURT", 66, 8, 63, "="],
  ["HOFFENHEIM", 61, 6, 59, "="],
  ["FREIBURG", 60, 6, 62, "="],
  ["UNION BERLIN", 54, 2, 59, "="],
  ["WERDER BREMEN", 52, -2, 58, "="],
  ["MAINZ", 51, -2, 55, "="],
  ["AUGSBURG", 45, -8, 52, "="],
  ["M'GLADBACH", 42, -10, 51, "="],
  ["KÖLN", 42, -12, 52, "="],
  ["WOLFSBURG", 32, -20, 48, "="],
  ["HAMBURG", 31, -22, 46, "="],
  ["ST. PAULI", 26, -28, 46, "="],
  ["HEIDENHEIM", 24, -26, 40, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "DORTMUND", 0, "BAYERN MUNICH", 0, 0, 0],
  ["HALF TIME", ["", ""], "FRANKFURT", 0, "STUTTGART", 2, 1, 2],
  ["2ND HALF", ["7", "1"], "FREIBURG", 1, "UNION BERLIN", 1, 2, 1],
  ["1ST HALF", ["3", "8"], "WERDER BREMEN", 3, "HOFFENHEIM", 1, 3, 1],
  ["2ND HALF", ["9", "3"], "LEVERKUSEN", 2, "MAINZ", 2, 3, 2],
  ["KICK OFF", "t17:30", "RB LEIPZIG", null, "M'GLADBACH", null, 0, 0],
  ["FULL TIME", ["", ""], "AUGSBURG", 0, "HAMBURG", 1, 0, 1],
  ["2ND HALF", ["5", "2"], "KÖLN", 1, "ST. PAULI", 1, 2, 1],
  ["GOAL!", ["6", "3"], "WOLFSBURG", 3, "HEIDENHEIM", 1, 3, 1]
];

export const FIXTURES = [
  ["SATURDAY"],
  ["BAYERN MUNICH", "DORTMUND", "t15:30"],
  ["STUTTGART", "FRANKFURT", "t18:30"],
  ["UNION BERLIN", "FREIBURG", "t20:30"],
  ["HOFFENHEIM", "WERDER BREMEN", "t17:30"],
  ["SUNDAY"],
  ["MAINZ", "LEVERKUSEN", "t15:30"],
  ["M'GLADBACH", "RB LEIPZIG", "t18:30"],
  ["HAMBURG", "AUGSBURG", "t20:30"],
  ["ST. PAULI", "KÖLN", "t17:30"]
];

// Clubs in the Champions League league phase: [club, position].
export const EUROPE = [["DORTMUND", 3], ["BAYERN MUNICH", 7], ["FRANKFURT", 14], ["FREIBURG", 22]];
