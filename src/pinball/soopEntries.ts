import { MAX_BALLS, MAX_NAME_LEN } from './entries';

export interface SoopRules {
  balloonMode: 'cumulative' | 'individual';
  balloonsPerBall: number;
  chatMode: 'all' | 'phrase';
  phrase: string;
  chatBalls: number;
  chatRepeat: boolean;
}

export const defaultRules: SoopRules = {
  balloonMode: 'cumulative', balloonsPerBall: 1, chatMode: 'all', phrase: '', chatBalls: 1, chatRepeat: false,
};

export interface SoopParticipant {
  id: string;
  name: string;
  count: number;
  remainder: number;
  chatted: boolean;
}

export interface SoopEventBase { userId: string; name: string }
export type SoopEntryEvent = SoopEventBase & ({ type: 'chat'; message: string } | { type: 'balloon'; count: number });
export interface SoopEntries { participants: Record<string, SoopParticipant>; overflow: boolean }
export const emptySoopEntries: SoopEntries = { participants: {}, overflow: false };

export function collectSoopEntry(state: SoopEntries, event: SoopEntryEvent, rules: SoopRules, manualBalls: number): SoopEntries {
  const userId = event.userId.trim().toLowerCase();
  if (!userId) return state;
  const id = 'soop:' + userId;
  const old = state.participants[id];
  const row: SoopParticipant = old ? { ...old } : {
    id, name: event.name.trim().slice(0, MAX_NAME_LEN) || userId.slice(0, MAX_NAME_LEN), count: 0, remainder: 0, chatted: false,
  };

  let gained: number;
  if (event.type === 'chat') {
    if (rules.chatMode === 'phrase' && event.message.trim() !== rules.phrase.trim()) return state;
    if (row.chatted && !rules.chatRepeat) return state;
    gained = rules.chatBalls;
    row.chatted = true;
  } else {
    if (!Number.isSafeInteger(event.count) || event.count < 1) return state;
    const threshold = rules.balloonsPerBall;
    const carried = rules.balloonMode === 'cumulative' ? row.remainder + event.count % threshold : 0;
    gained = Math.floor(event.count / threshold) + Math.floor(carried / threshold);
    row.remainder = carried % threshold;
  }

  const total = countSoopBalls(state) + manualBalls;
  const available = Math.max(0, MAX_BALLS - total);
  row.count += Math.min(gained, available);
  return { participants: { ...state.participants, [id]: row }, overflow: state.overflow || gained > available };
}

export function countSoopBalls(state: SoopEntries) {
  return Object.values(state.participants).reduce((sum, row) => sum + row.count, 0);
}

export function clearBalloonRemainders(state: SoopEntries): SoopEntries {
  return {
    ...state,
    participants: Object.fromEntries(Object.entries(state.participants)
      .map(([id, row]) => [id, { ...row, remainder: 0 }])),
  };
}

export function editSoopParticipant(state: SoopEntries, id: string, change: Partial<Pick<SoopParticipant, 'name' | 'count' | 'remainder'>>): SoopEntries {
  const row = state.participants[id];
  if (!row) return state;
  return { ...state, participants: { ...state.participants, [id]: { ...row, ...change } } };
}

const STORAGE_KEY = 'pinball-soop-entries-v1';

export function restoreSoopEntries(): SoopEntries {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(rows)) return emptySoopEntries;
    const participants: SoopEntries['participants'] = {};
    let total = 0;
    for (const row of rows) {
      if (!row || typeof row.id !== 'string' || !row.id.startsWith('soop:') || participants[row.id] ||
          typeof row.name !== 'string' || !row.name.trim() || row.name.length > MAX_NAME_LEN ||
          !Number.isInteger(row.count) || row.count < 0 || total + row.count > MAX_BALLS) continue;
      participants[row.id] = { id: row.id, name: row.name, count: row.count, remainder: 0, chatted: false };
      total += row.count;
    }
    return { participants, overflow: false };
  } catch {
    return emptySoopEntries;
  }
}

export function saveSoopEntries(state: SoopEntries) {
  const rows = Object.values(state.participants).filter(row => row.count > 0)
    .map(({ id, name, count }) => ({ id, name: name.trim(), count }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
}
