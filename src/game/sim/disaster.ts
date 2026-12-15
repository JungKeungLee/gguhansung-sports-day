import { Rng } from '../rng';
import type { Race } from './race';
import { addEffect, isDebuffImmune } from './runner';

export const hazard = { warning: 2, at: 3, duration: 1.25, slow: 0.2 };
export function triggerDisaster(race: Race) {
  const pool = race.runners.filter((r) => !r.finished);
  const rng = new Rng(race.seed ^ 0xdb39586);
  const hit: number[] = [],
    blocked: number[] = [];
  const count = Math.ceil(pool.length / 3);
  for (let i = 0; i < count; i++) {
    const [r] = pool.splice(rng.int(pool.length), 1);
    if (isDebuffImmune(r, race.t)) {
      blocked.push(r.index);
      r.stats.blocked++;
    } else {
      hit.push(r.index);
      addEffect(r, race.t, 'speed', -hazard.slow, hazard.duration, 'zone');
      r.stats.debuffed++;
    }
  }
  return { hit, blocked };
}
