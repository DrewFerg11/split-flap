// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["ALAVÉS", "ATHLETIC CLUB", "ATLÉTICO MADRID", "BARCELONA", "CELTA VIGO", "ELCHE", "ESPANYOL", "GETAFE", "GIRONA", "LEVANTE", "MALLORCA", "OSASUNA", "RAYO VALLECANO", "REAL BETIS", "REAL MADRID", "REAL OVIEDO", "REAL SOCIEDAD", "SEVILLA", "VALENCIA", "VILLARREAL"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["REAL MADRID", 19, 6, 19, "↑1"],
  ["BARCELONA", 18, 5, 17, "↓2"],
  ["VILLARREAL", 18, 3, 15, "="],
  ["ATLÉTICO MADRID", 16, 3, 17, "="],
  ["CELTA VIGO", 16, 3, 13, "↑1"],
  ["ATHLETIC CLUB", 14, 3, 17, "↑1"],
  ["RAYO VALLECANO", 14, 3, 15, "↓1"],
  ["REAL BETIS", 13, 3, 18, "↑2"],
  ["SEVILLA", 13, -1, 16, "↑1"],
  ["OSASUNA", 12, 0, 13, "="],
  ["VALENCIA", 12, -1, 12, "="],
  ["GIRONA", 12, -3, 11, "↓1"],
  ["ALAVÉS", 11, 0, 8, "↓1"],
  ["REAL SOCIEDAD", 11, -1, 12, "↓1"],
  ["ESPANYOL", 11, -3, 10, "↑3"],
  ["LEVANTE", 9, -4, 8, "↑2"],
  ["GETAFE", 8, -3, 11, "↓1"],
  ["MALLORCA", 8, -7, 13, "↑3"],
  ["REAL OVIEDO", 7, -1, 9, "↑2"],
  ["ELCHE", 6, -5, 10, "↓1"]
];
export const END = [
  ["BARCELONA", 91, 28, 80, "="],
  ["REAL MADRID", 89, 28, 79, "="],
  ["ATLÉTICO MADRID", 87, 28, 79, "="],
  ["ATHLETIC CLUB", 77, 19, 70, "="],
  ["VILLARREAL", 75, 14, 78, "="],
  ["CELTA VIGO", 71, 14, 69, "="],
  ["REAL BETIS", 70, 11, 68, "="],
  ["REAL SOCIEDAD", 63, 3, 69, "="],
  ["GIRONA", 59, 0, 67, "="],
  ["SEVILLA", 57, -1, 66, "="],
  ["OSASUNA", 54, -5, 63, "="],
  ["RAYO VALLECANO", 53, -7, 60, "="],
  ["VALENCIA", 52, -7, 62, "="],
  ["ESPANYOL", 48, -9, 57, "="],
  ["MALLORCA", 44, -16, 53, "="],
  ["ALAVÉS", 40, -18, 52, "="],
  ["ELCHE", 39, -19, 51, "="],
  ["GETAFE", 38, -20, 53, "="],
  ["LEVANTE", 36, -19, 47, "="],
  ["REAL OVIEDO", 28, -24, 48, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "REAL MADRID", 3, "BARCELONA", 1, 3, 1],
  ["HALF TIME", ["", ""], "VILLARREAL", 0, "ATHLETIC CLUB", 0, 1, 0],
  ["2ND HALF", ["7", "1"], "ATLÉTICO MADRID", 2, "SEVILLA", 2, 3, 2],
  ["1ST HALF", ["3", "8"], "CELTA VIGO", 0, "OSASUNA", 0, 0, 0],
  ["2ND HALF", ["9", "3"], "RAYO VALLECANO", 3, "GIRONA", 0, 4, 0],
  ["KICK OFF", "t21:00", "REAL BETIS", null, "ALAVÉS", null, 1, 0],
  ["FULL TIME", ["", ""], "VALENCIA", 0, "ESPANYOL", 1, 1, 1],
  ["2ND HALF", ["5", "2"], "REAL SOCIEDAD", 0, "GETAFE", 2, 0, 2],
  ["GOAL!", ["6", "3"], "LEVANTE", 2, "REAL OVIEDO", 1, 2, 1],
  ["VAR CHECK", ["8", "0"], "MALLORCA", 3, "ELCHE", 0, 4, 0]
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
