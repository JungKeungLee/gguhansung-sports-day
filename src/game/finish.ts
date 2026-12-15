export interface FinishPhoto {
  src: string;
  line: number;
  lanes: number[];
  heights: number[];
}

// This clock only changes how many fixed simulation steps are shown per frame.
export function isSprint(positions: readonly number[], finish: number) {
  let first = -Infinity, second = -Infinity;
  for (const x of positions) {
    if (x > first) { second = first; first = x; }
    else if (x > second) second = x;
  }
  return first < finish && finish-first <= 4 && first-second <= 1.5;
}

export const SLOW_MS = 1800;
export const SLOW_RATE = .4;

// A finished runner's position is clamped at the line. Recover the portion
// of this step travelled at the instant the earliest runner crossed it.
export function crossingProgress(prev:number, pos:number, finishTime:number|null, start:number, dt:number, instant:number) {
  const span = finishTime === null ? dt : finishTime-start;
  const fraction = span <= 0 ? 1 : Math.max(0, Math.min(1,(instant-start)/span));
  return prev + (pos-prev)*fraction;
}
