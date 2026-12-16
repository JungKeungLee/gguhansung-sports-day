import { useEffect, useMemo } from 'react';
import { CHARACTERS } from '../game/characters';
import type { CharId } from '../game/types';
import { type BallSpec, MAX_BALLS, type WinMode, WIN_MODE_LABEL } from '../pinball/entries';
import { memberLines, type MemberPick } from '../pinball/memberEntries';
import { Avatar } from './Avatar';
import { type MapId, PINBALL_MAPS } from '../pinball/maps';
import { useSoopBallInput, type SoopInputProps } from './useSoopBallInput';
import { PinballMapPreview } from './PinballMapPreview';

/** 핀볼 참가자 설정: 닉네임(닉네임*개수) 입력 + 우승 방식 선택 */
export function PinballSetup({ soopEntries, setSoopEntries, onSoopSlot, onManualCount, text, onText, picks, onPicks, mapId, onMap, mode, onMode, onStart, onHome }: SoopInputProps & {
  text: string; onText: (t: string) => void; picks: MemberPick; onPicks: (p: MemberPick) => void;
  mapId: MapId; onMap: (m: MapId) => void;
  mode: WinMode; onMode: (m: WinMode) => void; onStart: (balls: BallSpec[]) => void; onHome: () => void;
}) {
  const members = useMemo(() => memberLines(picks), [picks]);
  const { parsed, manualBalls, visibleText, editNames } = useSoopBallInput(members, text, onText, soopEntries, setSoopEntries);
  useEffect(() => { onManualCount(manualBalls); }, [manualBalls, onManualCount]);
  useEffect(() => () => onManualCount(0), [onManualCount]);

  const setPick = (id: CharId, patch: Partial<{ on: boolean; count: string }>) =>
    onPicks({ ...picks, [id]: { on: false, count: '1', ...picks[id], ...patch } });
  const ok = parsed.errors.length === 0 && parsed.balls.length > 0;
  return (
    <div className="pb-setup">
      <header className="pb-head">
        <div className="home-badge">🎱 핀볼 레이스</div>
        <h1>참가자 설정</h1>
        <p>멤버와 자유 참가자를 함께 넣을 수 있어요. 경기장에서 출발 전에 공을 섞을 수 있어요.</p>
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
          <div ref={onSoopSlot} />
        </section>

        <section className="pb-input">
          <label htmlFor="pb-names" className="pb-label">자유 닉네임 · 쉼표나 줄바꿈으로 구분</label>
          <textarea id="pb-names" value={visibleText} onChange={(e) => editNames(e.target.value)} spellCheck={false}
            placeholder={'예) 야뿌, 난워니*3, 꾸티뉴\n이름 뒤에 *3을 붙이면 공 3개로 참가해요.'} />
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
          <div className="pb-label">우승 방식</div>
          <div className="pb-modes" role="radiogroup" aria-label="우승 방식">
            {(['first', 'last'] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} className={`pb-mode${mode === m ? ' on' : ''}`} onClick={() => onMode(m)}>
                <span className="pm-icon">{m === 'first' ? '🥇' : '🐢'}</span>
                <span className="pm-title">{WIN_MODE_LABEL[m]}</span>
                <span className="pm-desc">{m === 'first' ? '가장 먼저 결승선에 도착한 공이 1등' : '모든 공이 완주한 뒤 가장 늦게 도착한 공이 1등'}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <footer className="select-footer pb-foot">
        <button className="btn ghost" onClick={onHome}>← 메인</button>
        <button className="btn primary big" disabled={!ok} onClick={() => onStart(parsed.balls)}>핀볼 경기장으로 ▶</button>
      </footer>
    </div>
  );
}
