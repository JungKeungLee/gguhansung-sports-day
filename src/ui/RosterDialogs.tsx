import { useEffect, useRef, useState, type ReactNode } from 'react';
import { guests } from '../game/guests';
import { venues, type StadiumTheme } from '../game/images';
import { Avatar } from './Avatar';
import { RunnerPreview } from './RunnerPreview';
import { Emblem } from './Signature';
import { animal, savedRosters, STORE, thumbnail, type Entry, type Preset } from './roster';

function Panel({title,close,children}:{title:string;close:()=>void;children:ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className="roster-dialog" aria-label={title} onCancel={close}>
    <header><h2>{title}</h2><button onClick={close} aria-label="닫기">닫기 ×</button></header>
    {children}
  </dialog>;
}
export function GuestEditor({survival,entry,entries,close,apply}:{
  survival?:boolean;entry:Entry;entries:Entry[];close:()=>void;apply:(e:Entry)=>void;
}) {
  const [draft,setDraft]=useState(entry);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const file=useRef<HTMLInputElement>(null);
  const selected=animal(draft.id);
  const other=entries.find(e=>e.id===draft.id && draft.id!==entry.id);
  function choose(id:Entry['id']) {setDraft(d=>({...d,id}));setError('');}
  function random(){
    const free=guests.filter(g=>g.id!==draft.id&&!entries.some(e=>e.id===g.id));
    const pool=free.length ? free : guests.filter(g=>g.id!==draft.id);
    choose(pool[Math.floor(Math.random()*pool.length)].id);
  }
  return <Panel title="외부 선수 설정" close={close}>
    <div className="edit-grid">
      <div className="animal-catalog">
        {guests.map(g=>{
          const owner=entries.find(e=>e.id===g.id);
          return <button key={g.id} aria-label={g.type} aria-pressed={draft.id===g.id} onClick={()=>choose(g.id)}>
            <Avatar def={g} size={70}/><strong>{g.type}</strong>
            <small>{owner ? owner.name : '선택 가능'}</small>
          </button>;
        })}
      </div>
      <div className="animal-info">
        <div className="animal-stage">
          <RunnerPreview key={selected.id} def={selected} size={166} running/>
          <div><strong>{selected.type}</strong>
            {survival ? <span>모든 참가자는 같은 조건으로 출전해요.</span> : <>{selected.skills.map(s=><span key={s.id}>{s.name}</span>)}
            <b><Emblem id={selected.id}/> {selected.ult.name}</b></>}
          </div>
        </div>
        <div className="edit-name">
          {draft.photo ? <img className="profile" src={draft.photo} alt="프로필"/> : <Avatar def={selected} size={52}/>}
          <input aria-label="닉네임 수정" value={draft.name} onChange={e=>{setDraft({...draft,name:e.target.value});setError('')}}/>
        </div>
        <input hidden type="file" ref={file} accept="image/png,image/jpeg,image/webp" onChange={async e=>{
          const pick=e.target.files?.[0];e.target.value='';
          if(!pick)return;
          setLoading(true);setError('');
          try{const photo=await thumbnail(pick);setDraft(d=>({...d,photo}));}
          catch{setError('10MB 이하의 JPG, PNG, WebP 사진을 확인하세요.');}
          finally{setLoading(false);}
        }}/>
        <div className="photo-actions">
          <button disabled={loading} onClick={()=>file.current?.click()}>{loading?'사진 처리 중':draft.photo?'사진 변경':'프로필 사진 등록'}</button>
          {draft.photo&&<button disabled={loading} onClick={()=>setDraft({...draft,photo:undefined})}>사진 삭제</button>}
          <button onClick={random}>↻ 랜덤 선택</button>
        </div>
        <small>사진은 순위표와 결과표에, 동물은 트랙에 표시돼요.</small>
        <p role="status">{error || (other ? other.name+' 님과 캐릭터를 교환해요.' : '캐릭터를 바꾸면 스킬도 함께 바뀌어요.')}</p>
        <button className="confirm" disabled={loading} onClick={()=>{
          try {apply({...draft,name:draft.name.trim().normalize('NFC')});close();}
          catch(e){setError((e as Error).message);}
        }}>{other?'교환하고 적용':'적용하기'}</button>
      </div>
    </div>
  </Panel>;
}
export function Presets({entries,theme,close,load}:{entries:Entry[];theme:StadiumTheme;close:()=>void;load:(p:Preset)=>void}) {
  const [list,setList]=useState<Preset[]>([]);
  const [title,setTitle]=useState('');
  const [remove,setRemove]=useState('');
  const [note,setNote]=useState('');
  useEffect(()=>{try{setList(savedRosters());}catch{setNote('브라우저에서 명단을 읽을 수 없어요.');}},[]);
  function save(deleting?:string) {
    const name=title.trim();
    if(!deleting && !name)return setNote('명단 이름을 입력하세요.');
    try {
      const existing=savedRosters();
      if(!deleting && existing.some(p=>p.title===name))return setNote('같은 이름의 명단이 있어요. 다른 이름을 입력하세요.');
      const next=deleting ? existing.filter(p=>p.title!==deleting) : [{title:name,entries,theme},...existing];
      localStorage.setItem(STORE,JSON.stringify(next));
      setList(next);setTitle('');setRemove('');setNote(deleting?'삭제했어요.':'명단을 저장했어요.');
    } catch {setNote('저장할 수 없어요. 브라우저의 저장 공간과 권한을 확인하세요.');}
  }
  return <Panel title="참가 명단 저장 · 불러오기" close={close}>
    <div className="saved-rosters">
      <p>참가자, 사진, 캐릭터, 경기장 설정을 현재 사이트의 이 브라우저에 저장해요.</p>
      <form onSubmit={e=>{e.preventDefault();if(entries.length)save();}}>
        <input maxLength={30} aria-label="명단 이름" placeholder="명단 이름 입력" value={title} onChange={e=>setTitle(e.target.value)}/>
        <button className="confirm" disabled={!entries.length}>현재 {entries.length}명 저장</button>
      </form>
      <p role="status">{note || '불러오면 현재 명단이 교체돼요.'}</p>
      {!list.length && <div className="empty-save">저장한 명단이 없습니다.</div>}
      {list.map(p=><div className="saved-row" key={p.title}>
        <div><strong>{p.title}</strong> · {p.entries.length}명 · {venues[p.theme].label}
        <small>{p.entries.map(e=>e.name).join(', ')}</small></div>
        {remove===p.title ? <><button onClick={()=>setRemove('')}>취소</button><button onClick={()=>save(p.title)}>삭제 확정</button></> :
          <><button onClick={()=>{load(p);close();}}>불러오기</button><button onClick={()=>setRemove(p.title)}>삭제</button></>}
      </div>)}
    </div>
  </Panel>;
}
