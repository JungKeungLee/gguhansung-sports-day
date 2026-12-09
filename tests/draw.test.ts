import { describe, expect, it } from 'vitest';
import { drawOne } from '../src/draw/lot';

describe('draw order', () => {
  it('rejects the biased top range of a uint32 before selecting', () => {
    const words = [0xffffffff, 5];
    expect(drawOne([0, 1, 2], () => words.shift()!)).toBe(2);
    expect(words).toHaveLength(0);
  });

  it('draws all participants exactly once when each winner is removed', () => {
    const remaining = Array.from({ length: 10 }, (_, index) => index);
    const winners = [];
    while (remaining.length) {
      const winner = drawOne(remaining);
      winners.push(winner);
      remaining.splice(remaining.indexOf(winner), 1);
    }
    expect(new Set(winners).size).toBe(10);
    expect(() => drawOne(remaining)).toThrow(RangeError);
  });
});
