// Invented samples: these are not real results, tables or fixtures.
export const CLUBS = ["ATALANTA", "BOLOGNA", "CAGLIARI", "COMO", "CREMONESE", "FIORENTINA", "GENOA", "HELLAS VERONA", "INTER", "JUVENTUS", "LAZIO", "LECCE", "MILAN", "NAPOLI", "PARMA", "PISA", "ROMA", "SASSUOLO", "TORINO", "UDINESE"];

// [club, points, goal difference, goals for, movement] after 8 matchdays and at the end of the season.
export const EARLY = [
  ["NAPOLI", 17, 7, 18, "↑2"],
  ["ATALANTA", 17, 3, 17, "="],
  ["JUVENTUS", 16, 5, 17, "↓2"],
  ["MILAN", 15, 6, 17, "="],
  ["INTER", 15, 1, 16, "="],
  ["LAZIO", 13, 4, 11, "="],
  ["ROMA", 13, 2, 13, "="],
  ["COMO", 11, 1, 14, "↑2"],
  ["SASSUOLO", 11, -1, 12, "="],
  ["GENOA", 11, -3, 11, "↓2"],
  ["BOLOGNA", 10, 1, 14, "="],
  ["LECCE", 10, 0, 10, "="],
  ["FIORENTINA", 9, 1, 16, "↑2"],
  ["UDINESE", 9, -1, 11, "↓1"],
  ["TORINO", 9, -2, 11, "↓1"],
  ["CAGLIARI", 9, -2, 11, "="],
  ["HELLAS VERONA", 6, -4, 12, "↑1"],
  ["PARMA", 5, -4, 14, "↓1"],
  ["PISA", 5, -5, 10, "="],
  ["CREMONESE", 5, -9, 9, "="]
];
export const END = [
  ["NAPOLI", 79, 27, 78, "="],
  ["INTER", 76, 28, 76, "="],
  ["JUVENTUS", 70, 20, 76, "="],
  ["MILAN", 69, 17, 76, "="],
  ["ROMA", 67, 16, 72, "="],
  ["ATALANTA", 64, 14, 73, "="],
  ["COMO", 59, 11, 69, "="],
  ["LAZIO", 58, 6, 69, "="],
  ["FIORENTINA", 56, 6, 62, "="],
  ["BOLOGNA", 53, 2, 69, "="],
  ["TORINO", 52, 1, 61, "="],
  ["UDINESE", 44, -9, 61, "="],
  ["SASSUOLO", 43, -11, 55, "="],
  ["GENOA", 42, -9, 62, "="],
  ["CAGLIARI", 41, -12, 56, "="],
  ["PARMA", 35, -17, 54, "="],
  ["LECCE", 35, -19, 53, "="],
  ["CREMONESE", 29, -25, 51, "="],
  ["PISA", 27, -18, 44, "="],
  ["HELLAS VERONA", 27, -28, 53, "="]
];

// [status, minute digits or "tHH:MM" local kick-off, home, score, away, score, final home, final away]
export const GAMES = [
  ["2ND HALF", ["6", "7"], "NAPOLI", 1, "ATALANTA", 0, 2, 0],
  ["HALF TIME", ["", ""], "JUVENTUS", 3, "LAZIO", 0, 4, 0],
  ["2ND HALF", ["7", "1"], "MILAN", 0, "SASSUOLO", 1, 1, 1],
  ["1ST HALF", ["3", "8"], "INTER", 0, "GENOA", 1, 0, 1],
  ["2ND HALF", ["9", "3"], "ROMA", 2, "LECCE", 1, 3, 1],
  ["KICK OFF", "t20:45", "COMO", null, "FIORENTINA", null, 2, 0],
  ["FULL TIME", ["", ""], "BOLOGNA", 1, "TORINO", 0, 1, 0],
  ["2ND HALF", ["5", "2"], "UDINESE", 0, "HELLAS VERONA", 0, 1, 0],
  ["GOAL!", ["6", "3"], "CAGLIARI", 1, "PISA", 1, 1, 1],
  ["VAR CHECK", ["8", "0"], "PARMA", 2, "CREMONESE", 0, 3, 0]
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
