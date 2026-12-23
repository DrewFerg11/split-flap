// Invented samples: the players, scores and tournament are placeholders. [surname, score to par, holes played].

// Saturday, part-way through the third round.
export const ROUND_3 = [
  ['LARSSON', -11, 14], ['ALVARADO', -10, 16], ['MCALLISTER', -10, 'F'], ['NAKASHIMA', -9, 15], ["O'DONNELL", -8, 13],
  ['PETERSEN', -8, 'F'], ['QUIGLEY', -7, 17], ['VANDERMEULEN', -7, 12], ['DUBOIS', -6, 'F'], ['HAYASHI', -6, 14],
  ['KRUGER', -5, 'F'], ['THACKERAY', -5, 11],
];

// Three more holes on moving day: birdies, a bogey, an eagle.
export const MOVING = [
  ROUND_3,
  [['LARSSON', -10, 15], ['ALVARADO', -11, 17], ['MCALLISTER', -10, 'F'], ['NAKASHIMA', -10, 16], ["O'DONNELL", -8, 14],
    ['PETERSEN', -8, 'F'], ['QUIGLEY', -7, 18], ['VANDERMEULEN', -7, 13], ['DUBOIS', -6, 'F'], ['HAYASHI', -8, 15],
    ['KRUGER', -5, 'F'], ['THACKERAY', -5, 12]],
  [['LARSSON', -10, 16], ['ALVARADO', -11, 18], ['MCALLISTER', -10, 'F'], ['NAKASHIMA', -11, 17], ["O'DONNELL", -9, 15],
    ['PETERSEN', -8, 'F'], ['QUIGLEY', -7, 'F'], ['VANDERMEULEN', -8, 14], ['DUBOIS', -6, 'F'], ['HAYASHI', -8, 16],
    ['KRUGER', -5, 'F'], ['THACKERAY', -5, 13]],
];

// A birdie: HAYASHI makes 3 on the fifteenth, going from −7 through 14 to −8 through 15 (MOVING[1]).
export const BIRDIE = { player: 'HAYASHI', after: MOVING[1] };

// Sunday: the final round finished, two players tied for the lead.
export const FINAL = [
  ['NAKASHIMA', -14, 'F'], ['ALVARADO', -14, 'F'], ['LARSSON', -12, 'F'], ['HAYASHI', -11, 'F'], ['MCALLISTER', -10, 'F'],
  ["O'DONNELL", -10, 'F'], ['VANDERMEULEN', -9, 'F'], ['PETERSEN', -7, 'F'], ['QUIGLEY', -6, 'F'], ['DUBOIS', -6, 'F'],
  ['KRUGER', -4, 'F'], ['THACKERAY', -3, 'F'],
];

// The playoff: the eighteenth hole again; ALVARADO makes birdie.
export const PLAYOFF = { hole: 18, players: [['NAKASHIMA', -14], ['ALVARADO', -15]], winner: 'ALVARADO' };
