// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["ALAVÉS", "ATHLETIC CLUB", "ATLÉTICO MADRID", "BARCELONA", "CELTA VIGO", "ELCHE", "ESPANYOL", "GETAFE", "GIRONA", "LEVANTE", "MALLORCA", "OSASUNA", "RAYO VALLECANO", "REAL BETIS", "REAL MADRID", "REAL OVIEDO", "REAL SOCIEDAD", "SEVILLA", "VALENCIA", "VILLARREAL"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["REAL MADRID", 19, 6, 19, "↑1"],
  ["BARCELONA", 18, 5, 17, "↓1"],
  ["VILLARREAL", 18, 3, 15, "↑4"],
  ["ATLÉTICO MADRID", 16, 3, 17, "↓1"],
  ["CELTA VIGO", 16, 3, 13, "↓1"],
  ["ATHLETIC CLUB", 14, 3, 17, "="],
  ["RAYO VALLECANO", 14, 3, 15, "↓2"],
  ["REAL BETIS", 13, 3, 18, "="],
  ["SEVILLA", 13, -1, 16, "="],
  ["OSASUNA", 12, 0, 13, "↑2"],
  ["VALENCIA", 12, -1, 12, "↓1"],
  ["GIRONA", 12, -3, 11, "↓1"],
  ["ALAVÉS", 11, 0, 8, "="],
  ["REAL SOCIEDAD", 11, -1, 12, "↑1"],
  ["ESPANYOL", 11, -3, 10, "↓1"],
  ["LEVANTE", 9, -4, 8, "="],
  ["GETAFE", 8, -3, 11, "="],
  ["MALLORCA", 8, -7, 13, "="],
  ["REAL OVIEDO", 7, -1, 9, "="],
  ["ELCHE", 6, -5, 10, "="]
];
export const END = [
  ["BARCELONA", 89, 27, 78, "="],
  ["REAL MADRID", 87, 25, 77, "="],
  ["ATLÉTICO MADRID", 82, 21, 78, "="],
  ["REAL BETIS", 78, 20, 70, "="],
  ["VILLARREAL", 76, 18, 72, "="],
  ["ATHLETIC CLUB", 76, 15, 72, "="],
  ["CELTA VIGO", 74, 13, 69, "="],
  ["REAL SOCIEDAD", 70, 12, 65, "="],
  ["GIRONA", 68, 8, 65, "="],
  ["SEVILLA", 63, 3, 63, "="],
  ["OSASUNA", 53, -7, 63, "="],
  ["VALENCIA", 52, -6, 60, "="],
  ["RAYO VALLECANO", 50, -5, 59, "="],
  ["ESPANYOL", 48, -7, 56, "="],
  ["ALAVÉS", 42, -17, 55, "="],
  ["MALLORCA", 41, -14, 58, "="],
  ["GETAFE", 39, -20, 56, "="],
  ["ELCHE", 38, -18, 50, "="],
  ["LEVANTE", 28, -32, 52, "="],
  ["REAL OVIEDO", 26, -36, 46, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "REAL MADRID", 3, "BARCELONA", 2, 3, 2],
  ["HALF TIME", ["", ""], "VILLARREAL", 2, "ATHLETIC CLUB", 0, 2, 0],
  ["2ND HALF", ["7", "1"], "ATLÉTICO MADRID", 0, "SEVILLA", 0, 1, 0],
  ["1ST HALF", ["3", "8"], "CELTA VIGO", 3, "OSASUNA", 1, 3, 1],
  ["2ND HALF", ["9", "3"], "RAYO VALLECANO", 0, "GIRONA", 0, 0, 0],
  ["KICK OFF", "t21:00", "REAL BETIS", null, "ALAVÉS", null, 2, 2],
  ["FULL TIME", ["", ""], "VALENCIA", 1, "ESPANYOL", 0, 1, 0],
  ["2ND HALF", ["5", "2"], "REAL SOCIEDAD", 2, "GETAFE", 0, 3, 0],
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
  ["GIRONA", "RAYO VALLECANO", "t14:00"],
  ["ALAVÉS", "REAL BETIS", "t16:15"],
  ["ESPANYOL", "VALENCIA", "t18:30"],
  ["GETAFE", "REAL SOCIEDAD", "t21:00"]
];

// Clubs in the Champions League league phase: [club, position].
export const EUROPE = [["REAL MADRID", 3], ["BARCELONA", 7], ["VILLARREAL", 14], ["ATLÉTICO MADRID", 22]];
