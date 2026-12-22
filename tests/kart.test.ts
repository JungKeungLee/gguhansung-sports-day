import { expect, it } from 'vitest';
import { courses, createRace, lap } from '../src/kart/race';
import { CHARACTERS } from '../src/game/characters';

function run(n: number, map: number, laps: number, seed: number) {
  const race = createRace(
    CHARACTERS.slice(0, n).map((_, i) => i),
    map,
    laps,
    seed,
  );
  const events = new Set<string>();
  for (let i = 0; i < 60 * 120 && race.cars.some((c) => !c.finish); i++) {
    race.step();
    events.add(race.message);
    if (race.cars.some((c) => Math.abs(c.x) > 6 || !isFinite(c.d))) throw Error('track');
  }
  expect(race.cars.every((c) => c.finish > 0 && c.d === lap * laps)).toBe(true);
  expect([...events].some((e) => e.includes('꾸로'))).toBe(true);
  const order = race.sorted();
  expect(order.every((c, i) => !i || c.finish >= order[i - 1].finish)).toBe(true);
  return order.map((c) => [c.id, c.finish]);
}
it.each(courses.map((_, i) => i))('코스 %i에서 소수·전체 참가자 완주', (map) => {
  for (const n of [2, 6, 11]) run(n, map, n === 2 ? 1 : n === 6 ? 2 : 3, 123 + map);
});
it('같은 시드의 카트 순서와 기록이 일치한다', () => expect(run(11, 1, 2, 8)).toEqual(run(11, 1, 2, 8)));
