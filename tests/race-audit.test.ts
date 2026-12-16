import { CHARACTERS } from "../src/game/characters";
import { it, expect } from 'vitest';
import { guests, registerGuest } from '../src/game/guests';
import { Race } from '../src/game/sim/race';
import { buildResults } from '../src/game/result';
guests.forEach((g) => registerGuest(g, g.name));
const ids = guests.map((g) => g.id);
it('applies one distinct scaled group of disruptions for every field size', () => {
  for (let n = 11; n <= 20; n++) {
    const race = new Race(ids.slice(0, n), n).runToEnd();
    const targets = race.events.filter((e) => e.type === 'kkuroHit').map((e) => e.target);
    expect(race.events.filter((e) => e.type === 'kkuro')).toHaveLength(1);
    expect(new Set(targets).size).toBe(targets.length);
    expect(targets.length).toBeGreaterThanOrEqual(Math.floor(n * 0.67));
    expect(targets.length).toBeLessThanOrEqual(Math.ceil(n * 0.8));
    expect(race.forcedEnd).toBe(false);
  }
});
it.each([2, 5, 10, 15, 20])(
  'keeps times, skills and ranks identical when replacing matched profiles (%i)',
  (n) => {
    for (const seed of [5, 81, 211]) {
      const members = CHARACTERS.slice(0, 10).map(c => c.id);
      const mixed = [...members, ...ids.slice(10)].slice(0, n);
      const results = (lineup: typeof mixed) =>
        buildResults(new Race(lineup, seed).runToEnd()).map(({ index, timeMs, rank, stats }) => ({
          index,
          timeMs,
          rank,
          stats,
        }));
      expect(results(mixed)).toEqual(results(ids.slice(0, n)));
    }
  },
);
