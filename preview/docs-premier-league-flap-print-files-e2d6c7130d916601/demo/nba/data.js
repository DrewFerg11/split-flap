// Invented samples: these are not real records, scores or schedules.

// The followed team: the single-game boards and team board follow it, and the star flap marks it.
export const MY_TEAM = "PACERS";

export const DIVISIONS = {
  EASTERN: {
    ATLANTIC: ["CELTICS", "KNICKS", "76ERS", "RAPTORS", "NETS"],
    CENTRAL: ["PACERS", "CAVALIERS", "BUCKS", "PISTONS", "BULLS"],
    SOUTHEAST: ["MAGIC", "HEAT", "HAWKS", "HORNETS", "WIZARDS"],
  },
  WESTERN: {
    NORTHWEST: ["THUNDER", "NUGGETS", "TIMBERWOLVES", "JAZZ", "TRAIL BLAZERS"],
    PACIFIC: ["LAKERS", "WARRIORS", "CLIPPERS", "SUNS", "KINGS"],
    SOUTHWEST: ["ROCKETS", "MAVERICKS", "GRIZZLIES", "SPURS", "PELICANS"],
  },
};
export const TEAMS = Object.values(DIVISIONS).flatMap(conf => Object.values(conf).flat());

// Wins and losses around the halfway point and after all 82 games.
export const RECORDS = {
  mid: { PACERS: [30, 11], CELTICS: [29, 12], KNICKS: [26, 15], CAVALIERS: [26, 14], MAGIC: [23, 18], BUCKS: [22, 18],
    HEAT: [22, 19], PISTONS: [21, 20], "76ERS": [19, 21], HAWKS: [20, 21], BULLS: [18, 23], RAPTORS: [15, 26], NETS: [13, 27],
    HORNETS: [11, 29], WIZARDS: [9, 31],
    THUNDER: [31, 10], NUGGETS: [27, 14], TIMBERWOLVES: [26, 15], LAKERS: [25, 16], ROCKETS: [24, 16], WARRIORS: [23, 18],
    CLIPPERS: [22, 19], MAVERICKS: [22, 19], GRIZZLIES: [21, 20], SUNS: [20, 21], KINGS: [19, 22], SPURS: [17, 23],
    PELICANS: [14, 27], JAZZ: [12, 29], "TRAIL BLAZERS": [11, 29] },
  end: { PACERS: [61, 21], CELTICS: [58, 24], KNICKS: [53, 29], CAVALIERS: [52, 30], MAGIC: [47, 35], BUCKS: [46, 36],
    HEAT: [44, 38], PISTONS: [42, 40], "76ERS": [40, 42], HAWKS: [39, 43], BULLS: [36, 46], RAPTORS: [30, 52], NETS: [26, 56],
    HORNETS: [22, 60], WIZARDS: [18, 64],
    THUNDER: [62, 20], NUGGETS: [55, 27], TIMBERWOLVES: [52, 30], LAKERS: [50, 32], ROCKETS: [49, 33], WARRIORS: [47, 35],
    CLIPPERS: [45, 37], MAVERICKS: [44, 38], GRIZZLIES: [43, 39], SUNS: [40, 42], KINGS: [38, 44], SPURS: [35, 47],
    PELICANS: [28, 54], JAZZ: [24, 58], "TRAIL BLAZERS": [23, 59] },
};

// Tonight, away team first: [status, quarter digits or "tHH:MM" Eastern tip-off, away, points, home, points].
export const GAMES = [
  ["QTR", ["", "4"], "CELTICS", 98, "PACERS", 104],
  ["HALFTIME", ["", ""], "BUCKS", 55, "BULLS", 61],
  ["QTR", ["", "3"], "LAKERS", 81, "WARRIORS", 77],
  ["FINAL", ["", ""], "KNICKS", 112, "HEAT", 108],
  ["OT", ["", "2"], "NUGGETS", 124, "THUNDER", 124],
  ["FINAL", ["", "OT"], "MAGIC", 121, "HAWKS", 119],
  ["QTR", ["", "2"], "CAVALIERS", 52, "PISTONS", 48],
  ["QTR", ["", "1"], "ROCKETS", 22, "SPURS", 19],
  ["TIP-OFF", "t22:00", "MAVERICKS", null, "SUNS", null],
  ["TIP-OFF", "t22:30", "TIMBERWOLVES", null, "CLIPPERS", null],
];

// Last night's finals: [away, points, home, points].
export const RESULTS = [
  ["PACERS", 118, "CAVALIERS", 109], ["CELTICS", 104, "76ERS", 99], ["NETS", 92, "KNICKS", 110], ["HORNETS", 101, "MAGIC", 113],
  ["GRIZZLIES", 127, "PELICANS", 115], ["JAZZ", 96, "NUGGETS", 121], ["KINGS", 116, "WARRIORS", 119],
];

// Tomorrow: [away, home, "tHH:MM" Eastern tip-off].
export const SCHEDULE = [
  ["PACERS", "BUCKS", "t19:00"], ["76ERS", "CELTICS", "t19:30"], ["NETS", "RAPTORS", "t19:30"], ["HORNETS", "HEAT", "t19:30"],
  ["GRIZZLIES", "ROCKETS", "t20:00"], ["JAZZ", "THUNDER", "t20:00"], ["KINGS", "LAKERS", "t22:30"],
];

// Eastern Conference first round: [team, series wins, team, series wins].
export const FIRST_ROUND = [
  ["PACERS", 4, "PISTONS", 1], ["CAVALIERS", 3, "MAGIC", 4], ["KNICKS", 4, "BUCKS", 2], ["CELTICS", 3, "HEAT", 2],
];

// [team, series wins, team, series wins, winner]
export const FINALS = ["THUNDER", 2, "PACERS", 4, "PACERS"];
