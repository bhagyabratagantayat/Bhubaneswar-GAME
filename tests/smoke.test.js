import { describe, it, expect } from 'vitest';
import { CONFIG } from '../src/core/config.js';

describe('M0 smoke test', () => {
  it('loads CONFIG with expected core rules', () => {
    expect(CONFIG.MAX_ROUNDS).toBe(15);
    expect(CONFIG.MIN_PLAYERS).toBe(2);
    expect(CONFIG.MAX_PLAYERS).toBe(4);
    expect(CONFIG.PHOTO_ROUNDS).toEqual([3, 6, 9, 12, 15]);
  });
});
