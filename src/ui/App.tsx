import type { Entry } from './roster';
import type { FinishPhoto } from '../game/finish';
import { isGuest } from '../game/guests';
import { lazy, Suspense, useMemo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CharId } from '../game/types';
import { randomSeed } from '../game/rng';
import type { Race } from '../game/sim/race';
import { type BgmName, initAudio, installAudioUnlock, playBgm, stopBgm } from './sound';
import { HomeScreen } from './HomeScreen';
import { SoundPanel } from './SoundPanel';
import { memberLines, type MemberPick } from '../pinball/memberEntries';
import { parseLines, type BallRecord, type BallSpec, type WinMode } from '../pinball/entries';
import { captureSources, removeBall, adjustCollected, type Sources } from '../pinball/reroll';
import { ROSTER_DRAFT, ROSTER_MAIN, ROSTER_WRITER, clearRosterBackups, emptySoopEntries, findRosterBackup, rosterHasData, rosterStamp, sameStamp, saveRoster, type Roster, type RosterBackup, type SoopEntries } from '../pinball/soopEntries';
import type { MapId } from '../pinball/maps';
import type { StadiumTheme } from '../game/images';

import type { DrawMode } from '../draw/stage';
import { CHARACTERS } from '../game/characters';

const Kart = lazy(() => import('../kart/Kart'));
const Survival = lazy(() => import('../survival/Survival'));
const SelectScreen = lazy(() => import('./SelectScreen').then((module) => ({ default: module.SelectScreen })));
const RaceScreen = lazy(() => import('./RaceScreen').then((module) => ({ default: module.RaceScreen })));
const ResultScreen = lazy(() => import('./ResultScreen').then((module) => ({ default: module.ResultScreen })));
const LadderScreen = lazy(() => import('./LadderScreen').then((module) => ({ default: module.LadderScreen })));
const PinballSetup = lazy(() => import('./PinballSetup').then((module) => ({ default: module.PinballSetup })));
const PinballScreen = lazy(() => import('./PinballScreen').then((module) => ({ default: module.PinballScreen })));
const PinballResult = lazy(() => import('./PinballResult').then((module) => ({ default: module.PinballResult })));
const SoopPanel = lazy(() => import('./SoopPinballPanel').then((module) => ({ default: module.SoopPinballPanel })));
const DrawGame = lazy(() => import('../draw/DrawGame').then((module) => ({ default: module.DrawGame })));
const allCharacters = CHARACTERS.map(({ id }) => id);

type Screen =
  | { kind: 'home' }
  | { kind: 'kart' }
  | { kind: 'ladder' }
  | { kind: 'draw'; mode: DrawMode }
  | { kind: 'pbSetup' }
  | { kind: 'pinball'; balls: BallSpec[]; sources: Sources; mode: WinMode; mapId: MapId; key: number; collectedAtStart: SoopEntries['participants'] }
  | { kind: 'pbResult'; balls: BallSpec[]; sources: Sources; mode: WinMode; mapId: MapId; records: BallRecord[]; collectedAtStart: SoopEntries['participants'] }
  | { kind: 'survivalSelect' }
  | { kind: 'survival'; seed: number }
  | { kind: 'select' }
  | { kind: 'race'; lineup: CharId[]; seed: number; key: number }
  | { kind: 'result'; race: Race; photo: FinishPhoto | null; lineup: CharId[] };

/** 1920×1080 기준 스테이지를 창 크기에 맞춰 비율 유지 스케일 */
function useStageScale(): number {
  const calc = () => Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  const [s, setS] = useState(calc);
  useEffect(() => {
    const on = () => setS(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return s;
}

function seedFromUrl(): number | null {
  const v = new URLSearchParams(location.search).get('seed');
  return v && /^\d+$/.test(v) ? Number(v) >>> 0 : null;
}

export function App() {
  const scale = useStageScale();
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const [soundOpen, setSoundOpen] = useState(false);
  // 명단을 저장할 탭: 브라우저 탭 잠금(Web Locks)을 가진 한 탭만. 다른 탭이 사용 중이면 잠금을 받을 때까지 신규 입력 제한
  // (잠금은 탭을 닫거나 브라우저가 비정상 종료되면 자동 해제 → 기다리던 탭이 최신 저장본을 다시 읽고 이어받음)
  const hasLocks = typeof navigator !== 'undefined' && !!navigator.locks;
  const [writerReady, setWriterReady] = useState(!hasLocks);
  const writerRef = useRef(!hasLocks);
  // 재접속 시 자동 복구하지 않음: 빈 상태로 시작하고, 저장된 이전 데이터는 '이전 데이터 복구하기'로만 적용
  const [backup, setBackup] = useState<RosterBackup | null>(() => findRosterBackup(!hasLocks));
  // 자동 저장 칸: 백업이 있고 아직 복구·새로 시작을 고르지 않았으면 임시 칸 → 백업은 그대로 보존
  const [saveKey, setSaveKey] = useState(() => (backup ? ROSTER_DRAFT : ROSTER_MAIN));
  // 여러 탭: 백업 칸은 마지막으로 확인한 버전일 때만 기록. 다른 탭이 그 사이 저장했으면 이 탭은 저장 중단(새로고침 안내)
  const [tabId] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  const seenMain = useRef(rosterStamp(ROSTER_MAIN));
  const [readOnly, setReadOnly] = useState(false);
  const blocked = useRef(false);
  useEffect(() => {
    if (!hasLocks) return;
    const abort = new AbortController();
    let release = () => {};
    navigator.locks.request(ROSTER_WRITER, { signal: abort.signal }, () => new Promise<void>((done) => {
      release = done;
      const latest = findRosterBackup(true); // 다른 탭이 남긴 최신 저장본 기준으로 다시 시작
      seenMain.current = rosterStamp(ROSTER_MAIN);
      setBackup(latest);
      setSaveKey(latest ? ROSTER_DRAFT : ROSTER_MAIN);
      blocked.current = false; setReadOnly(false); // 기다리는 동안은 만든 데이터가 없으므로 최신 저장본 기준으로 새로 시작
      writerRef.current = true;
      setWriterReady(true);
    })).catch(() => { /* 탭 종료로 요청 취소 */ });
    return () => { abort.abort(); release(); };
  }, [hasLocks]);
  // 보조: 잠금이 없는 브라우저에서 다른 탭이 백업 칸을 바꾸면 즉시 저장 중단
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (writerRef.current && (e.key === ROSTER_MAIN || e.key === null) && !sameStamp(rosterStamp(ROSTER_MAIN), seenMain.current)) { blocked.current = true; setReadOnly(true); }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const writeMain = (roster: Roster): boolean => {
    if (blocked.current || !sameStamp(rosterStamp(ROSTER_MAIN), seenMain.current)) { blocked.current = true; setReadOnly(true); return false; }
    saveRoster(roster, ROSTER_MAIN, tabId);
    seenMain.current = rosterStamp(ROSTER_MAIN);
    return true;
  };
  const [initial] = useState<Roster>(() => ({ entries: emptySoopEntries, text: '', picks: {} }));
  const [pbText, setPbText] = useState(initial.text);
  const [soopEntries, setSoopEntries] = useState(initial.entries);
  const [saveFailed, setSaveFailed] = useState(false);
  const [soopSlot, setSoopSlot] = useState<HTMLDivElement | null>(null);
  const [manualCount, setManualCount] = useState(0);
  const [showSoopPanel, setShowSoopPanel] = useState(false);
  const connectSoopSlot = useCallback((node: HTMLDivElement | null) => {
    setSoopSlot(node);
    if (node) setShowSoopPanel(true);
  }, []);
  const [pbUndo, setPbUndo] = useState<(() => void) | null>(null);
  const [pbMode, setPbMode] = useState<WinMode>('first');
  const [pbPicks, setPbPicks] = useState<MemberPick>(initial.picks);
  const previous = useRef(initial);
  useLayoutEffect(() => {
    const last = previous.current;
    if (pbText === last.text && pbPicks === last.picks && soopEntries === last.entries) return;
    previous.current = { entries: soopEntries, text: pbText, picks: pbPicks };
    if (blocked.current || !writerReady) return; // 다른 탭에서 사용·변경 중 → 이 탭은 저장하지 않음
    try {
      const now = { entries: soopEntries, text: pbText, picks: pbPicks };
      if (saveKey === ROSTER_MAIN) writeMain(now); else saveRoster(now, saveKey, tabId);
      setSaveFailed(false);
    } catch { setSaveFailed(true); }
  }, [pbText, pbPicks, soopEntries, saveKey, writerReady]); // eslint-disable-line react-hooks/exhaustive-deps
  // 이전 데이터 복구: 참가자·수정/추가 명단·공 개수·대기 후원만 적용 (SOOP 연결·타이머는 건드리지 않음)
  const restoreBackup = () => {
    if (!backup) return;
    if (rosterHasData({ entries: soopEntries, text: pbText, picks: pbPicks }) &&
        !window.confirm('지금 입력한 명단을 이전 데이터로 바꿀까요?')) return;
    setSoopEntries(backup.roster.entries);
    setPbText(backup.roster.text);
    setPbPicks(backup.roster.picks);
    setBackup(null);
    // 복구 후부터는 백업 칸에 저장 → 다시 종료·재접속하면 최신 데이터가 복구 대상
    try { if (writeMain(backup.roster)) clearRosterBackups([ROSTER_DRAFT]); } catch { setSaveFailed(true); }
    previous.current = backup.roster;
    setSaveKey(ROSTER_MAIN);
  };
  // 새로 시작하기: 이전 백업 삭제 여부 확인 (취소하면 백업·복구 버튼 유지)
  const startFresh = () => {
    if (blocked.current || !sameStamp(rosterStamp(ROSTER_MAIN), seenMain.current)) {
      blocked.current = true; setReadOnly(true);
      window.alert('다른 탭에서 명단이 변경돼 이 탭에서는 이전 데이터를 삭제할 수 없어요. 새로고침 후 다시 확인하세요.');
      return;
    }
    if (!window.confirm('저장된 이전 데이터를 삭제하고 새로 시작할까요?\n삭제한 데이터는 복구할 수 없어요.')) return;
    clearRosterBackups();
    seenMain.current = null;
    const now = { entries: soopEntries, text: pbText, picks: pbPicks };
    if (rosterHasData(now)) try { writeMain(now); } catch { setSaveFailed(true); }
    setSaveKey(ROSTER_MAIN);
    setBackup(null);
  };
  const backupInfo = useMemo(() => {
    if (!backup) return null;
    const { entries, text, picks } = backup.roster;
    const rows = Object.values(entries.participants);
    const lines = [...memberLines(picks).lines, ...parseLines(text).lines];
    return {
      savedAt: backup.savedAt,
      people: rows.length + lines.length,
      balls: rows.reduce((s, r) => s + r.count, 0) + lines.reduce((s, r) => s + r.count, 0),
      pending: Object.values(entries.donors).filter((d) => d.pendingBalls > 0).length,
    };
  }, [backup]);
  const [pbMap, setPbMap] = useState<MapId>('basic'); // 기본: 기본 핀볼
  useEffect(installAudioUnlock, []);
  // 화면별 BGM: 메인·선택=main(유지), 경기=race, 시상식=victory
  useEffect(() => {
    const map: Record<Screen['kind'], BgmName> = { kart:'race', survivalSelect:'main', survival:'race', home: 'main', ladder: 'main', draw: 'main', select: 'main', race: 'race', result: 'race', pbSetup: 'main', pinball: 'race', pbResult: 'victory' };
    // RaceScreen controls its track through the photo finish.
    if (screen.kind === 'kart') stopBgm(); // 카트는 전용 BGM 사용
    else if (screen.kind !== 'race' && screen.kind !== 'result') playBgm(map[screen.kind]);
  }, [screen.kind]);
  const [survivors,setSurvivors] = useState<Entry[]>([]);
  const [lastLineup, setLastLineup] = useState<CharId[]>();
  const [raceGuests, setRaceGuests] = useState<CharId[]>([]);
  const [theme, setTheme] = useState<StadiumTheme>('day'); // 기본: 낮 경기장

  const start = (lineup: CharId[]) => {
    initAudio();
    setLastLineup(lineup.filter(id => !isGuest(id)));
    setRaceGuests(lineup.filter(isGuest));
    setScreen({ kind: 'race', lineup, seed: seedFromUrl() ?? randomSeed(), key: Date.now() });
  };

  function rerollPinball(id: string) {
    if (screen.kind !== 'pbResult' || screen.balls.length <= 1) return;
    const change = removeBall(screen.sources, id, pbPicks, pbText, soopEntries);
    if (!change) {
      window.alert('수집 목록이 변경됐어요. 참가자를 다시 확인해 주세요.');
      return;
    }
    setPbUndo(() => () => {
      setSoopEntries(current => adjustCollected(current, change.source, 1));
      setPbPicks(pbPicks);
      setPbText(pbText);
      setScreen(screen);
      setPbUndo(null);
    });
    const updated = adjustCollected(soopEntries, change.source, -1);
    setSoopEntries(current => current === soopEntries ? updated : adjustCollected(current, change.source, -1));
    setPbPicks(change.picks);
    setPbText(change.text);
    setScreen({kind:'pinball', balls:screen.balls.filter(ball => ball.id !== id),
      mode:screen.mode, mapId:screen.mapId, key:Date.now(), sources:change.sources,
      collectedAtStart:screen.collectedAtStart === soopEntries.participants ? updated.participants : screen.collectedAtStart});
  }

  // The setup component unmounts during a race, but collection keeps running.
  const reserved = useMemo(() => {
    if (screen.kind !== 'pinball' && screen.kind !== 'pbResult') return manualCount;
    return [...memberLines(pbPicks).lines, ...parseLines(pbText).lines]
      .reduce((sum, row) => sum + row.count, 0);
  }, [screen.kind, manualCount, pbPicks, pbText]);
  const soopInput = { soopEntries, setSoopEntries, onSoopSlot: connectSoopSlot, onManualCount: setManualCount };
  const loading = <div className="draw-loading" role="status">화면 준비 중…</div>;
  return (
    <>
      <Suspense fallback={null}>
        {showSoopPanel && <SoopPanel saveFailed={saveFailed} readOnly={readOnly || !writerReady} locked={readOnly || !writerReady} entries={soopEntries} setEntries={setSoopEntries} manualBalls={reserved} slot={soopSlot} />}
      </Suspense>
      {screen.kind === 'draw' ? (
        <Suspense fallback={loading}>
          <DrawGame {...soopInput} mode={screen.mode} selected={lastLineup ?? allCharacters} onSelect={setLastLineup}
            onHome={() => setScreen({ kind: 'home' })} />
        </Suspense>
      ) : (
    <div className="viewport">
      <div className="stage" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        {screen.kind === 'home' && (
          <HomeScreen onKart={() => setScreen({kind:'kart'})} onSurvival={() => setScreen({kind:'survivalSelect'})} onRun100={() => setScreen({ kind: 'select' })} onPinball={() => setScreen({ kind: 'pbSetup' })} onLadder={() => setScreen({ kind: 'ladder' })} onDraw={(mode) => setScreen({ kind: 'draw', mode })} onSettings={() => setSoundOpen(true)} />
        )}
        <Suspense fallback={<div className="draw-loading" role="status">화면 준비 중…</div>}>
        {screen.kind === 'kart' && <Kart home={() => setScreen({kind:'home'})} sound={() => setSoundOpen(true)} />}
        {screen.kind === 'ladder' && <LadderScreen onHome={() => setScreen({ kind: 'home' })} />}
        {screen.kind === 'pbSetup' && (
          <PinballSetup saveFailed={saveFailed} readOnly={readOnly || !writerReady} locked={readOnly || !writerReady || !!backup} backup={writerReady ? backupInfo : null} onRestore={restoreBackup} onFreshStart={startFresh} {...soopInput} text={pbText} onText={setPbText} picks={pbPicks} onPicks={setPbPicks} mapId={pbMap} onMap={setPbMap} mode={pbMode} onMode={setPbMode} onHome={() => setScreen({ kind: 'home' })}
            onStart={(balls) => {
              setPbUndo(null);
              setScreen({ kind: 'pinball', balls, sources:captureSources(balls, pbPicks, soopEntries, pbText),
                mode: pbMode, mapId: pbMap, key: Date.now(), collectedAtStart: soopEntries.participants });
            }} />
        )}
        {screen.kind === 'pinball' && (
          <PinballScreen onUndo={pbUndo} key={screen.key} stageScale={scale} balls={screen.balls} mode={screen.mode} mapId={screen.mapId} onHome={() => setScreen({ kind: 'home' })} onSettings={() => setSoundOpen(true)}
            onDone={(records) => setScreen({ kind: 'pbResult', balls: screen.balls, sources:screen.sources, mode: screen.mode, mapId: screen.mapId, records, collectedAtStart: screen.collectedAtStart })} />
        )}
        {screen.kind === 'pbResult' && (
          <PinballResult onReroll={rerollPinball} onUndo={pbUndo} records={screen.records} mode={screen.mode} mapId={screen.mapId}
            onReplay={() => { setPbUndo(null); setScreen(screen.collectedAtStart !== soopEntries.participants ? { kind: 'pbSetup' } : {
              kind: 'pinball', balls: screen.balls, sources:screen.sources, mode: screen.mode, mapId: screen.mapId, key: Date.now(), collectedAtStart: screen.collectedAtStart,
            }); }}
            onSetup={() => setScreen({ kind: 'pbSetup' })} onHome={() => setScreen({ kind: 'home' })} />
        )}
        {screen.kind === 'survivalSelect' && <SelectScreen survival initial={[]} survivalEntries={survivors} theme={theme} onTheme={()=>{}}
          onStart={(_,entries)=>{initAudio();setSurvivors(entries);setScreen({kind:'survival',seed:randomSeed()});}}
          onHome={()=>setScreen({kind:'home'})}/>}
        {screen.kind === 'survival' && <Survival key={screen.seed} entries={survivors} seed={screen.seed}
          replay={()=>setScreen({kind:'survival',seed:randomSeed()})}
          edit={()=>setScreen({kind:'survivalSelect'})} home={()=>setScreen({kind:'home'})}
          settings={()=>setSoundOpen(true)} soundOpen={soundOpen}/>}
        {screen.kind === 'select' && (
          <SelectScreen initial={[...(lastLineup ?? []).slice(0, 20 - raceGuests.length), ...raceGuests]} onStart={start} theme={theme} onTheme={setTheme} onHome={() => setScreen({ kind: 'home' })} />
        )}
        {screen.kind === 'race' && (
          <RaceScreen
            key={screen.key}
            lineup={screen.lineup}
            seed={screen.seed}
            theme={theme}
            onSettings={() => setSoundOpen(true)}
            onExit={() => setScreen({ kind: 'select' })}
            onDone={(race, photo) => setScreen({ kind: 'result', race, photo, lineup: screen.lineup })}
          />
        )}
        {screen.kind === 'result' && (
          <ResultScreen
            race={screen.race} photo={screen.photo}
            onReplay={() => start(screen.lineup)}
            onMenu={() => setScreen({ kind: 'select' })}
            onHome={() => setScreen({ kind: 'home' })}
          />
        )}
        </Suspense>
        {soundOpen && <SoundPanel onClose={() => setSoundOpen(false)} />}
      </div>
    </div>
      )}
    </>
  );
}
