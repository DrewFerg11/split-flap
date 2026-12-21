// Invented samples: these are not real records, scores or schedules.

// The followed team: the single-game boards and team board follow it, and the star flap marks it.
export const MY_TEAM = "CARDINALS";

export const DIVISIONS = {
  NATIONAL: {
    EAST: ["PHILLIES", "BRAVES", "METS", "MARLINS", "NATIONALS"],
    CENTRAL: ["CARDINALS", "CUBS", "BREWERS", "REDS", "PIRATES"],
    WEST: ["DODGERS", "PADRES", "DIAMONDBACKS", "GIANTS", "ROCKIES"],
  },
  AMERICAN: {
    EAST: ["YANKEES", "ORIOLES", "RED SOX", "BLUE JAYS", "RAYS"],
    CENTRAL: ["GUARDIANS", "TIGERS", "ROYALS", "TWINS", "WHITE SOX"],
    WEST: ["ASTROS", "MARINERS", "RANGERS", "ATHLETICS", "ANGELS"],
  },
};
export const TEAMS = Object.values(DIVISIONS).flatMap(league => Object.values(league).flat());

// Wins and losses around the halfway point and after all 162 games.
export const RECORDS = {
  mid: { PHILLIES: [50, 31], BRAVES: [45, 36], METS: [43, 38], MARLINS: [33, 48], NATIONALS: [34, 46],
    CARDINALS: [49, 32], CUBS: [46, 34], BREWERS: [44, 37], REDS: [39, 42], PIRATES: [35, 46],
    DODGERS: [48, 33], PADRES: [44, 37], DIAMONDBACKS: [41, 40], GIANTS: [40, 41], ROCKIES: [27, 54],
    YANKEES: [47, 34], ORIOLES: [45, 36], "RED SOX": [42, 39], "BLUE JAYS": [40, 41], RAYS: [38, 43],
    GUARDIANS: [46, 35], TIGERS: [44, 37], ROYALS: [41, 40], TWINS: [40, 41], "WHITE SOX": [25, 56],
    ASTROS: [45, 36], MARINERS: [44, 37], RANGERS: [40, 41], ATHLETICS: [36, 45], ANGELS: [34, 47] },
  end: { PHILLIES: [96, 66], BRAVES: [90, 72], METS: [88, 74], MARLINS: [62, 100], NATIONALS: [68, 94],
    CARDINALS: [102, 60], CUBS: [93, 69], BREWERS: [87, 75], REDS: [79, 83], PIRATES: [70, 92],
    DODGERS: [97, 65], PADRES: [91, 71], DIAMONDBACKS: [84, 78], GIANTS: [80, 82], ROCKIES: [55, 107],
    YANKEES: [95, 67], ORIOLES: [91, 71], "RED SOX": [84, 78], "BLUE JAYS": [80, 82], RAYS: [77, 85],
    GUARDIANS: [92, 70], TIGERS: [87, 75], ROYALS: [85, 77], TWINS: [81, 81], "WHITE SOX": [52, 110],
    ASTROS: [89, 73], MARINERS: [88, 74], RANGERS: [80, 82], ATHLETICS: [73, 89], ANGELS: [70, 92] },
};

// Today, away team first: [status, inning digits or "tHH:MM" Eastern first pitch, away, runs, home, runs].
export const GAMES = [
  ["TOP", ["", "7"], "CUBS", 3, "CARDINALS", 5],
  ["BOT", ["", "4"], "BREWERS", 2, "REDS", 2],
  ["MID", ["", "6"], "PHILLIES", 4, "BRAVES", 1],
  ["FINAL", ["", ""], "YANKEES", 6, "RED SOX", 4],
  ["END", ["", "8"], "DODGERS", 7, "PADRES", 3],
  ["DELAYED", ["", ""], "METS", 0, "MARLINS", 1],
  ["TOP", ["", "12"], "ASTROS", 4, "MARINERS", 4],
  ["FINAL", ["", "10"], "GUARDIANS", 3, "TIGERS", 2],
  ["BOT", ["", "2"], "ORIOLES", 0, "RAYS", 0],
  ["FIRST PITCH", "t20:10", "BLUE JAYS", null, "ROYALS", null],
  ["FIRST PITCH", "t22:07", "TWINS", null, "ANGELS", null],
  ["FIRST PITCH", "t21:45", "PIRATES", null, "GIANTS", null],
];

// Yesterday's finals: [away, runs, home, runs].
export const RESULTS = [
  ["CUBS", 2, "CARDINALS", 6], ["BREWERS", 5, "REDS", 4], ["PHILLIES", 3, "BRAVES", 7], ["YANKEES", 9, "RED SOX", 8],
  ["DODGERS", 4, "PADRES", 1], ["METS", 2, "MARLINS", 3], ["ASTROS", 6, "MARINERS", 0], ["GUARDIANS", 1, "TIGERS", 5],
  ["ORIOLES", 11, "RAYS", 3],
];

// Tomorrow: [away, home, "tHH:MM" Eastern first pitch].
export const SCHEDULE = [
  ["CUBS", "CARDINALS", "t20:15"], ["YANKEES", "RED SOX", "t19:10"], ["METS", "PHILLIES", "t18:40"],
  ["BRAVES", "MARLINS", "t18:40"], ["TIGERS", "GUARDIANS", "t19:10"], ["ROYALS", "TWINS", "t19:40"],
  ["RANGERS", "ASTROS", "t20:10"], ["ROCKIES", "DIAMONDBACKS", "t21:40"], ["PADRES", "DODGERS", "t22:10"],
];

// Division series, NL then AL: [team, series wins, team, series wins].
export const DIVISION_SERIES = [
  ["CARDINALS", 3, "PADRES", 1], ["DODGERS", 2, "PHILLIES", 2], ["YANKEES", 3, "MARINERS", 0], ["GUARDIANS", 2, "ORIOLES", 3],
];

// [team, series wins, team, series wins, winner]
export const WORLD_SERIES = ["YANKEES", 2, "CARDINALS", 4, "CARDINALS"];
