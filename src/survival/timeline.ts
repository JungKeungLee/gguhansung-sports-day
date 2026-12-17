import type {TowerRound} from './tower';

export const speeds=[1,1.5,2,3] as const;
type Phase='rise'|'standoff'|'prank'|'count'|'duel'|'warn'|'jump'|'fall'|'win';
type Frame={phase:Phase;index:number;ms:number;label?:string};
export function timeline(rounds:TowerRound[]){
    const f:Frame[]=['3','2','1'].map(label=>({phase:'count',label,index:0,ms:820}));
    rounds.forEach((r,index)=>{
      if(r.basement&&index>0&&(rounds[index-1].basement?.moves.length||rounds[index-1].arrivals.length)) f.push({phase:'rise',index,ms:850});
      if(r.duel&&!rounds[index-1]?.duel) f.push({phase:'duel',index,ms:2900});
      if(r.trick) f.push({phase:'prank',index,ms:2350});
      const crown=r.duel&&r.tiles.length===2;
      if(crown) f.push({phase:'standoff',index,ms:1650});
      f.push({phase:'warn',index,ms:crown?1850:1450},
        {phase:'jump',index,ms:crown?1850:760},
        {phase:'fall',index,ms:r.basement&&(r.arrivals.length||r.basement.moves.length)?2700:crown?2350:r.moves.some(m=>m.out)?1850:1150});
    });
    f.push({phase:'win',index:rounds.length-1,ms:0});
    return f;
 }
