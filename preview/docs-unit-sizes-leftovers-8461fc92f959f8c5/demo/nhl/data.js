// Invented samples: these are not real points, scores or schedules.

// The followed team: the single-game boards and team board follow it, and the star flap marks it.
export const MY_TEAM = "BLUES";

export const DIVISIONS = {
  WESTERN: {
    CENTRAL: ["BLUES", "STARS", "AVALANCHE", "JETS", "WILD", "PREDATORS", "MAMMOTH", "BLACKHAWKS"],
    PACIFIC: ["GOLDEN KNIGHTS", "OILERS", "KINGS", "CANUCKS", "KRAKEN", "FLAMES", "DUCKS", "SHARKS"],
  },
  EASTERN: {
    ATLANTIC: ["PANTHERS", "MAPLE LEAFS", "LIGHTNING", "BRUINS", "SENATORS", "RED WINGS", "CANADIENS", "SABRES"],
    METROPOLITAN: ["HURRICANES", "CAPITALS", "DEVILS", "RANGERS", "ISLANDERS", "PENGUINS", "FLYERS", "BLUE JACKETS"],
  },
};
export const TEAMS = Object.values(DIVISIONS).flatMap(conf => Object.values(conf).flat());

// Points after 41 games (midseason) and 82 (end of the regular season).
export const POINTS = {
  mid: { BLUES: 58, STARS: 54, AVALANCHE: 52, JETS: 50, WILD: 47, PREDATORS: 41, MAMMOTH: 40, BLACKHAWKS: 30,
    "GOLDEN KNIGHTS": 55, OILERS: 53, KINGS: 50, CANUCKS: 46, KRAKEN: 42, FLAMES: 41, DUCKS: 37, SHARKS: 31,
    PANTHERS: 56, "MAPLE LEAFS": 54, LIGHTNING: 51, BRUINS: 47, SENATORS: 45, "RED WINGS": 42, CANADIENS: 40, SABRES: 36,
    HURRICANES: 57, CAPITALS: 55, DEVILS: 50, RANGERS: 46, ISLANDERS: 43, PENGUINS: 41, FLYERS: 39, "BLUE JACKETS": 38 },
  end: { BLUES: 114, STARS: 106, JETS: 101, AVALANCHE: 99, WILD: 92, MAMMOTH: 85, PREDATORS: 78, BLACKHAWKS: 60,
    OILERS: 108, "GOLDEN KNIGHTS": 104, KINGS: 98, CANUCKS: 90, FLAMES: 88, KRAKEN: 81, DUCKS: 75, SHARKS: 62,
    PANTHERS: 110, "MAPLE LEAFS": 105, LIGHTNING: 100, SENATORS: 94, BRUINS: 91, "RED WINGS": 86, CANADIENS: 84, SABRES: 74,
    CAPITALS: 112, HURRICANES: 107, DEVILS: 98, RANGERS: 93, ISLANDERS: 89, FLYERS: 82, PENGUINS: 80, "BLUE JACKETS": 79 },
};

// Tonight, away team first: [status, period digits or "tHH:MM" Eastern face-off, away, score, home, score].
export const GAMES = [
  ["PERIOD", ["", "2"], "STARS", 1, "BLUES", 2],
  ["INT", ["", "1"], "AVALANCHE", 0, "WILD", 1],
  ["PERIOD", ["", "3"], "MAPLE LEAFS", 3, "BRUINS", 3],
  ["FINAL", ["", "OT"], "RANGERS", 4, "DEVILS", 3],
  ["SO", ["", ""], "PANTHERS", 2, "LIGHTNING", 2],
  ["FINAL", ["", ""], "CAPITALS", 5, "PENGUINS", 2],
  ["PERIOD", ["", "1"], "JETS", 0, "PREDATORS", 0],
  ["OT", ["", ""], "HURRICANES", 2, "ISLANDERS", 2],
  ["FINAL", ["", "SO"], "SENATORS", 3, "CANADIENS", 2],
  ["FACEOFF", "t21:00", "OILERS", null, "FLAMES", null],
  ["FACEOFF", "t22:00", "KRAKEN", null, "CANUCKS", null],
  ["FACEOFF", "t22:30", "SHARKS", null, "KINGS", null],
];

// Last night's finals: [away, score, home, score].
export const RESULTS = [
  ["BLUES", 4, "BLACKHAWKS", 1], ["OILERS", 3, "KINGS", 2], ["DEVILS", 2, "FLYERS", 5], ["BRUINS", 1, "SABRES", 3],
  ["GOLDEN KNIGHTS", 5, "DUCKS", 2], ["MAMMOTH", 3, "KRAKEN", 1], ["BLUE JACKETS", 2, "HURRICANES", 4],
  ["CANADIENS", 1, "MAPLE LEAFS", 2], ["RED WINGS", 4, "LIGHTNING", 3],
];

// Tomorrow: [away, home, "tHH:MM" Eastern face-off].
export const SCHEDULE = [
  ["BLUES", "AVALANCHE", "t21:00"], ["PENGUINS", "FLYERS", "t19:00"], ["SABRES", "RED WINGS", "t19:00"],
  ["ISLANDERS", "RANGERS", "t19:00"], ["LIGHTNING", "PANTHERS", "t19:30"], ["BRUINS", "CANADIENS", "t19:30"],
  ["PREDATORS", "STARS", "t20:00"], ["WILD", "JETS", "t20:00"], ["FLAMES", "OILERS", "t22:00"],
];

// First-round series, West then East: [team, series wins, team, series wins].
export const ROUND_ONE = [
  ["BLUES", 3, "WILD", 1], ["STARS", 2, "JETS", 2], ["OILERS", 3, "AVALANCHE", 2], ["GOLDEN KNIGHTS", 1, "KINGS", 3],
  ["CAPITALS", 4, "RANGERS", 1], ["PANTHERS", 2, "SENATORS", 3], ["MAPLE LEAFS", 3, "LIGHTNING", 3], ["HURRICANES", 4, "DEVILS", 2],
];

// [team, series wins, team, series wins, winner]
export const CUP_FINAL = ["BLUES", 4, "CAPITALS", 2, "BLUES"];
