import { it, expect } from 'vitest';
import { Race } from '../src/game/sim/race';
import { CHARACTERS } from '../src/game/characters';
import { buildResults } from '../src/game/result';
import { highlights, recordFinish, sampleFinish } from '../src/game/highlight';

it.each([1, 2, 3, 4, 20, 1153])('결승 기록 보존 및 첫 통과 시점 확인 %i', (seed) => {
  const ids = CHARACTERS.map((c) => c.id);
  const race = new Race(ids, seed);
  while (!race.finishedCount) {
    race.step();
    recordFinish(race);
  }
  const frames = highlights.get(race)!;
  const last = frames[frames.length - 1];
  expect(Math.min(...frames[0].remaining)).toBeGreaterThanOrEqual(5);
  expect(Math.min(...last.remaining)).toBeCloseTo(0);
  const rows = buildResults(race.runToEnd());
  expect(Math.round(last.time * 1000)).toBe(rows[0].timeMs);
  expect(rows).toEqual(buildResults(new Race(ids, seed).runToEnd()));
  expect(sampleFinish(frames, last.time, rows[1].index)).toBeGreaterThanOrEqual(0);
});
