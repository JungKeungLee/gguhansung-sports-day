import { describe, expect, it } from 'vitest';
import { ladderLines, makeLadder, MAX_LADDER_ENTRIES, MIN_LADDER_ENTRIES, walkLadder } from '../src/ladder/ladder';

describe('사다리타기', () => {
  it('빈 줄을 빼고 앞뒤 공백을 정리한다', () => {
    expect(ladderLines(' 난워니 \r\n\r\n 모야\n 야뿌 ')).toEqual(['난워니', '모야', '야뿌']);
  });

  it('연결된 줄을 만날 때만 다음 칸으로 이동한다', () => {
    expect(walkLadder(0, [1, 0, 1])).toEqual({ end: 2, turns: [{ row: 1, to: 1 }, { row: 2, to: 2 }] });
    expect(walkLadder(2, [1, 0, 1]).end).toBe(0);
  });

  it('2~12명 모두 서로 다른 도착 칸과 결과를 받는다', () => {
    for (let count = MIN_LADDER_ENTRIES; count <= MAX_LADDER_ENTRIES; count++) {
      for (let seed = 0; seed < 8; seed++) {
        const { rungs, resultOrder } = makeLadder(count, seed);
        expect(rungs.every(left => left >= 0 && left < count - 1)).toBe(true);
        expect(new Set(rungs).size).toBe(count - 1);
        const resolved = Array.from({ length: count }, (_, start) => resultOrder[walkLadder(start, rungs).end]);
        expect([...resolved].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
      }
    }
  });
});
