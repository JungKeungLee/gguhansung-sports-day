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
  function cross(left: number) {
    [columns[left], columns[left + 1]] = [columns[left + 1], columns[left]];
    rungs.push(left);
  }

  // Weave the lanes before routing them to the already drawn destinations.
  // Disjoint swaps in a pass can be shuffled without affecting each other.
  const passes = count === 2 ? 5 : count === 3 ? 18 : count === 4 ? 16 : 12;
  const offset = rng.int(2);
  for (let pass = 0; pass < passes; pass++) {
    const edges: number[] = [];
    for (let left = count === 2 ? 0 : (pass + offset) % 2; left < count - 1; left += 2) {
      if (count <= 3 || pass % 4 < 2 || rng.next() < 0.75) edges.push(left);
    }
    shuffle(edges, rng).forEach(cross);
  }

  // Odd-even transposition spreads the final turns across the board.
  const target = columns.map((_, start) => destinationOrder.indexOf(start));
  for (let pass = 0; pass < count; pass++) {
    for (let left = pass % 2; left < count - 1; left += 2) {
      if (target[columns[left]] > target[columns[left + 1]]) cross(left);
    }
  }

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

export type LadderTwist = 'rise' | 'fall' | 'scatter';

export function makeTwistLadder(count: number, seed: number) {
  const rng = new Rng(seed);
  const layout = makeLadder(count, seed);
  // Six possible positions in each half keep duel diagonals apart.
  if (count === 2) return [0,null,0,null,0,null, 0,null,0,null,layout[5] ?? null,null];
  while (layout.length < Math.max(14, count * 2)) {
    const left = rng.int(count - 1);
    layout.splice(rng.int(layout.length + 1), 0, left, left);
  }
  // A pair of adjacent swaps can change the path without changing its destination.
  return [...layout.flatMap(left => [left, null]), null, null];
}

export function changeLadder(
  rungs: readonly (number | null)[], from: number, count: number, start: number, seed: number,
  settled: readonly number[], skill: LadderTwist = 'scatter',
) {
  const rng = new Rng(seed);
  const next = [...rungs];
  const order = (rows: number[]) => skill === 'rise' ? rows.reverse()
    : skill === 'fall' ? rows : shuffle(rows, rng);

  if (count === 2) {
    const rows = Array.from({length: rungs.length - from}, (_, i) => from + i);
    const used = order(rows.filter(row => rungs[row] !== null));
    const free = order(rows.filter(row => rungs[row] === null));
    // Three toggles reverse the first destination. Two preserve the settled one.
    const drop = !settled.length && used.length === 3 ? 2 : 1;
    const add = !settled.length && used.length === 2 ? 2 : 1;
    for (const row of used.slice(0, drop)) next[row] = null;
    for (const row of free.slice(0, add)) next[row] = 0;
    return {kind: skill, rungs: next};
  }

  const middle = walkLadder(start, rungs, 0, from).end;
  const end = rungs.length - 2;
  const locked = new Set(settled.map(i => walkLadder(i, rungs).end));
  const previous = walkLadder(middle, rungs, from).end;
  if (settled.length < count - 1) {
    const rows = Array.from({length:end-from}, (_,i) => from+i);
    // A single toggle exchanges just two destinations. Only swap with an unlocked one.
    search: for (const row of order(rows)) {
      const column = walkLadder(middle, rungs, from, row).end;
      const current = rungs[row];
      const sides = shuffle([column-1,column], rng);
      for (const left of sides) {
        if (left < 0 || left >= count-1 || (current !== null && current !== left)) continue;
        next[row] = current === null ? left : null;
        const dest = walkLadder(middle, next, from).end;
        if (dest !== previous && !locked.has(dest)) break search;
        next[row] = current;
      }
    }
  }
  const destination = walkLadder(middle, next, from, end).end;
  const side = skill === 'rise' ? destination - 1 : destination;
  const pair = rungs[end] === null ? Math.max(0, Math.min(side, count - 2)) : null;
  next[end] = next[end + 1] = pair;
  return {kind: skill, rungs: next};
}
