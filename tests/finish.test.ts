import { describe,it,expect } from 'vitest';
import { crossingProgress,isSprint,SLOW_MS,SLOW_RATE } from '../src/game/finish';
import { CHARACTERS } from '../src/game/characters';
import { Race } from '../src/game/sim/race';
import { buildResults } from '../src/game/result';

describe('사진 판독',()=>{
  it('결승 5m, 선두 간격 1.5m 이하일 때만 감속',()=>{
    expect(isSprint([36,94.5,96],100)).toBe(true);
    expect(isSprint([94.49,96],100)).toBe(false);
    expect(isSprint([95,93.5],100)).toBe(true);
    expect(isSprint([94.99,94.98],100)).toBe(false);
    expect(isSprint([99,100],100)).toBe(false);
    expect(isSprint([66,65],70)).toBe(true);
  });
  it('같은 스텝에 통과한 선수도 첫 통과 시점으로 보간',()=>{
    expect(crossingProgress(99,100,.01,0,1/60,.01)).toBeCloseTo(100);
    expect(crossingProgress(99,100,.015,0,1/60,.01)).toBeCloseTo(99+2/3);
    expect(crossingProgress(99,99.5,null,0,1/60,.01)).toBeCloseTo(99.3);
  });
  it('고정 스텝은 슬로모션 전후에 동일한 기록과 순위를 만든다',()=>{
    // Preserve the original ten-player lineup for these deterministic seeds.
    const ids=CHARACTERS.slice(0,10).map(c=>c.id);
    for(const seed of [1,2,3,4,17,20,316,1115,93,1153]){
      const expected=buildResults(new Race(ids,seed).runToEnd());
      const race=new Race(ids,seed);
      let acc=0, left=SLOW_MS, slow=false, crossings=0;
      while(!race.done){
        slow ||= !race.finishedCount && isSprint(race.runners.map(r=>r.pos),race.finishLine);
        const active=slow && left>0 && !race.finishedCount;
        if(active) left-=50;
        acc+=.05*(active?SLOW_RATE:1);
        while(acc>=race.cfg.dt && !race.done){
          const n=race.finishedCount;
          race.step();
          acc-=race.cfg.dt;
          if(!n && race.finishedCount){crossings++;break;}
        }
      }
      expect(crossings).toBe(1);
      expect(buildResults(race)).toEqual(expected);
      if(seed===1153)expect(expected.slice(0,3).map(r=>r.rank)).toEqual([1,1,3]);
    }
  });
});
