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

// Leave one pair of empty rows per player, spread along the lower route.
// Crossing the same bridge twice changes the animation, never the destination.
function skillSlots(from: number, length: number, count: number) {
  const first = from + count - 1;
  const fixedRows = length - first - 2 * count;
  return Array.from({length: count}, (_, i) =>
    first + 2 * i + Math.floor((i + 1) * fixedRows / (count + 1)));
}

export function makeTwistLadder(count: number, seed: number) {
  // The ordinary ladder is the shuffled result. Skills only reveal it.
  const layout = makeLadder(count, seed);
  if (count === 2) {
    // The first skill toggles three rows, so start with the opposite parity.
    return [0,null,0,null,0,null, 0,null,0,null,layout.length === 5 ? 0 : null,null];
  }
  const length = layout.length + (count - 1) + 2 * count;
  const from = Math.ceil(length / 2);
  const slots = new Set(skillSlots(from, length, count));
  const rows: (number | null)[] = layout.slice(0, from);
  // A temporary chain joins all middle lanes. Each lane has 1 or 2 incident edges.
  for (let left = 0; left < count - 1; left++) rows.push(left);
  let cursor = from;
  while (rows.length < length) {
    if (slots.has(rows.length)) rows.push(null, null);
    else rows.push(layout[cursor++]);
  }
  return rows;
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
  // Isolate this lane before it enters the fixed lower route. Later removals
  // cannot touch it, regardless of the order of play or the runner's skill.
  let removed = 0;
  for (let row = from; row < from + count - 1; row++) {
    if (next[row] === middle || next[row] === middle - 1) {
      next[row] = null;
      removed++;
    }
  }
  if (removed < 2) {
    const free = skillSlots(from, next.length, count).filter(row => next[row] === null);
    const slot = order(free)[0];
    const lane = walkLadder(middle, next, from, slot).end;
    const left = skill === 'rise' || (skill === 'scatter' && rng.int(2) === 0);
    const edge = Math.max(0, Math.min(lane - Number(left), count - 2));
    next[slot] = next[slot + 1] = edge;
  }
  return {kind: skill, rungs: next};
}
