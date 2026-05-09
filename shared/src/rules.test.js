/* shared/src/rules.test.js */
import { describe, it, expect } from 'vitest';
import { createInitialState } from './rules.js';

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
