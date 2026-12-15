import './ceremony.css';
import { disasters } from '../game/images';
import { hazard } from '../game/sim/disaster';
import { tricks, hitLabels, type Trick, type TrickHit } from '../game/kkuro';
import './kkuro.css';
import { RaceGame } from '../scenes/RaceGame';
import type { FinishPhoto } from '../game/finish';
import { useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import { CHAR_BY_ID } from '../game/characters';
import { Race } from '../game/sim/race';
import type { CharId, PublicRunner, RaceEvent } from '../game/types';
import { RaceScene, VIEW_H, VIEW_W } from '../scenes/RaceScene';
import { Avatar } from './Avatar';
import { type Comment, commentFor } from './commentary';
import { signature } from '../game/signatures';
import { Emblem, Signature } from './Signature';
import { mixForRace, raceTrack } from './raceMusic';
import { signatureSound, sfx, playBgm, mixRace } from './sound';
import { useSoundSettings } from './SoundPanel';
import { FINISH_LABEL, KKURO_IMAGE, type StadiumTheme, assetUrl, finishKind, uiUrl } from '../game/images';
import { UiImg } from './UiImg';

/** 컷인 대기열: 필살기와 꾸로의 괴롭힘을 같은 대기열에서 1개씩 표시 (겹치지 않음) */
type Cutin =
  | { kind: 'ult'; id: number; actor: number }
  | { kind: 'kkuro'; id: number; trick: Trick; hits: { actor: number; effect: TrickHit; partner?:number }[] }
  | { kind: 'reverse'; id: number };
const KKURO_COMMENT_MAX = 3; // 꾸로 개별 중계는 최대 3줄 (나머지는 요약 1줄 + 컷인 목록) → 중계창 도배 방지
interface SkillCard { id: number; actor: number; name: string }
/** 이미지 배너 알림: overtake=선두 추월, first=1위 골인 */
interface Notice { id: number; kind: 'overtake' | 'first'; who: string; text: string; color: string }

const CUTIN_MS = 1600;

export function RaceScreen({ lineup, seed, theme, onDone, onExit, onSettings }: {
  lineup: CharId[]; seed: number; theme: StadiumTheme; onDone: (race: Race, photo: FinishPhoto | null) => void; onExit: () => void; onSettings: () => void;
}) {
  const race = useMemo(() => new Race(lineup, seed), [lineup, seed]);
  const defs = useMemo(() => race.runners.map((r) => r.def), [race]);
  const hostRef = useRef<HTMLDivElement>(null);
  const { muted, track } = useSoundSettings();
  const [pub, setPub] = useState<PublicRunner[]>([]);
  const [slow,setSlow] = useState(false);
  const [time, setTime] = useState(0);
  const [finishLine, setFinishLine] = useState(race.finishLine);
  const [reversed, setReversed] = useState(false);
  const [count, setCount] = useState<number | null>(3);
  const [comments, setComments] = useState<Comment[]>([]);
  const [cutin, setCutin] = useState<Cutin | null>(null);
  const [skillCard, setSkillCard] = useState<SkillCard | null>(null);
  const casts = useRef(new Map<number, number>());
  const cutinTimer = useRef<number>(0);
  const skillTimer = useRef<number>(0);
  const [banner, setBanner] = useState<{ from: number; to: number } | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const lastSkillNotice = useRef(0);
  const firstShown = useRef(false);
  const [leaderFlash, setLeaderFlash] = useState(0);
  const idRef = useRef(1);
  const cutinBusy = useRef(false);
  const cutinQueue = useRef<Cutin[]>([]);
  const pending = useRef(new Set<number>());
  function later(fn:()=>void,ms:number) {
    const id=window.setTimeout(()=>{ pending.current.delete(id); fn(); },ms);
    pending.current.add(id);
  }
  const lastSfx = useRef<Record<string, number>>({});

  const play = (key: keyof typeof sfx, gap = 120) => {
    const now = performance.now();
    if (now - (lastSfx.current[key] ?? 0) < gap) return;
    lastSfx.current[key] = now;
    sfx[key]();
  };

  const showNextCutin = () => {
    const next = cutinQueue.current.shift();
    if (!next) { cutinBusy.current = false; setCutin(null); return; }
    cutinBusy.current = true;
    setCutin(next);
    setSkillCard(null);
    cutinTimer.current = window.setTimeout(showNextCutin, next.kind==='ult' ? 1450 : next.kind==='kkuro' ? 2400 : CUTIN_MS);
  };

  const pushNotice = (kind: Notice['kind'], actor: number, text: string, ms = 1800) => {
    const id = idRef.current++;
    const d = defs[actor];
    setNotices((ns) => [...ns.filter((x) => x.kind !== kind).slice(-1), { id, kind, who: d.name, text, color: d.color }]);
    later(() => setNotices((ns) => ns.filter((x) => x.id !== id)), ms);
  };

  const handleEvents = (evs: RaceEvent[]) => {
    const newComments: Comment[] = [];
    let kkuroLines = 0;
    for (const e of evs) {
      const c = e.type === 'finish' ? null : commentFor(e, defs);
      if (c && !(e.type === 'kkuroHit' && ++kkuroLines > KKURO_COMMENT_MAX)) newComments.push({ ...c, id: idRef.current++ });
      switch (e.type) {
        case 'ult': {
          const actor = e.actor!;
          casts.current.set(actor, e.t+1.6);
          // Every activation gets a lane effect and ranking badge. Don't replay stale cards.
          if (!cutinBusy.current && !firstShown.current) {
            play('ult', 550);
            signatureSound(signature(defs[actor].id).frame);
            cutinQueue.current.push({ kind:'ult', actor, id:idRef.current++ });
            showNextCutin();
          }
          break;
        }
        case 'skill': {
          play('skill',250);
          const now = performance.now();
          if (!cutinBusy.current && !firstShown.current && now-lastSkillNotice.current > 1450) {
            lastSkillNotice.current = now;
            setSkillCard({id:idRef.current++, actor:e.actor!, name:e.skillName+(e.label ? ' · '+e.label : '')});
            window.clearTimeout(skillTimer.current);
            skillTimer.current = window.setTimeout(()=>setSkillCard(null),1100);
          }
          break;
        }
        case 'obstacleHit': play('hit'); break;
        case 'obstacleDodge': case 'obstacleImmune': play('dodge'); break;
        case 'debuff': case 'push': case 'swap': play('debuff'); break;
        case 'finish':
          if (!firstShown.current) { firstShown.current=true; sfx.shutter(); }
          else play('finish', 120);
          break;
        case 'cheer': play('cheer'); break;
        case 'kkuroHit': play('debuff'); break;
        case 'kkuro': {
          const hits=evs.filter(x=>x.type==='kkuroHit' && x.t===e.t)
            .map(x=>({actor:x.target!,effect:x.label as TrickHit,partner:x.partner}));
          play('kkuro',0);
          // Sync the announcement with the live effect. Preserve a reverse-world notice.
          if(cutin?.kind==='reverse')cutinQueue.current.unshift(cutin);
          cutinQueue.current.unshift({kind:'kkuro',id:idRef.current++,hits,trick:e.trick!});
          window.clearTimeout(cutinTimer.current);
          showNextCutin();
          break;
        }
        case 'reverseWorld':
          play('reverse', 0);
          setReversed(true);
          cutinQueue.current.unshift({ kind: 'reverse', id: idRef.current++ });
          if (!cutinBusy.current) showNextCutin();
          break;
        case 'leadChange': play('overtake', 0); setLeaderFlash((x) => x + 1); pushNotice('overtake', e.actor!, '선두로 올라섭니다!'); break;
        case 'finishMove':
          play('finishMove', 0);
          setFinishLine(e.to!);
          setBanner({ from: e.from!, to: e.to! });
          later(() => setBanner(null), 2600);
          break;
      }
    }
    if (newComments.length) setComments((cs) => [...newComments.reverse(), ...cs].slice(0, 5));
  };

  // 최신 핸들러를 씬에서 사용하도록 ref 보관
  const handlerRef = useRef(handleEvents);
  handlerRef.current = handleEvents;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const scene = new RaceScene(race, {
      onCountdown: (n) => {
        setCount(n);
        // countdown.mp3(약 3초)는 3이 뜰 때 1회 재생해 3·2·1 표시와 맞추고, GO에서 start.mp3
        if (n === 3) sfx.countdown(); else if (n === 0) { sfx.raceLaunch(); sfx.go(); later(() => setCount(null), 700); }
      },
      onEvents: (evs) => handlerRef.current(evs),
      onSnapshot: (p, t, fl) => { setPub(p); setTime(t); setFinishLine(fl); setReversed(race.reversed); },
      onSlow: active => {setSlow(active); if(active) sfx.heartbeat();},
      onDone: photo => doneRef.current(race, photo),
      getSpeed: () => 1, // 배속 선택 삭제: 기본 1배속 고정
    }, theme);
    // 경기마다 새 캔버스 사용: Phaser 전역 캔버스 풀 재사용 시 이전 경기 정리 과정이 새 경기 WebGL 컨텍스트를 깨뜨려
    // '다시 하기' 직후 탭이 충돌하는 문제가 있었음
    // Phaser.AUTO rejects a supplied canvas. Probe the actual game canvas once.
    let canvas = document.createElement('canvas');
    let webgl = false;
    try {
      const context = canvas.getContext('webgl',{alpha:false,stencil:true,antialias:false,failIfMajorPerformanceCaveat:true});
      webgl = !!context && !context.isContextLost();
    } catch { /* GPU disabled by browser policy */ }
    if (!webgl) canvas = document.createElement('canvas');
    const game = new RaceGame({
      type: webgl ? Phaser.WEBGL : Phaser.CANVAS,
      canvas,
      parent: hostRef.current!,
      width: VIEW_W,
      height: VIEW_H,
      backgroundColor: '#8fd3ff',
      scale: { mode: Phaser.Scale.NONE },
      audio: { noAudio: true },
      banner: false,
      scene: [scene],
    });
    return () => {
      // 경기 화면 종료 시 WebGL 컨텍스트를 즉시 해제해 다시 하기 반복 시 GPU 메모리 누적 방지
      const gl = (game.renderer as { gl?: WebGLRenderingContext } | null)?.gl;
      window.clearTimeout(cutinTimer.current);
      window.clearTimeout(skillTimer.current);
      pending.current.forEach(id=>window.clearTimeout(id));
      pending.current.clear();
      game.destroy(true);
      if (gl) setTimeout(() => gl.getExtension('WEBGL_lose_context')?.loseContext(), 200);
    };
  }, [race, theme]);

  const n = lineup.length;
  const rowH = Math.min(86, 880 / n);
  const warning = time >= hazard.warning && time < hazard.at + 1.5;
  const ready = count !== null && count>0;
  const leader = pub.find((p) => p.rank === 1);
  const finishedCount = pub.filter((p) => p.finished).length;
  const leadPos = pub.reduce((m, p) => (p.finished ? m : Math.max(m, p.pos)), 0);
  const remain = finishedCount === n ? 0 : Math.max(0, Math.ceil(finishLine - leadPos));
  const music = raceTrack(track, theme);
  const {rate, level} = mixForRace(count !== null && count > 0, finishLine - leadPos, slow, finishedCount > 0);
  useEffect(()=>{ playBgm(music); }, [music]);
  useEffect(()=>{ mixRace(rate,level); }, [music,rate,level]);
  const sprintPlayed = useRef(false);
  useEffect(()=>{
    if (rate>1 && !sprintPlayed.current) {
      sprintPlayed.current = true;
      sfx.sprint();
    }
  },[rate]);


  return (
    <div className={`race-screen${finishedCount || remain <= 18 ? " final-stretch" : ""}${reversed ? " returning" : ""}`}>
      <header className="race-header">
        <div className="race-title">꾸한성 대환장 운동회</div>
        <div className="race-clock">⏱ {time.toFixed(2)}<small>s</small></div>
        <div className={`race-dist${race.finishMoved ? ` moved ${finishLine < race.cfg.baseFinish ? 'shorten' : ''}` : ''}`}>{reversed ? '🌍 반전 세계 · 출발점 0m가 결승!' : `🏁 결승선 ${finishLine}m`}</div>
        <div className="remain-badge" title="선두 기준 결승선까지 남은 거리">
          <UiImg name="distance" />
          <span className="remain-num">{remain}m</span>
        </div>
        <div className="race-ctrl">
          <span className="finished-count">완주 {finishedCount}/{n}</span>
          <button className="btn small ghost" aria-label="사운드 설정" onClick={onSettings}>{muted ? '🔇 사운드 설정' : '🔊 사운드 설정'}</button>
          <button className="btn small ghost" onClick={onExit}>나가기</button>
        </div>
      </header>

      {/* 진행 상황 미니맵 (보조 표시) */}
      <div className="minimap">
        <div className="mm-track">
          {[...Array(Math.floor(finishLine / 10) + 1)].map((_, i) => (
            <span key={i} className="mm-tick" style={{ left: `${((i * 10) / finishLine) * 100}%` }}>{i * 10}</span>
          ))}
          <span className={`mm-finish${reversed ? ' reverse' : ''}`}>🏁</span>
          {pub.map((p) => (
            <span
              key={p.index}
              className={`mm-dot${p.finished ? ' done' : ''}`}
              style={{ left: `${Math.min(100, ((reversed ? race.physicalPos(p.pos) : p.pos) / finishLine) * 100)}%`, background: CHAR_BY_ID[p.id].color, zIndex: 20 - p.rank }}
              title={p.name}
            >{p.name[0]}</span>
          ))}
        </div>
      </div>

      <div className={'track-host'+(cutin?.kind==='kkuro' && cutin.trick==='clock'?' time-stop':'')} ref={hostRef} style={{ width: VIEW_W, height: VIEW_H }} />
      {warning && <div className="stadium-board disaster" data-theme={theme} data-active={!!race.disaster}>
        <span>{race.disaster?'발동':'재난 예고'}</span><strong>{disasters[theme]}</strong>
        <b>{race.disaster ? [race.disaster.hit.length+'명 감속',race.disaster.blocked.length?race.disaster.blocked.length+'명 방어':''].filter(Boolean).join(' · ') : '잠시 후 발동'}</b>
      </div>}
      {leader && !warning && time > 0 && <div className="stadium-board">
        {finishedCount ? <><span>판독 중</span><strong>결승선 통과</strong><b>{finishedCount} / {n}</b></>
          : slow ? <><span>접전</span><strong>슬로모션</strong><b>×0.4</b></>
          : <><span>선두</span><strong>{leader.name}</strong><b>{reversed ? '◀ ' : ''}{remain}m</b></>}
      </div>}
      {finishedCount > 0 && <div className="shutter-flash" />}

      {count !== null && (
        <div className="countdown-wrap">
          <div className={'start-dial'+(count===0?' go':'')} key={count}>
            <div className="start-lights">{[3,2,1].map(n=><i key={n} className={count<=n?'lit':''}/>)}</div>
            <strong>{count || 'GO!'}</strong>
            <span>{count ? '출발 준비' : '출발!'}</span>
          </div>
        </div>
      )}

      {banner && (
        <div className={`distance-flash ${finishKind(banner.from, banner.to)}`}>
          <b>{FINISH_LABEL[finishKind(banner.from, banner.to)]}</b>
          {banner.from}m → {banner.to}m
        </div>
      )}

      <div className="notices">
        {notices.map((nt) => (
          <div key={nt.id} className={`notice ${nt.kind}`} style={{ '--c': nt.color } as React.CSSProperties}>
            <UiImg name={nt.kind === 'overtake' ? 'overtake' : 'firstPlace'} />
            <div className="notice-text"><b>{nt.who}</b>{nt.text}</div>
          </div>
        ))}
      </div>

      {cutin?.kind === 'reverse' && (
        <div className="cutin reverse-world" key={cutin.id}>
          <div className="cutin-band">
            <div className="cutin-text">
              <div className="cutin-name">🌍 반전 세계 발동!</div>
              <div className="cutin-line">출발점이 결승선! 모두 뒤돌아 달려라! ↩</div>
            </div>
          </div>
        </div>
      )}

      {cutin?.kind === 'kkuro' && (
        <div className="trick-banner" key={cutin.id} data-trick={cutin.trick}
          style={{'--accent':tricks[cutin.trick].color} as React.CSSProperties}>
          <img src={assetUrl('kkuro/'+cutin.trick+'.webp')} alt="꾸로" onError={e=>{
            e.currentTarget.onerror=null;
            if(!e.currentTarget.src.endsWith(KKURO_IMAGE))e.currentTarget.src=assetUrl(KKURO_IMAGE);
          }}/>
          <div className="trick-title"><small>꾸로의 괴롭힘　·　{cutin.hits.length}명</small>
            <strong>{tricks[cutin.trick].name}</strong>
          </div>
          <div className="trick-list" style={{gridTemplateColumns:'repeat('+Math.min(4,Math.ceil(cutin.hits.length/3))+',minmax(0,1fr))'}}>
            {cutin.hits.map(h=><span key={h.actor} className={'trick-tag '+h.effect}>
              <b style={{borderColor:defs[h.actor].color}}>{defs[h.actor].name}</b>
              <em>{h.partner===undefined?hitLabels[h.effect]:'↔ '+defs[h.partner].name}</em>
            </span>)}
          </div>
        </div>
      )}

      {cutin?.kind === 'ult' && <Signature key={cutin.id} def={defs[cutin.actor]} />}
      {!warning && !cutin && skillCard && <Signature key={skillCard.id} def={defs[skillCard.actor]} skill={skillCard.name} />}

      <aside className={ready?'rank-panel lineup-panel':'rank-panel'} style={{ borderImageSource: `url(${uiUrl('leaderboard')})` }}>
        <h2><span className="rp-title">{ready ? "출발 레인" : "실시간 순위"}</span> {!ready && leader && !finishedCount && <span key={leaderFlash} className="lead-flash">👑 {leader.name}</span>}</h2>
        <div className={n > 14 ? "rank-rows dense" : "rank-rows"} style={{ height: rowH * n }}>
          {pub.map((p) => {
            const d = CHAR_BY_ID[p.id];
            const gap = leader && !p.finished && leader.index !== p.index && !leader.finished ? leader.pos - p.pos : null;
            return (
              <div key={p.index} className={`rank-row${p.finished ? ' done' : ''}`}
                style={{ transform: `translateY(${(finishedCount || ready ? p.lane : p.rank - 1) * rowH}px)`, height: rowH - 6, borderColor: d.color }}>
                <span className={`rk rk${finishedCount || ready ? 0 : p.rank}`}>{ready ? p.lane+1 : finishedCount ? (p.finished ? "✓" : "·") : p.rank}</span>
                <Avatar art="profile" def={d} size={Math.min(52, rowH - 18)} />
                <div className="rk-info">
                  <div className="rk-name">
                    <span className="runner-label" title={p.name}>{p.name}</span>
                    <span className="rk-status">
                      {!p.finished && (casts.current.get(p.index) ?? 0)>time && <Emblem id={p.id} />}
                      {p.boosted && <UiImg name="lightning" className="st-ic" alt="가속" />}
                      {p.immune && <UiImg name="shield" className="st-ic" alt="면역" />}
                      {p.cheered && <UiImg name="heart" className="st-ic" alt="응원" />}
                      {p.confused && <UiImg name="question" className="st-ic" alt="혼란" />}
                      {(p.slowed || p.fallen) && <UiImg name="warning" className="st-ic" alt="감속" />}
                    </span>
                  </div>
                  <div className="rk-pos">
                    {ready ? "출발 준비" : p.finished ? `레인 ${p.lane+1} · 완주` : `${reversed ? `↩ ${race.physicalPos(p.pos).toFixed(1)}m 남음` : `${p.pos.toFixed(1)}m`}${gap !== null ? ` (-${gap.toFixed(1)}m)` : ''}`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      <section className="commentary">
        {/* 최신 중계: commentary_panel 카드 안에 동적 문장 (최대 2줄, 넘치면 말줄임) */}
        <div className="cm-card">
          <UiImg name="commentary" fallback={<div className="cm-card-fallback" />} />
          <div className={`cm-card-text ${comments[0]?.tone ?? ''}`} key={comments[0]?.id ?? 0}>
            {comments[0]?.text ?? '곧 경기가 시작됩니다!'}
          </div>
        </div>
        <div className="cm-side">
          <div className="cm-title"><UiImg name="ticker" className="cm-ticker" fallback={<>🎙️ 실시간 중계</>} /></div>
          <ul>
            {comments.slice(1).map((c) => {
              const framed = c.tone === 'event' || c.tone === 'ult'; // 주요 이벤트는 announcer 프레임으로 강조
              return (
                <li key={c.id} className={`cm ${c.tone}${framed ? ' framed' : ''}`}
                  style={framed ? { borderImageSource: `url(${uiUrl('announcer')})` } : undefined}>
                  <span className="cm-t">{c.t.toFixed(1)}s</span> {c.text}
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}
