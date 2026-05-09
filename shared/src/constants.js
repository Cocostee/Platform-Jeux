/* Distribution officielle Skyjo : 150 cartes */
export const CARD_DISTRIBUTION = {
  '-2': 5,
  '-1': 10,
  '0': 15,
  '1': 10, '2': 10, '3': 10, '4': 10,
  '5': 10, '6': 10, '7': 10, '8': 10,
  '9': 10, '10': 10, '11': 10, '12': 10,
};

/* Mappe une valeur de carte à sa couleur visuelle */
export const COLOR_BY_VALUE = (v) => {
  if (v < 0) return 'green';
  if (v <= 4) return 'blue';
  if (v <= 8) return 'yellow';
  return 'red';
};

export const GRID_ROWS = 3;
export const GRID_COLS = 4;
export const INITIAL_REVEALED = 2;
export const MAX_PLAYERS = 8;
export const MIN_PLAYERS = 2;
