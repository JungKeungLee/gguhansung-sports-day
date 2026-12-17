import {Rng} from '../game/rng';
import type {Move,Tile} from './sim';

export const icons={
  보호막:['#55eaff','M16 2L29 7V15Q28 25 16 30Q4 25 3 15V7ZM16 7V24Q24 20 24 11Z','탈락 방어'],
  날개:['#bdfffc','M3 26Q5 12 12 9L30 3Q28 11 19 13L27 12Q24 19 15 20L22 20Q17 27 8 25L4 30Z','원거리 탈출'],
  장갑:['#ff765e','M6 23L3 16Q2 12 6 12L9 15V7Q9 2 16 3L25 5Q31 6 28 17L23 23ZM7 25H23V30H7Z','밀치기'],
  자석:['#ff6fa6','M3 4H11V18A5 5 0 0 0 21 18V4H29V18A13 13 0 0 1 3 18ZM4 9H10V6H4ZM22 9H28V6H22Z','끌어당기기'],
  무적:['#ffda4a','M16 1L21 11L31 12L23 20L25 30L16 25L7 30L9 20L1 12L11 11Z','이번 재난 면역'],
  부활:['#ff689d','M16 29L4 17C-4 7 9 -1 16 8C23 -1 36 7 28 17ZM14 11V15H10V19H14V23H18V19H22V15H18V11Z','추락 후 복귀'],
};
export type Item=keyof typeof icons;
export type Use={kind:Item; owner:number; target:number; from:Tile};
export const kinds=Object.keys(icons) as Item[];

// Resolve one applicable effect before recording eliminations. Existing contacts
// must still point to an occupied platform after a forced movement.
export function activate(kind:Exclude<Item,'무적'>,moves:Move[],free:Tile[],rng:Rng,
  gap:(a:Tile,b:Tile)=>number):Use|undefined{
  if(!free.length) return;
  const options:{owner:Move;target:Move;to:Tile}[]=[];
  const alive=moves.filter(m=>!m.out);
  const contested=new Set(moves.map(m=>m.via));
  for(const target of moves){
    if(kind==='보호막'||kind==='부활'){
      if(target.out){
        const to=free.slice().sort((a,b)=>gap(a,target.at)-gap(b,target.at))[0];
        options.push({owner:target,target,to});
      }
      continue;
    }
    if(target.out||contested.has(target.to)||target.via) continue;
    if(kind==='날개'){
      const far=free.filter(t=>gap(t,target.at)>Math.max(1,gap(target.to,target.at)));
      if(far.length) options.push({owner:target,target,to:rng.pick(far)});
      continue;
    }
    for(const owner of alive){
      if(owner===target) continue;
      const d=gap(owner.to,target.to);
      const choices=free.filter(t=>kind==='장갑'
        ? d===1&&gap(t,owner.to)===2&&gap(t,target.to)===1
        : d>1&&gap(t,owner.to)===1);
      if(choices.length) options.push({owner,target,to:rng.pick(choices)});
    }
  }
  if(!options.length) return;
  const {owner,target,to}=rng.pick(options);
  const from=target.to;
  target.to=to;
  target.out=false;
  return {kind,owner:owner.id,target:target.id,from};
}
