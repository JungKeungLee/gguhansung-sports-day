import { useEffect, useRef, useState } from 'react';
import { CHARACTERS } from '../game/characters';
import { guests } from '../game/guests';
import { signature } from '../game/signatures';
import { Emblem, Signature } from './Signature';
import { signatureSound } from './sound';

const roster = [...CHARACTERS,...guests];

export function SkillGallery() {
  const [index,setIndex] = useState(0);
  const [slot,setSlot] = useState(2);
  const [play,setPlay] = useState(0);
  const modal = useRef<HTMLDialogElement>(null);
  const def = roster[index];
  const moves = [...def.skills,def.ult];
  const style = signature(def.id);
  useEffect(()=>{
    const dialog = modal.current;
    return () => dialog?.close();
  },[]);
  function preview(i:number, s:number) {
    setIndex(i);
    setSlot(s);
    setPlay(v=>v+1);
    if(s===2) signatureSound(signature(roster[i].id).frame);
  }
  return <>
    <button className="gallery-open" onClick={()=>{modal.current?.showModal();preview(index,slot)}}>✦ 스킬 미리보기</button>
    <dialog ref={modal} className="skills-dialog" aria-label="스킬 미리보기">
      <header><h2>스킬 미리보기</h2><button onClick={()=>modal.current?.close()}>닫기 ×</button></header>
      <div className="gallery-body">
        <div className="gallery-grid">
          {roster.map((d,i)=><button key={d.id} aria-pressed={index===i} onClick={()=>preview(i,slot)}>
            <Emblem id={d.id}/>{d.name}
          </button>)}
        </div>
        <div className="gallery-preview" style={{'--ink':style.color} as React.CSSProperties}>
          <div className="gallery-stage">
            <Signature key={play} def={def} skill={slot===2?undefined:moves[slot].name}/>
          </div>
          {moves.map((move,i)=><button key={move.id} aria-pressed={slot===i} onClick={()=>preview(index,i)}>
            <span>{i===2?'필살기':'스킬 '+(i+1)}</span>{move.name}<small>▶</small>
          </button>)}
          <p>선수와 스킬을 선택하면 경기 알림을 다시 볼 수 있어요.</p>
        </div>
      </div>
    </dialog>
  </>;
}
