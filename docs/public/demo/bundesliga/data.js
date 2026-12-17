// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["AUGSBURG", "BAYERN MUNICH", "DORTMUND", "FRANKFURT", "FREIBURG", "HAMBURG", "HEIDENHEIM", "HOFFENHEIM", "KÖLN", "LEVERKUSEN", "M'GLADBACH", "MAINZ", "RB LEIPZIG", "ST. PAULI", "STUTTGART", "UNION BERLIN", "WERDER BREMEN", "WOLFSBURG"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["DORTMUND", 18, 6, 15, "="],
  ["BAYERN MUNICH", 15, 6, 18, "="],
  ["FRANKFURT", 15, 1, 13, "↑1"],
  ["FREIBURG", 13, 5, 15, "↓1"],
  ["WERDER BREMEN", 13, 5, 12, "↑1"],
  ["STUTTGART", 13, 2, 17, "↓1"],
  ["LEVERKUSEN", 13, 1, 17, "↑1"],
  ["RB LEIPZIG", 12, 3, 14, "↓1"],
  ["HOFFENHEIM", 12, 3, 16, "="],
  ["UNION BERLIN", 12, 2, 15, "="],
  ["AUGSBURG", 11, 1, 15, "="],
  ["MAINZ", 11, -1, 12, "↑1"],
  ["M'GLADBACH", 9, -2, 13, "↓1"],
  ["KÖLN", 9, -3, 10, "↑2"],
  ["HAMBURG", 5, -4, 11, "="],
  ["WOLFSBURG", 5, -8, 11, "↓2"],
  ["ST. PAULI", 4, -7, 11, "="],
  ["HEIDENHEIM", 4, -10, 10, "="]
];
export const END = [
  ["BAYERN MUNICH", 71, 30, 71, "="],
  ["DORTMUND", 69, 27, 67, "="],
  ["LEVERKUSEN", 63, 19, 70, "="],
  ["RB LEIPZIG", 63, 16, 66, "="],
  ["STUTTGART", 62, 19, 66, "="],
  ["HOFFENHEIM", 54, 7, 64, "="],
  ["FRANKFURT", 53, 10, 62, "="],
  ["FREIBURG", 51, 7, 58, "="],
  ["WERDER BREMEN", 48, 3, 58, "="],
  ["UNION BERLIN", 44, -1, 55, "="],
  ["MAINZ", 41, -8, 56, "="],
  ["AUGSBURG", 38, -9, 51, "="],
  ["KÖLN", 37, -12, 50, "="],
  ["M'GLADBACH", 31, -18, 48, "="],
  ["HAMBURG", 28, -23, 51, "="],
  ["WOLFSBURG", 26, -24, 45, "="],
  ["ST. PAULI", 26, -25, 44, "="],
  ["HEIDENHEIM", 21, -18, 40, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "DORTMUND", 2, "BAYERN MUNICH", 0, 3, 0],
  ["HALF TIME", ["", ""], "FRANKFURT", 1, "STUTTGART", 2, 1, 2],
  ["2ND HALF", ["7", "1"], "FREIBURG", 2, "HOFFENHEIM", 1, 2, 1],
  ["1ST HALF", ["3", "8"], "WERDER BREMEN", 2, "UNION BERLIN", 1, 2, 1],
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
  ["HOFFENHEIM", "FREIBURG", "t20:30"],
  ["UNION BERLIN", "WERDER BREMEN", "t17:30"],
  ["SUNDAY"],
  ["MAINZ", "LEVERKUSEN", "t15:30"],
  ["M'GLADBACH", "RB LEIPZIG", "t18:30"],
  ["HAMBURG", "AUGSBURG", "t20:30"],
  ["ST. PAULI", "KÖLN", "t17:30"]
];

// Clubs in the Champions League league phase: [club, position].
export const EUROPE = [["DORTMUND", 3], ["BAYERN MUNICH", 7], ["FRANKFURT", 14], ["FREIBURG", 22]];
