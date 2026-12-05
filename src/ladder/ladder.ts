import { Rng } from '../game/rng';

export const MIN_LADDER_ENTRIES = 2;
export const MAX_LADDER_ENTRIES = 12;

export function ladderLines(text: string): string[] {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function makeLadder(count: number, seed: number) {
  const rng = new Rng(seed);
  const edges = Array.from({ length: count - 1 }, (_, i) => i);
  const extra = Array.from({ length: count + 7 }, () => rng.int(count - 1));
  return {
    rungs: shuffle([...edges, ...extra], rng),
    resultOrder: shuffle(Array.from({ length: count }, (_, i) => i), rng),
  };
}

/** Each rung connects neighboring columns. Walking the rungs permutes the destinations. */
export function walkLadder(start: number, rungs: readonly number[]) {
  let column = start;
  const turns: { row: number; to: number }[] = [];
  rungs.forEach((left, row) => {
    if (column !== left && column !== left + 1) return;
    const to = column === left ? left + 1 : left;
    turns.push({ row, to });
    column = to;
  });
  return { end: column, turns };
}
