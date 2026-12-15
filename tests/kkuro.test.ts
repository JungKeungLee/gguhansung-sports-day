import { expect, it } from 'vitest';
import { CHARACTERS } from '../src/game/characters';
import { Race } from '../src/game/sim/race';
import { tickRandomEvents } from '../src/game/sim/events';
import { addEffect } from '../src/game/sim/runner';

function prepare(seed: number, n = 10) {
  const race = new Race(
    CHARACTERS.slice(0, n).map((c) => c.id),
    seed,
  );
  race.kkuroPlan.at = 0;
  race.runners.forEach((r, i) => {
    r.pos = r.prevPos = 20 + i * 0.4;
  });
  return race;
}
it.each([
  [1, 'quake'],
  [17, 'vortex'],
  [3, 'ufo'],
  [7, 'wave'],
  [13, 'clock'],
  [2, 'swap'],
] as const)('seed %i / %s', (seed, mode) => {
  const race = prepare(seed);
  tickRandomEvents(race);
  tickRandomEvents(race);
  expect(race.events.filter((e) => e.type === 'kkuro').map((e) => e.trick)).toEqual([mode]);
  const hits = race.events.filter((e) => e.type === 'kkuroHit');
  expect(new Set(hits.map((e) => e.target)).size).toBe(hits.length);
  if (mode === 'swap') {
    const pair = hits.filter((e) => e.label === 'exchange');
    expect(pair).toHaveLength(2);
    expect(pair[0].from).toBe(pair[1].to);
    expect(pair[1].from).toBe(pair[0].to);
  }
});
it('면역 선수는 이동하지 않고 교환에서 제외된다', () => {
  const race = prepare(2, 2);
  for (const r of race.runners) addEffect(r, 0, 'immuneDebuff', 1, 2, 'skill');
  tickRandomEvents(race);
  expect(race.events.find((e) => e.type === 'kkuroHit')).toMatchObject({ label: 'blocked' });
  expect(race.events.some((e) => e.trick === 'swap')).toBe(false);
  expect(race.runners.map((r) => r.pos)).toEqual([20, 20.4]);
});
it('시간 정지가 풀리면 다시 달린다', () => {
  const race = prepare(13);
  race.step();
  const runner = race.runners.find((r) => r.frozenUntil)!;
  const pos = runner.pos;
  while (race.t < 0.45) race.step();
  expect(runner.pos).toBe(pos);
  while (race.t < 0.8) race.step();
  expect(runner.pos).toBeGreaterThan(pos);
});
