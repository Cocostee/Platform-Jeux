/* shared/src/deck.js */
import { CARD_DISTRIBUTION } from './constants.js';

/* Construit le deck initial selon la distribution officielle */
export function createDeck() {
  const deck = [];
  for (const [value, count] of Object.entries(CARD_DISTRIBUTION)) {
    const v = parseInt(value, 10);
    for (let i = 0; i < count; i++) deck.push(v);
  }
  return deck;
}

/* Mélange Fisher-Yates avec RNG injectable (pour tests déterministes) */
export function shuffleDeck(deck, rng = Math.random) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
