// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["ATALANTA", "BOLOGNA", "CAGLIARI", "COMO", "CREMONESE", "FIORENTINA", "GENOA", "HELLAS VERONA", "INTER", "JUVENTUS", "LAZIO", "LECCE", "MILAN", "NAPOLI", "PARMA", "PISA", "ROMA", "SASSUOLO", "TORINO", "UDINESE"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["NAPOLI", 19, 7, 18, "="],
  ["ATALANTA", 18, 3, 17, "↑1"],
  ["JUVENTUS", 17, 5, 17, "↑1"],
  ["MILAN", 16, 6, 17, "="],
  ["INTER", 16, 1, 16, "↑3"],
  ["LAZIO", 14, 4, 11, "="],
  ["ROMA", 14, 2, 13, "↑2"],
  ["COMO", 12, 1, 14, "↑1"],
  ["SASSUOLO", 12, -1, 12, "="],
  ["GENOA", 12, -3, 11, "↑1"],
  ["BOLOGNA", 11, 1, 14, "↑2"],
  ["LECCE", 11, 0, 10, "↑1"],
  ["FIORENTINA", 10, 1, 16, "↑3"],
  ["UDINESE", 10, -1, 11, "↑2"],
  ["TORINO", 10, -2, 11, "↓1"],
  ["CAGLIARI", 10, -2, 11, "↑1"],
  ["HELLAS VERONA", 7, -4, 12, "↓2"],
  ["PARMA", 6, -4, 14, "="],
  ["PISA", 6, -5, 10, "↑1"],
  ["CREMONESE", 5, -9, 9, "↓2"]
];
export const END = [
  ["NAPOLI", 89, 30, 81, "="],
  ["INTER", 86, 26, 77, "="],
  ["MILAN", 82, 24, 79, "="],
  ["JUVENTUS", 77, 21, 74, "="],
  ["ROMA", 77, 16, 75, "="],
  ["COMO", 74, 17, 68, "="],
  ["ATALANTA", 71, 12, 74, "="],
  ["LAZIO", 70, 11, 66, "="],
  ["BOLOGNA", 60, 1, 66, "="],
  ["TORINO", 59, -1, 60, "="],
  ["FIORENTINA", 57, 2, 67, "="],
  ["UDINESE", 57, -2, 61, "="],
  ["GENOA", 50, -7, 59, "="],
  ["SASSUOLO", 50, -8, 58, "="],
  ["PARMA", 43, -15, 56, "="],
  ["LECCE", 40, -17, 50, "="],
  ["CAGLIARI", 40, -18, 58, "="],
  ["HELLAS VERONA", 30, -29, 51, "="],
  ["CREMONESE", 30, -30, 47, "="],
  ["PISA", 28, -33, 48, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "NAPOLI", 3, "ATALANTA", 0, 4, 0],
  ["HALF TIME", ["", ""], "JUVENTUS", 1, "LAZIO", 1, 2, 1],
  ["2ND HALF", ["7", "1"], "MILAN", 3, "SASSUOLO", 2, 3, 2],
  ["1ST HALF", ["3", "8"], "INTER", 1, "GENOA", 2, 2, 2],
  ["2ND HALF", ["9", "3"], "ROMA", 1, "LECCE", 0, 2, 0],
  ["KICK OFF", "t20:45", "COMO", null, "FIORENTINA", null, 2, 0],
  ["FULL TIME", ["", ""], "BOLOGNA", 2, "TORINO", 0, 2, 0],
  ["2ND HALF", ["5", "2"], "UDINESE", 2, "HELLAS VERONA", 1, 2, 1],
  ["GOAL!", ["6", "3"], "CAGLIARI", 3, "PISA", 1, 3, 1],
  ["VAR CHECK", ["8", "0"], "PARMA", 0, "CREMONESE", 0, 1, 0]
];

export const FIXTURES = [
  ["SATURDAY"],
  ["ATALANTA", "NAPOLI", "t12:30"],
  ["LAZIO", "JUVENTUS", "t15:00"],
  ["SASSUOLO", "MILAN", "t18:00"],
  ["GENOA", "INTER", "t20:45"],
  ["SUNDAY"],
  ["LECCE", "ROMA", "t12:30"],
  ["FIORENTINA", "COMO", "t15:00"],
  ["TORINO", "BOLOGNA", "t18:00"],
  ["HELLAS VERONA", "UDINESE", "t20:45"]
];

// Clubs in the Champions League league phase: [club, position].
export const EUROPE = [["NAPOLI", 3], ["ATALANTA", 7], ["JUVENTUS", 14], ["MILAN", 22]];
