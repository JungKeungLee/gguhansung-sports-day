import {activate,kinds,type Use} from './items';
import { Rng } from '../game/rng';

export type Tile = { q:number; r:number };
export type Player = { id:number; at:Tile };
type Trick={kind:'swap'|'vortex'|'ufo'; targets:Player[]};
export type Move = Player & { to:Tile; out:boolean; bump:boolean; via?:Tile };
export const gap = (a:Tile,b:Tile) => Math.max(Math.abs(a.q-b.q), Math.abs(a.r-b.r), Math.abs(a.q+a.r-b.q-b.r));
export const disasters=['운석 낙하','토네이도','용암 해일','번개','얼음 발판','연쇄 붕괴','꾸로의 장난'] as const;
type Disaster=typeof disasters[number];
type EventName=Disaster|'왕관 쟁탈전';
const origin = {q:0,r:0};

function shuffle<T>(arr:T[], rng:Rng) {
  for(let i=arr.length-1;i>0;i--) {
    const j=rng.int(i+1);
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}

// Remove edge tiles without ever splitting the playable island.
export function upperSize(n:number){
  return n===2?7:n<=4?10:n<=6?13:n<=8?16:n<=11?19:n<=14?24:n<=17?29:34;
}

// Keep the centre full and distribute partial outer rings around all six sides.
function compact(tiles:Tile[],size:number){
  const inner=tiles.filter(t=>gap(t,origin)<(size<=19?2:3));
  const angle=(t:Tile)=>Math.atan2(t.r*.866,t.q+t.r/2);
  const ring=tiles.filter(t=>gap(t,origin)===(size<=19?2:3)).sort((a,b)=>angle(a)-angle(b));
  const extra=size-inner.length;
  return inner.concat(Array.from({length:extra},(_,i)=>ring[Math.floor(i*ring.length/extra)]));
}
function connectedAfter(tiles:Tile[],removed:Tile,neighbors:Map<Tile,Tile[]>){
  const remaining=new Set(tiles);
  remaining.delete(removed);
  const reached=new Set([remaining.values().next().value!]);
  for(const a of reached) for(const b of neighbors.get(a)!) if(remaining.has(b)) reached.add(b);
  return reached.size===remaining.size;
}
export type Round={tiles:Tile[]; danger:Tile[]; moves:Move[]; event:EventName|'상층 붕괴'; duel:boolean; item?:Use; trick?:Trick};
export function tournament(count:number,seed:number,start?:{players:Player[];tiles:Tile[];prior?:Round[]},upper=false) {
  if(!Number.isInteger(count)||count<2||count>20) throw new RangeError('2~20명');
  const rng=new Rng(seed);
  const radius=count===2?1:count<=6?2:3;
  let tiles:Tile[]=[];
  for(let r=-radius;r<=radius;r++) for(let q=-radius;q<=radius;q++) {
    if(gap({q,r},origin)<=radius) tiles.push({q,r});
  }
  if(upper&&count>2) tiles=compact(tiles,upperSize(count));
  let players=shuffle([...tiles],rng).slice(0,count).map((at,id)=>({id,at}));
  if(start){tiles=start.tiles;players=start.players;}
  const neighbors=new Map(tiles.map(t=>[t,tiles.filter(o=>gap(t,o)===1)]));
  const rounds:Round[]=[];
  const eliminated:{id:number;round:number}[]=[];
  const loot=new Rng(seed^0x53415645);
  let deck=shuffle([...kinds],loot);
  const prank=new Rng(seed^0x4b4b5552);
  const tricks=shuffle<Trick['kind']>(['swap','vortex','ufo'],prank).filter(kind=>!start?.prior?.some(r=>r.trick?.kind===kind));
  let bag:Disaster[]=[];
  while(players.length>1) {
    const duel=players.length===2;
    if(upper&&duel){
      rounds.push({tiles,danger:tiles,moves:players.map(p=>({...p,to:p.at,bump:false,out:true})),event:'상층 붕괴',duel:false});
      break;
    }
    // Relocate players before the warning, without looking at upcoming danger.
    let trick:Trick|undefined;
    if(!duel && rounds.length%3===1 && tricks.length){
      const vacant=tiles.filter(t=>!players.some(p=>p.at===t));
      const next=tricks.findIndex(k=>k!=='ufo'||vacant.length>0);
      if(next>=0){
        const kind=tricks.splice(next,1)[0];
        const targets=shuffle([...players],prank).slice(0,kind==='swap'?2:kind==='vortex'?3:1);
        trick={kind,targets};
        players=players.map(p=>{
          const i=targets.indexOf(p);
          if(i<0) return p;
          const at=kind==='ufo'?prank.pick(vacant):targets[(i+1)%targets.length].at;
          return {...p,at};
        });
      }
    }
    if(!bag.length){
      bag=shuffle([...disasters],rng);
      if(bag[0]===(rounds.at(-1)?.event??start?.prior?.at(-2)?.event)) bag.push(bag.shift()!);
    }
    const event=tiles.length===2?'왕관 쟁탈전':bag.shift()!;
    const danger:Tile[]=[];
    const side=rng.pick(tiles);
    const axis=rng.int(3), sign=rng.pick([-1,1]);
    const row=(t:Tile)=>sign*(axis===0?t.r:axis===1?t.q:-t.q-t.r);
    // Prefer a pattern, but always leave the surviving island connected.
    function priority(t:Tile){
      switch(event){
        case '토네이도': return gap(t,side);
        case '용암 해일': return row(t);
        case '번개': return Math.abs(row(t)-row(side));
        case '얼음 발판': return -gap(t,origin);
        case '연쇄 붕괴': return gap(t,danger.at(-1)??side);
        case '꾸로의 장난': return danger.length?-gap(t,danger.at(-1)!):0;
        default: return 0; // Scattered meteor strikes
      }
    }
    let safe=[...tiles];
    const loss=duel?Math.max(1,Math.ceil((tiles.length-2)/2)):Math.ceil(tiles.length/(upper?4:6));
    for(let i=0;i<loss;i++) {
      const remaining=new Set(safe);
      const edge=shuffle(safe.filter(t=>{
        const adj=neighbors.get(t)!;
        return adj.length<6||adj.some(o=>!remaining.has(o));
      }),rng);
      edge.sort((a,b)=>priority(a)-priority(b));
      const target=edge.find(t=>connectedAfter(safe,t,neighbors))!;
      danger.push(target);
      safe=safe.filter(t=>t!==target);
    }
    // Equal reaction priority for all entrants. An occupied landing forces a second jump.
    const claimed=new Set<Tile>();
    const moves:Move[]=[];
    const order=shuffle([...players],rng);
    let item:Use|undefined;
    if(!duel && deck[0]==='무적'){
      const protectedPlayer=order.find(p=>danger.includes(p.at));
      if(protectedPlayer){
        order.splice(order.indexOf(protectedPlayer),1);
        order.unshift(protectedPlayer);
        item={kind:'무적',owner:protectedPlayer.id,target:protectedPlayer.id,from:protectedPlayer.at};
      }
    }
    for(const player of order) {
      const near=shuffle(safe.filter(t=>gap(player.at,t)===1),rng);
      if(safe.includes(player.at)) near.push(player.at);
      const preferred=near[0];
      let landing=near.find(t=>!claimed.has(t));
      if(!landing && (claimed.size<2 || rng.next()<.63)) {
        const options=shuffle(safe.filter(t=>!claimed.has(t)),rng);
        landing=options.sort((a,b)=>gap(player.at,a)-gap(player.at,b))[0];
      }
      // A late dodge can miss a crumbling tile, but never skip the final duel.
      if (claimed.size>=2 && danger.includes(player.at) && rng.next()<.22) landing=undefined;
      // Record contact before claiming the landing. This consumes no random draws.
      const via=preferred && claimed.has(preferred) ? preferred : undefined;
      if(landing) claimed.add(landing);

      moves.push({...player,to:landing??(danger.includes(player.at)?player.at:preferred??player.at),out:!landing,via,bump:!!preferred&&preferred!==landing});
    }
    if(!duel&&!item){
      const free=safe.filter(t=>!claimed.has(t));
      for(const kind of deck){
        if(kind==='무적') continue;
        item=activate(kind,moves,free,loot,gap);
        if(item) break;
      }
    }
    if(item){
      deck.splice(deck.indexOf(item.kind),1);
      if(!deck.length) deck=shuffle([...kinds],loot);
    }
    for(const m of moves) if(m.out) eliminated.push({id:m.id,round:rounds.length+1});
    rounds.push({tiles,danger,moves,event,duel,item,trick});
    tiles=safe;
    players=moves.filter(m=>!m.out).map(m=>({id:m.id,at:m.to}));
  }
  return {rounds,winner:players[0].id,eliminated};
}
