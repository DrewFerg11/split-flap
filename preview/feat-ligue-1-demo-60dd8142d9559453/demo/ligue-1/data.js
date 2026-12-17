// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["ANGERS", "AUXERRE", "BREST", "LE HAVRE", "LENS", "LILLE", "LORIENT", "LYON", "MARSEILLE", "METZ", "MONACO", "NANTES", "NICE", "PARIS FC", "PARIS SG", "RENNES", "STRASBOURG", "TOULOUSE"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["MARSEILLE", 21, 7, 15, "↑3"],
  ["MONACO", 19, 7, 15, "↑1"],
  ["LILLE", 18, 5, 17, "↑1"],
  ["PARIS SG", 17, 6, 18, "↓1"],
  ["NICE", 15, 1, 15, "↓1"],
  ["BREST", 14, 2, 13, "↑3"],
  ["LENS", 14, 1, 17, "↑1"],
  ["LYON", 14, 0, 18, "↓1"],
  ["STRASBOURG", 14, 0, 15, "↓2"],
  ["AUXERRE", 13, 2, 10, "↓1"],
  ["RENNES", 11, -2, 11, "↓1"],
  ["TOULOUSE", 10, 1, 13, "↑1"],
  ["NANTES", 10, -1, 10, "↑1"],
  ["LE HAVRE", 9, -3, 8, "↑1"],
  ["PARIS FC", 9, -6, 9, "↓2"],
  ["ANGERS", 7, -3, 12, "↓1"],
  ["LORIENT", 7, -5, 10, "↑1"],
  ["METZ", 3, -12, 8, "↑2"]
];
export const END = [
  ["PARIS SG", 79, 26, 71, "="],
  ["MARSEILLE", 77, 23, 68, "="],
  ["LILLE", 74, 17, 68, "="],
  ["MONACO", 73, 21, 67, "="],
  ["LYON", 66, 12, 64, "="],
  ["LENS", 64, 8, 63, "="],
  ["NICE", 63, 7, 59, "="],
  ["TOULOUSE", 55, 0, 59, "="],
  ["STRASBOURG", 55, -1, 57, "="],
  ["RENNES", 54, 2, 60, "="],
  ["BREST", 50, -6, 53, "="],
  ["AUXERRE", 45, -10, 51, "="],
  ["NANTES", 43, -10, 52, "="],
  ["ANGERS", 42, -14, 52, "="],
  ["LORIENT", 37, -13, 46, "="],
  ["LE HAVRE", 33, -21, 46, "="],
  ["METZ", 29, -15, 45, "="],
  ["PARIS FC", 27, -26, 45, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "MARSEILLE", 3, "MONACO", 0, 3, 0],
  ["HALF TIME", ["", ""], "LILLE", 2, "BREST", 2, 3, 2],
  ["2ND HALF", ["7", "1"], "PARIS SG", 3, "STRASBOURG", 1, 3, 1],
  ["1ST HALF", ["3", "8"], "NICE", 3, "AUXERRE", 0, 3, 0],
  ["2ND HALF", ["9", "3"], "LENS", 1, "TOULOUSE", 2, 1, 2],
  ["KICK OFF", "t20:45", "LYON", null, "NANTES", null, 0, 2],
  ["FULL TIME", ["", ""], "RENNES", 1, "PARIS FC", 2, 2, 2],
  ["2ND HALF", ["5", "2"], "LE HAVRE", 0, "LORIENT", 2, 1, 2],
  ["GOAL!", ["6", "3"], "ANGERS", 3, "METZ", 1, 4, 1]
];

export const FIXTURES = [
  ["SATURDAY"],
  ["MONACO", "MARSEILLE", "t15:00"],
  ["BREST", "LILLE", "t17:00"],
  ["STRASBOURG", "PARIS SG", "t19:00"],
  ["AUXERRE", "NICE", "t20:45"],
  ["SUNDAY"],
  ["TOULOUSE", "LENS", "t15:00"],
  ["NANTES", "LYON", "t17:00"],
  ["PARIS FC", "RENNES", "t19:00"],
  ["LORIENT", "LE HAVRE", "t20:45"]
];

// Clubs in the Champions League league phase: [club, position].
export const EUROPE = [["MARSEILLE", 3], ["MONACO", 7], ["LILLE", 14], ["PARIS SG", 22]];
