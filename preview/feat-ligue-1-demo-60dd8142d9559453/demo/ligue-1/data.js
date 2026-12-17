// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["ANGERS", "AUXERRE", "BREST", "LE HAVRE", "LENS", "LILLE", "LORIENT", "LYON", "MARSEILLE", "METZ", "MONACO", "NANTES", "NICE", "PARIS FC", "PARIS SG", "RENNES", "STRASBOURG", "TOULOUSE"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["MARSEILLE", 18, 7, 15, "="],
  ["MONACO", 16, 7, 15, "="],
  ["LILLE", 16, 5, 17, "↑1"],
  ["PARIS SG", 15, 6, 18, "↓1"],
  ["NICE", 13, 1, 15, "="],
  ["BREST", 12, 2, 13, "↑1"],
  ["LYON", 12, 0, 18, "↓1"],
  ["STRASBOURG", 12, 0, 15, "="],
  ["AUXERRE", 11, 2, 10, "="],
  ["LENS", 11, 1, 17, "="],
  ["TOULOUSE", 9, 1, 13, "="],
  ["NANTES", 9, -1, 10, "="],
  ["RENNES", 9, -2, 11, "↑1"],
  ["LE HAVRE", 8, -3, 8, "↑3"],
  ["PARIS FC", 8, -6, 9, "↓2"],
  ["ANGERS", 6, -3, 12, "↓1"],
  ["LORIENT", 6, -5, 10, "↑1"],
  ["METZ", 3, -12, 8, "↓2"]
];
export const END = [
  ["MARSEILLE", 67, 24, 69, "="],
  ["PARIS SG", 66, 24, 71, "="],
  ["MONACO", 62, 20, 68, "="],
  ["LILLE", 61, 18, 65, "="],
  ["LENS", 58, 12, 64, "="],
  ["LYON", 57, 16, 64, "="],
  ["NICE", 51, 6, 60, "="],
  ["STRASBOURG", 49, 2, 60, "="],
  ["RENNES", 49, 2, 55, "="],
  ["TOULOUSE", 42, -6, 53, "="],
  ["AUXERRE", 42, -6, 55, "="],
  ["BREST", 41, -4, 56, "="],
  ["NANTES", 38, -12, 50, "="],
  ["ANGERS", 32, -16, 48, "="],
  ["LORIENT", 32, -16, 49, "="],
  ["LE HAVRE", 30, -20, 48, "="],
  ["PARIS FC", 26, -18, 42, "="],
  ["METZ", 23, -26, 42, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "MARSEILLE", 3, "MONACO", 1, 3, 1],
  ["HALF TIME", ["", ""], "LILLE", 2, "BREST", 0, 2, 0],
  ["2ND HALF", ["7", "1"], "PARIS SG", 1, "AUXERRE", 0, 1, 0],
  ["1ST HALF", ["3", "8"], "NICE", 1, "LENS", 1, 2, 1],
  ["2ND HALF", ["9", "3"], "LYON", 3, "NANTES", 0, 4, 0],
  ["KICK OFF", "t20:45", "STRASBOURG", null, "RENNES", null, 0, 1],
  ["FULL TIME", ["", ""], "TOULOUSE", 2, "PARIS FC", 2, 2, 2],
  ["2ND HALF", ["5", "2"], "LE HAVRE", 3, "LORIENT", 1, 3, 1],
  ["GOAL!", ["6", "3"], "ANGERS", 3, "METZ", 0, 3, 0]
];

export const FIXTURES = [
  ["SATURDAY"],
  ["MONACO", "MARSEILLE", "t15:00"],
  ["BREST", "LILLE", "t17:00"],
  ["AUXERRE", "PARIS SG", "t19:00"],
  ["LENS", "NICE", "t20:45"],
  ["SUNDAY"],
  ["NANTES", "LYON", "t15:00"],
  ["RENNES", "STRASBOURG", "t17:00"],
  ["PARIS FC", "TOULOUSE", "t19:00"],
  ["LORIENT", "LE HAVRE", "t20:45"]
];

// Clubs in the Champions League league phase: [club, position].
export const EUROPE = [["MARSEILLE", 3], ["MONACO", 7], ["LILLE", 14], ["PARIS SG", 22]];
