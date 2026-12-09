import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { CHARACTERS } from '../game/characters';
import type { CharId } from '../game/types';
import { type BallSpec, MAX_BALLS, type WinMode, WIN_MODE_LABEL, buildEntries, parseLines } from '../pinball/entries';
import { memberLines, type MemberPick } from '../pinball/memberEntries';
import { Avatar } from './Avatar';
import { type MapId, PINBALL_MAPS } from '../pinball/maps';
import { isValidSoopName, type SoopEntries } from '../pinball/soopEntries';
import { SoopPinballPanel } from './SoopPinballPanel';
import { PinballMapPreview } from './PinballMapPreview';

/** 핀볼 참가자 설정: 닉네임(닉네임*개수) 입력 + 우승 방식 선택 */
export function PinballSetup({ soopEntries, setSoopEntries, text, onText, picks, onPicks, mapId, onMap, mode, onMode, onStart, onHome }: {
  soopEntries: SoopEntries; setSoopEntries: Dispatch<SetStateAction<SoopEntries>>;
  text: string; onText: (t: string) => void; picks: MemberPick; onPicks: (p: MemberPick) => void;
  mapId: MapId; onMap: (m: MapId) => void;
  mode: WinMode; onMode: (m: WinMode) => void; onStart: (balls: BallSpec[], keepOrder: boolean) => void; onHome: () => void;
}) {
  const members = useMemo(() => memberLines(picks), [picks]);
  const manualBalls = useMemo(() => [...members.lines, ...parseLines(text).lines]
    .reduce((sum, row) => sum + row.count, 0), [members, text]);
  const collected = useMemo(() => Object.values(soopEntries.participants).filter(row => row.count > 0), [soopEntries.participants]);
  const parsed = useMemo(() => {
    const named = collected.map(row => ({ name: row.name.trim(), count: row.count }));
    const errors = named.some(row => !isValidSoopName(row.name))
      ? [...members.errors, 'SOOP 수집 참가자의 공 이름을 확인해 주세요'] : members.errors;
    return buildEntries([...members.lines, ...named], text, errors);
  }, [members, collected, text]);
  const collectedText = useMemo(() => collected.map(({ name, count }) => `${name.trim()}*${count}`).join('\n'), [collected]);
  const separator = text && collectedText ? '\n' : '';
  const visibleText = text + separator + collectedText;

  function editNames(next: string) {
    if (!collectedText) {
      onText(next);
    } else if (next.endsWith(separator + collectedText)) {
      onText(next.slice(0, -(separator.length + collectedText.length)));
    } else {
      // Editing collected rows in the text box takes ownership of them as manual entries.
      onText(next);
      setSoopEntries(current => {
        const participants = { ...current.participants };
        for (const row of collected) {
          const latest = participants[row.id];
          if (!latest) continue;
          const remaining = latest.count - row.count;
          if (remaining > 0) participants[row.id] = { ...latest, count: remaining };
          else delete participants[row.id];
        }
        return { ...current, participants };
      });
    }
  }

  const setPick = (id: CharId, patch: Partial<{ on: boolean; count: string }>) =>
    onPicks({ ...picks, [id]: { on: false, count: '1', ...picks[id], ...patch } });
  const ok = parsed.errors.length === 0 && parsed.balls.length > 0;
  // 공 섞기: 공 목록(ID·이름)이 바뀌면 서명이 달라져 자동으로 원래 순서로 돌아감
  const sig = useMemo(() => JSON.stringify(parsed.lines), [parsed.lines]);
  const [shuf, setShuf] = useState<{ sig: string; order: number[] } | null>(null);
  const shuffled = shuf && shuf.sig === sig ? shuf.order.map((i) => parsed.balls[i]) : null;
  const shown = shuffled ?? parsed.balls;
  const shuffle = () => {
    const o = parsed.balls.map((_, i) => i);
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } // Fisher-Yates
    setShuf({ sig, order: o });
  };

  return (
    <div className="pb-setup">
      <header className="pb-head">
        <div className="home-badge">🎱 핀볼 레이스</div>
        <h1>참가자 설정</h1>
        <p>꾸한성 멤버를 체크하거나, 자유 닉네임을 <b>이름*개수</b>로 입력하세요 (쉼표·줄바꿈으로 구분). 두 목록은 합쳐서 경기에 참가해요.</p>
      </header>

      <div className="pb-body">
        <section className="pb-members">
          <div className="pb-label">꾸한성 멤버</div>
          <div className="pb-member-grid">
            {CHARACTERS.map((c) => {
              const p = picks[c.id];
              const on = !!p?.on;
              return (
                <div key={c.id} className={`pb-member${on ? ' on' : ''}`}>
                  <label className="pbm-check">
                    <input type="checkbox" checked={on} onChange={(e) => setPick(c.id, { on: e.target.checked })} aria-label={`${c.name} 참가`} />
                    <Avatar def={c} size={44} />
                    <span>{c.name}</span>
                  </label>
                  <input className="pbm-count" type="number" min={1} max={MAX_BALLS} value={p?.count ?? '1'} disabled={!on}
                    aria-label={`${c.name} 공 개수`} onChange={(e) => setPick(c.id, { count: e.target.value })} />
                  <span className="pbm-unit">개</span>
                </div>
              );
            })}
          </div>
          <div className="pb-member-btns">
            <button type="button" className="btn small ghost" onClick={() => onPicks(Object.fromEntries(CHARACTERS.map((c) => [c.id, { on: true, count: picks[c.id]?.count ?? '1' }])))}>전체 체크</button>
            <button type="button" className="btn small ghost" onClick={() => onPicks({})}>전체 해제</button>
          </div>
          <SoopPinballPanel entries={soopEntries} setEntries={setSoopEntries} manualBalls={manualBalls} />
        </section>

        <section className="pb-input">
          <label htmlFor="pb-names" className="pb-label">자유 닉네임 입력 (쉼표·줄바꿈 구분, 이름*개수)</label>
          <textarea id="pb-names" value={visibleText} onChange={(e) => editNames(e.target.value)} spellCheck={false}
            placeholder={'예시)\n돈까스*3, 피자*3, 햄버거*3\n난워니*3\n김옥독*2, 야뿌, 다뮤*2'} />
          <div className={`pb-total${parsed.total > MAX_BALLS ? ' over' : ''}`}>
            참가 공 <b>{parsed.total}</b> / 최대 {MAX_BALLS.toLocaleString('ko-KR')}개
          </div>
          {parsed.errors.length > 0 && (
            <ul className="pb-errors">{parsed.errors.map((e) => <li key={e}>⚠️ {e}</li>)}</ul>
          )}
        </section>

        <section className="pb-side">
          <div className="pb-label">맵 선택</div>
          <div className="pb-maps" role="radiogroup" aria-label="맵 선택">
            {PINBALL_MAPS.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={mapId === m.id} className={`pb-map${mapId === m.id ? ' on' : ''}`} onClick={() => onMap(m.id)}>
                <span className="pmap-icon">{m.icon}</span>
                <span className="pmap-name">{m.name}</span>
                <span className="pmap-desc">{m.desc}</span>
              </button>
            ))}
          </div>
          <PinballMapPreview mapId={mapId} />
          <div className="pb-label">우승 방식 (경기 중 변경 불가)</div>
          <div className="pb-modes" role="radiogroup" aria-label="우승 방식">
            {(['first', 'last'] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} className={`pb-mode${mode === m ? ' on' : ''}`} onClick={() => onMode(m)}>
                <span className="pm-icon">{m === 'first' ? '🥇' : '🐢'}</span>
                <span className="pm-title">{m === 'first' ? 'A. ' : 'B. '}{WIN_MODE_LABEL[m]}</span>
                <span className="pm-desc">{m === 'first' ? '가장 먼저 결승선에 도착한 공이 1등' : '모든 공이 완주한 뒤 가장 늦게 도착한 공이 1등'}</span>
              </button>
            ))}
          </div>
          <div className="pb-prev-head">
            <button type="button" className="btn small ghost" disabled={parsed.balls.length < 2} aria-pressed={!!shuffled} onClick={shuffle}>🎲 공 섞기</button>
            {shuffled && <span className="pb-shuffled" role="status">섞인 순서로 출발</span>}
          </div>
        </section>
      </div>

      <footer className="select-footer pb-foot">
        <button className="btn ghost" onClick={onHome}>← 메인</button>
        <button className="btn primary big" disabled={!ok} onClick={() => onStart(shown, !!shuffled)}>핀볼 경기장으로 ▶</button>
      </footer>
    </div>
  );
}
