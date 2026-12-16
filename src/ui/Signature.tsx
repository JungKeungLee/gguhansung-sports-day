import { assetUrl } from '../game/images';
import { atlas, signature } from '../game/signatures';
import type { CharDef, CharId } from '../game/types';
import { Avatar } from './Avatar';

export function Emblem({ id }: { id: CharId }) {
  const { frame } = signature(id);
  return <i aria-hidden="true" className="emblem" style={{
    backgroundImage:'url('+assetUrl(atlas)+')',
    backgroundPosition: (frame%5)*25+'% '+Math.floor(frame/5)*100/6+'%',
  }} />;
}

export function Signature({def,skill}:{def:CharDef;skill?:string}) {
  const { color } = signature(def.id);
  return <div className={'signature '+(skill ? 'minor':'major')} style={{'--ink':color} as React.CSSProperties}>
    <div className="sig-art"><Avatar def={def} pose={skill ? 'skill':'ultimate'} size={116} /></div>
    <div className="sig-text">
      <div><b>{skill ? '스킬':'필살기'}</b><span>{def.name}</span></div>
      <strong>{skill || def.ult.name}</strong>
      {!skill && def.ult.cutin !== def.ult.name+'!' && <small>{def.ult.cutin}</small>}
    </div>
    <Emblem id={def.id} />
  </div>;
}
