import { CHARACTERS, CHAR_BY_ID } from '../game/characters';
import { assetUrl } from '../game/images';
import type { CharId } from '../game/types';
import { Rng } from '../game/rng';
import type { BallSpec } from './entries';

export type Skin = 'mix' | CharId;
export const icon = (id: CharId) => assetUrl('pinball/icons/' + id + '.png');
export function dress(balls: BallSpec[], skin: Skin, rng: Rng) {
  const bag: CharId[] = [];
  return balls.map(ball => {
    if (skin !== 'mix') return {...ball, member:skin};
    if (!bag.length) bag.push(...CHARACTERS.map(c=>c.id));
    return {...ball, member:bag.splice(rng.int(bag.length),1)[0]};
  });
}

export const effects = {
  yappu:'주변 공을 밀어내고 가속', harunotsuki:'대각선으로 도약', manjo:'앞선 공을 양옆으로 분산',
  moya:'주변 공이 좌우로 튕김', yuntami:'흔들림 없이 수직 가속', yamuji:'앞 공을 늦추고 추격',
  nanwony:'추월할 공이 많을수록 가속', kkutinho:'중앙을 향해 강슛', kimokdok:'앞 공을 늦추고 뒤 공을 가속',
  damyu:'주변 공과 무작위 방향으로 돌진', bomsei:'주변 공과 부채꼴 질주',
  kkuro:'주변 공의 좌우 진행 방향 반전',
};
export type Power = keyof typeof effects;
export interface Cast {power:Power; title:string; label:string; time:number}
export function power(id:CharId):Power {
  return id in effects ? id as Power : 'kkuro';
}
export function title(id:Power) {
  return id==='kkuro'?'꾸로의 장난':CHAR_BY_ID[id].name+' · '+CHAR_BY_ID[id].ult.name;
}
export interface Runner { x:number; y:number; vx:number; vy:number }
// 속도만 바꾼다. 벽을 건너뛰거나 도착 순서를 직접 변경하지 않는다.
export function impulse(kind:Power, self:Runner, ball:Runner, ahead:number, rng:Rng) {
  const me=self===ball, dx=ball.x-self.x, dy=ball.y-self.y;
  const side=Math.sign(dx)||1, inward=self.x<400?1:-1;
  const {vx,vy}=ball;
  switch(kind){
    case 'yappu':return me?[vx,12]:[side*8,vy*.5];
    case 'harunotsuki':return me?[inward*10,-5]:null;
    case 'manjo':return me?[vx,10]:dy>0?[side*10,2]:null;
    case 'moya':return me?[inward*5,9]:[rng.pick([-9,9]),-3];
    case 'yuntami':return me?[0,15]:null;
    case 'yamuji':return me?[vx*.35,11]:dy>0?[vx*.3,vy*.2]:null;
    case 'nanwony':return me?[vx*.5,Math.min(15,9+ahead*2)]:null;
    case 'kkutinho':return me?[inward*8,12]:null;
    case 'kimokdok':return me?[0,11]:[vx*.6,dy>0?1:10];
    case 'damyu':return [rng.pick([-8,0,8]),me?12:7];
    case 'bomsei':return me?[0,13]:[side*6,9];
    case 'kkuro':return [Math.abs(vx)<1?rng.pick([-7,7]):-Math.sign(vx)*7,vy*.5];
  }
}
