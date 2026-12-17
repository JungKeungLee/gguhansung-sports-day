import {expect,it} from 'vitest';
import {disasters,tournament,gap} from '../src/survival/sim';
it('같은 시드는 같은 이동과 탈락을 만든다',()=>{
  expect(tournament(11,42)).toEqual(tournament(11,42));
  for(const n of [1,21,2.5]) expect(()=>tournament(n,5)).toThrow();
});
it('2~20명에서 중복 착지 없이 두 명의 결승과 한 명의 우승자를 보장한다',()=>{
  for(let n=2;n<=20;n++) for(let seed=0;seed<12;seed++){
    const {rounds,winner,eliminated}=tournament(n,seed);
    expect(rounds.at(-1)?.moves.length).toBe(2);
    expect(eliminated.length).toBe(n-1);
    expect(new Set([winner,...eliminated.map(p=>p.id)]).size).toBe(n);
    for(const r of rounds){
      const safe=r.moves.filter(m=>!m.out);
      expect(new Set(safe.map(m=>m.to)).size).toBe(safe.length);
      expect(safe.every(m=>r.tiles.includes(m.to)&&!r.danger.includes(m.to))).toBe(true);
    }
  }
});
it('경고한 칸만 사라지며 생존자는 직전 착지 위치에서 출발한다',()=>{
  const {rounds}=tournament(20,20261217);
  for(const [i,r] of rounds.entries()){
    const next=rounds[i+1];
    if(!next) break;
    expect(next.tiles).toEqual(r.tiles.filter(t=>!r.danger.includes(t)));
    for(const m of next.moves){
      const prior=r.moves.find(old=>old.id===m.id)!;
      expect(prior.out).toBe(false);
      const before=next.trick?.targets.find(p=>p.id===m.id);
      expect(before?.at??m.at).toEqual(prior.to);
    }
  }
});
it('충돌은 먼저 다른 선수가 차지한 발판에서만 발생한다',()=>{
  const outcomes=new Set<boolean>();
  for(const r of tournament(20,42).rounds){
    const occupied=new Set();
    for(const m of r.moves){
      if(m.via){
        expect(occupied.has(m.via)).toBe(true);
        outcomes.add(m.out);
      }
      if(!m.out) occupied.add(m.to);
    }
  }
  expect(outcomes.size).toBe(2);
});
it('매 7회 재난이 모두 등장하고 연속 중복 없이 마지막 두 칸은 왕관 쟁탈전이다',()=>{
  for(let seed=0;seed<40;seed++){
    const {rounds}=tournament(20,seed);
    expect(rounds.at(-1)?.event).toBe('왕관 쟁탈전');
    const events=rounds.slice(0,-1).map(r=>r.event);
    expect(new Set(events.slice(0,7))).toEqual(new Set(disasters));
    expect(events.every((e,i)=>e!==events[i-1])).toBe(true);
  }
});
it('아이템 6종은 실제 이동에 반영되고 결승에서는 발동하지 않는다',()=>{
  const seen=new Set();
  for(let seed=0;seed<30;seed++) for(const r of tournament(20,seed).rounds){
    const item=r.item;
    if(!item) continue;
    expect(r.duel).toBe(false);
    seen.add(item.kind);
    const owner=r.moves.find(m=>m.id===item.owner)!;
    const target=r.moves.find(m=>m.id===item.target)!;
    expect(owner.out||target.out).toBe(false);
    if(item.kind==='장갑'||item.kind==='자석'){
      expect(owner).not.toBe(target);
      expect(gap(owner.to,target.to)).toBe(item.kind==='장갑'?2:1);
    }else expect(owner).toBe(target);
    if(item.kind==='날개') expect(gap(owner.at,owner.to)).toBeGreaterThan(1);
    if(item.kind==='무적') expect(r.danger).toContain(owner.at);
  }
  expect(seen.size).toBe(6);
});
it('꾸로는 결승 전에만 중복 없이 자리를 바꾸고 안전한 이동 시작점을 유지한다',()=>{
  const seen=new Set();
  for(let seed=0;seed<20;seed++){
    const {rounds}=tournament(20,seed);
    const used=new Set();
    for(const [i,r] of rounds.entries()){
      if(!r.trick) continue;
      const {kind,targets}=r.trick;
      expect(r.duel).toBe(false);
      expect(used.has(kind)).toBe(false);
      used.add(kind);
      seen.add(kind);
      expect(targets.length).toBe(kind==='swap'?2:kind==='ufo'?1:3);
      expect(new Set(r.moves.map(m=>m.at)).size).toBe(r.moves.length);
      for(const m of r.moves){
        const j=targets.findIndex(p=>p.id===m.id);
        const old=rounds[i-1].moves.find(p=>p.id===m.id)!;
        expect(r.tiles).toContain(m.at);
        if(j<0) expect(m.at).toBe(old.to);
        else if(kind==='ufo') expect(m.at).not.toBe(old.to);
        else expect(m.at).toBe(targets[(j+1)%targets.length].at);
      }
    }
  }
  expect(seen.size).toBe(3);
});
it('결승은 남은 여분 발판을 절반씩 줄이고 마지막 한 칸에서만 승자를 정한다',()=>{
  for(const n of [2,5,11,20]) for(let seed=0;seed<20;seed++){
    const {rounds,winner}=tournament(n,seed);
    const final=rounds.filter(r=>r.duel);
    for(const r of final.slice(0,-1)){
      expect(r.danger.length).toBe(Math.ceil((r.tiles.length-2)/2));
      expect(r.moves.every(m=>!m.out)).toBe(true);
    }
    const last=final.at(-1)!;
    expect(last.tiles.length).toBe(2);
    expect(last.moves.filter(m=>!m.out).map(m=>m.id)).toEqual([winner]);
    expect(last.moves.find(m=>m.out)?.via).toBe(last.moves.find(m=>!m.out)?.to);
  }
});
