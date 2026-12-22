import { badges, sheet } from '../pinball/memberPowers';
import { CHAR_BY_ID } from '../game/characters';

export function PinballBadge({index,size=36}:{index:number;size?:number}){
  const b=badges[index];
  if(!b)return null;
  const label=[CHAR_BY_ID[b.member].name,b.tier,b.label].join(' ');
  return <span className="pb-badge" role="img" aria-label={label} title={label} style={{
    display:'inline-block',width:size,height:size,flex:'none',verticalAlign:'middle',
    backgroundImage:'url("'+sheet+'")',backgroundRepeat:'no-repeat',backgroundSize:size*12+'px auto',
    backgroundPosition:(-size*(index%12))+'px '+(-size*Math.floor(index/12))+'px'
  }}/>;
}
