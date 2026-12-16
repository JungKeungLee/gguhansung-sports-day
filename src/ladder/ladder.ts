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
  const passes = count <= 3 ? 18 : count === 4 ? 16 : 12;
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

export type LadderTwist = 'add' | 'remove' | 'straight' | 'redirect';

export function makeTwistLadder(count: number, seed: number) {
  const rng = new Rng(seed);
  const layout = makeLadder(count, seed);
  // Neutral pairs add more visible crossbars without biasing the original draw.
  while (layout.length < Math.max(14, count * 2)) {
    const left = rng.int(count - 1);
    layout.splice(rng.int(layout.length + 1), 0, left, left);
  }
  // Reserve two adjacent rows for a visual twist that leaves destinations intact.
  return [...layout.flatMap(left => [left, null]), null, null];
}

export function changeLadder(
  rungs: readonly (number | null)[], from: number, count: number, start: number, seed: number,
  settled: readonly number[],
): { kind: LadderTwist; rungs: (number | null)[] } {
  const rng = new Rng(seed);
  const middle = walkLadder(start, rungs, 0, from).end;
  const previous = walkLadder(middle, rungs, from);
  const lockedPaths = settled.map(index => ({
    middle: walkLadder(index, rungs, 0, from).end,
    destination: walkLadder(index, rungs).end,
  }));
  const end = rungs.length - 2;
  const valid = (candidate: (number | null)[]) =>
    walkLadder(middle, candidate, from).end !== previous.end &&
    lockedPaths.every(player => walkLadder(player.middle, candidate, from).end === player.destination);

  // Try the visible twists in a random order. A moved or removed rung may
  // affect another player, so check the full routes of all settled players.
  const kinds = shuffle<LadderTwist>(['add', 'remove', 'straight', 'redirect'], rng);
  if (settled.length < count - 1) for (const kind of kinds) {
    if (kind === 'straight') {
      const candidate = [...rungs].fill(null, from);
      if (valid(candidate)) return { kind, rungs: candidate };
      continue;
    }
    const candidates: { row: number; value: number | null }[] = [];
    for (let row = from; row < end; row++) {
      const current = rungs[row];
      if (kind === 'remove') {
        if (current !== null) candidates.push({ row, value: null });
        continue;
      }
      if ((kind === 'add') !== (current === null)) continue;
      const column = walkLadder(middle, rungs, from, row).end;
      for (const left of [column - 1, column]) {
        if (left >= 0 && left < count - 1 && left !== current) candidates.push({ row, value: left });
      }
    }
    for (const { row, value } of shuffle(candidates, rng)) {
      const candidate = [...rungs];
      candidate[row] = value;
      if (valid(candidate)) return { kind, rungs: candidate };
    }
  }

  // Two identical adjacent swaps cancel out. This keeps the twist visible
  // when settled paths leave no safe way to change destinations.
  const kind = rungs[end] === null ? 'add' : 'remove';
  const next = [...rungs];
  const left = kind === 'add' ? Math.min(previous.end, count - 2) : null;
  next[end] = left;
  next[end + 1] = left;
  return { kind, rungs: next };
}
