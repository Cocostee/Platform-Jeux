/* shared/src/snapshot.test.js */
import { describe, it, expect } from 'vitest';
import { filterStateForUser } from './snapshot.js';

describe('filterStateForUser', () => {
  const makeState = () => ({
    roomCode: 'X',
    status: 'PLAYING',
    deck: [1, 2, 3, 4, 5],
    discard: [9],
    currentTurn: 0,
    turnPhase: 'DRAW',
    drawnCard: null,
    players: [
      { userId: 'u1', seatIndex: 0, grid: [
        [{value:5,revealed:true},{value:7,revealed:false}],
      ]},
      { userId: 'u2', seatIndex: 1, grid: [
        [{value:3,revealed:true},{value:8,revealed:false}],
      ]},
    ],
    lastRoundTriggeredBy: null,
    turnsRemainingInLastRound: null,
  });

  it('shows own hidden card values', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.players[0].grid[0][1].value).toBe(7);
  });

  it('hides other players hidden card values', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.players[1].grid[0][1].value).toBe(null);
    expect(filtered.players[1].grid[0][1].revealed).toBe(false);
  });

  it('keeps revealed cards visible for everyone', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.players[1].grid[0][0].value).toBe(3);
  });

  it('hides deck contents', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.deck).toBe(5);                    /* expose juste le count */
  });

  it('shows top of discard', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.discardTop).toBe(9);
    expect(filtered.discardCount).toBe(1);
  });
});
