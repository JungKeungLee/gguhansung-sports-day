import {Rng} from '../game/rng';
import {gap,tournament,type Move,type Player,type Round,type Tile} from './sim';

export type TowerRound=Round & {basement?:Round; arrivals:Player[]};

// Keep a compact, connected island by peeling the outermost rings first.
function island(count:number){
  const tiles:Tile[]=[];
  const center={q:0,r:0};
  for(let q=-3;q<=3;q++) for(let r=-3;r<=3;r++) tiles.push({q,r});
  return tiles.sort((a,b)=>gap(a,center)-gap(b,center)).slice(0,count);
}

export function tower(count:number,seed:number){
  const rng=new Rng(seed^0x48454c4c);
  const rounds:TowerRound[]=[];
  const eliminated:{id:number;round:number}[]=[];
  let tiles=island(count<=4?7:count<=11?13:Math.max(19,count));
  let below:Player[]=[];
  const upper=tournament(count,seed,undefined,true).rounds;
  for(const [index,top] of upper.entries()){
    const falling=top.moves.filter(m=>m.out);
    // Preserve capacity for incoming waves. Residents compete for the rest.
    const reserve=Math.max(...upper.slice(index).map(r=>r.moves.filter(m=>m.out).length));
    const size=Math.max(reserve+2,4,
      tiles.length-(below.length?Math.ceil(tiles.length/5):0));
    const safe=tiles.slice(0,size);
    const danger=tiles.slice(size);
    const free=new Set(safe);
    const moves:Move[]=[];
    const queue=[...below];
    while(queue.length){
      const p=queue.splice(rng.int(queue.length),1)[0];
      const near=[...free].filter(t=>gap(t,p.at)<=1);
      const miss=danger.includes(p.at)&&rng.next()<.32;
      const to=miss||free.size<=falling.length?undefined:rng.pick(near.length?near:[...free]);
      if(to) free.delete(to);
      else eliminated.push({id:p.id,round:rounds.length+1});
      moves.push({...p,to:to??p.at,out:!to,bump:false});
    }
    const arrivals=falling.map(({id})=>{
      const at=rng.pick([...free]);
      free.delete(at);
      return {id,at};
    });
    rounds.push({...top,arrivals,basement:{moves,tiles,danger,event:'용암 해일',duel:false}});
    below=[...moves.filter(m=>!m.out).map(m=>({id:m.id,at:m.to})),...arrivals];
    tiles=safe;
  }
  const finish=tournament(below.length,rng.int(0x7fffffff),{players:below,tiles,prior:upper});
  for(const e of finish.eliminated) eliminated.push({...e,round:e.round+rounds.length});
  for(const r of finish.rounds) rounds.push({...r,arrivals:[]});
  return {rounds,winner:finish.winner,eliminated};
}
