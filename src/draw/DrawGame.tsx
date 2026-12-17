import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CHARACTERS } from '../game/characters';
import type { CharId } from '../game/types';
import { Avatar } from '../ui/Avatar';
import { toggleSelect } from '../ui/selection';
import { SoundPanel } from '../ui/SoundPanel';
import { useSoopBallInput, type SoopInputProps } from '../ui/useSoopBallInput';
import { initAudio, playSfx, sfx } from '../ui/sound';
import { MAX_BALLS } from '../pinball/entries';
import { memberLines, type MemberPick } from '../pinball/memberEntries';
import { copyToClipboard } from '../pinball/result';
import { adjustCollected, captureSources, removeBall, type Sources } from '../pinball/reroll';
import { drawOne } from './lot';
import type { DrawEntry, DrawMode, DrawStage } from './stage';
import type { SfxName } from '../ui/sound';
import { createCannonShow } from './cannonShow';
import { createLottoStage,readyLabel,mixingLabel } from './lottoStage';
import './draw.css';
import './lotto.css';
import './cannonShow.css';

const memberByName = new Map<string, (typeof CHARACTERS)[number]>(CHARACTERS.map(c=>[c.name,c]));

function EntryAvatar({ entry, size }: { entry: DrawEntry; size: number }) {
  const character = memberByName.get(entry.name);
  return character ? <Avatar def={character} size={size} />
    : <span className="draw-custom-icon" aria-hidden="true">{entry.name.slice(0, 1)}</span>;
}

export const drawTitles = { lotto: '꾸한성 행운볼', cannon: '대포 추첨기' };

export function DrawGame({ mode, selected, onSelect, onHome, soopEntries, setSoopEntries, onSoopSlot, onManualCount }: SoopInputProps & {
  mode: DrawMode; selected: CharId[]; onSelect: (ids: CharId[]) => void;
  onHome: () => void;
}) {
  const root = useRef<HTMLElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const sidebar=useRef<HTMLElement>(null);
  const stage = useRef<DrawStage | null>(null);
  const pending = useRef<DrawEntry | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  const [extraNames, setExtraNames] = useState('');
  const [memberCounts, setMemberCounts] = useState<Partial<Record<CharId, string>>>({});
  const namesId = useId();
  const [ready, setReady] = useState(false);
  const [winnerLimit, setWinnerLimit] = useState(3);
  const [automatic, setAutomatic] = useState(false);
  const [winners, setWinners] = useState<DrawEntry[]>([]);
  const [phase, setPhase] = useState('');
  const [copied, setCopied] = useState('');
  const [fullMessage, setFullMessage] = useState('');
  const [isFull, setIsFull] = useState(false);
  type Round = { roster: DrawEntry[]; limit: number; sources: Sources };
  const [round, setRound] = useState<Round | null>(null);
  const [undo, setUndo] = useState<(() => void) | null>(null);
  const replacing = useRef<number | null>(null);
  const picks = useMemo(() => {
    const picks: MemberPick = {};
    for (const id of selected) picks[id] = { on: true, count: memberCounts[id] ?? '1' };
    return picks;
  }, [selected, memberCounts]);
  const members = useMemo(() => memberLines(picks), [picks]);
  const { parsed, manualBalls, visibleText, editNames } = useSoopBallInput(
    members, extraNames, setExtraNames, soopEntries, setSoopEntries, mode === 'lotto' ? 1 : 2,
  );
  useEffect(() => { onManualCount(manualBalls); }, [manualBalls, onManualCount]);
  useEffect(() => () => onManualCount(0), [onManualCount]);
  const nextRoster = useMemo(() => parsed.balls.map(({ id, name, ordinal, sameNameCount, color }) => ({
    id, name, label: sameNameCount > 1 ? `${name} ${ordinal}번` : name,
    color: memberByName.get(name)?.color
      ?? `#${color.toString(16).padStart(6, '0')}`,
  })), [parsed.balls]);
  const roster = round?.roster ?? nextRoster;
  // The count options depend only on roster length, not draw phases or winners.
  const countOptions = useMemo(() => Array.from({length: roster.length}, (_, i) =>
    <option key={i} value={i+1}>{i+1}개</option>), [roster.length]);
  const errors = round ? [] : parsed.errors;
  const total = round?.roster.length ?? parsed.total;
  const canDraw = roster.length > 0 && errors.length === 0;
  const limit = round?.limit ?? Math.min(winnerLimit, roster.length);
  const done = limit > 0 && winners.length >= limit;
  const locked = round !== null;
  const [redrawnIndex, setRedrawnIndex] = useState<number | null>(null);
  const featuredIndex = redrawnIndex ?? winners.length - 1;
  const lastWinner = winners[featuredIndex];
  useEffect(() => {
    const host = canvasHost.current;
    if (!host) return;
    const reveal = () => {
      const winner = pending.current;
      if (!winner) return;
      pending.current = null;
      sfx.winner();
      setCopied('');
      const index = replacing.current;
      setRedrawnIndex(index);
      replacing.current = null;
      setWinners(previous => index === null ? [...previous, winner] :
        previous.map((item,i) => i === index ? winner : item));
      setPhase('');
    };
    const changePhase = (label: string, effect?: SfxName) => {
      setPhase(label);
      if (effect === 'ultimate') sfx.ult();
      else if (effect === 'start') sfx.go();
      else if (effect === 'skill') sfx.skill();
      else if (effect) playSfx(effect);
    };
    const instance = mode === 'lotto' ? createLottoStage(host, reveal, changePhase)
      : createCannonShow(host, reveal, changePhase);
    stage.current = instance;
    setReady(true);
    return () => {
      instance.dispose();
      stage.current = null;
      pending.current = null;
    };
  }, [mode]);

  useEffect(() => {
    if (!round) stage.current?.setRoster(roster);
  }, [roster, ready, round]);

  useEffect(() => {
    const update = () => setIsFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  function startDraw() {
    if (!stage.current || !ready || pending.current || done || !canDraw) return;
    const drawn = new Set(winners);
    const winner = drawOne(roster.filter((character) => !drawn.has(character)));
    setUndo(null);
    if (!round) setRound({ roster, limit, sources: captureSources(roster, picks, soopEntries, extraNames) });
    pending.current = winner;
    initAudio();
    stage.current.play(winner.id);
  }

  useEffect(() => {
    if (!automatic || done || !ready || !canDraw || soundOpen) return;
    if(mode==='lotto' && phase===readyLabel){
      const timer=window.setTimeout(()=>stage.current?.openReady?.(),1100);
      return ()=>window.clearTimeout(timer);
    }
    if(phase) return;
    const timer = window.setTimeout(startDraw, winners.length ? 1800 : 250);
    return () => window.clearTimeout(timer);
  },[automatic,phase,done,ready,canDraw,soundOpen,mode,winners,roster,limit]);

  useEffect(()=>{
    if(sidebar.current) sidebar.current.scrollTop=0;
    if(locked&&root.current) root.current.scrollTop=0;
  },[locked,mode]);

  function reroll(index: number) {
    if (!round || !stage.current || pending.current || roster.length <= winners.length) return;
    const old = winners[index];
    const change = removeBall(round.sources, old.id, picks, extraNames, soopEntries);
    if (!change) {
      setFullMessage('수집 목록이 변경됐어요. 참가자를 다시 확인해 주세요.');
      return;
    }
    setFullMessage('');
    const available = roster.filter(item => !winners.includes(item));
    const winner = drawOne(available);
    setAutomatic(false);
    setCopied('');
    setUndo(() => () => {
      setSoopEntries(current => adjustCollected(current, change.source, 1));
      setExtraNames(extraNames);
      onSelect(selected);
      setMemberCounts(memberCounts);
      setRound(round);
      pending.current = null;
      replacing.current = null;
      setPhase('');
      setRedrawnIndex(index);
      setWinners(winners);
      setCopied('');
      setUndo(null);
      stage.current?.setRoster(available, winners.length);
    });
    setSoopEntries(current => adjustCollected(current, change.source, -1));
    setExtraNames(change.text);
    if (change.source.kind === 'member') {
      const id = change.source.id;
      const pick = change.picks[id]!;
      if (!pick.on) onSelect(selected.filter(value => value !== id));
      setMemberCounts({...memberCounts, [id]:pick.count});
    }
    const remaining = roster.filter(item => item !== old);
    setRound({sources: change.sources, roster:remaining, limit:Math.min(limit, remaining.length)});
    replacing.current = index;
    pending.current = winner;
    stage.current.setRoster(available, winners.length-1);
    initAudio();
    stage.current.play(winner.id);
  }

  function reset() {
    setRedrawnIndex(null);
    setFullMessage('');
    replacing.current = null;
    setUndo(null);
    pending.current = null;
    setAutomatic(false);
    setWinners([]);
    setPhase('');
    setCopied('');
    setRound(null);
    stage.current?.setRoster(nextRoster);
  }

  async function fullscreen() {
    setFullMessage('');
    try {
      if (document.fullscreenElement === root.current) await document.exitFullscreen();
      else if (root.current?.requestFullscreen) await root.current.requestFullscreen();
      else setFullMessage('이 브라우저에서 전체화면을 지원하지 않습니다.');
    } catch {
      setFullMessage('전체화면을 열 수 없습니다.');
    }
  }

  return (
    <section ref={root} className={`draw-screen draw-${mode}`}>
      <header className="draw-header">
        <button className="btn ghost" onClick={onHome}>← 메인</button>
        <h1><span>꾸한성 대환장 운동회</span>{drawTitles[mode]}</h1>
        <div>
          <button className="btn ghost" aria-pressed={isFull} onClick={fullscreen}>{isFull ? '전체화면 닫기' : '전체화면'}</button>
          <button className="btn ghost" onClick={() => setSoundOpen(true)}>사운드 설정</button>
        </div>
      </header>
      <div className="draw-layout">
        <div className="draw-arena">
          <div className="draw-canvas" ref={canvasHost} aria-hidden={mode === 'cannon' || undefined} />
          {mode==='lotto'&&<div className="lotto-left">남은 공 <b>{roster.length-winners.length+Number(replacing.current !== null)-Number(Boolean(phase)&&phase!==mixingLabel)}</b></div>}
          <div className="draw-progress">{winners.length} / {limit}{mode === 'lotto' ? '개 공개' : '개 추첨'}</div>
          {fullMessage && <div className="draw-notice" role="status">{fullMessage}</div>}
          <div className="draw-status" aria-live="polite">
            {phase ? <div key={phase} className={/^[123]$/.test(phase) ? 'draw-countdown' : 'draw-phase'}>{phase===readyLabel&&automatic?'잠시 후 자동 공개':phase}</div>
              : lastWinner && <div key={lastWinner.id} className="draw-winner">{mode==='lotto'&&<span aria-hidden="true" className="lotto-sparks">{Array.from({length:20},(_,i)=><i key={i} style={{transform:`rotate(${i*18}deg)`}}/>)}</span>}<EntryAvatar entry={lastWinner} size={86} /><div><strong>{featuredIndex+1}위</strong><b>{lastWinner.label}</b></div></div>}
          </div>
          <div className="draw-controls">
            <button className="btn primary" disabled={!ready || automatic || Boolean(phase) || done || !canDraw} onClick={startDraw}>{mode === 'lotto' ? '공 뽑기' : '공 발사'}</button>
            <button className="btn ghost" aria-pressed={automatic && !done} disabled={done || (!automatic && (!ready || !canDraw))} onClick={() => setAutomatic(!automatic)}>{automatic && !done ? '자동 중지' : '자동 연속'}</button>
            <button className="btn ghost" disabled={!locked && !automatic} onClick={reset}>{done ? '다시 시작' : '초기화'}</button>
          </div>
        </div>
        <aside ref={sidebar} className="draw-sidebar" data-drawing={locked}>
          <div className="draw-panel">
            <div className="draw-panel-heading"><h2>참가자</h2><b>공 {Number.isFinite(total) ? total : `최대 ${MAX_BALLS}`}개</b></div>
            <div className="draw-roster">
              {CHARACTERS.map((character) => (
                <div className="draw-member-pick" key={character.id}>
                  <button aria-label={character.name} aria-pressed={selected.includes(character.id)} disabled={locked || automatic}
                    onClick={() => onSelect(toggleSelect(selected, character.id))}>
                    <Avatar def={character} size={45} /><span>{character.name}</span>
                  </button>
                  <input type="number" inputMode="numeric" min={1} max={MAX_BALLS}
                    aria-label={`${character.name} 공 개수`} value={memberCounts[character.id] ?? '1'}
                    disabled={locked || automatic || !selected.includes(character.id)}
                    onChange={(event) => setMemberCounts((previous) => ({ ...previous, [character.id]: event.target.value }))} />
                </div>
              ))}
            </div>
            <div className="draw-roster-actions">
              <button className="btn ghost" disabled={locked || automatic} onClick={() => onSelect(CHARACTERS.map(({ id }) => id))}>전체 선택</button>
              <button className="btn ghost" disabled={locked || automatic} onClick={() => onSelect([])}>전체 해제</button>
            </div>
            <div ref={onSoopSlot} />
            {round && <p className="draw-hint">이번 회차는 공 {total}개로 진행합니다. 새 수집 공은 다음 회차에 들어갑니다.</p>}
            <div className="draw-custom-balls">
              <label htmlFor={namesId}>자유 닉네임</label>
              <textarea id={namesId} value={visibleText} rows={3} placeholder={'난워니*2\n시청자A, 시청자B*3'}
                aria-describedby={`${namesId}-hint`} disabled={locked || automatic}
                onChange={(event) => editNames(event.target.value)} />
              <p className="draw-hint" id={`${namesId}-hint`}>줄바꿈이나 쉼표로 구분하세요. 이름*3은 공 3개입니다.</p>
            </div>
            <label className="draw-limit">추첨 개수
              <select value={limit} disabled={locked || automatic || !canDraw} onChange={(event) => setWinnerLimit(Number(event.target.value))}>
                {!roster.length && <option value={0}>0개</option>}
                {countOptions}
              </select>
            </label>
            {errors.length > 0 ? <ul className="draw-input-errors" role="alert">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
              : !canDraw && <p className="draw-hint">멤버를 선택하거나 자유 닉네임을 입력하세요.</p>}
          </div>
          <div className="draw-panel draw-ranking">
            <div className="draw-panel-heading"><h2>당첨 순위</h2>
              <button className="btn ghost" disabled={!winners.length || Boolean(phase)} onClick={async () => setCopied(await copyToClipboard(winners.map(({ label }, index) => `${index + 1}위 ${label}`).join('\n')) ? '복사됨' : '복사 실패')}>{copied || '복사'}</button>
            </div>
            {locked&&<div className="lotto-track" aria-hidden="true"><i style={{width:(100*winners.length/limit)+'%'}}/></div>}
            {locked&&!winners.length&&<p className="lotto-wait">첫 번째 당첨 공을 기다리는 중</p>}
            <ol>{winners.map((winner, index) => <li key={winner.id}>
              <b>{index + 1}위</b>
              {replacing.current === index ? '재추첨 중…' : <>
                <EntryAvatar entry={winner} size={37} /><span style={{minWidth:0}}>{winner.label}</span>
                <button className="btn small" style={{marginLeft:'auto',flexShrink:0}}
                  aria-label={`${index+1}위 ${winner.label} 공 1개 차감 후 리롤`}
                  disabled={Boolean(phase) || roster.length <= winners.length || (automatic && !done)}
                  onClick={() => reroll(index)}>리롤</button>
              </>}
            </li>)}</ol>
            {winners.length > 0 && !phase && <p className="draw-hint">{roster.length > winners.length
              ? '리롤하면 해당 공 1개를 빼고 그 순위만 다시 뽑아요.' : '다시 뽑을 공이 없어요.'}</p>}
            {undo && <button className="btn small ghost" onClick={undo}>리롤 되돌리기</button>}
            {done && !phase && <p role="status">추첨 완료</p>}
          </div>
        </aside>
      </div>
      {soundOpen && <SoundPanel onClose={() => setSoundOpen(false)} />}
    </section>
  );
}
