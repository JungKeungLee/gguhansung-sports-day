import { describe, it, expect } from 'vitest';
import { CHARACTERS } from '../src/game/characters';
import { guests } from '../src/game/guests';
import { signature, effectDuration, canPlayEffect } from '../src/game/signatures';
import { renderCast } from '../src/scenes/signatureFx';
import type Phaser from 'phaser';

describe('전용 스킬 연출',()=>{
  const characters=[...CHARACTERS,...guests];
  it('31개 프레임이 중복 없이 선수와 연결된다',()=>{
    expect(characters.map(c=>signature(c.id).frame).sort((a,b)=>a-b)).toEqual(Array.from({length:31},(_,i)=>i));
  });
  it('일반 스킬은 필살기 진행 중에 덮어쓰지 않는다',()=>{
    expect(canPlayEffect(1,3,1500)).toBe(false);
    expect(canPlayEffect(2,3,1600)).toBe(true);
    expect(canPlayEffect(3,2,1)).toBe(true);
  });
  it('31종 × 세 단계에서 정상·역방향 렌더 좌표가 유효하고 종료 후 효과가 사라진다',()=>{
    let calls=0;
    const g:Phaser.GameObjects.Graphics=new Proxy({} as Phaser.GameObjects.Graphics,{
      get:()=> (...args:number[])=>{
        if(!args.every(Number.isFinite)) throw Error('invalid coordinate');
        calls++;
        return g;
      },
    });
    for(const c of characters) for(const level of [1,2,3]) for(const dir of [1,-1]) {
      const cast={style:signature(c.id),level,start:0,icon:null};
      const before=calls;
      renderCast(cast,g,300,9,dir,false);
      expect(calls).toBeGreaterThan(before);
      renderCast(cast,g,effectDuration(level),9,dir,false);
      expect(cast.level).toBe(0);
    }
  });
});
