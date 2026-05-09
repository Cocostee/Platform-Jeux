import { describe, it, expect } from 'vitest';
import { CARD_DISTRIBUTION, COLOR_BY_VALUE, GRID_ROWS, GRID_COLS, INITIAL_REVEALED } from './constants.js';

describe('constants', () => {
  it('total deck size is 150', () => {
    const total = Object.values(CARD_DISTRIBUTION).reduce((a, b) => a + b, 0);
    expect(total).toBe(150);
  });

  it('color mapping is correct', () => {
    expect(COLOR_BY_VALUE(-2)).toBe('green');
    expect(COLOR_BY_VALUE(-1)).toBe('green');
    expect(COLOR_BY_VALUE(0)).toBe('blue');
    expect(COLOR_BY_VALUE(4)).toBe('blue');
    expect(COLOR_BY_VALUE(5)).toBe('yellow');
    expect(COLOR_BY_VALUE(8)).toBe('yellow');
    expect(COLOR_BY_VALUE(9)).toBe('red');
    expect(COLOR_BY_VALUE(12)).toBe('red');
  });

  it('grid is 3 rows by 4 cols', () => {
    expect(GRID_ROWS).toBe(3);
    expect(GRID_COLS).toBe(4);
    expect(INITIAL_REVEALED).toBe(2);
  });
});
