import './pbPrank.css';
import { PinballBadge } from './PinballBadge';
import { effects, tricks, type Cast } from '../pinball/memberPowers';
import { assetUrl, uiUrl } from '../game/images';
import { ballNo } from '../pinball/result';
import { type LiveBall } from '../pinball/live';
import { arenas } from '../pinball/arena';
import { gameCanvas } from './gameCanvas';
import { useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import { ballLabel, type BallRecord, type BallSpec, type WinMode, WIN_MODE_LABEL } from '../pinball/entries';
import { LARGE_FIELD_BALL_COUNT, PB_VIEW_H, PB_VIEW_W, PinballScene } from '../pinball/PinballScene';
import { type MapId, mapInfo } from '../pinball/maps';
import { pinballCue, sfx } from './sound';
import { useSoundSettings } from './SoundPanel';

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** 핀볼 경기 화면: 출발 / 재시작 / 메인 복귀, 도착 기록 표시 */
export function PinballScreen({ onUndo, balls, mode, mapId, stageScale, onHome, onSettings, onDone }: {
  onUndo: (() => void) | null;
  balls: BallSpec[]; mode: WinMode; mapId: MapId; stageScale: number; onHome: () => void; onSettings: () => void; onDone: (records: BallRecord[]) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PinballScene | null>(null);
  const [round, setRound] = useState(1);              // 재시작마다 증가 → 새 맵·새 출발 배치
  // ?pbseed=숫자 로 같은 경기 재현 (QA용, 100m의 ?seed 와 동일한 방식)
  const badgeMap = useMemo(()=>new Map(balls.map(b=>[b.id,b.badge])),[balls]);
  const [cast,setCast] = useState<Cast|null>(null);
  const seed = useMemo(() => {
    const v = new URLSearchParams(location.search).get('pbseed');
    return v && /^\d+$/.test(v) ? Number(v) >>> 0 : (Math.random() * 2 ** 32) >>> 0;
  }, [round]);
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [count, setCount] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const [champion, setChampion] = useState<BallRecord | null>(null);
  const [board, setBoard] = useState<LiveBall[]>([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const watchRef = useRef<string | null>(null);
  const [watch, setWatch] = useState<string | null>(null);
  const [change, setChange] = useState('');
  const follow = (id: string | null) => {
    sceneRef.current?.watchBall(id);
    watchRef.current = id;
    setWatch(id);
  };
  const [tick, setTick] = useState({ t: 0, finished: 0, portals: 0 });
  const { muted } = useSoundSettings();
  const [speed, setSpeed] = useState(1);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    watchRef.current = null;
    setCount(null); setSlow(false); setChampion(null);
    setPhase('ready'); setBoard([]); setQuery(''); setPage(0); setWatch(null); setChange(''); setTick({ t: 0, finished: 0, portals: 0 }); setSpeed(1); // 새 경기는 1배속
    let first = true;
    let celebrationTimer: number | undefined;
    let resultTimer: number | undefined;
    let lastFlush = -Infinity, lastSfx = 0, lastChange = -Infinity;
    let previous: LiveBall | undefined;
    let castTimer: number | undefined;
    let castHold = 0;
    let castWait: number | undefined;
    let castNext: Cast | null = null;
    setCast(null);
    let changeTimer: number | undefined;
    const refresh = (time: number, complete = false) => {
      const ordered = scene.liveBalls(time>0 || complete);
      setBoard(ordered);
      const candidate = ordered[0];
      const now = performance.now();
      if (candidate && !candidate.finishOrder && time > 2) {
        if (previous && previous.id !== candidate.id && now - lastChange > 2400) {
          lastChange = now;
          setChange(mode === 'first' ? '선두 교체' : '꼴등 후보 교체');
          changeTimer = window.setTimeout(() => setChange(''), 1350);
        }
        previous = candidate;
      }
      lastFlush = now;
    };
    const scene = new PinballScene(balls, seed, {
      onCue: pinballCue,
      onCast: value => {
        if(value.trick) pinballCue(value.trick==='quake'?'blast':value.trick==='wave'?'wind':'charge');
        else sfx.skill();
        // 꾸로의 장난(이름·그림)은 표시 시간(1.85초) 동안 다른 스킬명으로 덮지 않음. 멤버 스킬명은 최소 0.7초 보인 뒤 최신 것으로 교체
        const show=(v:Cast)=>{
          window.clearTimeout(castTimer); window.clearTimeout(castWait);
          castNext=null;
          setCast(v);
          castHold=performance.now()+(v.trick?1850:700);
          castTimer=window.setTimeout(()=>setCast(null),1850);
        };
        const now=performance.now();
        if(value.trick || now>=castHold) show(value);
        else {
          castNext=value;
          window.clearTimeout(castWait);
          castWait=window.setTimeout(()=>{ if(castNext) show(castNext); },castHold-now);
        }
      },
      onSlowMotion: active => { setSlow(active); if (active) sfx.heartbeat(); },
      onFinish: (rec) => {
        if (rec.finishOrder === (mode === 'first' ? 1 : balls.length)) {
          setChampion(rec);
          celebrationTimer = window.setTimeout(() => setChampion(null), 1800);
        }
        if (watchRef.current === rec.id) { watchRef.current = null; setWatch(null); }
        const now = performance.now();
        if (first) { lastFlush = -Infinity; first = false; lastSfx = now; if (mode === 'first') sfx.winner(); else sfx.finish(); }
        else if (now - lastSfx > 150) { lastSfx = now; sfx.finish(); }
      },
      onTick: (t) => {
        setTick(old => old.t === t.t && old.finished === t.finished ? old : t);
        const now = performance.now();
        if (lastFlush === -Infinity || (t.t > 0 && now - lastFlush >= 300)) refresh(t.t);
      },
      onAllFinished: (all) => {
        refresh(0, true); setTick(t => ({ ...t, finished: all.length })); setPhase('done'); if (mode === 'last') sfx.winner();
        resultTimer = window.setTimeout(() => doneRef.current(all), 2100); // 잠시 보여준 뒤 결과 화면으로
      },
    }, mode, mapId);
    sceneRef.current = scene;
    const { canvas, webgl } = gameCanvas(); // 경기마다 새 캔버스 (100m와 동일한 정리 방식)
    const game = new Phaser.Game({
      type: webgl ? Phaser.WEBGL : Phaser.CANVAS, canvas, parent: hostRef.current!, width: PB_VIEW_W, height: PB_VIEW_H,
      backgroundColor: '#140608', scale: { mode: Phaser.Scale.NONE }, audio: { noAudio: true }, banner: false,
      physics: { default: 'matter', matter: { gravity: { x: 0, y: 1 }, enableSleeping: true, /* 움직임이 멈춘 공은 물리 연산 생략 (충돌·이동 시 자동 활성화) */ runner: { isFixed: true, delta: 1000 / 60 } } },
      scene: [scene],
    } as Phaser.Types.Core.GameConfig);
    return () => {
      window.clearTimeout(celebrationTimer);
      window.clearTimeout(resultTimer);
      window.clearTimeout(changeTimer);
      window.clearTimeout(castTimer);
      window.clearTimeout(castWait);
      const gl = (game.renderer as { gl?: WebGLRenderingContext } | null)?.gl;
      game.destroy(true);
      sceneRef.current = null;
      if (gl) setTimeout(() => gl.getExtension('WEBGL_lose_context')?.loseContext(), 200);
    };
  }, [balls, seed, mode, mapId]);

  // The outer stage uses a CSS transform, so refresh pointer coordinates after React resizes it.
  useEffect(() => { sceneRef.current?.scale?.refresh(); }, [stageScale]);

  const changeSpeed = (v: number) => { setSpeed(v); sceneRef.current?.setSpeed(v); };
  useEffect(() => {
    if (count === null) return;
    const timers = [2, 1, 0].map(n => window.setTimeout(() => {
      setCount(n);
      if (!n) {
        sceneRef.current?.startRace();
        setPhase('running');
        sfx.go();
      }
    }, (3 - n) * 1000));
    timers.push(window.setTimeout(() => setCount(null), 3620));
    return () => timers.forEach(id => window.clearTimeout(id));
  }, [round, count !== null]);
  const start = () => {
    setCount(3);
    sfx.countdown();
    const arena = new Image();
    for(const key of Object.keys(tricks)) new Image().src=assetUrl('kkuro/'+key+'.webp');
    arena.src = assetUrl('ceremony/arena.webp');
  };
  const started = useRef(false);
  useEffect(() => {
    if (onUndo && board.length && !started.current) {
      started.current = true;
      start();
    }
  }, [onUndo, board.length]);
  const candidate = phase === 'ready' || tick.t === 0 ? undefined : board[0];
  const winner = candidate?.finishOrder && (mode === 'first' || phase === 'done');
  const watched = watch && board.find(b => b.id === watch);
  // Input order never changes. Search only when the query or roster changes.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? balls.filter(b => ballLabel(b).toLowerCase().includes(q)) : null;
  }, [balls, query]);
  const total = matches?.length ?? board.length;
  const pages = Math.max(1, Math.ceil(total / 10));
  const rows = useMemo(() => {
    const start = page * 10;
    if (!matches) return board.slice(start, start + 10).map((ball, i) => ({ ball, rank: start + i + 1 }));
    const visible = matches.slice(start, start + 10);
    const ranks = new Map(visible.map(b => [b.id, -1]));
    let remaining = visible.length;
    for (let i = 0; i < board.length && remaining; i++) {
      if (ranks.has(board[i].id)) { ranks.set(board[i].id, i); remaining--; }
    }
    return visible.flatMap(b => {
      const i = ranks.get(b.id)!;
      return i < 0 ? [] : [{ ball: board[i], rank: i + 1 }];
    });
  }, [board, matches, page]);
  const arrivals = useMemo(() => {
    // Find the boundary between finishers and active balls without scanning the field.
    const first = mode === 'first';
    let lo=0, hi=board.length;
    while (lo<hi) {
      const mid=(lo+hi)>>>1;
      if ((board[mid].finishOrder!==null)===first) lo=mid+1;
      else hi=mid;
    }
    return first ? board.slice(Math.max(0,lo-5),lo).reverse() : board.slice(lo,lo+5);
  }, [board, mode]);

  return (
    <div className="pb-screen" style={{ "--rail": arenas[mapId].light, "--arena": arenas[mapId].base } as React.CSSProperties}>
      <header className="race-header">
        <div className="race-title">🎱 핀볼 레이스 · {mapInfo(mapId).icon} {mapInfo(mapId).name}</div>
        <div className="race-clock">⏱ {tick.t.toFixed(2)}<small>s</small></div>
        <div className="race-dist">{mode === 'first' ? '🥇' : '🐢'} {WIN_MODE_LABEL[mode]}</div>
        <div className="race-ctrl">
          <div className="pb-speed" role="group" aria-label="배속">
            {[1, 2, 3].map((v) => (
              <button key={v} type="button" className={`pb-speed-btn${speed === v ? ' on' : ''}`} aria-pressed={speed === v}
                aria-label={`${v}배속`} onClick={() => changeSpeed(v)}>{v}x</button>
            ))}
          </div>
          <button className="btn small" onClick={onSettings}>⚙️ 설정{muted ? ' 🔇' : ''}</button>
          {onUndo && <button className="btn small" onClick={onUndo}>리롤 되돌리기</button>}
          <button className="btn small ghost" onClick={onHome}>메인</button>
        </div>
      </header>

      <aside className="pb-left">
        <div className="pb-meter">
          <span>완주율</span><b>{Math.floor(tick.finished * 100 / balls.length)}%</b>
          <progress max={balls.length} value={tick.finished} aria-label="완주율" />
          <small>도착 {tick.finished.toLocaleString()} / {balls.length.toLocaleString()}개</small>
        </div>
        {balls.length > LARGE_FIELD_BALL_COUNT && speed > 1 && phase !== "done" && <small style={{color: "#d0d9ee", fontSize: 17}}>공이 많으면 실제 배속이 낮아질 수 있어요.</small>}
        {phase === "running" && balls.length > 3 && balls.length - tick.finished <= 3 && tick.finished < balls.length && (
          <div className="pb-stat"><span>결승 집중 중계</span><b>남은 공 {balls.length - tick.finished}개</b></div>
        )}
        <div className="pb-actions">
          {phase === 'ready' && count === null && <button className="btn primary big" disabled={!board.length} onClick={start}>출발 ▶</button>}
          {phase === 'ready' && count === null && (
            <button className="btn big" disabled={!board.length || balls.length < 2} onClick={() => sceneRef.current?.shuffleStartingBalls()}>🎲 공 섞기</button>
          )}
          {(phase !== 'ready' || (count === null && mapId === 'chaos')) && (
            <button className="btn big" onClick={() => setRound((r) => r + 1)}>
              {phase === 'ready' ? '랜덤 맵 다시 뽑기' : '🔁 재시작'}
            </button>
          )}
        </div>
        {candidate && (
          <div className="pb-contender">
            <span>{winner ? '🏆 우승 확정' : mode === 'first' ? '현재 선두' : '현재 꼴등 후보'}</span>
            <b><i style={{ backgroundColor: hex(candidate.color) }} />{candidate.label}</b>
            <small>{winner ? `${candidate.finishOrder}번째 도착` : `코스 진행 ${candidate.progress}%`}</small>
            {!winner && change && <em>{change}</em>}
          </div>
        )}
        {watched && <button className="pb-follow" onClick={() => follow(null)}>
          <b>{watched.label}</b>추적 해제 ×
        </button>}
        {arrivals.length > 0 && <div className="pb-recent">
          <h3>최근 도착</h3>
          {arrivals.map(r => <div key={r.id}><span>{r.finishOrder}</span><i style={{ backgroundColor: hex(r.color) }} />{r.label}</div>)}
        </div>}
      </aside>

      <div className="pb-host" ref={hostRef} />
      <div className="pb-show" aria-live="polite">
        <svg width="0" height="0" aria-hidden="true" style={{position:"absolute"}}>
          <defs><filter id="pb-cutout"><feComponentTransfer><feFuncA type="linear" slope="3.3" intercept="-2.3"/></feComponentTransfer></filter></defs>
        </svg>
        {count !== null && <div className="pb-start-frame" style={{ backgroundImage: `url("${uiUrl('countdown')}")` }}>
          <b key={count}>{count || 'GO'}</b>
          <span>{count ? '출발 준비' : '레이스 시작'}</span>
        </div>}
        {cast?.trick && !slow && !champion && <div key={'art'+cast.time} className={'pb-prank '+cast.trick}>
          <img src={assetUrl('kkuro/'+cast.trick+'.webp')} alt="꾸로"/>
        </div>}
        {cast && !slow && !champion && <div key={cast.time} className="pb-cast" style={{
          position:'absolute',top:22,display:'flex',alignItems:'center',gap:15,border:'2px solid #ffc76c',
          background:'linear-gradient(110deg,#1b1034f7,#471739f5)',padding:'12px 25px',borderRadius:22,
          boxShadow:'0 6px 24px #08051c99',textAlign:'left',color:'#ffdf89',fontSize:26}}>
          {cast.badge!==undefined && <PinballBadge size={60} index={cast.badge}/>}
          <div><b>{cast.title}</b><div style={{fontSize:20,color:'white'}}>{cast.trick?tricks[cast.trick].desc:cast.label+' 공 · '+effects[cast.power]}</div></div>
        </div>}
        {slow && <strong className="pb-slow">결승 순간 · 슬로모션</strong>}
        {champion && <div className="pb-champion">
          <small>🏆　{mode === 'first' ? '첫 번째 도착' : '마지막 도착'}　·　우승</small>
          <b><i style={{ backgroundColor: hex(champion.color) }} />{ballNo(champion)}</b>
        </div>}
      </div>

      <aside className="pb-right">
        <h2>{phase === 'ready' ? '참가 명단' : phase === 'done' ? '최종 순위' : '실시간 순위'}
          <small>{mode === 'first' ? '선두부터' : '꼴등부터'}</small>
        </h2>
        <input type="search" aria-label="공 찾기" placeholder="닉네임으로 공 찾기" value={query}
          onChange={e => { setQuery(e.target.value); setPage(0); }} />
        <p>{query.trim() ? `검색 결과 ${total}개` : '공을 선택하면 카메라가 따라가요'}</p>
        <ol className="pb-arrivals">
          {rows.map(({ ball: r, rank }) => (
            <li key={r.id}>
              <button disabled={r.finishOrder !== null} aria-pressed={watch === r.id}
                onClick={() => follow(watch === r.id ? null : r.id)}>
                <span className="pa-no">{phase === 'ready' ? '·' : rank}</span>
                {badgeMap.get(r.id)!==undefined ? <PinballBadge size={32} index={badgeMap.get(r.id)!}/> : <i style={{ backgroundColor: hex(r.color) }} />}
                <span className="pa-name">{r.label}</span>
                <small>{r.finishOrder ? '완주' : phase === 'ready' ? '대기' : r.progress + '%'}</small>
                {phase !== 'ready' && <span className="pb-distance" style={{width: r.progress + '%', background: hex(r.color)}} />}
              </button>
            </li>
          ))}
        </ol>
        {pages > 1 && <div className="pb-pages">
          <button disabled={!page} onClick={() => setPage(page - 1)}>이전</button>
          {page + 1} / {pages}
          <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>다음</button>
        </div>}
        <p>{phase === 'running' ? '달리는 공은 현재 높이 기준 예상 순위예요.' : WIN_MODE_LABEL[mode]}</p>
      </aside>
    </div>
  );
}
