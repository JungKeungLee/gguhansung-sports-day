import { CHARACTERS, CHAR_BY_ID } from '../game/characters';
import { assetUrl } from '../game/images';
import type { CharId } from '../game/types';
import { Rng } from '../game/rng';
import type { BallSpec } from './entries';

import catalog from './subscriptions.json';

// Sprite order matches the SOOP tier/month catalog. Shared tiers are stored once.
export const sheet = assetUrl('pinball/subscriptions-v1.webp');
export const badges = Object.entries(catalog).flatMap(([member,levels]) =>
  levels.map(([tier,month])=>({member:member as CharId,tier:String(tier),month:Number(month)}))
).map((item,index)=>({...item,index,label:item.month ? item.month+'개월' : '첫 달'}));
export const byMember = new Map(CHARACTERS.map(c=>[c.id,badges.filter(b=>b.member===c.id).map(b=>b.index)]));
export type Skin = 'mix' | CharId | number[];
export function dress(balls: BallSpec[], skin: Skin, rng: Rng) {
  const chosen = Array.isArray(skin) ? [...new Set(skin.filter(i=>Number.isInteger(i)&&badges[i]))] : [];
  const members: CharId[]=[];
  const remaining = new Map<CharId|'manual',number[]>();
  return balls.map(ball=>{
    // Automatic mode balances members before drawing an icon within each member.
    if(!members.length) members.push(...CHARACTERS.map(c=>c.id));
    const bucket=chosen.length?'manual':skin==='mix'||Array.isArray(skin)
      ? members.splice(rng.int(members.length),1)[0] : skin;
    let bag=remaining.get(bucket);
    if(!bag?.length){
      bag=bucket==='manual'?[...chosen]:[...byMember.get(bucket)!];
      remaining.set(bucket,bag);
    }
    const badge=bag.splice(rng.int(bag.length),1)[0];
    return {...ball,member:badges[badge].member,badge};
  });
}

export const moves = {
  yappu: '탄산 범퍼', harunotsuki: '초승달 뱅크샷', manjo: '파도 쿠션',
  moya: '냥발 플리퍼', yuntami: '정밀 리바운드', yamuji: '레일 그라인드',
  nanwony: '워니 더블탭', kkutinho: '논스톱 발리', kimokdok: '포켓 브레이크',
  damyu: '럭키 스핀', bomsei: '꽃잎 스플릿', kkuro: '꾸로의 장난',
};
export type Power = keyof typeof moves;
export const effects: Record<Power,string> = {
  yappu:'범퍼처럼 튀며 주변 공을 밀어내요', harunotsuki:'부딪힌 방향을 따라 옆으로 높게 튀어요',
  manjo:'충돌 반동을 흡수해 가볍게 굴러요', moya:'플리퍼로 주변 공을 위로 쳐내요',
  yuntami:'중앙을 향해 낮고 빠르게 튕겨요', yamuji:'경사면을 따라 미끄러져요',
  nanwony:'두 번 연속 튕기며 방향을 바꿔요', kkutinho:'충돌 각도를 살려 강하게 차요',
  kimokdok:'근처 공의 탄력을 낮춰 틈을 만들어요', damyu:'세 가지 각도 중 하나로 튕겨요',
  bomsei:'주변 공을 양옆으로 갈라 길을 열어요', kkuro:'주변 공의 좌우 진행 방향을 뒤집어요',
};
export const tricks = {
  quake:{name:'대지진',desc:'세 번 흔들어 공을 튕겨요',color:0xffb756},
  wave:{name:'파도 밀치기',desc:'파도가 공을 한쪽으로 밀어요',color:0x57eaff},
  clock:{name:'끈끈이 타임',desc:'잠시 공의 탄력을 빼앗아요',color:0xffdc75},
  swap:{name:'좌우 반전',desc:'공이 반대쪽으로 튕겨요',color:0xff84cc},
};
export type Trick=keyof typeof tricks;
export interface Cast {power:Power; title:string; label:string; time:number; badge?:number; trick?:Trick}
export function trickKick(kind:Trick, vx:number, vy:number, dir:number, rng:Rng){
  switch(kind){
    case 'quake':return [rng.pick([-1,1])*rng.range(4,10),-rng.range(3,9)];
    case 'wave':return [dir*rng.range(9,12),Math.min(6,Math.max(-3,vy))];
    case 'clock':return [vx*.32,vy*.36];
    case 'swap':return [Math.abs(vx)<1?rng.pick([-7,7]):-Math.sign(vx)*7,vy*.5];
  }
}
export function power(id:CharId):Power {
  return id in moves ? id as Power : 'kkuro';
}
export function title(id:Power) {
  return id==='kkuro'?moves[id]:CHAR_BY_ID[id].name+' · '+moves[id];
}
export interface Runner { x:number; y:number; vx:number; vy:number }
export interface Contact { nx:number; ny:number }
// Normal points away from the surface. Never fire the caster through a rail.
export function impulse(kind:Power, self:Runner, ball:Runner, hit:Contact, rng:Rng) {
  const {vx,vy}=ball;
  if(self!==ball){
    const side=Math.sign(ball.x-self.x)||1;
    switch(kind){
      case 'yappu': {
        const dy=ball.y-self.y, dx=ball.x-self.x, force=10/Math.max(1,Math.hypot(dx,dy));
        return [dx*force,dy*force];
      }
      case 'moya':return [side*6,-9];
      case 'kimokdok':return [vx*.16,vy*.16];
      case 'bomsei':return [side*10,4];
      case 'kkuro':return trickKick('swap',vx,vy,1,rng);
      default:return null;
    }
  }
  const {nx,ny}=hit;
  const inward=ball.x<400?1:-1;
  const along=vy*nx-vx*ny;
  const downhill=Math.abs(nx)>.08?Math.sign(nx):Math.sign(along)||inward;
  const bounce=(out:number,tangent:number)=>[nx*out-ny*tangent,ny*out+nx*tangent];
  switch(kind){
    case 'yappu':return bounce(9,downhill*5);
    case 'harunotsuki':return bounce(8,downhill*10);
    case 'manjo':return bounce(.3,along*.35+downhill*2);
    case 'moya':return bounce(4,downhill*6);
    case 'yuntami':return bounce(2,Math.sign(-ny*inward+nx*.6||1)*12);
    case 'yamuji':return bounce(.5,downhill*14);
    case 'nanwony':return bounce(6,-downhill*6);
    case 'kkutinho':return bounce(12,Math.sign(along||1)*8);
    case 'kimokdok':return bounce(2,downhill*8);
    case 'damyu':return bounce(9,rng.pick([-11,0,11]));
    case 'bomsei':return bounce(3,downhill*10);
    case 'kkuro':return trickKick('swap',vx,vy,1,rng);
  }
}
