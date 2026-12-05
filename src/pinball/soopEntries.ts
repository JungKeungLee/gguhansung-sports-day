import { MAX_BALLS, MAX_NAME_LEN } from './entries';

export interface SoopRules {
  balloonMode: 'cumulative' | 'individual';
  balloonsPerBall: number;
}

export const defaultRules: SoopRules = {
  balloonMode: 'cumulative', balloonsPerBall: 1,
};

export interface SoopParticipant {
  id: string;
  name: string;
  count: number;
  remainder: number;
}

export interface SoopDonation { userId: string; name: string; count: number }
export interface SoopEntries { participants: Record<string, SoopParticipant>; overflow: boolean }
export const emptySoopEntries: SoopEntries = { participants: {}, overflow: false };

export function collectSoopDonation(state: SoopEntries, donation: SoopDonation, rules: SoopRules, manualBalls: number): SoopEntries {
  const userId = donation.userId.trim().toLowerCase();
  if (!userId || !Number.isSafeInteger(donation.count) || donation.count < 1) return state;
  const id = 'soop:' + userId;
  const old = state.participants[id];
  const row: SoopParticipant = old ? { ...old } : {
    id, name: donation.name.trim().slice(0, MAX_NAME_LEN) || userId.slice(0, MAX_NAME_LEN), count: 0, remainder: 0,
  };

  const threshold = rules.balloonsPerBall;
  let gained = Math.floor(donation.count / threshold);
  if (rules.balloonMode === 'cumulative') {
    const remainder = donation.count % threshold;
    const needed = threshold - row.remainder;
    if (remainder >= needed) {
      gained += 1;
      row.remainder = remainder - needed;
    } else {
      row.remainder += remainder;
    }
  } else {
    row.remainder = 0;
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

// v1 lists mixed chat entries and donations without a way to identify the source.
const STORAGE_KEY = 'pinball-soop-entries-v2';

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
      participants[row.id] = { id: row.id, name: row.name, count: row.count, remainder: 0 };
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
