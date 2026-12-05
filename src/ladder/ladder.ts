import { Rng } from '../game/rng';

export const MIN_LADDER_ENTRIES = 2;
export const MAX_LADDER_ENTRIES = 12;

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function makeLadder(count: number, seed: number) {
  const rng = new Rng(seed);
  // Shuffle the destinations and encode that permutation as neighboring swaps.
  // The result labels can then stay in the columns where the host entered them.
  const columns = Array.from({ length: count }, (_, i) => i);
  const destinationOrder = shuffle([...columns], rng);
  const rungs: number[] = [];
  destinationOrder.forEach((start, destination) => {
    let column = columns.indexOf(start);
    while (column > destination) {
      [columns[column - 1], columns[column]] = [columns[column], columns[column - 1]];
      rungs.push(--column);
    }
  });

  // A pair of equal rungs joins an otherwise unused edge without changing results.
  const connected = new Set(rungs);
  for (let left = 0; left < count - 1; left++) {
    if (!connected.has(left)) rungs.splice(rng.int(rungs.length + 1), 0, left, left);
  }
  return rungs;
}

/** Each rung connects neighboring columns. Walking the rungs permutes the destinations. */
export function walkLadder(start: number, rungs: readonly (number | null)[], first = 0, last = rungs.length) {
  let column = start;
  const turns: { row: number; to: number }[] = [];
  rungs.forEach((left, row) => {
    if (left === null || row < first || row >= last || (column !== left && column !== left + 1)) return;
    const to = column === left ? left + 1 : left;
    turns.push({ row, to });
    column = to;
  });
  return { end: column, turns };
}

export type LadderTwist = 'add' | 'remove' | 'straight';

export function makeTwistLadder(count: number, seed: number) {
  const rng = new Rng(seed);
  const layout = makeLadder(count, seed);
  // Neutral pairs add more visible crossbars without biasing the original draw.
  while (layout.length < Math.max(14, count * 2)) {
    const left = rng.int(count - 1);
    layout.splice(rng.int(layout.length + 1), 0, left, left);
  }
  return layout.flatMap(left => [left, null]);
}

export function pickLadderTwist(rungs: readonly (number | null)[], from: number, seed: number): LadderTwist {
  const lower = rungs.slice(from);
  const choices: LadderTwist[] = [];
  if (lower.includes(null)) choices.push('add');
  if (lower.some(left => left !== null)) choices.push('remove', 'straight');
  return new Rng(seed).pick(choices);
}

export function changeLadder(rungs: readonly (number | null)[], from: number, count: number, kind: LadderTwist, seed: number) {
  const next = [...rungs];
  const rng = new Rng(seed);
  const available: number[] = [];
  for (let i = from; i < rungs.length; i++) {
    if (kind === 'straight') next[i] = null;
    else if ((kind === 'add') === (rungs[i] === null)) available.push(i);
  }
  if (kind !== 'straight') {
    const changed = shuffle(available, rng).slice(0, 1 + rng.int(3));
    for (const row of changed) next[row] = kind === 'add' ? rng.int(count - 1) : null;
  }
  return next;
}
