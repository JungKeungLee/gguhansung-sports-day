import { describe, expect, it } from 'vitest';
import { buildEntries, MAX_BALLS } from '../src/pinball/entries';
import { collectSoopDonation, defaultRules, editSoopParticipant, emptySoopEntries } from '../src/pinball/soopEntries';

const donation = { userId: 'viewer', name: '시청자', count: 6 };
const rules = { ...defaultRules, balloonsPerBall: 10 };

describe('SOOP 핀볼 참가 공', () => {
  it.each(['cumulative', 'individual'] as const)('%s 설정에서 별풍선 100개는 공 10개를 추가한다', (balloonMode) => {
    const state = collectSoopDonation(emptySoopEntries, { ...donation, count: 100 }, { ...rules, balloonMode }, 0);
    expect(state.participants['soop:viewer']).toMatchObject({ count: 10, remainder: 0 });
  });

  it('사용자별 누적 후원에서는 잔여 별풍선을 더해 공으로 바꾼다', () => {
    const first = collectSoopDonation(emptySoopEntries, donation, rules, 0);
    const second = collectSoopDonation(first, { ...donation, userId: 'VIEWER' }, rules, 0);
    expect(first.participants['soop:viewer']).toMatchObject({ count: 0, remainder: 6 });
    expect(second.participants['soop:viewer']).toMatchObject({ count: 1, remainder: 2 });
  });

  it('개별 후원에서는 다른 후원의 잔여 별풍선을 합산하지 않는다', () => {
    const individual = { ...rules, balloonMode: 'individual' } as const;
    const first = collectSoopDonation(emptySoopEntries, donation, individual, 0);
    const second = collectSoopDonation(first, donation, individual, 0);
    expect(second.participants['soop:viewer']).toMatchObject({ count: 0, remainder: 0 });
  });

  it('수동 입력을 포함해 최대 공 개수를 지킨다', () => {
    const state = collectSoopDonation(emptySoopEntries, donation, defaultRules, MAX_BALLS - 2);
    const row = state.participants['soop:viewer'];
    expect(row.count).toBe(2);
    expect(state.overflow).toBe(true);
    const result = buildEntries([row], '수동*498');
    expect(result.errors).toEqual([]);
    expect(result.balls).toHaveLength(MAX_BALLS);
    expect(editSoopParticipant(state, row.id, { count: 0 }).participants[row.id].count).toBe(0);
  });
});
