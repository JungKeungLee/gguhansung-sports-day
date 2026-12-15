import { describe, expect, it } from 'vitest';
import { nextPhase } from '../src/scenes/stride';

describe('보폭 동기화', () => {
  it('속도에 따라 보폭 주기가 변하고 정지 시 멈춘다', () => {
    expect(nextPhase(.2, 0, 16)).toBe(.2);
    expect(nextPhase(0, 8, 16)).toBeGreaterThan(nextPhase(0, 4, 16));
    expect(nextPhase(.99, 9, 50)).toBeLessThan(.2);
  });
  it('30, 60, 120Hz에서 같은 시간 동안 같은 위상과 8개 프레임을 유지한다', () => {
    for (const fps of [30,60,120]) {
      const frames = new Set<number>();
      let phase = 0;
      for (let i=0; i<fps; i++) {
        phase = nextPhase(phase, 5.5, 1000/fps);
        frames.add(Math.floor(phase*8));
      }
      expect(phase).toBeCloseTo(.035);
      expect(frames.size).toBe(8);
    }
  });
});
