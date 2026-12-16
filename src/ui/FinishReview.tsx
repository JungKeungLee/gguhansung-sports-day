import { useEffect, useState } from 'react';
import type { FinishPhoto } from '../game/finish';
import { CHAR_BY_ID } from '../game/characters';
import { formatTime } from '../game/result';
import type { ResultRow } from '../game/types';
import type { Race } from '../game/sim/race';
import { Avatar } from './Avatar';
import { playBgm, sfx } from './sound';
import './finish.css';

export function FinishReview({photo,race,rows,replay,onClose}:{
  photo:FinishPhoto|null;race:Race;rows:ResultRow[];replay:boolean;onClose:()=>void;
}) {
  const gap = rows[1].timeMs-rows[0].timeMs;
  const close = gap<=250;
  const [revealed,setRevealed]=useState(replay);
  const [hold,setHold]=useState(replay);
  const [zoom,setZoom] = useState(close && rows.length >= 6);
  const detail = zoom && revealed;
  const scale = Math.min(4.8, Math.max(1.35,rows.length*.33));
  const winners = rows.filter(r=>r.rank===1);
  const pair = rows.slice(0,2);
  useEffect(()=>{
    if(revealed) return;
    const id = window.setTimeout(()=>{setRevealed(true);playBgm("victory");sfx.winner();},close ? 1550 : 800);
    return ()=>clearTimeout(id);
  },[revealed,close]);
  useEffect(()=>{
    if (!revealed || hold) return;
    const id=window.setTimeout(onClose,close ? 3200 : 2100);
    return ()=>clearTimeout(id);
  },[revealed,hold,close,onClose]);
  useEffect(()=>{
    const handle=(e:KeyboardEvent)=>{ if(e.key==='Escape') onClose(); };
    window.addEventListener('keydown',handle);
    return ()=>window.removeEventListener('keydown',handle);
  },[onClose]);

  return <section className={'review '+(revealed?'revealed':'scanning')} role="dialog" aria-label="결승 판독">
    <header><span className="review-label">{photo ? 'PHOTO FINISH' : 'FINISH'}</span>
      <h1>{photo ? '결승 사진 판독' : '결승 기록'}</h1>
      <span className="review-direction">{race.reversed ? '◀ 반전 세계 · 0m' : race.finishLine+'m ▶'}</span>
      <span>{rows.length}명 완주</span>
    </header>
    <div className="review-content">
      <div className="review-left">
        {photo ? <div className="review-still">
          {detail ? pair.map(r=><div className="review-strip" key={r.index}>
            <div className="review-lane" style={{height:Math.min(282,photo.heights[r.index]*scale*1.13)}}>
            <img src={photo.src} alt={r.name+' 결승선 확대'} style={{
              width:1500*scale, left:579-1500*scale*photo.line,
              top:`calc(50% - ${740*scale*photo.lanes[r.index]}px)`,
            }}/>
            </div>
            <b>레인 {race.runners[r.index].lane+1}　{r.name}</b>
            <i/>
          </div>) : <>
          <img src={photo.src} alt="첫 선수가 결승선을 통과한 순간의 경기 화면"/>
          <i style={{left:photo.line*100+'%'}} />
          {pair.map(r=><b key={r.index} style={{top:photo.lanes[r.index]*100+'%',left:race.reversed?'auto':16,right:race.reversed?16:'auto'}}>L{race.runners[r.index].lane+1} {r.name}</b>)}
          </>}
        </div> : <div className="review-empty">공식 완주 기록을 확인합니다.</div>}
        <div className="review-caption"><span>{photo?'첫 통과 순간 · 노란 선은 판정 위치':'경기 기록'}</span>{photo && revealed && close && <button className="review-zoom" onClick={()=>{setZoom(!zoom);setHold(true);}}>{detail?'전체 사진':'두 레인 확대'}</button>}<span>기록 단위 0.001초</span></div>
      </div>
      <div className="review-data" aria-live="polite">
        {!revealed ? <div className="review-await"><b>기록 확인 중</b><div className="review-meter"/></div> :
          <>
            <div className="review-winner">
              <div className="win-art">{winners.slice(0,2).map(r=><Avatar key={r.id} def={CHAR_BY_ID[r.id]} pose="victory" art="win" size={winners.length===1?164:86}/>)}</div>
              <div><b>{winners.length>1?'공동 우승':'우승'}</b>
                <strong title={winners.map(w=>w.name).join(' · ')}>{winners.map(w=>w.name).join(' · ')}</strong></div>
            </div>
            <div className="review-gap">{gap===0?'동일 기록':'1·2위 차이'} <strong>{formatTime(gap)}<small>초</small></strong></div>
            {rows.slice(0,3).map(r=><div className="review-row" key={r.index}>
              <b>{r.rank}위</b><span>{r.name}<small>레인 {race.runners[r.index].lane+1}</small></span>
              <strong>{formatTime(r.timeMs)}초</strong>
            </div>)}
          </>}
      </div>
    </div>
    <footer><span>{revealed ? hold ? '사진을 계속 표시합니다' : '잠시 후 시상식으로 이동합니다' : '선수의 중심이 결승선을 통과한 시각으로 판정합니다'}</span>
      {!replay && <button className="btn ghost" aria-pressed={hold} onClick={()=>setHold(!hold)}>{hold?'자동 진행':'계속 보기'}</button>}
      <button autoFocus className="btn primary" onClick={onClose}>{replay?'닫기':'시상식 보기'} →</button>
    </footer>
  </section>;
}
