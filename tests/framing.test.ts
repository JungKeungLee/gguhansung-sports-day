import { describe, expect, it } from 'vitest';
import { frameRace, laneOffset } from '../src/scenes/framing';
import { CHARACTERS } from '../src/game/characters';
import { Race } from '../src/game/sim/race';

describe('경기 카메라', () => {
  it('출발은 기본 배율, 결승 접근 시 확대, 첫 완주 후 판정선 유지', () => {
    const runners = [{pos:0,finished:false},{pos:0,finished:false}];
    expect(frameRace(runners,100).zoom).toBe(1);
    runners[0].pos=98;
    expect(frameRace(runners,100).zoom).toBeGreaterThan(1.15);
    runners[0].finished=true;
    expect(frameRace(runners,100).focus).toBe(100);
  });
  it('2~20인 모든 레인이 트랙 안에 있고 앞쪽일수록 넓다', () => {
    for(let n=2;n<=20;n++){
      const y=Array.from({length:n+1},(_,i)=>laneOffset(i,n,514));
      expect(y[0]).toBe(0);
      expect(y[n]).toBe(514);
      for(let i=1;i<n;i++) expect(y[i+1]-y[i]).toBeGreaterThan(y[i]-y[i-1]);
    }
  });
  it('단축, 연장, 반전 경기 모두 실제 결승점에 고정된다', () => {
    // Preserve the original ten-player lineup for these deterministic seeds.
    const ids=CHARACTERS.slice(0,10).map(c=>c.id);
    for(const [seed,goal] of [[20,70],[3,100],[17,120],[1,130],[4,150],[2,0]]){
      const r=new Race(ids,seed).runToEnd();
      const shot=frameRace(r.getPublic(),r.finishLine);
      expect(r.physicalPos(shot.focus)).toBe(goal);
    }
  });
});
