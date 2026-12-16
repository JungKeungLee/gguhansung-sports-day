import { describe, expect, it } from 'vitest';
import { changeLadder, makeLadder, makeTwistLadder, MAX_LADDER_ENTRIES, MIN_LADDER_ENTRIES, walkLadder } from '../src/ladder/ladder';

describe('사다리타기', () => {
  it('연결된 줄을 만날 때만 다음 칸으로 이동한다', () => {
    expect(walkLadder(0, [1, 0, 1])).toEqual({ end: 2, turns: [{ row: 1, to: 1 }, { row: 2, to: 2 }] });
    expect(walkLadder(2, [1, 0, 1]).end).toBe(0);
  });

  it('새 시드로 도착 순서를 바꿀 수 있다', () => {
    const orders = Array.from({ length: 16 }, (_, seed) => {
      const rungs = makeLadder(4, seed);
      return [0, 1, 2, 3].map(start => walkLadder(start, rungs).end).join(',');
    });
    expect(new Set(orders).size).toBeGreaterThan(1);
  });

  it('2~12명 모두 서로 다른 도착 칸과 결과를 받는다', () => {
    for (let count = MIN_LADDER_ENTRIES; count <= MAX_LADDER_ENTRIES; count++) {
      for (let seed = 0; seed < 8; seed++) {
        const rungs = makeLadder(count, seed);
        expect(rungs.every(left => left >= 0 && left < count - 1)).toBe(true);
        expect(rungs.length).toBeGreaterThanOrEqual(count <= 3 ? 18 : 3 * (count - 1));
        expect(new Set(rungs).size).toBe(count - 1);
        const resolved = Array.from({ length: count }, (_, start) => walkLadder(start, rungs).end);
        expect([...resolved].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
      }
    }
  });

  it('첫 참가자의 반전은 지나온 구간을 유지하면서 도착 칸을 바꾼다', () => {
    for (let count = MIN_LADDER_ENTRIES; count <= MAX_LADDER_ENTRIES; count++) {
      const original = makeTwistLadder(count, 5);
      const midpoint = Math.ceil(original.length / 2);
      for (let seed = 0; seed < 12; seed++) {
        const start = seed % count;
        const { rungs } = changeLadder(original, midpoint, count, start, seed, []);
        expect(rungs.slice(0, midpoint)).toEqual(original.slice(0, midpoint));
        expect(walkLadder(start, rungs).end).not.toBe(walkLadder(start, original).end);
      }
    }
  });

  it('2~12명 모두 한 칸씩 차지하고 이미 끝난 참가자의 도착 칸은 유지한다', () => {
    for (let count = MIN_LADDER_ENTRIES; count <= MAX_LADDER_ENTRIES; count++) {
      for (let seed = 0; seed < 12; seed++) {
        let rungs = makeTwistLadder(count, seed);
        const midpoint = Math.ceil(rungs.length / 2);
        const completed = new Map<number, number>();
        for (let i = 0; i < count; i++) {
          const start = (seed + i) % count;
          const next = changeLadder(rungs, midpoint, count, start, seed + i, [...completed.keys()]).rungs;
          expect(next).not.toEqual(rungs);
          expect(next.slice(0, midpoint)).toEqual(rungs.slice(0, midpoint));
          const end = walkLadder(start, next).end;
          expect([...completed.values()]).not.toContain(end);
          for (const [player, slot] of completed) expect(walkLadder(player, next).end).toBe(slot);
          completed.set(start, end);
          rungs = next;
        }
        expect(new Set(completed.values()).size).toBe(count);
      }
    }
  });
});
