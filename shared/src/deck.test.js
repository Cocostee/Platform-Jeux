/* shared/src/deck.test.js */
import { describe, it, expect } from 'vitest';
import { createDeck, shuffleDeck } from './deck.js';

describe('deck', () => {
  it('creates 150 cards matching distribution', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(150);
    const counts = {};
    deck.forEach(v => { counts[v] = (counts[v] || 0) + 1; });
    expect(counts[-2]).toBe(5);
    expect(counts[-1]).toBe(10);
    expect(counts[0]).toBe(15);
    expect(counts[12]).toBe(10);
  });

  it('shuffles deterministically with seeded RNG', () => {
    const rng = mulberry32(42);
    const deck = createDeck();
    const shuffled1 = shuffleDeck([...deck], rng);
    const rng2 = mulberry32(42);
    const shuffled2 = shuffleDeck([...deck], rng2);
    expect(shuffled1).toEqual(shuffled2);
  });

  it('shuffle preserves all cards', () => {
    const deck = createDeck();
    const shuffled = shuffleDeck([...deck], Math.random);
    expect(shuffled).toHaveLength(150);
    expect([...shuffled].sort()).toEqual([...deck].sort());
  });
});

/* PRNG simple pour tests déterministes */
function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
