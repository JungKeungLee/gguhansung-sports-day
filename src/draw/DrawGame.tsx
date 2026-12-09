import { useEffect, useRef, useState } from 'react';
import { CHARACTERS } from '../game/characters';
import type { CharDef, CharId } from '../game/types';
import { Avatar } from '../ui/Avatar';
import { toggleSelect, canStart } from '../ui/selection';
import { SoundPanel } from '../ui/SoundPanel';
import { initAudio, playSfx, sfx } from '../ui/sound';
import { copyToClipboard } from '../pinball/result';
import { drawOne } from './lot';
import { createStage, type DrawMode, type DrawStage } from './stage';
import { createCompatibleStage } from './compatibleStage';
import './draw.css';

export const drawTitles = { lotto: '로또 추첨기', cannon: '대포 추첨기' };

export function DrawGame({ mode, selected, onSelect, onHome }: {
  mode: DrawMode; selected: CharId[]; onSelect: (ids: CharId[]) => void;
  onHome: () => void;
}) {
  const root = useRef<HTMLElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const stage = useRef<DrawStage | null>(null);
  const pending = useRef<CharDef | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [compatible, setCompatible] = useState(false);
  const [winnerLimit, setWinnerLimit] = useState(3);
  const [automatic, setAutomatic] = useState(false);
  const [winners, setWinners] = useState<CharDef[]>([]);
  const [phase, setPhase] = useState('');
  const [copied, setCopied] = useState('');
  const [fullMessage, setFullMessage] = useState('');
  const [isFull, setIsFull] = useState(false);
  const roster = CHARACTERS.filter((character) => selected.includes(character.id));
  const limit = Math.min(winnerLimit, roster.length);
  const done = limit > 0 && winners.length >= limit;
  const locked = Boolean(phase || winners.length);
  const lastWinner = winners.at(-1);
  const remainingRef = useRef<CharDef[]>([]);
  remainingRef.current = roster.filter((character) => !winners.includes(character));

  useEffect(() => {
    const host = canvasHost.current;
    if (!host) return;
    let instance: DrawStage;
    let mounted = true;
    const reveal = () => {
      const winner = pending.current;
      if (!winner) return;
      pending.current = null;
      remainingRef.current = remainingRef.current.filter(({ id }) => id !== winner.id);
      sfx.winner();
      setCopied('');
      setWinners((previous) => [...previous, winner]);
      setPhase('');
    };
    const changePhase: Parameters<typeof createStage>[3] = (label, effect) => {
      setPhase(label);
      if (effect === 'ultimate') sfx.ult();
      else if (effect === 'start') sfx.go();
      else if (effect === 'skill') sfx.skill();
      else if (effect) playSfx(effect);
    };
    const useCompatibleStage = () => {
      host.replaceChildren();
      const fallback = createCompatibleStage(host, mode, reveal, changePhase);
      fallback.setRoster(remainingRef.current);
      setCompatible(true);
      return fallback;
    };
    try {
      instance = createStage(host, mode, reveal, changePhase, () => {
        queueMicrotask(() => {
          if (!mounted) return;
          instance.dispose();
          instance = useCompatibleStage();
          stage.current = instance;
          if (pending.current) instance.play(pending.current.id);
        });
      });
    } catch {
      instance = useCompatibleStage();
    }
    stage.current = instance;
    setReady(true);
    return () => {
      mounted = false;
      instance.dispose();
      stage.current = null;
      pending.current = null;
    };
  }, [mode]);

  useEffect(() => {
    stage.current?.setRoster(CHARACTERS.filter((character) => selected.includes(character.id)));
  }, [selected, ready]);

  useEffect(() => {
    const update = () => setIsFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  function startDraw() {
    if (!stage.current || !ready || pending.current || done || !canStart(selected)) return;
    const winner = drawOne(roster.filter((character) => !winners.includes(character)));
    pending.current = winner;
    initAudio();
    stage.current.play(winner.id);
  }

  useEffect(() => {
    if (!automatic || phase || done || !ready || !canStart(selected)) return;
    const timer = window.setTimeout(startDraw, winners.length ? 1800 : 250);
    return () => window.clearTimeout(timer);
  });

  function reset() {
    pending.current = null;
    setAutomatic(false);
    setWinners([]);
    setPhase('');
    setCopied('');
    stage.current?.setRoster(roster);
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
          <div className="draw-canvas" ref={canvasHost} aria-hidden="true" />
          <div className="draw-progress">{winners.length} / {limit}명 추첨</div>
          {fullMessage && <div className="draw-notice" role="status">{fullMessage}</div>}
          {compatible && <div className="draw-notice" role="status" title="이 환경에서 WebGL을 사용할 수 없어 호환 화면을 표시합니다.">호환 모드</div>}
          <div className="draw-status" aria-live="polite">
            {phase ? <div key={phase} className={/^[123]$/.test(phase) ? 'draw-countdown' : 'draw-phase'}>{phase}</div>
              : lastWinner && <div key={winners.length} className="draw-winner"><Avatar def={lastWinner} size={86} /><div><strong>{winners.length}위</strong><b>{lastWinner.name}</b></div></div>}
          </div>
          <div className="draw-controls">
            <button className="btn primary" disabled={!ready || automatic || Boolean(phase) || done || !canStart(selected)} onClick={startDraw}>{mode === 'lotto' ? '공 추첨' : '공 발사'}</button>
            <button className="btn ghost" aria-pressed={automatic && !done} disabled={done || (!automatic && (!ready || !canStart(selected)))} onClick={() => setAutomatic(!automatic)}>{automatic && !done ? '자동 중지' : '자동 연속'}</button>
            <button className="btn ghost" disabled={!locked && !automatic} onClick={reset}>{done ? '다시 시작' : '초기화'}</button>
          </div>
        </div>
        <aside className="draw-sidebar">
          <div className="draw-panel">
            <div className="draw-panel-heading"><h2>참가자</h2><b>{roster.length}명</b></div>
            <div className="draw-roster">
              {CHARACTERS.map((character) => (
                <button key={character.id} aria-label={character.name} aria-pressed={selected.includes(character.id)} disabled={locked || automatic}
                  onClick={() => onSelect(toggleSelect(selected, character.id))}>
                  <Avatar def={character} size={45} /><span>{character.name}</span>
                </button>
              ))}
            </div>
            <div className="draw-roster-actions">
              <button className="btn ghost" disabled={locked || automatic} onClick={() => onSelect(CHARACTERS.map(({ id }) => id))}>전체 선택</button>
              <button className="btn ghost" disabled={locked || automatic} onClick={() => onSelect([])}>전체 해제</button>
            </div>
            <label className="draw-limit">당첨 인원
              <select value={limit} disabled={locked || automatic || !roster.length} onChange={(event) => setWinnerLimit(Number(event.target.value))}>
                {!roster.length && <option value={0}>0명</option>}
                {roster.map((character, index) => <option key={character.id} value={index + 1}>{index + 1}명</option>)}
              </select>
            </label>
            {!canStart(selected) && <p className="draw-hint">참가자를 2명 이상 선택하세요.</p>}
          </div>
          <div className="draw-panel draw-ranking">
            <div className="draw-panel-heading"><h2>당첨 순위</h2>
              <button className="btn ghost" disabled={!winners.length} onClick={async () => setCopied(await copyToClipboard(winners.map(({ name }, index) => `${index + 1}위 ${name}`).join('\n')) ? '복사됨' : '복사 실패')}>{copied || '복사'}</button>
            </div>
            <ol>{winners.map((winner, index) => <li key={winner.id}><b>{index + 1}위</b><Avatar def={winner} size={37} />{winner.name}</li>)}</ol>
            {done && <p role="status">추첨 완료</p>}
          </div>
        </aside>
      </div>
      {soundOpen && <SoundPanel onClose={() => setSoundOpen(false)} />}
    </section>
  );
}
