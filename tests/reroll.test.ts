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
