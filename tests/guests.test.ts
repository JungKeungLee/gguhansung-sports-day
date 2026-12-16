import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { CHARACTERS } from '../src/game/characters';
import { guests, registerGuest, parseNames } from '../src/game/guests';
import { Race } from '../src/game/sim/race';
import { buildResults, formatCopyText } from '../src/game/result';
import { canStart } from '../src/ui/selection';

describe('외부 선수', () => {
  const members = CHARACTERS.map(c => c.id);
  const ids = guests.map(g => g.id);
  guests.forEach((g,i) => registerGuest(g, '참가자'+i));
  it('일괄 추가와 중복·길이·정원 검사', () => {
    expect(parseNames(' 감초, 꽁아지\n또아 ', members, 10)).toEqual(['감초','꽁아지','또아']);
    for (const text of ['야뿌', 'A,a', ' ', '1234567890123', 'a,b,c'])
      expect(() => parseNames(text, members, 2)).toThrow();
  });
  it('20종의 포즈 4개가 모두 있음', () => {
    expect(new Set(ids).size).toBe(20);
    for (const id of ids) for (const pose of ['run','skill','ultimate','victory'])
      expect(existsSync('public/characters/'+id+'_'+pose+'.webp')).toBe(true);
  });
  it('혼합·외부 전용 완주와 이름 복사', () => {
    for (const lineup of [ids.slice(0,2), ids, [...members,...ids.slice(0,20-members.length)], [...members,ids[0]]]) {
      expect(canStart(lineup)).toBe(true);
      for (let i=0;i<10;i++) {
        const race = new Race(lineup,i).runToEnd();
        const rows = buildResults(race);
        expect(race.forcedEnd).toBe(false);
        expect(rows).toHaveLength(lineup.length);
        expect(formatCopyText(rows, race.finishLine)).toContain('참가자0');
      }
    }
    expect(canStart([...ids,members[0]])).toBe(false);
    expect(() => new Race([...ids,members[0]],1)).toThrow();
  });
});
