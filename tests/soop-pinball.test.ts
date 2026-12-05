import { describe, expect, it } from 'vitest';
import { buildEntries, MAX_BALLS } from '../src/pinball/entries';
import { collectSoopEntry, defaultRules, editSoopParticipant, emptySoopEntries, type SoopEntryEvent } from '../src/pinball/soopEntries';

const chat: SoopEntryEvent = { type: 'chat', userId: 'viewer', name: '시청자', message: '참가' };
const balloon: SoopEntryEvent = { type: 'balloon', userId: 'viewer', name: '시청자', count: 6 };

describe('SOOP 핀볼 참가 공', () => {
  it('전체 채팅 기본값으로 ID별 최초 한 번만 공을 추가한다', () => {
    const first = collectSoopEntry(emptySoopEntries, chat, defaultRules, 0);
    const again = collectSoopEntry(first, { ...chat, userId: 'VIEWER', name: '새 닉네임' }, defaultRules, 0);
    expect(first.participants['soop:viewer'].count).toBe(1);
    expect(again).toBe(first);
  });

  it('설정한 문구가 일치할 때만 설정한 공 개수로 반복 참가한다', () => {
    const rules = { ...defaultRules, chatMode: 'phrase', chatRepeat: true, chatBalls: 3, phrase: '참가' } as const;
    expect(collectSoopEntry(emptySoopEntries, { ...chat, message: '참가합니다' }, rules, 0)).toBe(emptySoopEntries);
    const first = collectSoopEntry(emptySoopEntries, chat, rules, 0);
    const second = collectSoopEntry(first, { ...chat, message: ' 참가 ' }, rules, 0);
    expect(second.participants['soop:viewer'].count).toBe(6);
  });

  it('채팅과 누적 후원을 합산하며 개별 후원에서는 잔여 별풍선을 이월하지 않는다', () => {
    const cumulative = { ...defaultRules, balloonsPerBall: 10 };
    const individual = { ...cumulative, balloonMode: 'individual' } as const;
    const first = collectSoopEntry(emptySoopEntries, chat, defaultRules, 0);
    const accumulate = (rules: typeof defaultRules) => collectSoopEntry(
      collectSoopEntry(first, balloon, rules, 0), balloon, rules, 0,
    ).participants['soop:viewer'];
    expect(accumulate(cumulative)).toMatchObject({ count: 2, remainder: 2 });
    expect(accumulate(individual)).toMatchObject({ count: 1, remainder: 0 });
  });

  it('수동 입력을 포함해 최대 공 개수를 지키고 수집 참가 공을 기존 목록으로 전달한다', () => {
    const state = collectSoopEntry(emptySoopEntries, balloon, defaultRules, MAX_BALLS - 2);
    const row = state.participants['soop:viewer'];
    expect(row.count).toBe(2);
    expect(state.overflow).toBe(true);
    const result = buildEntries([row], '수동*498');
    expect(result.errors).toEqual([]);
    expect(result.balls).toHaveLength(MAX_BALLS);
    expect(editSoopParticipant(state, row.id, { count: 0 }).participants[row.id].count).toBe(0);
  });
});
