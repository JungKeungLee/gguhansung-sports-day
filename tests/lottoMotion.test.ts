import {expect,it} from 'vitest';
import {rack,stir,diameter} from '../src/draw/lottoMotion';

it('전체 공이 겹치지 않고 대기하며 섞이는 동안 유리 구 안에 머문다',()=>{
  const balls=rack(25);
  expect(balls).toHaveLength(25);
  for(const [i,p] of balls.entries()){
    for(const q of balls.slice(0,i)) expect(Math.hypot(p.x-q.x,p.y-q.y)).toBeGreaterThanOrEqual(diameter);
    p.vx=i%7-3;p.vy=-5;
  }
  for(let frame=0;frame<78;frame++){
    stir(balls,frame);
    expect(balls.every(p=>Math.hypot(p.x,p.y)+diameter/2<=50)).toBe(true);
  }
});
