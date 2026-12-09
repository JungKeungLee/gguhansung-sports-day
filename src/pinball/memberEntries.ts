import { CHARACTERS } from '../game/characters';
import type { CharId } from '../game/types';
import type { EntryLine } from './entries';

/** 꾸한성 멤버 선택 상태: 체크 여부 + 공 개수 입력값(문자열 그대로 보관해 잘못된 값도 안내) */
export type MemberPick = Partial<Record<CharId, { on: boolean; count: string }>>;

/** 체크된 멤버 → `이름*개수` 줄 + 개수 오류 */
export function memberLines(picks: MemberPick): { lines: EntryLine[]; errors: string[] } {
  const lines: EntryLine[] = [];
  const errors: string[] = [];
  for (const c of CHARACTERS) {
    const p = picks[c.id];
    if (!p?.on) continue;
    if (!/^\d+$/.test(p.count.trim()) || Number(p.count) < 1) errors.push(`${c.name}: 공 개수는 1 이상의 숫자로 입력해주세요`);
    else lines.push({ name: c.name, count: Number(p.count) });
  }
  return { lines, errors };
}

