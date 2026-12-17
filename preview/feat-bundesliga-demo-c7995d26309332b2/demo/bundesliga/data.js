// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["AUGSBURG", "BAYERN MUNICH", "DORTMUND", "FRANKFURT", "FREIBURG", "HAMBURG", "HEIDENHEIM", "HOFFENHEIM", "KÖLN", "LEVERKUSEN", "M'GLADBACH", "MAINZ", "RB LEIPZIG", "ST. PAULI", "STUTTGART", "UNION BERLIN", "WERDER BREMEN", "WOLFSBURG"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["DORTMUND", 20, 6, 15, "="],
  ["BAYERN MUNICH", 17, 6, 18, "="],
  ["FRANKFURT", 16, 1, 13, "↑1"],
  ["FREIBURG", 15, 5, 15, "↓1"],
  ["WERDER BREMEN", 15, 5, 12, "↑1"],
  ["STUTTGART", 15, 2, 17, "↓1"],
  ["LEVERKUSEN", 15, 1, 17, "↑1"],
  ["RB LEIPZIG", 14, 3, 14, "↓1"],
  ["UNION BERLIN", 14, 2, 15, "="],
  ["HOFFENHEIM", 12, 3, 16, "="],
  ["AUGSBURG", 12, 1, 15, "="],
  ["MAINZ", 12, -1, 12, "↑1"],
  ["M'GLADBACH", 10, -2, 13, "↓1"],
  ["KÖLN", 10, -3, 10, "↑2"],
  ["HAMBURG", 6, -4, 11, "="],
  ["WOLFSBURG", 6, -8, 11, "↓2"],
  ["ST. PAULI", 5, -7, 11, "="],
  ["HEIDENHEIM", 5, -10, 10, "="]
];
export const END = [
  ["BAYERN MUNICH", 81, 30, 71, "="],
  ["DORTMUND", 78, 27, 67, "="],
  ["LEVERKUSEN", 71, 19, 70, "="],
  ["RB LEIPZIG", 71, 16, 66, "="],
  ["STUTTGART", 70, 19, 66, "="],
  ["HOFFENHEIM", 62, 7, 64, "="],
  ["FRANKFURT", 61, 10, 62, "="],
  ["FREIBURG", 58, 7, 58, "="],
  ["WERDER BREMEN", 55, 3, 58, "="],
  ["UNION BERLIN", 50, -1, 55, "="],
  ["MAINZ", 46, -8, 56, "="],
  ["AUGSBURG", 43, -9, 51, "="],
  ["KÖLN", 42, -12, 50, "="],
  ["M'GLADBACH", 35, -18, 48, "="],
  ["HAMBURG", 32, -23, 51, "="],
  ["WOLFSBURG", 29, -24, 45, "="],
  ["ST. PAULI", 29, -25, 44, "="],
  ["HEIDENHEIM", 24, -18, 40, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "DORTMUND", 2, "BAYERN MUNICH", 0, 3, 0],
  ["HALF TIME", ["", ""], "FRANKFURT", 1, "STUTTGART", 2, 1, 2],
  ["2ND HALF", ["7", "1"], "FREIBURG", 2, "UNION BERLIN", 1, 2, 1],
  ["1ST HALF", ["3", "8"], "WERDER BREMEN", 2, "HOFFENHEIM", 1, 2, 1],
  ["2ND HALF", ["9", "3"], "LEVERKUSEN", 2, "MAINZ", 0, 3, 0],
  ["KICK OFF", "t17:30", "RB LEIPZIG", null, "M'GLADBACH", null, 1, 2],
  ["FULL TIME", ["", ""], "AUGSBURG", 2, "HAMBURG", 1, 2, 1],
  ["2ND HALF", ["5", "2"], "KÖLN", 0, "ST. PAULI", 1, 1, 1],
  ["GOAL!", ["6", "3"], "WOLFSBURG", 3, "HEIDENHEIM", 0, 3, 0]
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
