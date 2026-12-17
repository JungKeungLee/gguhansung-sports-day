import { describe, expect, it } from 'vitest';
import { buildEntries, MAX_BALLS } from '../src/pinball/entries';
import { clearBalloonRemainders, clearPendingNames, collectSoopEvent, defaultRules, editSoopParticipant, emptySoopEntries, type SoopEvent } from '../src/pinball/soopEntries';

const donation = { type: 'donation', channelId: 'streamer', userId: 'viewer', count: 100 } as const;
const chat = { type: 'chat', channelId: 'streamer', userId: 'viewer(2)', message: '배틀그라운드' } as const;
const rules = { ...defaultRules, balloonsPerBall: 10 };

describe('SOOP 핀볼 참가 공', () => {
  it.each(['cumulative', 'individual'] as const)('%s: 후원 100개와 다음 채팅을 공 10개로 등록한다', (balloonMode) => {
    const settings = { ...rules, balloonMode };
    const pending = collectSoopEvent(emptySoopEntries, donation, settings, 0);
    expect(Object.values(pending.participants)).toEqual([]);
    const state = collectSoopEvent(pending, chat, settings, 0);
    expect(Object.values(state.participants)).toMatchObject([{ name: '배틀그라운드', count: 10 }]);
    expect(collectSoopEvent(state, { ...chat, message: '두번째 채팅' }, settings, 0)).toBe(state);
  });

  it('후원 전 채팅, 다른 사용자, 다른 방송, 잘못된 이름을 무시한다', () => {
    expect(collectSoopEvent(emptySoopEntries, chat, rules, 0)).toBe(emptySoopEntries);
    const pending = collectSoopEvent(emptySoopEntries, donation, rules, 0);
    const ignored: SoopEvent[] = [
      { ...chat, userId: 'someone' },
      { ...chat, channelId: 'other' },
      { ...chat, message: '게임*100' },
      { ...chat, message: 'a'.repeat(13) },
    ];
    for (const event of ignored) expect(collectSoopEvent(pending, event, rules, 0)).toBe(pending);
    const stopped = clearPendingNames(pending);
    expect(collectSoopEvent(stopped, chat, rules, 0)).toBe(stopped);
  });

  it('한글과 이모지를 보존하고 깨진 문자는 다음 채팅을 기다린다', () => {
    const pending = collectSoopEvent(emptySoopEntries, donation, rules, 0);
    expect(collectSoopEvent(pending, { ...chat, message: '깨\uFFFD짐' }, rules, 0)).toBe(pending);
    const state = collectSoopEvent(pending, { ...chat, message: '한글🎱'.normalize('NFD') }, rules, 0);
    expect(Object.values(state.participants)).toMatchObject([{ name: '한글🎱', count: 10 }]);
  });

  it('누적 모드에서 사용자의 6개와 6개를 모아 다음 이름에 공 하나를 배정한다', () => {
    const first = collectSoopEvent(emptySoopEntries, { ...donation, count: 6 }, rules, 0);
    expect(collectSoopEvent(first, chat, rules, 0)).toBe(first);
    const second = collectSoopEvent(first, { ...donation, count: 6 }, rules, 0);
    expect(Object.values(collectSoopEvent(second, chat, rules, 0).participants)).toMatchObject([{ count: 1 }]);
  });

  it('개별 후원에서는 다른 후원의 잔여 별풍선을 합산하지 않는다', () => {
    const settings = { ...rules, balloonMode: 'individual' } as const;
    const first = collectSoopEvent(emptySoopEntries, { ...donation, count: 6 }, settings, 0);
    const second = collectSoopEvent(first, { ...donation, count: 6 }, settings, 0);
    expect(collectSoopEvent(second, chat, settings, 0)).toBe(second);
  });

  it('후원자가 새 닉네임으로 다음 후원을 등록할 수 있다', () => {
    const pending = collectSoopEvent(emptySoopEntries, donation, rules, 0);
    const entered = collectSoopEvent(pending, chat, rules, 0);
    const next = collectSoopEvent(entered, { ...donation, count: 10 }, rules, 0);
    const state = collectSoopEvent(next, { ...chat, message: '오버워치' }, rules, 0);
    expect(Object.values(state.participants)).toMatchObject([
      { name: '배틀그라운드', count: 10 },
      { name: '오버워치', count: 1 },
    ]);
  });

  it('채팅 등록 시 수동 입력을 포함해 최대 공 개수를 지킨다', () => {
    const pending = collectSoopEvent(emptySoopEntries, donation, rules, 0);
    const state = collectSoopEvent(pending, chat, rules, MAX_BALLS - 2);
    const [row] = Object.values(state.participants);
    expect(row.count).toBe(2);
    expect(state.overflow).toBe(true);
    const result = buildEntries([row], `수동*${MAX_BALLS - 2}`);
    expect(result.errors).toEqual([]);
    expect(result.balls).toHaveLength(MAX_BALLS);
    expect(editSoopParticipant(state, row.id, { count: 0 }).participants[row.id].count).toBe(0);
  });
});

describe('라이브 애드벌룬 참가', () => {
  const ad = { ...donation, type: 'adBalloon', count: 3 } as const;
  const settings = { ...rules, adBalloonsPerBall: 5 };
  it('기본 설정에서는 수집하지 않는다', () => {
    expect(collectSoopEvent(emptySoopEntries, ad, rules, 0)).toBe(emptySoopEntries);
  });
  it('잔여량은 분리하고 같은 방송의 첫 채팅에 두 종류의 공을 등록한다', () => {
    let state = collectSoopEvent(emptySoopEntries, ad, settings, 0);
    state = collectSoopEvent(state, { ...donation, count: 8 }, settings, 0);
    expect(collectSoopEvent(state, chat, settings, 0)).toBe(state);
    state = collectSoopEvent(state, ad, settings, 0);
    state = collectSoopEvent(state, { ...donation, count: 2 }, settings, 0);
    expect(collectSoopEvent(state, { ...chat, channelId: 'other' }, settings, 0)).toBe(state);
    const result = collectSoopEvent(state, chat, settings, 0);
    expect(Object.values(result.participants)[0]).toMatchObject({ count: 2, name: chat.message });
    expect(collectSoopEvent(result, chat, settings, 0)).toBe(result);
  });
  it('개별 후원은 잔여량을 누적하지 않는다', () => {
    const single = { ...settings, balloonMode: 'individual' } as const;
    const first = collectSoopEvent(emptySoopEntries, ad, single, 0);
    const second = collectSoopEvent(first, ad, single, 0);
    expect(collectSoopEvent(second, chat, single, 0)).toBe(second);
  });
  it('애드벌룬 기준 변경 시 별풍선 누적분을 보존한다', () => {
    const first = collectSoopEvent(emptySoopEntries, ad, settings, 0);
    const state = collectSoopEvent(first, { ...donation, count: 8 }, settings, 0);
    expect(Object.values(clearBalloonRemainders(state, 'ad').donors)[0]).toMatchObject({ remainder: 8, adRemainder: 0 });
  });
});
