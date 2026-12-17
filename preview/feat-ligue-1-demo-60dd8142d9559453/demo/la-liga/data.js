// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["ALAVÉS", "ATHLETIC CLUB", "ATLÉTICO MADRID", "BARCELONA", "CELTA VIGO", "ELCHE", "ESPANYOL", "GETAFE", "GIRONA", "LEVANTE", "MALLORCA", "OSASUNA", "RAYO VALLECANO", "REAL BETIS", "REAL MADRID", "REAL OVIEDO", "REAL SOCIEDAD", "SEVILLA", "VALENCIA", "VILLARREAL"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["REAL MADRID", 17, 6, 19, "↑1"],
  ["BARCELONA", 16, 5, 17, "↓1"],
  ["VILLARREAL", 16, 3, 15, "↑4"],
  ["ATLÉTICO MADRID", 14, 3, 17, "↓1"],
  ["CELTA VIGO", 14, 3, 13, "↓1"],
  ["ATHLETIC CLUB", 12, 3, 17, "="],
  ["RAYO VALLECANO", 12, 3, 15, "↓2"],
  ["REAL BETIS", 11, 3, 18, "="],
  ["SEVILLA", 11, -1, 16, "="],
  ["OSASUNA", 10, 0, 13, "↑2"],
  ["ALAVÉS", 10, 0, 8, "↓1"],
  ["REAL SOCIEDAD", 10, -1, 12, "↓1"],
  ["VALENCIA", 10, -1, 12, "="],
  ["GIRONA", 10, -3, 11, "↑1"],
  ["ESPANYOL", 10, -3, 10, "↓1"],
  ["LEVANTE", 8, -4, 8, "="],
  ["GETAFE", 7, -3, 11, "="],
  ["MALLORCA", 7, -7, 13, "="],
  ["REAL OVIEDO", 6, -1, 9, "="],
  ["ELCHE", 5, -5, 10, "="]
];
export const END = [
  ["BARCELONA", 77, 27, 78, "="],
  ["REAL MADRID", 76, 25, 77, "="],
  ["ATLÉTICO MADRID", 71, 21, 78, "="],
  ["REAL BETIS", 68, 20, 70, "="],
  ["VILLARREAL", 66, 18, 72, "="],
  ["ATHLETIC CLUB", 66, 15, 72, "="],
  ["CELTA VIGO", 64, 13, 69, "="],
  ["REAL SOCIEDAD", 61, 12, 65, "="],
  ["GIRONA", 59, 8, 65, "="],
  ["SEVILLA", 55, 3, 63, "="],
  ["OSASUNA", 46, -7, 63, "="],
  ["VALENCIA", 45, -6, 60, "="],
  ["RAYO VALLECANO", 43, -5, 59, "="],
  ["ESPANYOL", 42, -7, 56, "="],
  ["ALAVÉS", 37, -17, 55, "="],
  ["MALLORCA", 36, -14, 58, "="],
  ["GETAFE", 34, -20, 56, "="],
  ["ELCHE", 33, -18, 50, "="],
  ["LEVANTE", 24, -32, 52, "="],
  ["REAL OVIEDO", 23, -36, 46, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "REAL MADRID", 3, "BARCELONA", 2, 3, 2],
  ["HALF TIME", ["", ""], "VILLARREAL", 2, "ATHLETIC CLUB", 0, 2, 0],
  ["2ND HALF", ["7", "1"], "ATLÉTICO MADRID", 0, "SEVILLA", 0, 1, 0],
  ["1ST HALF", ["3", "8"], "CELTA VIGO", 3, "OSASUNA", 1, 3, 1],
  ["2ND HALF", ["9", "3"], "RAYO VALLECANO", 0, "REAL SOCIEDAD", 0, 0, 0],
  ["KICK OFF", "t21:00", "REAL BETIS", null, "VALENCIA", null, 2, 2],
  ["FULL TIME", ["", ""], "ALAVÉS", 1, "ESPANYOL", 0, 1, 0],
  ["2ND HALF", ["5", "2"], "GIRONA", 2, "GETAFE", 0, 3, 0],
  ["GOAL!", ["6", "3"], "LEVANTE", 2, "REAL OVIEDO", 2, 2, 2],
  ["VAR CHECK", ["8", "0"], "MALLORCA", 0, "ELCHE", 0, 1, 0]
];

export const FIXTURES = [
  ["SATURDAY"],
  ["BARCELONA", "REAL MADRID", "t14:00"],
  ["ATHLETIC CLUB", "VILLARREAL", "t16:15"],
  ["SEVILLA", "ATLÉTICO MADRID", "t18:30"],
  ["OSASUNA", "CELTA VIGO", "t21:00"],
  ["SUNDAY"],
  ["REAL SOCIEDAD", "RAYO VALLECANO", "t14:00"],
  ["VALENCIA", "REAL BETIS", "t16:15"],
  ["ESPANYOL", "ALAVÉS", "t18:30"],
  ["GETAFE", "GIRONA", "t21:00"]
];

// Clubs in the Champions League league phase: [club, position].
export const EUROPE = [["REAL MADRID", 3], ["BARCELONA", 7], ["VILLARREAL", 14], ["ATLÉTICO MADRID", 22]];
