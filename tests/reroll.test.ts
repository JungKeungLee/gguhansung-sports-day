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

it('수동 복구: 최근 저장본만 백업으로 제시, 새 접속 저장은 다른 칸 → 백업 보존, 새로 시작은 전체 삭제', async () => {
  const { findRosterBackup, clearRosterBackups, rosterHasData, ROSTER_SLOTS } = await import('../src/pinball/soopEntries');
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
  try {
    expect(findRosterBackup()).toBeNull(); // 최초 접속: 저장 데이터 없음 → 복구 버튼 없음
    const rules = { balloonMode: 'cumulative' as const, balloonsPerBall: 5 };
    const sid = JSON.stringify(['channel', 'viewer', '야뿌']); // 실제 SOOP 참가자 ID 형식
    const base = { ...emptySoopEntries, participants: { [sid]: { id: sid, userId: 'viewer', name: '야뿌', count: 3 } } };
    const pending = collectSoopEvent(base, { channelId: 'channel', userId: 'fan', type: 'donation', count: 13 }, rules, 0);
    const old = { entries: pending, text, picks };
    saveRoster(old, ROSTER_SLOTS[0]);
    const b = findRosterBackup()!;
    expect(b.slot).toBe(0);
    expect(typeof b.savedAt).toBe('number');
    expect(b.roster).toEqual(old); // 수정·추가 명단, 공 개수, 대기 후원(pendingBalls·remainder) 그대로
    expect(Object.values(b.roster.entries.donors).some((d) => d.pendingBalls === 2 && d.remainder === 3)).toBe(true);
    // 새 접속: 다른 칸에 빈 데이터·새 진행 데이터를 저장해도 백업 칸은 그대로
    const other = ROSTER_SLOTS[1 - b.slot];
    const before = store.get(ROSTER_SLOTS[b.slot]);
    saveRoster({ entries: emptySoopEntries, text: '', picks: {} }, other);
    expect(findRosterBackup()!.slot).toBe(0); // 빈 데이터는 백업 후보가 아님
    saveRoster({ entries: emptySoopEntries, text: '새참가자*2', picks: {} }, other);
    expect(store.get(ROSTER_SLOTS[b.slot])).toBe(before);
    expect(rosterHasData({ entries: emptySoopEntries, text: ' ', picks: {} })).toBe(false);
    // 새로 시작하기(확인 후): 두 칸 모두 삭제
    clearRosterBackups();
    expect(findRosterBackup()).toBeNull();
  } finally { vi.unstubAllGlobals(); }
});
