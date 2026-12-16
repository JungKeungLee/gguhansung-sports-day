import type { Race } from './sim/race';
import { crossingProgress } from './finish';

export type Frame = { time: number; remaining: number[] };
export const highlights = new WeakMap<Race, Frame[]>();

// Record fixed steps only. Positions are progress toward the goal even in reverse.
export function recordFinish(race: Race) {
  if (race.forcedEnd) return;
  const { finishLine, runners, t, cfg } = race;
  let frames = highlights.get(race);
  if (!frames) {
    if (!runners.some((r) => r.pos >= finishLine - 5)) return;
    frames = [{ time: t - cfg.dt, remaining: runners.map((r) => finishLine - r.prevPos) }];
    highlights.set(race, frames);
  }
  const time = race.finishedCount ? Math.min(...runners.map((r) => r.finishTime ?? Infinity)) : t;
  const remaining = runners.map(
    (r) =>
      finishLine -
      (race.finishedCount
        ? crossingProgress(r.prevPos, r.pos, r.finishTime, t - cfg.dt, cfg.dt, time)
        : r.pos),
  );
  frames.push({ time, remaining });
}

export function sampleFinish(frames: Frame[], time: number, index: number) {
  let end = 0, high = frames.length;
  while (end < high) {
    const mid = (end + high) >>> 1;
    if (frames[mid].time < time) end = mid + 1;
    else high = mid;
  }
  if (end === frames.length) return frames[frames.length - 1].remaining[index];
  if (!end) return frames[0].remaining[index];
  const a = frames[end - 1],
    b = frames[end];
  const k = (time - a.time) / (b.time - a.time || 1);
  return a.remaining[index] * (1 - k) + b.remaining[index] * k;
}
