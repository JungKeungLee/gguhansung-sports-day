import { dress, moves, effects, icon, power, type Skin } from '../pinball/memberPowers';
import { Rng, randomSeed } from '../game/rng';
import "./pinballSetup.css";
import { useEffect, useMemo, useState } from 'react';
import { CHARACTERS } from '../game/characters';
import type { CharId } from '../game/types';
import { type BallSpec, MAX_BALLS, type WinMode, WIN_MODE_LABEL } from '../pinball/entries';
import { memberLines, type MemberPick } from '../pinball/memberEntries';
import { Avatar } from './Avatar';
import { type MapId, PINBALL_MAPS, mapInfo } from '../pinball/maps';
import { useSoopBallInput, type SoopInputProps } from './useSoopBallInput';
import { PinballMapPreview } from './PinballMapPreview';

const mapIcons: Record<MapId, string> = {
  basic: 'M10 6h.1M22 6h.1M4 16h.1M16 16h.1M28 16h.1M10 26h.1M22 26h.1',
  maze: 'M12 4H4v24h12v-8h5M20 4h8v24h-5M12 4v9h8V9',
  rotor: 'M16 12V4h6M20 16h8v6M16 20v8h-6M12 16H4v-6M20 16a4 4 0 1 1-8 0a4 4 0 1 1 8 0',
  portal: 'M13 5a7 11 0 1 0 0 22M19 5a7 11 0 1 1 0 22M10 16h12m-5-5 5 5-5 5',
  chaos: 'M4 8h4c7 0 9 16 16 16h4m-4-4 4 4-4 4M4 24h4l4-4M20 10l4-2h4m-4-4 4 4-4 4',
};

/** 핀볼 참가자 설정: 닉네임(닉네임*개수) 입력 + 우승 방식 선택 */
export function PinballSetup({ soopEntries, setSoopEntries, onSoopSlot, onManualCount, text, onText, picks, onPicks, mapId, onMap, mode, onMode, onStart, onHome }: SoopInputProps & {
  text: string; onText: (t: string) => void; picks: MemberPick; onPicks: (p: MemberPick) => void;
  mapId: MapId; onMap: (m: MapId) => void;
  mode: WinMode; onMode: (m: WinMode) => void; onStart: (balls: BallSpec[]) => void; onHome: () => void;
}) {
  const [skin,setSkin] = useState<Skin>(() => {
    try { return CHARACTERS.find(c=>c.id===sessionStorage.getItem('pb-skin'))?.id ?? 'mix'; }
    catch { return 'mix'; }
  });
  const selected = CHARACTERS.find(c=>c.id===skin);
  const choose = (value:Skin) => {
    setSkin(value);
    try { sessionStorage.setItem('pb-skin',value); } catch { /* private browser */ }
  };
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
        <span className="pb-eight" aria-hidden="true">8</span>
        <h1>핀볼 레이스 <small>참가자 설정</small></h1>
        <div className="pb-summary" aria-live="polite">참가 공 <b>{parsed.total.toLocaleString('ko-KR')}</b> / {MAX_BALLS.toLocaleString('ko-KR')}</div>
      </header>

      <div className="pb-body">
        <section className="pb-members">
          <div className="pb-label">꾸한성 멤버 <small>{CHARACTERS.filter(c => picks[c.id]?.on).length} / {CHARACTERS.length}</small></div>
          <div className="pb-member-grid">
            {CHARACTERS.map((c) => {
              const p = picks[c.id];
              const on = !!p?.on;
              return (
                <div key={c.id} style={{ backgroundImage: `radial-gradient(circle at 25% 50%, ${c.color}44, transparent 48%)` }} className={`pb-member${on ? ' on' : ''}`}>
                  <label className="pbm-check">
                    <input type="checkbox" checked={on} onChange={(e) => setPick(c.id, { on: e.target.checked })} aria-label={`${c.name} 참가`} />
                    <Avatar def={c} size={74} art="profile" />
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
            <button type="button" className="btn small ghost" onClick={() => onPicks(Object.fromEntries(CHARACTERS.map((c) => [c.id, { on: true, count: picks[c.id]?.count ?? '1' }])))}>전체 선택</button>
            <button type="button" className="btn small ghost" onClick={() => onPicks({})}>전체 해제</button>
          </div>
          <div ref={onSoopSlot} />
        </section>

        <section className="pb-input">
          <label htmlFor="pb-names" className="pb-label">자유 참가자</label>
          <p>쉼표나 줄바꿈으로 닉네임을 구분해 주세요.</p>
          <textarea id="pb-names" value={visibleText} onChange={(e) => editNames(e.target.value)} spellCheck={false}
            placeholder={'예) 야뿌, 난워니*3, 꾸티뉴'} />
          <p className="pb-example"><b>난워니*3</b> 이렇게 쓰면 공 3개로 참가해요.</p>
          <div className="pb-skins">
            <div className="pb-label">구독 퍼스나콘 <small>베이직</small></div>
            <div className="pb-choices">
              <button aria-pressed={!selected} onClick={()=>choose('mix')}>랜덤 섞기</button>
              <button aria-pressed={!!selected} onClick={()=>choose(selected?.id ?? CHARACTERS[0].id)}>직접 선택</button>
            </div>
            <div className="pb-icons">
              {CHARACTERS.map(c=><button key={c.id} aria-pressed={skin===c.id} onClick={()=>choose(c.id)}
                title={moves[power(c.id)]+' · '+effects[power(c.id)]}>
                <img width="36" height="36" src={icon(c.id)} alt=""/>{c.name}
              </button>)}
            </div>
            {selected ? <p><b>{moves[power(selected.id)]}</b> · {effects[power(selected.id)]}<br/>모든 공에 {selected.name} 퍼스나콘을 적용해요.</p>
              : <p>공마다 11명의 퍼스나콘을 골고루 섞어요.<br/>장애물에 부딪히면 핀볼 스킬이 발동해요.</p>}
          </div>
          {parsed.errors.length > 0 && (
            <ul className="pb-errors">{parsed.errors.map((e) => <li key={e}>⚠️ {e}</li>)}</ul>
          )}
        </section>

        <section className="pb-side">
          <div className="pb-label">맵 선택</div>
          <div className="pb-maps" role="radiogroup" aria-label="맵 선택">
            {PINBALL_MAPS.map((m) => (
              <button key={m.id} type="button" role="radio" aria-label={m.name} aria-checked={mapId === m.id} className={`pb-map${mapId === m.id ? ' on' : ''}`} onClick={() => onMap(m.id)}>
                <svg viewBox="0 0 32 32" aria-hidden="true" width="40" height="40" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
                  <path d={mapIcons[m.id]} strokeWidth={m.id === 'basic' ? 5 : undefined} />
                </svg>
                {m.name.replace(' 핀볼', '').replace(' 장애물', '').replace('대환장 ', '')}
              </button>
            ))}
          </div>
          <p>{mapInfo(mapId).desc}</p>
          <PinballMapPreview mapId={mapId} />
          <div className="pb-label">우승 방식</div>
          <div className="pb-modes" role="radiogroup" aria-label="우승 방식">
            {(['first', 'last'] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} className={`pb-mode${mode === m ? ' on' : ''}`} onClick={() => onMode(m)}>
                <span>{m === 'first' ? '1등' : '꼴등'}</span>
                {WIN_MODE_LABEL[m]}
              </button>
            ))}
          </div>
        </section>
      </div>

      <footer className="select-footer pb-foot">
        <button className="btn ghost" onClick={onHome}>← 메인</button>
        <strong>{mapInfo(mapId).name}　·　{WIN_MODE_LABEL[mode]}</strong>
        <button className="btn primary big" disabled={!ok} onClick={() => onStart(dress(parsed.balls,skin,new Rng(randomSeed())))}>핀볼 경기장으로 ▶</button>
      </footer>
    </div>
  );
}
