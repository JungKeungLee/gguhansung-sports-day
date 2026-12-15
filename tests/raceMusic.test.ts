import {it,expect} from 'vitest';
import {mixForRace,raceTrack} from '../src/ui/raceMusic';
it('uses stadium tracks unless overridden',()=>{
 expect(raceTrack('auto','day')).toBe('day');
 expect(raceTrack('auto','night')).toBe('night');
 expect(raceTrack('race','night')).toBe('race');
 expect(raceTrack('night','day')).toBe('night');
});
it('reverts sprint tempo when the finish line moves away',()=>{
 expect(mixForRace(false,20,false,false).rate).toBeGreaterThan(1);
 expect(mixForRace(false,21,false,false)).toEqual({rate:1,level:1});
});
it('prioritizes countdown, slow motion and photo finish over sprint',()=>{
 for(const mix of [mixForRace(true,10,false,false),mixForRace(false,2,true,false),mixForRace(false,0,false,true)]){
  expect(mix.rate).toBeLessThanOrEqual(1);
  expect(mix.level).toBeLessThan(.4);
 }
});
