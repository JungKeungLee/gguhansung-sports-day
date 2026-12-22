import type { MemberPick } from './memberEntries';
import { MAX_BALLS, MAX_NAME_LEN } from './entries';

export interface SoopRules {
  balloonMode: 'cumulative' | 'individual';
  balloonsPerBall: number;
}

export const defaultRules: SoopRules = { balloonMode: 'cumulative', balloonsPerBall: 1 };

export interface SoopParticipant {
  id: string;
  name: string;
  count: number;
  userId: string;
}

interface SoopDonor {
  pendingBalls: number;
  remainder: number;
}

export type SoopEvent = { userId: string; channelId: string } &
  ({ type: 'donation'; count: number } | { type: 'chat'; message: string });

export interface SoopEntries {
  rules?: SoopRules;
  participants: Record<string, SoopParticipant>;
  donors: Record<string, SoopDonor>;
  overflow: boolean;
}

export const emptySoopEntries: SoopEntries = { participants: {}, donors: {}, overflow: false };

function collectDonation(state: SoopEntries, donorId: string, count: number, rules: SoopRules): SoopEntries {
  if (!Number.isSafeInteger(count) || count < 1) return state;
  const before = state.donors[donorId] ?? { pendingBalls: 0, remainder: 0 };
  const threshold = rules.balloonsPerBall;
  let gained = Math.floor(count / threshold);
  let remainder = 0;
  if (rules.balloonMode === 'cumulative') {
    const leftover = count % threshold;
    const needed = threshold - before.remainder;
    if (leftover >= needed) {
      gained += 1;
      remainder = leftover - needed;
    } else {
      remainder = before.remainder + leftover;
    }
  }
  const available = MAX_BALLS - before.pendingBalls;
  const pendingBalls = before.pendingBalls + Math.min(available, gained);
  return {
    ...state, rules,
    donors: { ...state.donors, [donorId]: { pendingBalls, remainder } },
    overflow: state.overflow || gained > available,
  };
}

export function isValidSoopName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_NAME_LEN && !/[*,\r\n\uFFFD]/.test(trimmed);
}

export function collectSoopEvent(state: SoopEntries, event: SoopEvent, rules: SoopRules, manualBalls: number): SoopEntries {
  // SOOP can append a numbered session to a chat sender ID.
  const userId = event.userId.trim().toLowerCase().replace(/\(\d+\)$/, '');
  if (!userId) return state;
  const donorId = JSON.stringify([event.channelId, userId]);
  if (event.type === 'donation') return collectDonation(state, donorId, event.count, rules);

  const donor = state.donors[donorId];
  if (!donor?.pendingBalls) return state;
  const name = event.message.trim().normalize('NFC');
  if (!isValidSoopName(name)) return state;

  const available = Math.max(0, MAX_BALLS - countSoopBalls(state) - manualBalls);
  const gained = Math.min(donor.pendingBalls, available);
  const id = JSON.stringify([event.channelId, userId, name]);
  const before = state.participants[id];
  const participants = gained > 0
    ? { ...state.participants, [id]: { id, userId, name: before?.name ?? name, count: (before?.count ?? 0) + gained } }
    : state.participants;
  return {
    ...state, participants,
    donors: { ...state.donors, [donorId]: { ...donor, pendingBalls: 0 } },
    overflow: state.overflow || donor.pendingBalls > available,
  };
}

export function countSoopBalls(state: SoopEntries) {
  return Object.values(state.participants).reduce((sum, row) => sum + row.count, 0);
}

export function clearBalloonRemainders(state: SoopEntries): SoopEntries {
  return {
    ...state,
    donors: Object.fromEntries(Object.entries(state.donors)
      .map(([id, donor]) => [id, { ...donor, remainder: 0 }])),
  };
}

export function clearPendingNames(state: SoopEntries): SoopEntries {
  return {
    ...state,
    donors: Object.fromEntries(Object.entries(state.donors)
      .map(([id, donor]) => [id, { ...donor, pendingBalls: 0 }])),
  };
}

export function editSoopParticipant(state: SoopEntries, id: string, change: Partial<Pick<SoopParticipant, 'name' | 'count'>>): SoopEntries {
  const row = state.participants[id];
  if (!row) return state;
  return { ...state, participants: { ...state.participants, [id]: { ...row, ...change } } };
}

// Older lists included rows that were not paired with a donation and a name.
const STORAGE_KEY = 'pinball-soop-entries-v3';

export interface Roster { entries: SoopEntries; text: string; picks: MemberPick }

// 수동 복구: 칸마다 역할 고정
// - ROSTER_MAIN(기존 키): 보호되는 백업. 복구 또는 '새로 시작하기'를 고른 접속(또는 백업이 없던 첫 접속)만 기록
// - ROSTER_DRAFT: 백업이 있는데 아직 고르지 않은 접속의 자동 저장 → 재접속·종료를 반복하거나 새 참가자를 입력해도 백업은 그대로
// 여러 탭이 같은 백업을 서로 덮어쓰지 않도록 저장 버전 확인 (아래 rosterStamp)
export const ROSTER_MAIN = STORAGE_KEY;
export const ROSTER_DRAFT = `${STORAGE_KEY}-b`;
export interface RosterBackup { roster: Roster; savedAt: number | null }

export const rosterHasData = ({ entries, text, picks }: Roster) =>
  Object.keys(entries.participants).length > 0 || text.trim() !== '' ||
  Object.values(entries.donors).some((d) => d.pendingBalls > 0 || d.remainder > 0) ||
  Object.values(picks).some((p) => p?.on);

/** 저장 시간 (없거나 손상되면 null) */
function savedAtOf(key: string): number | null {
  try {
    const t = (JSON.parse(localStorage.getItem(key) ?? 'null') as { savedAt?: unknown } | null)?.savedAt;
    return typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : null;
  } catch { return null; }
}

/**
 * 복구할 수 있는 이전 데이터 (없으면 null, 화면에 적용하지 않음). 백업 칸이 비었는데 임시 칸에만 데이터가 남아 있으면
 * (예: 이전 버전 미리보기) 백업 칸으로 옮겨 보호한다. 손상된 데이터·저장 시간 없음은 빈 값/null 처리
 */
export function findRosterBackup(promote = true): RosterBackup | null {
  const main = restoreRoster(ROSTER_MAIN);
  if (rosterHasData(main)) return { roster: main, savedAt: savedAtOf(ROSTER_MAIN) };
  const draft = restoreRoster(ROSTER_DRAFT);
  if (!rosterHasData(draft)) return null;
  const savedAt = savedAtOf(ROSTER_DRAFT);
  if (promote) {
    try {
      localStorage.setItem(ROSTER_MAIN, localStorage.getItem(ROSTER_DRAFT)!);
      localStorage.removeItem(ROSTER_DRAFT);
    } catch { /* 저장소를 쓸 수 없는 환경: 읽기만 */ }
  }
  return { roster: draft, savedAt };
}

/** '새로 시작하기' 확인 후 또는 복구 후 임시 칸 정리 */
export function clearRosterBackups(keys: string[] = [ROSTER_MAIN, ROSTER_DRAFT]): void {
  for (const key of keys) {
    try { localStorage.removeItem(key); } catch { /* 저장소를 쓸 수 없는 환경 */ }
  }
}

// ───── 여러 탭: 저장 버전(저장 시각 + 저장한 탭) 확인으로 덮어쓰기 방지 ─────
// 명단 저장은 브라우저 탭 잠금(ROSTER_WRITER, Web Locks)을 가진 한 탭만 수행. 잠금이 없는 브라우저를 위한 보조 장치로
// 백업 칸에 쓰기 전, 마지막으로 확인한 버전과 지금 저장된 버전이 같을 때만 기록 (다른 탭이 그 사이 저장했으면 이 탭은 저장 중단)
export const ROSTER_WRITER = 'pinball-roster-writer';
export interface RosterStamp { at: number | null; by: string | null }
export function rosterStamp(key: string): RosterStamp | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const d = JSON.parse(raw) as { savedAt?: unknown; by?: unknown } | null;
    return { at: typeof d?.savedAt === 'number' ? d.savedAt : null, by: typeof d?.by === 'string' ? d.by : null };
  } catch { return { at: null, by: null }; }
}
export const sameStamp = (a: RosterStamp | null, b: RosterStamp | null) =>
  a === b || (!!a && !!b && a.at === b.at && a.by === b.by);

export function restoreRoster(key: string = STORAGE_KEY): Roster {
  const fallback = { entries: emptySoopEntries, text: '', picks: {} };
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]');
    const legacy = Array.isArray(data);
    const rows = legacy ? data : data.rows;
    if (!Array.isArray(rows)) return fallback;
    const participants: SoopEntries['participants'] = {};
    let total = 0;
    for (const row of rows) {
      if (!row || typeof row.id !== 'string' || !row.id.startsWith('[') || participants[row.id] ||
          typeof row.userId !== 'string' || !row.userId || typeof row.name !== 'string' ||
          (legacy ? !isValidSoopName(row.name) : row.name.length > MAX_NAME_LEN) ||
          !Number.isInteger(row.count) || row.count < 1 || total + row.count > MAX_BALLS) continue;
      participants[row.id] = { id: row.id, userId: row.userId, name: row.name, count: row.count };
      total += row.count;
    }
    const entries: SoopEntries = { participants, donors: {}, overflow: data.overflow === true };
    const rules = data.rules;
    if (Number.isSafeInteger(rules?.balloonsPerBall) && rules.balloonsPerBall > 0 &&
        ['individual','cumulative'].includes(rules.balloonMode)) entries.rules = rules;
    for (const item of Array.isArray(data.donors) ? data.donors : []) {
      if (!Array.isArray(item)) continue;
      const [id, pendingBalls, remainder] = item;
      if (typeof id === 'string' && id.startsWith('[') && Number.isInteger(pendingBalls) &&
          pendingBalls >= 0 && pendingBalls <= MAX_BALLS && Number.isSafeInteger(remainder) &&
          remainder >= 0 && remainder < (entries.rules?.balloonsPerBall ?? 1)) {
        entries.donors[id] = { pendingBalls, remainder };
      }
    }
    const picks: MemberPick = {};
    for (const [id, pick] of Object.entries(data.picks ?? {})) {
      if (pick && typeof pick === 'object' && 'on' in pick && pick.on === true &&
          'count' in pick && typeof pick.count === 'string' && /^[a-z0-9_]+$/i.test(id)) {
        Object.assign(picks, { [id]: {on:true, count:pick.count} });
      }
    }
    return { entries, text: typeof data.text === 'string' ? data.text : '', picks };
  } catch {
    return fallback;
  }
}

// One synchronous write keeps manual transfers and winner deductions atomic.
export function saveRoster({ entries, text, picks }: Roster, key: string = STORAGE_KEY, by?: string) {
  const rows = Object.values(entries.participants).filter(row => row.count > 0);
  const donors = Object.entries(entries.donors).flatMap(([id, d]) =>
    d.pendingBalls || d.remainder ? [[id, d.pendingBalls, d.remainder]] : []);
  localStorage.setItem(key, JSON.stringify({
    rows, donors, rules: entries.rules, overflow: entries.overflow, text, picks, savedAt: Date.now(), by,
  }));
}
