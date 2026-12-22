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

// 수동 복구: 저장 칸 2개를 번갈아 사용. 재접속 시 가장 최근의 비어 있지 않은 칸을 '이전 데이터'로 보존하고,
// 새 접속의 자동 저장은 다른 칸에만 기록 → 복구/새로 시작을 고르기 전에는 이전 백업이 덮어써지지 않음.
// 첫 칸은 기존 키를 그대로 사용 (이전 버전에서 저장된 명단도 복구 대상)
export const ROSTER_SLOTS = [STORAGE_KEY, `${STORAGE_KEY}-b`] as const;
export type RosterSlot = 0 | 1;
export interface RosterBackup { slot: RosterSlot; roster: Roster; savedAt: number | null }

export const rosterHasData = ({ entries, text, picks }: Roster) =>
  Object.keys(entries.participants).length > 0 || text.trim() !== '' ||
  Object.values(entries.donors).some((d) => d.pendingBalls > 0 || d.remainder > 0) ||
  Object.values(picks).some((p) => p?.on);

/** 복구할 수 있는 이전 데이터: 두 칸 중 내용이 있는 가장 최근 저장본 (없으면 null). 화면에 적용하지 않음 */
export function findRosterBackup(): RosterBackup | null {
  let best: RosterBackup | null = null;
  ROSTER_SLOTS.forEach((key, i) => {
    let savedAt: number | null = null;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const t = (JSON.parse(raw) as { savedAt?: unknown }).savedAt;
      savedAt = typeof t === 'number' && Number.isFinite(t) ? t : null;
    } catch { return; }
    const roster = restoreRoster(key);
    if (!rosterHasData(roster)) return;
    if (!best || (savedAt ?? 0) > (best.savedAt ?? 0)) best = { slot: i as RosterSlot, roster, savedAt };
  });
  return best;
}

/** '새로 시작하기' 확인 후: 저장된 이전 데이터(두 칸 모두) 삭제 */
export function clearRosterBackups(): void {
  for (const key of ROSTER_SLOTS) {
    try { localStorage.removeItem(key); } catch { /* 저장소를 쓸 수 없는 환경 */ }
  }
}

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
export function saveRoster({ entries, text, picks }: Roster, key: string = STORAGE_KEY) {
  const rows = Object.values(entries.participants).filter(row => row.count > 0);
  const donors = Object.entries(entries.donors).flatMap(([id, d]) =>
    d.pendingBalls || d.remainder ? [[id, d.pendingBalls, d.remainder]] : []);
  localStorage.setItem(key, JSON.stringify({
    rows, donors, rules: entries.rules, overflow: entries.overflow, text, picks, savedAt: Date.now(),
  }));
}
