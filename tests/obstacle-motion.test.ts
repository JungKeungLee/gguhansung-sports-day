import { expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { CHARACTERS } from '../src/game/characters';
import { Race } from '../src/game/sim/race';
import { buildResults } from '../src/game/result';
import { OBSTACLE_IMAGES } from '../src/game/images';
import { impacts } from '../src/scenes/obstacleMotion';
import type { ObstacleType } from '../src/game/types';

it('loads all eight obstacle sprites and the impact sprite', () => {
  for (const kind of Object.keys(impacts) as ObstacleType[]) {
    expect(existsSync('public/' + OBSTACLE_IMAGES[kind])).toBe(true);
  }
  expect(existsSync('public/obstacles/obstacle_burst.webp')).toBe(true);
});

it('preserves timing and ranks across visual variants including reversal', () => {
  const ids = CHARACTERS.map((c) => c.id);
  const originals: Partial<Record<ObstacleType, ObstacleType>> = {
    ice: 'pit',
    bolt: 'rock',
    glove: 'gust',
  };
  const seen = new Set<ObstacleType>();
  let reverse = false;
  for (let seed = 1; seed <= 25; seed++) {
    const race = new Race(ids, seed);
    const classic = new Race(ids, seed);
    for (const ob of classic.obstaclesByLane.flat()) ob.type = originals[ob.type] ?? ob.type;
    expect(buildResults(race.runToEnd())).toEqual(buildResults(classic.runToEnd()));
    reverse ||= race.reversed;
    for (const e of race.events) if (e.type === 'obstacleHit') seen.add(e.obstacle!);
  }
  expect(reverse).toBe(true);
  expect([...seen].sort()).toEqual(Object.keys(impacts).sort());
});
