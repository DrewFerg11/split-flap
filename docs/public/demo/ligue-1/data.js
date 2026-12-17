// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["ANGERS", "AUXERRE", "BREST", "LE HAVRE", "LENS", "LILLE", "LORIENT", "LYON", "MARSEILLE", "METZ", "MONACO", "NANTES", "NICE", "PARIS FC", "PARIS SG", "RENNES", "STRASBOURG", "TOULOUSE"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["MARSEILLE", 21, 7, 15, "="],
  ["MONACO", 19, 7, 15, "="],
  ["LILLE", 18, 5, 17, "↑1"],
  ["PARIS SG", 17, 6, 18, "↓1"],
  ["NICE", 15, 1, 15, "="],
  ["BREST", 14, 2, 13, "↑1"],
  ["LENS", 14, 1, 17, "↓1"],
  ["LYON", 14, 0, 18, "="],
  ["STRASBOURG", 14, 0, 15, "="],
  ["AUXERRE", 13, 2, 10, "="],
  ["RENNES", 11, -2, 11, "="],
  ["TOULOUSE", 10, 1, 13, "="],
  ["NANTES", 10, -1, 10, "↑1"],
  ["LE HAVRE", 9, -3, 8, "↑3"],
  ["PARIS FC", 9, -6, 9, "↓2"],
  ["ANGERS", 7, -3, 12, "↓1"],
  ["LORIENT", 7, -5, 10, "↑1"],
  ["METZ", 3, -12, 8, "↓2"]
];
export const END = [
  ["MARSEILLE", 79, 24, 69, "="],
  ["PARIS SG", 78, 24, 71, "="],
  ["MONACO", 73, 20, 68, "="],
  ["LILLE", 71, 18, 65, "="],
  ["LENS", 68, 12, 64, "="],
  ["LYON", 67, 16, 64, "="],
  ["NICE", 60, 6, 60, "="],
  ["STRASBOURG", 58, 2, 60, "="],
  ["RENNES", 57, 2, 55, "="],
  ["TOULOUSE", 49, -6, 53, "="],
  ["AUXERRE", 49, -6, 55, "="],
  ["BREST", 48, -4, 56, "="],
  ["NANTES", 44, -12, 50, "="],
  ["ANGERS", 38, -16, 48, "="],
  ["LORIENT", 37, -16, 49, "="],
  ["LE HAVRE", 35, -20, 48, "="],
  ["PARIS FC", 31, -18, 42, "="],
  ["METZ", 27, -26, 42, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "MARSEILLE", 3, "MONACO", 1, 3, 1],
  ["HALF TIME", ["", ""], "LILLE", 2, "BREST", 0, 2, 0],
  ["2ND HALF", ["7", "1"], "PARIS SG", 1, "STRASBOURG", 0, 1, 0],
  ["1ST HALF", ["3", "8"], "NICE", 1, "AUXERRE", 1, 2, 1],
  ["2ND HALF", ["9", "3"], "LENS", 3, "TOULOUSE", 0, 4, 0],
  ["KICK OFF", "t20:45", "LYON", null, "NANTES", null, 0, 1],
  ["FULL TIME", ["", ""], "RENNES", 2, "PARIS FC", 2, 2, 2],
  ["2ND HALF", ["5", "2"], "LE HAVRE", 3, "LORIENT", 1, 3, 1],
  ["GOAL!", ["6", "3"], "ANGERS", 3, "METZ", 0, 3, 0]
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
