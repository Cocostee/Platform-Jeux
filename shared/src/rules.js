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

/* Retourne une carte initiale (phase SETUP). Quand tous les joueurs ont révélé 2 cartes, passe en PLAYING. Le premier joueur est celui avec la somme la plus haute */
export function revealInitial(state, { userId, row, col }) {
  if (state.status !== 'SETUP') throw new Error('Not in SETUP phase');
  const player = state.players.find(p => p.userId === userId);
  if (!player) throw new Error('Player not found');
  if (player.initialRevealsRemaining <= 0) throw new Error('Player has no reveals remaining');
  const card = player.grid[row][col];
  if (card.revealed) throw new Error('Card already revealed');

  card.revealed = true;
  player.initialRevealsRemaining -= 1;

  const allDone = state.players.every(p => p.initialRevealsRemaining === 0);
  if (allDone) {
    state.status = 'PLAYING';
    state.turnPhase = 'DRAW';
    state.currentTurn = pickStartingSeat(state);
  }
  return state;
}

/* Vérifie que c'est bien le tour du joueur et que la phase correspond */
function assertTurnAndPhase(state, userId, expectedPhases) {
  if (state.status !== 'PLAYING') throw new Error('Not in PLAYING status');
  const player = state.players.find(p => p.userId === userId);
  if (!player) throw new Error('Player not found');
  if (player.seatIndex !== state.currentTurn) throw new Error('Not your turn');
  const phases = Array.isArray(expectedPhases) ? expectedPhases : [expectedPhases];
  if (!phases.includes(state.turnPhase)) throw new Error(`Wrong phase: expected ${phases.join('|')}, got ${state.turnPhase}`);
  return player;
}

/* Pioche la carte du dessus du deck. Si le deck devient vide, on remélange la défausse (sauf top) */
export function drawFromDeck(state, { userId }) {
  assertTurnAndPhase(state, userId, 'DRAW');
  if (state.deck.length === 0) reshuffleDiscardIntoDeck(state);
  state.drawnCard = state.deck.pop();
  state.turnPhase = 'DRAWN';
  return state;
}

/* Pioche depuis la défausse. Le joueur DOIT ensuite l'échanger (pas de défausse possible) */
export function drawFromDiscard(state, { userId }) {
  assertTurnAndPhase(state, userId, 'DRAW');
  if (state.discard.length === 0) throw new Error('Cannot draw from empty discard');
  state.drawnCard = state.discard.pop();
  state.turnPhase = 'EXCHANGE_OR_REVEAL';
  return state;
}

/* Quand le deck est épuisé, on garde le top de la défausse, on remélange le reste comme nouveau deck */
function reshuffleDiscardIntoDeck(state) {
  if (state.discard.length <= 1) return;
  const top = state.discard.pop();
  const rest = state.discard;
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  state.deck = rest;
  state.discard = [top];
}

/* Échange drawnCard contre la carte (row,col). L'ancienne valeur va à la défausse face visible */
export function exchange(state, { userId, row, col }) {
  const player = assertTurnAndPhase(state, userId, ['DRAWN', 'EXCHANGE_OR_REVEAL']);
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) throw new Error('Invalid grid position');

  const cell = player.grid[row][col];
  const oldValue = cell.value;
  cell.value = state.drawnCard;
  cell.revealed = true;
  state.discard.push(oldValue);
  state.drawnCard = null;

  applyPostMoveChecks(state, player);
  endTurn(state);
  return state;
}

/* Défausse la carte piochée du deck. Le joueur DOIT ensuite révéler une carte cachée */
export function discardDrawn(state, { userId }) {
  assertTurnAndPhase(state, userId, 'DRAWN');
  state.discard.push(state.drawnCard);
  state.drawnCard = null;
  state.turnPhase = 'REVEAL_REQUIRED';
  return state;
}

/* Révèle une carte cachée de la grille. Termine le tour */
export function revealCard(state, { userId, row, col }) {
  const player = assertTurnAndPhase(state, userId, 'REVEAL_REQUIRED');
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) throw new Error('Invalid grid position');
  const cell = player.grid[row][col];
  if (cell.revealed) throw new Error('Card already revealed');
  cell.revealed = true;
  applyPostMoveChecks(state, player);
  endTurn(state);
  return state;
}

/* Cherche les colonnes où les 3 cartes sont révélées et de même valeur */
export function findCompletedColumns(player) {
  const cols = [];
  for (let c = 0; c < GRID_COLS; c++) {
    const cards = [player.grid[0][c], player.grid[1][c], player.grid[2][c]];
    if (cards.every(card => card && card.revealed) && cards[0].value === cards[1].value && cards[1].value === cards[2].value) {
      cols.push(c);
    }
  }
  return cols;
}

/* Vide la colonne : push 3 valeurs en défausse, met null sur les 3 cellules */
export function removeColumn(state, player, colIndex) {
  for (let r = 0; r < GRID_ROWS; r++) {
    const card = player.grid[r][colIndex];
    if (card) {
      state.discard.push(card.value);
      player.grid[r][colIndex] = null;
    }
  }
}

/* Détecte les colonnes complètes après un move et les supprime */
function checkAndClearColumns(state, player) {
  const completed = findCompletedColumns(player);
  for (const col of completed) removeColumn(state, player, col);
  return completed;
}

/* Vrai si toutes les cartes existantes (non supprimées) sont révélées */
export function isGridFullyRevealed(player) {
  return player.grid.every(row => row.every(c => c === null || c.revealed));
}

/* Somme des valeurs des cartes révélées d'un joueur (cartes nulles = colonne supprimée = 0) */
export function gridSum(player) {
  let sum = 0;
  for (const row of player.grid) for (const c of row) if (c) sum += c.value;
  return sum;
}

/* Calcule les scores finaux ; double le score de l'initiateur s'il n'a pas le score le plus bas */
export function computeFinalScores(state) {
  const sums = state.players.map(p => ({ userId: p.userId, seatIndex: p.seatIndex, score: gridSum(p) }));
  const minScore = Math.min(...sums.map(s => s.score));
  const initiatorIdx = sums.findIndex(s => s.userId === state.lastRoundTriggeredBy);
  if (initiatorIdx >= 0 && sums[initiatorIdx].score > minScore) {
    sums[initiatorIdx].score *= 2;
  }
  return sums;
}

/* Vérifications post-action : colonnes complètes + détection du dernier tour */
function applyPostMoveChecks(state, player) {
  const removed = checkAndClearColumns(state, player);
  if (state.lastRoundTriggeredBy === null && isGridFullyRevealed(player)) {
    state.lastRoundTriggeredBy = player.userId;
    state.turnsRemainingInLastRound = state.players.length - 1;
    state._lastEvent = { type: 'last-round', triggeredBy: player.userId };
  } else if (removed.length > 0) {
    state._lastEvent = { type: 'columns-completed', seat: player.seatIndex, columns: removed };
  } else {
    state._lastEvent = null;
  }
}

/* Avance au siège suivant. Gère le décompte du dernier tour et la fin de partie */
function endTurn(state) {
  if (state.lastRoundTriggeredBy !== null && state.turnsRemainingInLastRound !== null) {
    /* On vient de jouer le tour de quelqu'un qui n'est PAS l'initiateur */
    const justPlayed = state.players[state.currentTurn];
    if (justPlayed.userId !== state.lastRoundTriggeredBy) {
      state.turnsRemainingInLastRound -= 1;
    }
    if (state.turnsRemainingInLastRound <= 0) {
      state.status = 'FINISHED';
      state.finalScores = computeFinalScores(state);
      state.turnPhase = 'END';
      return;
    }
  }
  state.currentTurn = (state.currentTurn + 1) % state.players.length;
  state.turnPhase = 'DRAW';
  state.drawnCard = null;
}

/* Choisit le siège dont la somme des cartes révélées est la plus haute (en cas d'égalité, le plus petit seatIndex) */
function pickStartingSeat(state) {
  let bestSeat = Infinity;
  let bestSum = -Infinity;
  for (const p of state.players) {
    const sum = p.grid.flat().filter(c => c.revealed).reduce((a, c) => a + c.value, 0);
    if (sum > bestSum || (sum === bestSum && p.seatIndex < bestSeat)) {
      bestSum = sum;
      bestSeat = p.seatIndex;
    }
  }
  return bestSeat;
}
