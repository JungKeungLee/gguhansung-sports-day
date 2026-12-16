import { useState } from 'react';
import { CHARACTERS, CHAR_BY_ID } from '../game/characters';
import type { CharId } from '../game/types';
import { guests, isGuest, parseNames, registerGuest } from '../game/guests';
import { assetUrl, disasters, STADIUM, themes, venues, type StadiumTheme } from '../game/images';
import { Avatar } from './Avatar';
import { RunnerPreview } from './RunnerPreview';
import { Emblem } from './Signature';
import { SkillGallery } from './SkillGallery';
import { MAX_PLAYERS, canStart } from './selection';
import { GuestEditor, Presets } from './RosterDialogs';
import { animal, changeGuest, checkEntries, type Entry } from './roster';
import './roster.css';

export function SelectScreen({ survival=false, survivalEntries, initial, onStart, theme, onTheme, onHome }: {
  survival?:boolean; survivalEntries?:Entry[]; initial: CharId[]; onStart: (ids: CharId[], entries:Entry[]) => void; theme: StadiumTheme; onTheme: (t: StadiumTheme) => void; onHome: () => void;
}) {
  const [entries,setEntries]=useState<Entry[]>(()=>survivalEntries ?? initial.map(id=>({id,name:CHAR_BY_ID[id].name,photo:CHAR_BY_ID[id].portrait})));
  const [input,setInput]=useState('');
  const [error,setError]=useState('');
  const [editor,setEditor]=useState<Entry|null>(null);
  const [presets,setPresets]=useState(false);
  const selected=entries.map(e=>e.id);
  const outsiders=entries.filter(e=>isGuest(e.id));
  const members=entries.filter(e=>!isGuest(e.id));
  const ok=canStart(selected);

  function update(next:Entry[]) {
    try {setEntries(checkEntries(next));setError('');}
    catch(e){setError((e as Error).message);}
  }
  function add(){
    try{
      const incoming=parseNames(input,members.map(e=>e.id),MAX_PLAYERS-entries.length);
      const pool=guests.filter(g=>!selected.includes(g.id));
      const batch=incoming.map(name=>({name,id:pool.splice(Math.floor(Math.random()*pool.length),1)[0].id}));
      setEntries(checkEntries([...entries,...batch]));setInput('');setError('');
    }catch(e){setError((e as Error).message);}
  }
  function start(){
    if(input.trim())return setError('입력한 이름을 추가하거나 지워 주세요.');
    if(!ok)return;
    try{checkEntries(entries);}catch(e){return setError((e as Error).message);}
    if(!survival) outsiders.forEach(e=>registerGuest(animal(e.id),e.name,e.photo));
    onStart(selected,entries);
  }
  return <div className={'select-screen lobby '+(survival?'sv-select ':'')+theme} style={{'--stands':'url('+new URL(assetUrl(survival?'survival/caldera.webp':STADIUM[theme]), document.baseURI).href+')'} as React.CSSProperties}>
    <header className="select-header">
      <div><span className="race-brand">꾸한성 대환장 운동회　 /　{survival?'최후의 생존자':'100m 달리기'}</span>
        <h1>{survival?'생존전 참가자 선택':'출전 선수 선택'}</h1></div>
      <div className="lobby-tools">
        {!survival && <SkillGallery/>}
        <button onClick={()=>input.trim()?setError('입력한 이름을 추가하거나 지워 주세요.'):setPresets(true)}>명단 저장 · 불러오기</button>
      </div>
    </header>
    <div className="roster">
      <section className="member-panel">
        <div className="roster-heading"><h2>꾸한성 멤버 <b>{members.length} / {CHARACTERS.length}</b></h2>
          <button onClick={()=>update([...CHARACTERS.map(({id,name})=>({id,name})),...outsiders])}>멤버 전체 선택</button>
          <button onClick={()=>update(outsiders)}>멤버 전체 해제</button>
        </div>
        <div className="char-grid">
          {CHARACTERS.map(c=>{
            const on=selected.includes(c.id);
            return <button key={c.id} className={'char-card'+(on?' on':'')} aria-pressed={on}
              style={{'--c':c.color,'--a':c.accent} as React.CSSProperties}
              onClick={()=>update(on?entries.filter(e=>e.id!==c.id):[...entries,{id:c.id,name:c.name}])}>
              <span className="pick-badge">{on?'✓':''}</span>
              <span className="portrait"><img alt="" src={assetUrl("portraits/"+c.id+".webp")} draggable={false}
                onError={e=>{ if (!e.currentTarget.dataset.fallback) { e.currentTarget.dataset.fallback="1"; e.currentTarget.src=assetUrl("characters/"+c.id+"_run.webp"); } }}/></span>
              <strong className="char-name">{c.name}</strong>
              {!survival && <span className="char-type">{c.type}</span>}
              {!survival && <span className="card-ultimate" title={c.ult.desc}><Emblem id={c.id}/>{c.ult.name}</span>}
            </button>;
          })}
        </div>
      </section>
      <aside className="guest-panel">
        <div className="roster-heading"><h2>외부 참가자 <b>{outsiders.length}명</b></h2>
          {outsiders.length>0 && <button onClick={()=>update(members)}>외부만 비우기</button>}
        </div>
        <div className="guest-input">
          <textarea aria-label="참가자 닉네임" placeholder="닉네임 입력  예) 감스트, 조경훈, 울산큰고래" value={input}
            onChange={e=>{setInput(e.target.value);setError('');}}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();add();}}}/>
          <button className="btn primary" onClick={add}>+ 추가</button>
        </div>
        <div className={'guest-note'+(error?' error':'')} role="status">{error||'쉼표나 줄바꿈으로 여러 명을 한 번에 추가할 수 있어요.'}</div>
        <div className="guest-list">
          {!outsiders.length && <div className="mascots">
            <div>{[5,3,0,6,9].map((i,j)=><Avatar key={i} def={guests[i]} size={[88,113,146,113,88][j]}/>)}</div>
            <strong>닉네임만 넣으면 출전 준비 끝!</strong>
            <p>동물 선수 20종 중 하나를 자동으로 배정해요.<br/>추가한 선수를 누르면 캐릭터와 사진을 바꿀 수 있어요.</p>
          </div>}
          {outsiders.map(e=>{
            const g=animal(e.id);
            return <div className="guest-row" key={e.id}>
              <button className="edit-guest" aria-label={e.name+' 선수 설정'} onClick={()=>setEditor(e)}>
                {e.photo?<img className="profile" src={e.photo} alt="프로필"/>:<RunnerPreview def={g} size={66}/>}
                <span><strong>{e.name}</strong><small>{g.name}{!survival && '　·　'+g.ult.name}</small></span>
                <Emblem id={g.id}/><b>변경</b>
              </button>
              <button aria-label={e.name+' 삭제'} onClick={()=>update(entries.filter(x=>x!==e))}>×</button>
            </div>;
          })}
        </div>
      </aside>
    </div>
    <footer className="select-footer">
      <button className="btn ghost" onClick={onHome}>← 메인</button>
      <button className="btn ghost" onClick={()=>{update([]);setInput('');}}>초기화</button>
      {survival ? <div className="survival-rule">자동 진행　·　빨간 발판이 무너지기 전에 점프!　·　마지막 1명이 우승</div> : <div className="theme-pick" role="radiogroup" aria-label="경기장">
        <span>경기장</span>
        {themes.map(t=><button key={t} title={disasters[t]} role="radio" aria-checked={theme===t} className={'theme-btn'+(theme===t?' on':'')} onClick={()=>onTheme(t)}>
          <img src={assetUrl(STADIUM[t])} alt=""/><span>{venues[t].label}</span>
        </button>)}
      </div>}
      <div className="count"><div>출전 <b>{entries.length}</b> / {MAX_PLAYERS}명</div>
        <small>{ok?'멤버 '+members.length+'명　·　외부 '+outsiders.length+'명':'최소 2명이 필요해요'}</small></div>
      <button className="btn primary big" disabled={!ok} onClick={start}>경기 시작 ▶</button>
    </footer>
    {editor && <GuestEditor survival={survival} entry={editor} entries={entries} close={()=>setEditor(null)} apply={e=>{
      setEntries(changeGuest(entries,editor.id,e));setError('');
    }}/>}
    {presets && <Presets entries={entries} theme={theme} close={()=>setPresets(false)} load={p=>{
      setEntries(p.entries);onTheme(p.theme);setError('');setInput('');
    }}/>}
  </div>;
}
