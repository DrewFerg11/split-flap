// Invented samples: these are not real records, scores or schedules.
export const DIVISIONS = {
  AFC: { EAST: ["BILLS", "DOLPHINS", "JETS", "PATRIOTS"], NORTH: ["RAVENS", "STEELERS", "BENGALS", "BROWNS"],
    SOUTH: ["TEXANS", "COLTS", "JAGUARS", "TITANS"], WEST: ["CHIEFS", "CHARGERS", "BRONCOS", "RAIDERS"] },
  NFC: { EAST: ["EAGLES", "COMMANDERS", "COWBOYS", "GIANTS"], NORTH: ["LIONS", "VIKINGS", "PACKERS", "BEARS"],
    SOUTH: ["FALCONS", "BUCCANEERS", "SAINTS", "PANTHERS"], WEST: ["SEAHAWKS", "RAMS", "CARDINALS", "49ERS"] },
};
export const TEAMS = Object.values(DIVISIONS).flatMap(conf => Object.values(conf).flat());

// Wins and losses after 9 games (midseason) and 17 (end of the regular season).
export const RECORDS = {
  mid: { BILLS: [7, 2], DOLPHINS: [5, 4], JETS: [4, 5], PATRIOTS: [2, 7], RAVENS: [6, 3], STEELERS: [6, 3], BENGALS: [4, 5],
    BROWNS: [2, 7], TEXANS: [5, 4], COLTS: [5, 4], JAGUARS: [3, 6], TITANS: [1, 8], CHIEFS: [8, 1], CHARGERS: [6, 3],
    BRONCOS: [5, 4], RAIDERS: [2, 7], EAGLES: [7, 2], COMMANDERS: [6, 3], COWBOYS: [4, 5], GIANTS: [2, 7], LIONS: [8, 1],
    VIKINGS: [7, 2], PACKERS: [6, 3], BEARS: [3, 6], FALCONS: [5, 4], BUCCANEERS: [5, 4], SAINTS: [3, 6], PANTHERS: [2, 7],
    SEAHAWKS: [5, 4], RAMS: [5, 4], CARDINALS: [4, 5], "49ERS": [4, 5] },
  end: { BILLS: [13, 4], DOLPHINS: [9, 8], JETS: [7, 10], PATRIOTS: [5, 12], RAVENS: [12, 5], STEELERS: [10, 7], BENGALS: [9, 8],
    BROWNS: [4, 13], TEXANS: [10, 7], COLTS: [8, 9], JAGUARS: [6, 11], TITANS: [3, 14], CHIEFS: [14, 3], CHARGERS: [11, 6],
    BRONCOS: [10, 7], RAIDERS: [4, 13], EAGLES: [13, 4], COMMANDERS: [11, 6], COWBOYS: [7, 10], GIANTS: [3, 14], LIONS: [14, 3],
    VIKINGS: [12, 5], PACKERS: [11, 6], BEARS: [5, 12], FALCONS: [8, 9], BUCCANEERS: [10, 7], SAINTS: [6, 11], PANTHERS: [5, 12],
    SEAHAWKS: [10, 7], RAMS: [10, 7], CARDINALS: [7, 10], "49ERS": [8, 9] },
};

// Sunday afternoon, away team first: [status, quarter digits or "tHH:MM" Eastern kick-off, away, score, home, score].
export const GAMES = [
  ["QTR", ["", "4"], "CHIEFS", 24, "BRONCOS", 20],
  ["HALFTIME", ["", ""], "LIONS", 14, "PACKERS", 10],
  ["QTR", ["", "3"], "BILLS", 17, "DOLPHINS", 17],
  ["QTR", ["", "2"], "EAGLES", 7, "COWBOYS", 3],
  ["FINAL", ["", ""], "RAVENS", 31, "BENGALS", 27],
  ["OT", ["", ""], "TEXANS", 23, "COLTS", 23],
  ["QTR", ["", "4"], "VIKINGS", 28, "BEARS", 13],
  ["QTR", ["", "1"], "SAINTS", 0, "PANTHERS", 7],
  ["HALFTIME", ["", ""], "BUCCANEERS", 13, "FALCONS", 21],
  ["FINAL OT", ["", ""], "JETS", 20, "PATRIOTS", 17],
  ["KICKOFF", "t16:05", "49ERS", null, "CARDINALS", null],
  ["KICKOFF", "t16:25", "RAMS", null, "SEAHAWKS", null],
];

// Last week's finals: [away, score, home, score].
export const RESULTS = [
  ["CHIEFS", 27, "RAIDERS", 20], ["BILLS", 30, "JETS", 6], ["RAVENS", 24, "STEELERS", 26], ["TEXANS", 19, "TITANS", 13],
  ["EAGLES", 34, "GIANTS", 10], ["LIONS", 41, "BEARS", 17], ["PACKERS", 16, "VIKINGS", 23], ["FALCONS", 22, "SAINTS", 24],
  ["SEAHAWKS", 20, "49ERS", 17], ["COWBOYS", 10, "COMMANDERS", 28],
];

// Next Sunday: [away, home, "tHH:MM" Eastern kick-off].
export const SCHEDULE = [
  ["JAGUARS", "TITANS", "t13:00"], ["STEELERS", "BROWNS", "t13:00"], ["GIANTS", "COMMANDERS", "t13:00"],
  ["PANTHERS", "FALCONS", "t13:00"], ["BEARS", "LIONS", "t13:00"], ["DOLPHINS", "PATRIOTS", "t13:00"],
  ["CHARGERS", "RAIDERS", "t16:05"], ["CARDINALS", "SEAHAWKS", "t16:25"], ["COWBOYS", "EAGLES", "t16:25"],
  ["BILLS", "CHIEFS", "t20:20"],
];

export const BYES = ["BENGALS", "COLTS", "RAMS", "SAINTS"];

// [away, score, home, score, winner]
export const SUPER_BOWL = ["LIONS", 24, "CHIEFS", 27, "CHIEFS"];
