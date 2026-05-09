/* shared/src/rules.js */
import { createDeck, shuffleDeck } from './deck.js';
import { GRID_ROWS, GRID_COLS } from './constants.js';

/* PRNG seedé pour reproductibilité des tests et logs serveur */
function makeRng(seed) {
  let a = seed | 0;
  return function() {
    a = a + 0x6D2B79F5 | 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* Construit l'état initial d'une partie : distribue 12 cartes/joueur, met une carte sur la défausse */
export function createInitialState({ roomCode, players, seed = Date.now() }) {
  const rng = makeRng(seed);
  const deck = shuffleDeck(createDeck(), rng);

  const playerStates = players.map(p => {
    const grid = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      const row = [];
      for (let c = 0; c < GRID_COLS; c++) {
        row.push({ value: deck.pop(), revealed: false });
      }
      grid.push(row);
    }
    return {
      userId: p.userId,
      username: p.username,
      seatIndex: p.seatIndex,
      grid,
      isBot: false,
      connected: true,
      initialRevealsRemaining: 2,
    };
  });

  const discard = [deck.pop()];

  return {
    roomCode,
    status: 'SETUP',
    players: playerStates,
    deck,
    discard,
    currentTurn: 0,
    turnPhase: 'SETUP_REVEAL',
    drawnCard: null,
    lastRoundTriggeredBy: null,
    turnsRemainingInLastRound: null,
    seed,
  };
}
