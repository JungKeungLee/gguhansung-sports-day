import { expect, it, vi } from 'vitest';
import { buildEntries } from '../src/pinball/entries';
import { captureSources, removeBall, adjustCollected } from '../src/pinball/reroll';
import { emptySoopEntries, collectSoopEvent, restoreRoster, saveRoster } from '../src/pinball/soopEntries';

const picks = {yappu:{on:true,count:'1'}};
const row = {name:'야뿌', id:'one', userId:'viewer', count:2};
const entries = {...emptySoopEntries, participants:{one:row, two:{...row,id:'two',userId:'other'}}};
const text = '야뿌,야뿌*3\n다음*2';
const balls = buildEntries([{name:'야뿌',count:5}], text).balls;
const sources = captureSources(balls, picks, entries, text);

it('동명 멤버의 마지막 공만 해제한다', () => {
  const result = removeBall(sources,'ball-1',picks,text,entries)!;
  expect(result.picks.yappu?.on).toBe(false);
  expect(result.text).toBe(text);
  expect(adjustCollected(entries,result.source,-1)).toBe(entries);
});
it('동명 SOOP 참가자는 ID로 구분하고 되돌릴 때 새 후원을 보존한다', () => {
  const result = removeBall(sources,'ball-4',picks,text,entries)!;
  const reduced = adjustCollected(entries,result.source,-1);
  expect(reduced.participants.one.count).toBe(2);
  expect(reduced.participants.two.count).toBe(1);
  const more = {...reduced,participants:{...reduced.participants,two:{...entries.participants.two,count:4}}};
  expect(adjustCollected(more,result.source,1).participants.two.count).toBe(5);
  expect(removeBall(sources,'ball-4',picks,text,emptySoopEntries)).toBeNull();
});
it('직접 입력의 앞 행을 삭제해도 다음 리롤은 올바른 행에서 차감한다', () => {
  const first = removeBall(sources,'ball-6',picks,text,entries)!;
  expect(first.text).toBe('야뿌*3\n다음*2');
  expect(removeBall(first.sources,'ball-6',picks,first.text,entries)).toBeNull();
  const second = removeBall(first.sources,'ball-8',picks,first.text,entries)!;
  expect(second.text).toBe('야뿌*2\n다음*2');
  expect(second.sources.size).toBe(balls.length-2);
  expect(sources.size).toBe(balls.length);
});

it('저장된 구버전 명단을 읽고 후원 대기·잔여량과 편집한 명단을 함께 복원한다', () => {
  const old = {...row, id: JSON.stringify(['channel','viewer','야뿌'])};
  let raw = JSON.stringify([old]);
  vi.stubGlobal('localStorage', {getItem:()=>raw, setItem:(_:string, value:string)=>{raw=value;}});
  try {
    const rules = {balloonMode:'cumulative' as const, balloonsPerBall:5};
    const sender = {channelId:'channel',userId:'fan'};
    const pending = collectSoopEvent(restoreRoster().entries,
      {...sender,type:'donation',count:13},rules,0);
    saveRoster({entries:pending,text,picks});
    const restored = restoreRoster();
    expect(restored).toEqual({entries:pending,text,picks});
    const named = collectSoopEvent(restored.entries,{...sender,type:'chat',message:'야뿌'},rules,0);
    const id = JSON.stringify(['channel','fan','야뿌']);
    expect(named.participants[id].count).toBe(2);
    const more = collectSoopEvent(named,{...sender,type:'donation',count:2},rules,0);
    const increased = collectSoopEvent(more,{...sender,type:'chat',message:'야뿌'},rules,0);
    const ids = captureSources(balls,picks,named,text);
    const result = removeBall(ids,'ball-4',picks,text,increased)!;
    saveRoster({entries:adjustCollected(increased,result.source,-1),text:result.text,picks:result.picks});
    expect(restoreRoster().entries.participants[id].count).toBe(2);
    expect(restoreRoster().entries.participants[old.id]).toEqual(old);
    expect(restoreRoster().text).toBe(text);
    saveRoster({entries:emptySoopEntries,text:'',picks:{}});
    expect(restoreRoster()).toEqual({entries:emptySoopEntries,text:'',picks:{}});
  } finally { vi.unstubAllGlobals(); }
});

function memoryStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
  return store;
}

it('수동 복구: 재접속·종료 반복과 복구 전 신규 입력에도 백업 보존, 복구 후에는 최신 데이터가 백업', async () => {
  const { findRosterBackup, ROSTER_MAIN, ROSTER_DRAFT, rosterHasData } = await import('../src/pinball/soopEntries');
  const store = memoryStorage();
  try {
    // App 규칙과 같은 접속 1회: 백업이 있으면 임시 칸, 없거나 복구/새로 시작 후에는 백업 칸에 저장
    const session = (edit: string | null, restore = false) => {
      const backup = findRosterBackup();
      let key = backup ? ROSTER_DRAFT : ROSTER_MAIN;
      let roster = { entries: emptySoopEntries, text: '', picks: {} };
      if (restore && backup) { roster = backup.roster; saveRoster(roster, ROSTER_MAIN); store.delete(ROSTER_DRAFT); key = ROSTER_MAIN; }
      if (edit !== null) { roster = { ...roster, text: roster.text ? `${roster.text}\n${edit}` : edit }; saveRoster(roster, key); }
      return backup;
    };
    expect(session('원본*2')).toBeNull();            // 최초 접속: 백업 없음 → 바로 백업 칸
    const original = store.get(ROSTER_MAIN);
    for (let k = 0; k < 3; k++) expect(session(null)!.roster.text).toBe('원본*2'); // 재접속·종료 반복
    session('신규참가자');                               // 복구 전 신규 입력 후 종료
    session('또신규');
    expect(store.get(ROSTER_MAIN)).toBe(original);
    expect(findRosterBackup()!.roster.text).toBe('원본*2');
    session('복구후추가', true);                         // 복구 후 진행 → 종료
    expect(findRosterBackup()!.roster.text).toBe('원본*2\n복구후추가'); // 재접속 시 최신 데이터
    expect(store.has(ROSTER_DRAFT)).toBe(false);
    // 이전 버전에서 임시 칸에만 남은 데이터 → 백업 칸으로 옮겨 보호
    store.clear(); store.set(ROSTER_DRAFT, JSON.stringify({ rows: [], donors: [], text: '임시만*1', picks: {} }));
    expect(findRosterBackup(false)!.roster.text).toBe('임시만*1');      // 저장 탭이 아니면(다른 탭 사용 중) 읽기만
    expect(store.has(ROSTER_MAIN) || !store.has(ROSTER_DRAFT)).toBe(false);
    expect(findRosterBackup()!.roster.text).toBe('임시만*1');
    expect(store.has(ROSTER_MAIN) && !store.has(ROSTER_DRAFT)).toBe(true);
    expect(rosterHasData({ entries: emptySoopEntries, text: ' ', picks: {} })).toBe(false);
  } finally { vi.unstubAllGlobals(); }
});

it('수동 복구: 대기 후원 포함 복원, 손상·저장 시간 없음·저장소 오류 예외 처리, 새로 시작은 전체 삭제', async () => {
  const { findRosterBackup, clearRosterBackups, ROSTER_MAIN } = await import('../src/pinball/soopEntries');
  const store = memoryStorage();
  try {
    const sid = JSON.stringify(['channel', 'viewer', '야뿌']); // 실제 SOOP 참가자 ID 형식
    const base = { ...emptySoopEntries, participants: { [sid]: { id: sid, userId: 'viewer', name: '야뿌', count: 3 } } };
    const rules = { balloonMode: 'cumulative' as const, balloonsPerBall: 5 };
    const pending = collectSoopEvent(base, { channelId: 'channel', userId: 'fan', type: 'donation', count: 13 }, rules, 0);
    saveRoster({ entries: pending, text, picks }, ROSTER_MAIN);
    const b = findRosterBackup()!;
    expect(b.roster).toEqual({ entries: pending, text, picks });
    expect(Object.values(b.roster.entries.donors).some((d) => d.pendingBalls === 2 && d.remainder === 3)).toBe(true);
    expect(typeof b.savedAt).toBe('number');
    const raw = JSON.parse(store.get(ROSTER_MAIN)!);
    for (const bad of [undefined, 'x', -5, Infinity]) {           // 저장 시간 없음·손상 → null (데이터는 그대로 복구)
      store.set(ROSTER_MAIN, JSON.stringify({ ...raw, savedAt: bad }));
      expect(findRosterBackup()!.savedAt).toBeNull();
    }
    for (const broken of ['{', 'null', '"text"', '{"rows":"x"}', '[1,2]']) { // 손상된 데이터 → 복구 대상 없음 (예외 없음)
      store.set(ROSTER_MAIN, broken);
      expect(findRosterBackup()).toBeNull();
    }
    clearRosterBackups();
    expect(store.size).toBe(0);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } });
    expect(findRosterBackup()).toBeNull();
    expect(() => clearRosterBackups()).not.toThrow();
  } finally { vi.unstubAllGlobals(); }
});

it('여러 탭: 마지막으로 확인한 버전일 때만 백업 칸에 기록 → 다른 탭 저장을 덮어쓰지 않음', async () => {
  const { rosterStamp, sameStamp, ROSTER_MAIN } = await import('../src/pinball/soopEntries');
  memoryStorage();
  try {
    const save = (tab: string, seen: ReturnType<typeof rosterStamp>, t: string) => {
      if (!sameStamp(rosterStamp(ROSTER_MAIN), seen)) return null; // App.writeMain 규칙
      saveRoster({ entries: emptySoopEntries, text: t, picks: {} }, ROSTER_MAIN, tab);
      return rosterStamp(ROSTER_MAIN);
    };
    let seenA = rosterStamp(ROSTER_MAIN), seenB = rosterStamp(ROSTER_MAIN); // 두 탭이 같은 상태에서 시작
    seenA = save('A', seenA, 'A1')!;
    expect(save('B', seenB, 'B1')).toBeNull();                 // B는 A의 저장 이후 버전을 못 봤음 → 거부
    expect(JSON.parse(localStorage.getItem(ROSTER_MAIN)!).text).toBe('A1');
    seenA = save('A', seenA, 'A2')!;                           // A는 계속 저장
    expect(seenA.by).toBe('A');
    seenB = rosterStamp(ROSTER_MAIN);                           // 새로고침한 B: 최신 버전 확인 후에는 저장 가능
    expect(save('B', seenB, 'B2')).not.toBeNull();
    expect(save('A', seenA, 'A3')).toBeNull();                 // 이제 A가 거부 (같은 밀리초여도 탭 ID로 구분)
    expect(sameStamp(null, null) && !sameStamp(null, { at: 1, by: 'A' })).toBe(true);
  } finally { vi.unstubAllGlobals(); }
});
