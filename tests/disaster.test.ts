import { expect, it } from 'vitest';
import { CHARACTERS } from '../src/game/characters';
import { Race } from '../src/game/sim/race';
import { addEffect } from '../src/game/sim/runner';
import { hazard } from '../src/game/sim/disaster';

const ids = CHARACTERS.map(c => c.id);
it.each([2,5,10])('재난은 %i명 경기에서 한 번만 발동하고 해제된다', n => {
  const race = new Race(ids.slice(0,n),42);
  while(race.t<hazard.at) race.step();
  expect(race.disaster).toBeUndefined();
  race.step();
  const plan = race.disaster!;
  expect(new Set([...plan.hit,...plan.blocked]).size).toBe(Math.ceil(n/3));
  for(const i of plan.hit) expect(race.runners[i].effects).toContainEqual(expect.objectContaining({tag:'zone',value:-hazard.slow}));
  while(race.t<4.4) race.step();
  expect(race.runners.some(r=>r.effects.some(e=>e.tag==='zone'))).toBe(false);
  expect(race.runToEnd().disaster).toBe(plan);
});
it('면역이면 재추첨하지 않는다',()=>{
  const race = new Race(ids,42);
  for(const r of race.runners) addEffect(r,0,'immuneDebuff',1,5,'skill');
  while(race.t<3.1) race.step();
  expect(race.disaster?.hit).toEqual([]);
  expect(race.disaster?.blocked.length).toBe(4);
});
