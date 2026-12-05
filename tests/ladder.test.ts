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
        expect(new Set(rungs).size).toBe(count - 1);
        const resolved = Array.from({ length: count }, (_, start) => walkLadder(start, rungs).end);
        expect([...resolved].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
      }
    }
  });

  it('반전은 선택한 참가자의 도착 칸을 바꾸면서 이미 지나온 구간을 유지한다', () => {
    const original = [0, null, 1, null, 1, null, 0, null];
    const midpoint = 4;
    const effects = new Set<string>();
    for (let seed = 0; seed < 24; seed++) {
      const { kind, rungs } = changeLadder(original, midpoint, 3, 1, seed);
      effects.add(kind);
      expect(rungs.slice(0, midpoint)).toEqual(original.slice(0, midpoint));
      expect(walkLadder(1, rungs).end).not.toBe(walkLadder(1, original).end);
      expect(new Set([0, 1, 2].map(start => walkLadder(start, rungs).end)).size).toBe(3);
    }
    expect(effects).toEqual(new Set(['add', 'remove', 'straight']));
  });

  it('남은 가로줄이 비었거나 모두 다른 참가자의 경로라면 선택한 경로로 가로줄을 연결한다', () => {
    expect(changeLadder([0, null, null], 1, 3, 0, 7).kind).toBe('add');
    const dense = [1, 1, 1];
    const changed = changeLadder(dense, 1, 3, 0, 7);
    expect(changed.kind).toBe('redirect');
    expect(walkLadder(0, changed.rungs).end).toBe(1);
  });

  it('2명부터 12명까지 연속 반전마다 출발할 때의 도착 칸이 달라진다', () => {
    for (let count = MIN_LADDER_ENTRIES; count <= MAX_LADDER_ENTRIES; count++) {
      let layout = makeTwistLadder(count, 5);
      expect(layout.filter(left => left !== null).length).toBeGreaterThanOrEqual(14);
      const midpoint = Math.ceil(layout.length / 2);
      for (let seed = 0; seed < 50; seed++) {
        const start = seed % count;
        const changed = changeLadder(layout, midpoint, count, start, seed);
        expect(walkLadder(start, changed.rungs).end).not.toBe(walkLadder(start, layout).end);
        layout = changed.rungs;
      }
    }
  });
});
