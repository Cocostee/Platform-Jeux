/* shared/src/bot.test.js */
import { describe, it, expect } from 'vitest';
import { decideBotAction } from './bot.js';

describe('decideBotAction', () => {
  const baseState = () => ({
    status: 'PLAYING',
    turnPhase: 'DRAW',
    currentTurn: 0,
    discard: [3],
    deck: [10, 5],
    drawnCard: null,
    players: [{
      userId: 'bot1', seatIndex: 0, isBot: true,
      grid: [
        [{value:8,revealed:true},{value:6,revealed:true},{value:0,revealed:false},{value:0,revealed:false}],
        [{value:0,revealed:false},{value:0,revealed:false},{value:0,revealed:false},{value:0,revealed:false}],
        [{value:0,revealed:false},{value:0,revealed:false},{value:0,revealed:false},{value:0,revealed:false}],
      ],
    }],
  });

  it('takes from discard if top is low (<=4)', () => {
    const s = baseState();
    s.discard = [2];
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('drawFromDiscard');
  });

  it('draws from deck if discard top is high', () => {
    const s = baseState();
    s.discard = [10];
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('drawFromDeck');
  });

  it('in DRAWN phase, exchanges with highest revealed if drawn is much lower', () => {
    const s = baseState();
    s.turnPhase = 'DRAWN';
    s.drawnCard = 1;                                  /* bcp plus bas que 8 */
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('exchange');
    expect(action.payload.row).toBe(0);
    expect(action.payload.col).toBe(0);
  });

  it('in DRAWN phase, discards if drawn is high', () => {
    const s = baseState();
    s.turnPhase = 'DRAWN';
    s.drawnCard = 11;
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('discardDrawn');
  });

  it('in REVEAL_REQUIRED phase, reveals a hidden card', () => {
    const s = baseState();
    s.turnPhase = 'REVEAL_REQUIRED';
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('revealCard');
    expect(typeof action.payload.row).toBe('number');
    expect(typeof action.payload.col).toBe('number');
  });
});
