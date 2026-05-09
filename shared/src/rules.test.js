/* shared/src/rules.test.js */
import { describe, it, expect } from 'vitest';
import { createInitialState, revealInitial } from './rules.js';

describe('createInitialState', () => {
  it('creates state with 12 cards per player', () => {
    const state = createInitialState({
      roomCode: 'ABC123',
      players: [
        { userId: 'u1', username: 'Alice', seatIndex: 0 },
        { userId: 'u2', username: 'Bob', seatIndex: 1 },
      ],
      seed: 42,
    });

    expect(state.roomCode).toBe('ABC123');
    expect(state.status).toBe('SETUP');
    expect(state.players).toHaveLength(2);
    state.players.forEach(p => {
      expect(p.grid).toHaveLength(3);
      p.grid.forEach(row => {
        expect(row).toHaveLength(4);
        row.forEach(card => {
          expect(card.revealed).toBe(false);
          expect(typeof card.value).toBe('number');
        });
      });
    });
  });

  it('places top card on discard, rest in deck', () => {
    const state = createInitialState({
      roomCode: 'X',
      players: [
        { userId: 'u1', username: 'A', seatIndex: 0 },
        { userId: 'u2', username: 'B', seatIndex: 1 },
      ],
      seed: 1,
    });
    expect(state.discard).toHaveLength(1);
    expect(state.deck).toHaveLength(150 - 24 - 1);
  });

  it('starting turn is seat 0, phase DRAW after setup', () => {
    const state = createInitialState({
      roomCode: 'X',
      players: [
        { userId: 'u1', username: 'A', seatIndex: 0 },
        { userId: 'u2', username: 'B', seatIndex: 1 },
      ],
      seed: 1,
    });
    expect(state.currentTurn).toBe(0);
    expect(state.turnPhase).toBe('SETUP_REVEAL');
  });
});

describe('revealInitial', () => {
  function makeState() {
    return createInitialState({
      roomCode: 'X',
      players: [
        { userId: 'u1', username: 'A', seatIndex: 0 },
        { userId: 'u2', username: 'B', seatIndex: 1 },
      ],
      seed: 1,
    });
  }

  it('reveals one card and decrements counter', () => {
    let state = makeState();
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    expect(state.players[0].grid[0][0].revealed).toBe(true);
    expect(state.players[0].initialRevealsRemaining).toBe(1);
  });

  it('rejects revealing already-revealed card', () => {
    let state = makeState();
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    expect(() => revealInitial(state, { userId: 'u1', row: 0, col: 0 }))
      .toThrow(/already revealed/);
  });

  it('rejects when player already revealed 2', () => {
    let state = makeState();
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u1', row: 0, col: 1 });
    expect(() => revealInitial(state, { userId: 'u1', row: 0, col: 2 }))
      .toThrow(/no reveals remaining/);
  });

  it('transitions to PLAYING when all players revealed 2', () => {
    let state = makeState();
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u1', row: 0, col: 1 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 1 });
    expect(state.status).toBe('PLAYING');
    expect(state.turnPhase).toBe('DRAW');
  });

  it('starting player is the one with highest revealed sum', () => {
    let state = makeState();
    /* On force des valeurs connues pour le test */
    state.players[0].grid[0][0].value = 10;
    state.players[0].grid[0][1].value = 10;
    state.players[1].grid[0][0].value = 1;
    state.players[1].grid[0][1].value = 1;
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u1', row: 0, col: 1 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 1 });
    expect(state.currentTurn).toBe(0);
  });

  it('on tied sums, picks lowest seatIndex', () => {
    let state = makeState();
    state.players[0].grid[0][0].value = 5;
    state.players[0].grid[0][1].value = 5;
    state.players[1].grid[0][0].value = 5;
    state.players[1].grid[0][1].value = 5;
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u1', row: 0, col: 1 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 1 });
    expect(state.currentTurn).toBe(0);
  });
});

import { drawFromDeck, drawFromDiscard, exchange, discardDrawn, revealCard, findCompletedColumns, removeColumn, computeFinalScores, isGridFullyRevealed } from './rules.js';

function playingState() {
  let s = createInitialState({
    roomCode: 'X',
    players: [
      { userId: 'u1', username: 'A', seatIndex: 0 },
      { userId: 'u2', username: 'B', seatIndex: 1 },
    ],
    seed: 1,
  });
  s = revealInitial(s, { userId: 'u1', row: 0, col: 0 });
  s = revealInitial(s, { userId: 'u1', row: 0, col: 1 });
  s = revealInitial(s, { userId: 'u2', row: 0, col: 0 });
  s = revealInitial(s, { userId: 'u2', row: 0, col: 1 });
  return s;
}

describe('drawFromDeck', () => {
  it('takes top card from deck into drawnCard', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    const deckTop = s.deck[s.deck.length - 1];
    const initialDeckLength = s.deck.length;
    const next = drawFromDeck(s, { userId });
    expect(next.drawnCard).toBe(deckTop);
    expect(next.deck).toHaveLength(initialDeckLength - 1);
    expect(next.turnPhase).toBe('DRAWN');
  });

  it('rejects when not in DRAW phase', () => {
    const s = playingState();
    s.turnPhase = 'DRAWN';
    expect(() => drawFromDeck(s, { userId: s.players[s.currentTurn].userId }))
      .toThrow(/phase/i);
  });

  it('rejects when not the player turn', () => {
    const s = playingState();
    const otherUser = s.players.find(p => p.seatIndex !== s.currentTurn).userId;
    expect(() => drawFromDeck(s, { userId: otherUser }))
      .toThrow(/not your turn/i);
  });
});

describe('drawFromDiscard', () => {
  it('moves top of discard to drawnCard, phase EXCHANGE_OR_REVEAL', () => {
    const s = playingState();
    const top = s.discard[s.discard.length - 1];
    const userId = s.players[s.currentTurn].userId;
    const next = drawFromDiscard(s, { userId });
    expect(next.drawnCard).toBe(top);
    expect(next.discard).toHaveLength(0);
    expect(next.turnPhase).toBe('EXCHANGE_OR_REVEAL');
  });

  it('rejects when discard is empty', () => {
    const s = playingState();
    s.discard = [];
    expect(() => drawFromDiscard(s, { userId: s.players[s.currentTurn].userId }))
      .toThrow(/empty discard/i);
  });
});

describe('exchange', () => {
  it('swaps drawnCard with grid card, old card revealed and discarded, ends turn', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    const turnBefore = s.currentTurn;
    s.turnPhase = 'DRAWN';
    s.drawnCard = 99;                                   /* valeur sentinelle */
    const oldValue = s.players[turnBefore].grid[1][2].value;
    const next = exchange(s, { userId, row: 1, col: 2 });

    expect(next.players[turnBefore].grid[1][2].value).toBe(99);
    expect(next.players[turnBefore].grid[1][2].revealed).toBe(true);
    expect(next.discard[next.discard.length - 1]).toBe(oldValue);
    expect(next.drawnCard).toBe(null);
    expect(next.currentTurn).not.toBe(turnBefore);
    expect(next.turnPhase).toBe('DRAW');
  });

  it('works from EXCHANGE_OR_REVEAL phase', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    s.turnPhase = 'EXCHANGE_OR_REVEAL';
    s.drawnCard = 7;
    const next = exchange(s, { userId, row: 0, col: 2 });
    expect(next.players[next.currentTurn === 0 ? 1 : 0].seatIndex).not.toBe(s.currentTurn);
  });

  it('rejects invalid row/col', () => {
    const s = playingState();
    s.turnPhase = 'DRAWN';
    s.drawnCard = 0;
    expect(() => exchange(s, { userId: s.players[s.currentTurn].userId, row: 5, col: 0 }))
      .toThrow(/invalid/i);
  });
});

describe('discardDrawn', () => {
  it('moves drawnCard to discard, phase REVEAL_REQUIRED', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    s.turnPhase = 'DRAWN';
    s.drawnCard = 8;
    const next = discardDrawn(s, { userId });
    expect(next.discard[next.discard.length - 1]).toBe(8);
    expect(next.drawnCard).toBe(null);
    expect(next.turnPhase).toBe('REVEAL_REQUIRED');
  });

  it('rejects from EXCHANGE_OR_REVEAL phase', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    s.turnPhase = 'EXCHANGE_OR_REVEAL';
    s.drawnCard = 1;
    expect(() => discardDrawn(s, { userId })).toThrow(/phase/i);
  });
});

describe('revealCard', () => {
  it('reveals a hidden card and ends the turn', () => {
    const s = playingState();
    const turnBefore = s.currentTurn;
    const userId = s.players[turnBefore].userId;
    s.turnPhase = 'REVEAL_REQUIRED';
    /* Trouver une carte cachée */
    let r = 0, c = 0;
    outer: for (let rr = 0; rr < 3; rr++) for (let cc = 0; cc < 4; cc++) {
      if (!s.players[turnBefore].grid[rr][cc].revealed) { r = rr; c = cc; break outer; }
    }
    const next = revealCard(s, { userId, row: r, col: c });
    expect(next.players[turnBefore].grid[r][c].revealed).toBe(true);
    expect(next.currentTurn).not.toBe(turnBefore);
    expect(next.turnPhase).toBe('DRAW');
  });

  it('rejects revealing already-revealed card', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    s.turnPhase = 'REVEAL_REQUIRED';
    expect(() => revealCard(s, { userId, row: 0, col: 0 })).toThrow(/already revealed/i);
  });
});

describe('column completion', () => {
  it('finds columns with 3 identical revealed values', () => {
    const s = playingState();
    const player = s.players[0];
    for (let r = 0; r < 3; r++) {
      player.grid[r][2].value = 7;
      player.grid[r][2].revealed = true;
    }
    expect(findCompletedColumns(player)).toEqual([2]);
  });

  it('does not detect column with non-revealed cards', () => {
    const s = playingState();
    const player = s.players[0];
    for (let r = 0; r < 3; r++) {
      player.grid[r][1].value = 5;
    }
    player.grid[0][1].revealed = true;
    player.grid[1][1].revealed = true;
    /* row 2 still hidden */
    expect(findCompletedColumns(player)).toEqual([]);
  });

  it('removeColumn pushes 3 cards to discard and marks slots null', () => {
    const s = playingState();
    const player = s.players[0];
    for (let r = 0; r < 3; r++) {
      player.grid[r][0].value = 10;
      player.grid[r][0].revealed = true;
    }
    removeColumn(s, player, 0);
    expect(s.discard.slice(-3)).toEqual([10, 10, 10]);
    expect(player.grid[0][0]).toBe(null);
    expect(player.grid[1][0]).toBe(null);
    expect(player.grid[2][0]).toBe(null);
  });

  it('exchange action triggers column removal', () => {
    const s = playingState();
    const turn = s.currentTurn;
    const player = s.players[turn];
    const userId = player.userId;
    /* Préparer 2 cartes de col 0 révélées à 5, 3e cachée */
    player.grid[0][0] = { value: 5, revealed: true };
    player.grid[1][0] = { value: 5, revealed: true };
    player.grid[2][0] = { value: 0, revealed: false };
    s.turnPhase = 'DRAWN';
    s.drawnCard = 5;
    const next = exchange(s, { userId, row: 2, col: 0 });
    expect(next.players[turn].grid[0][0]).toBe(null);
    expect(next.players[turn].grid[1][0]).toBe(null);
    expect(next.players[turn].grid[2][0]).toBe(null);
  });
});

describe('last round + scoring', () => {
  it('detects when a player has all cards revealed', () => {
    const s = playingState();
    s.players[0].grid.forEach(row => row.forEach(c => { if (c) c.revealed = true; }));
    expect(isGridFullyRevealed(s.players[0])).toBe(true);
    expect(isGridFullyRevealed(s.players[1])).toBe(false);
  });

  it('triggers last round on revealCard when grid fully revealed', () => {
    const s = playingState();
    const turn = s.currentTurn;
    const player = s.players[turn];
    /* Tout révéler sauf 1 carte */
    player.grid.forEach(row => row.forEach(c => { if (c) c.revealed = true; }));
    let lastHidden = null;
    outer: for (let r = 0; r < 3; r++) for (let cc = 0; cc < 4; cc++) {
      if (player.grid[r][cc]) { player.grid[r][cc].revealed = false; lastHidden = { r, c: cc }; break outer; }
    }
    s.turnPhase = 'REVEAL_REQUIRED';
    const next = revealCard(s, { userId: player.userId, row: lastHidden.r, col: lastHidden.c });
    expect(next.lastRoundTriggeredBy).toBe(player.userId);
    expect(next.turnsRemainingInLastRound).toBe(s.players.length - 1);
  });

  it('computes final scores: sum of revealed cards', () => {
    const s = playingState();
    s.players[0].grid = [
      [{value:1,revealed:true},{value:2,revealed:true},{value:3,revealed:true},{value:4,revealed:true}],
      [{value:5,revealed:true},{value:6,revealed:true},{value:7,revealed:true},{value:8,revealed:true}],
      [{value:9,revealed:true},{value:10,revealed:true},{value:11,revealed:true},{value:12,revealed:true}],
    ];
    s.players[1].grid = [
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
      [{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true}],
    ];
    s.lastRoundTriggeredBy = s.players[1].userId;       /* p2 a déclenché et a le score le plus bas */
    const scores = computeFinalScores(s);
    expect(scores[0].score).toBe(78);
    expect(scores[1].score).toBe(4);                     /* pas de pénalité, score le plus bas */
  });

  it('doubles initiator score if not lowest', () => {
    const s = playingState();
    s.players[0].grid = [
      [{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true}],
      [{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true}],
      [{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true}],
    ];
    s.players[1].grid = [
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
    ];
    s.lastRoundTriggeredBy = s.players[0].userId;       /* p1 a déclenché mais p2 a 0, plus bas */
    const scores = computeFinalScores(s);
    expect(scores[0].score).toBe(24);                    /* 12 × 2 */
    expect(scores[1].score).toBe(0);
  });
});
