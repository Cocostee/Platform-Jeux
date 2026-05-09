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
