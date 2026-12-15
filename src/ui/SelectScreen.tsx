import { SkillGallery } from './SkillGallery';
import { RunnerPreview } from './RunnerPreview';
import { useState } from 'react';
import { CHARACTERS, CHAR_BY_ID } from '../game/characters';
import type { CharId } from '../game/types';
import { guests, isGuest, parseNames, registerGuest } from '../game/guests';
import { Avatar } from './Avatar';
import type { StadiumTheme } from '../game/images';
import { MAX_PLAYERS, MIN_PLAYERS, canStart, toggleSelect } from './selection';

export function SelectScreen({ initial, onStart, theme, onTheme, onHome }: {
  initial: CharId[]; onStart: (ids: CharId[]) => void; theme: StadiumTheme; onTheme: (t: StadiumTheme) => void; onHome: () => void;
}) {
  const [selected, setSelected] = useState<CharId[]>(initial);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [names, setNames] = useState(() => Object.fromEntries(initial.filter(isGuest).map(id => [id, CHAR_BY_ID[id].name])));
  const outsiders = selected.filter(isGuest);
  const members = selected.filter(id => !isGuest(id));
  const ok = canStart(selected);
  function update(ids: CharId[]) {
    setError('');
    if (ids.length > MAX_PLAYERS) return setError('최대 20명까지 참가할 수 있어요.');
    if (ids.length > selected.length && ids.filter(id => !isGuest(id)).some(id => outsiders.some(g => CHAR_BY_ID[id].name === names[g])))
      return setError('외부 참가자와 이름이 겹쳐요.');
    setSelected(ids);
  }
  function add() {
    try {
      const incoming = parseNames(input, members, MAX_PLAYERS - selected.length);
      const pool = guests.filter(g => !selected.includes(g.id));
      const next = {...names};
      const ids = [...selected];
      for (const name of incoming) {
        if (outsiders.some(id => names[id].toLowerCase() === name.toLowerCase())) throw Error(name+' 이름이 중복돼요.');
        const [g] = pool.splice(Math.floor(Math.random()*pool.length), 1);
        ids.push(g.id);
        next[g.id] = name;
      }
      setNames(next);
      setSelected(ids);
      setInput('');
      setError('');
    } catch (e) { setError((e as Error).message); }
  }
  function swap(id: CharId, to: CharId) {
    setNames({...names, [to]: names[id], [id]: names[to]});
    setSelected(selected.map(x => x === id ? to : x === to ? id : x));
  }
  function start() {
    if (input.trim()) return setError('입력한 이름을 추가하거나 지워 주세요.');
    if (new Set(selected.map(id => (isGuest(id) ? names[id] : CHAR_BY_ID[id].name).toLowerCase())).size !== selected.length)
      return setError('이름이 겹치는 선수를 먼저 해제해 주세요.');
    for (const g of guests) if (selected.includes(g.id)) registerGuest(g, names[g.id]);
    onStart(selected);
  }

  return (
    <div className="select-screen">
      <header className="select-header">
        <SkillGallery />
        <h1>
          <span className="title-main">꾸한성 대환장 운동회</span>
          <span className="title-sub">🏁 100m 자동 달리기</span>
        </h1>
        <p className="howto">
          꾸한성 멤버와 외부 참가자를 자유롭게 조합하세요. <b>2~20명</b>이 자동으로 달려요.
        </p>
      </header>

      <div className="roster"><div className="char-grid">
        {CHARACTERS.map((c) => {
          const idx = selected.indexOf(c.id);
          const on = idx >= 0;
          return (
            <button
              key={c.id}
              className={`char-card${on ? ' on' : ''}`}
              style={{ '--c': c.color, '--a': c.accent } as React.CSSProperties}
              onClick={() => !on && selected.length === MAX_PLAYERS ? setError("최대 20명까지 참가할 수 있어요.") : update(toggleSelect(selected, c.id))}
              aria-pressed={on}
            >
              {on && <span className="pick-badge">{idx + 1}</span>}
              <RunnerPreview def={c} size={112} />
              <div className="char-name">{c.name}</div>
              <div className="char-type">{c.type}</div>
              <ul className="skill-list">
                {c.skills.map((s) => (
                  <li key={s.id} title={s.desc}>✨ {s.name}</li>
                ))}
                <li className="ult" title={c.ult.desc}>💥 {c.ult.name}</li>
              </ul>
            </button>
          );
        })}
      </div>

      <aside className="guest-panel">
        <h2>외부 참가자 <b>{outsiders.length}명</b></h2>
        <p>쉼표나 줄바꿈으로 여러 명을 한 번에 추가하세요.</p>
        <div className="guest-input">
          <textarea aria-label="참가자 닉네임" placeholder="예) 황원태, 감초, 꽁아지" value={input}
            onChange={e => {setInput(e.target.value); setError('');}}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); add(); }
            }} />
          <button className="btn primary" onClick={add}>+ 추가</button>
        </div>
        <div className="guest-note" role="status">{error || '선수에 마우스를 올리면 달리기를 볼 수 있어요.'}</div>
        <div className="guest-list">
          {!outsiders.length && <div className="mascots">
            {guests.slice(0,5).map(g => <Avatar key={g.id} def={g} size={84} />)}
            <strong>닉네임만 넣으면 출전 준비 끝!</strong>
            <p>동물 선수 20종 중 한 명을 자동 배정해요.</p>
          </div>}
          {outsiders.map(id => {
            const g = guests.find(x => x.id === id)!;
            return <div className="guest-row" key={id}>
              <RunnerPreview def={g} size={62} />
              <div><strong>{names[id]}</strong><small>{g.skills.map(s => s.name).join(' · ')} · ★ {g.ult.name}</small></div>
              <select aria-label={names[id]+' 캐릭터'} value={id} onChange={e => swap(id, e.target.value as CharId)}>
                {guests.map(x => <option key={x.id} value={x.id}>{x.type}{id !== x.id && selected.includes(x.id) ? ' ↔ '+names[x.id] : ''}</option>)}
              </select>
              <button aria-label={names[id]+' 삭제'} onClick={() => update(selected.filter(x => x !== id))}>×</button>
            </div>;
          })}
        </div>
        {!!outsiders.length && <button className="guest-clear" onClick={() => update(members)}>외부 참가자 비우기</button>}
      </aside></div>
      <footer className="select-footer">
        <div className="count">
          선택 <b>{selected.length}</b> / {MAX_PLAYERS}명
          {!ok && <span className="warn">최소 {MIN_PLAYERS}명을 선택하세요</span>}
        </div>
        <div className="theme-pick" role="radiogroup" aria-label="경기장">
          <span>경기장</span>
          {(['day', 'night'] as const).map((t) => (
            <button key={t} role="radio" aria-checked={theme === t} className={`theme-btn${theme === t ? ' on' : ''}`} onClick={() => onTheme(t)}>
              {t === 'day' ? '☀️ 낮' : '🌙 야간'}
            </button>
          ))}
        </div>
        <div className="btns">
          <button className="btn ghost" onClick={() => {update([]); setInput('');}}>초기화</button>
          <button className="btn ghost" onClick={onHome}>← 메인</button>
          <button className="btn ghost" onClick={() => update([...CHARACTERS.map(c => c.id), ...outsiders])}>멤버 전체 선택</button>
          <button className="btn ghost" onClick={() => update(outsiders)}>멤버 전체 해제</button>
          <button className="btn primary big" disabled={!ok} onClick={start}>
            경기 시작 ▶
          </button>
        </div>
      </footer>
    </div>
  );
}
