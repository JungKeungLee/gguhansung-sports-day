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

export type LadderTwist = 'add' | 'remove' | 'straight' | 'redirect';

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

export function changeLadder(rungs: readonly (number | null)[], from: number, count: number, start: number, seed: number) {
  const rng = new Rng(seed);
  const next = [...rungs];
  const middle = walkLadder(start, rungs, 0, from).end;
  const previous = walkLadder(middle, rungs, from);
  const gaps = rungs.flatMap((left, row) => row >= from && left === null ? [row] : []);
  const choices: LadderTwist[] = [];
  if (gaps.length) choices.push('add');
  if (previous.turns.length) choices.push('remove');
  if (middle !== previous.end) choices.push('straight');

  const kind = choices.length ? rng.pick(choices) : 'redirect';
  if (kind === 'straight') {
    next.fill(null, from);
  } else if (kind === 'remove') {
    next[rng.pick(previous.turns).row] = null;
  } else {
    // Attach the new rung to the selected route. If every row is occupied and
    // none crosses this path, redirect an unrelated rung in the last row.
    const row = kind === 'add' ? rng.pick(gaps) : next.length - 1;
    const column = walkLadder(middle, rungs, from, row).end;
    const neighbors = [column - 1, column].filter(left => left >= 0 && left < count - 1);
    next[row] = rng.pick(neighbors);
  }
  return { kind, rungs: next };
}
