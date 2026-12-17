import {expect,it} from 'vitest';
import {tower} from '../src/survival/tower';

it('상층 추락은 하층 이동이며 두 층의 모든 선수가 한 번씩만 집계된다',()=>{
  for(let n=2;n<=20;n++) for(let seed=1;seed<=18;seed++){
    const {rounds,winner,eliminated}=tower(n,seed);
    const below=new Set<number>();
    const alive=new Set(Array.from({length:n},(_,i)=>i));
    for(const [i,r] of rounds.entries()){
      const floor=r.basement??r;
      const active=r.basement?[...r.moves,...floor.moves]:r.moves;
      expect(active.length).toBe(alive.size);
      expect(new Set(active.map(m=>m.id))).toEqual(alive);
      expect(new Set(floor.moves.map(m=>m.id))).toEqual(below);
      if(r.basement) expect(r.arrivals.map(p=>p.id)).toEqual(r.moves.filter(m=>m.out).map(m=>m.id));
      const occupied=floor.moves.filter(m=>!m.out).map(m=>m.to).concat(r.arrivals.map(a=>a.at));
      expect(new Set(occupied).size).toBe(occupied.length);
      expect(occupied.every(t=>floor.tiles.includes(t)&&!floor.danger.includes(t))).toBe(true);
      for(const a of r.arrivals) below.add(a.id);
      for(const m of floor.moves.filter(m=>m.out)){
        expect(eliminated).toContainEqual({id:m.id,round:i+1});
        alive.delete(m.id);
        below.delete(m.id);
      }
    }
    expect(alive).toEqual(new Set([winner]));
    expect(eliminated.length).toBe(n-1);
    expect(rounds.at(-1)?.duel).toBe(true);
  }
});
it('같은 시드로 두 층의 착지 위치와 결과를 재현한다',()=>{
  expect(tower(20,37)).toEqual(tower(20,37));
});
