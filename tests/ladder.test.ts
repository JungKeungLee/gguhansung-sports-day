import { describe, expect, it } from 'vitest';
import { changeLadder, makeLadder, makeTwistLadder, pickLadderTwist, MAX_LADDER_ENTRIES, MIN_LADDER_ENTRIES, walkLadder } from '../src/ladder/ladder';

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
        expect(new Set(rungs).size).toBe(count - 1);
        const resolved = Array.from({ length: count }, (_, start) => walkLadder(start, rungs).end);
        expect([...resolved].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
      }
    }
  });
  it('반전은 지나온 가로줄을 유지하며 남은 구간에 세 가지 변화를 적용한다', () => {
    const original = [0, null, 1, null, 1, null, 0, null];
    const midpoint = 4;
    const before = original.slice(0, midpoint);
    const suffix = original.slice(midpoint);
    const count = (rungs: (number | null)[]) => rungs.filter(rung => rung !== null).length;
    const added = changeLadder(original, midpoint, 3, 'add', 11);
    const removed = changeLadder(original, midpoint, 3, 'remove', 11);
    const straight = changeLadder(original, midpoint, 3, 'straight', 11);
    for (const layout of [added, removed, straight]) {
      expect(layout.slice(0, midpoint)).toEqual(before);
      expect([...new Set([0, 1, 2].map(start => walkLadder(start, layout).end))].sort()).toEqual([0, 1, 2]);
      const upper = walkLadder(1, layout, 0, midpoint);
      expect(walkLadder(upper.end, layout, midpoint).end).toBe(walkLadder(1, layout).end);
    }
    expect(count(added.slice(midpoint))).toBeGreaterThan(count(suffix));
    expect(count(removed.slice(midpoint))).toBeLessThan(count(suffix));
    expect(straight.slice(midpoint)).toEqual([null, null, null, null]);
  });

  it('2명이어도 가로줄이 여러 개이며 직선 반전 뒤에도 다음 선택에서 구조가 바뀐다', () => {
    const original = makeTwistLadder(2, 5);
    const midpoint = Math.ceil(original.length / 2);
    expect(original.filter(left => left !== null).length).toBeGreaterThanOrEqual(14);
    const straight = changeLadder(original, midpoint, 2, 'straight', 6);
    expect(pickLadderTwist(straight, midpoint, 7)).toBe('add');
    const next = changeLadder(straight, midpoint, 2, 'add', 7);
    expect(next.slice(0, midpoint)).toEqual(original.slice(0, midpoint));
    expect(next.slice(midpoint).some(left => left !== null)).toBe(true);
  });

});
