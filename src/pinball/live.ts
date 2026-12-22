import type { WinMode } from './entries';

export interface LiveBall {
  id: string;
  label: string;
  color: number;
  y: number;
  finishOrder: number | null;
  progress: number;
}

// Height estimates are for the broadcast only. Finish order always wins.
export function liveOrder(balls: LiveBall[], mode: WinMode) {
  const direction = mode === 'first' ? 1 : -1;
  return [...balls].sort((a, b) => {
    if (a.finishOrder !== null && b.finishOrder !== null) return direction * (a.finishOrder - b.finishOrder);
    if (a.finishOrder !== null) return -direction;
    if (b.finishOrder !== null) return direction;
    return direction * (b.y - a.y);
  });
}

// The scene owns an append-only finish list. Sort only the new snapshot of
// moving balls, then copy references so React never sees a mutating board.
export function raceBoard(moving: LiveBall[], finished: readonly LiveBall[], mode: WinMode) {
  const first = mode === 'first';
  moving.sort(first ? (a,b) => b.y-a.y : (a,b) => a.y-b.y);
  if (!finished.length) return moving;
  if (first) return finished.concat(moving);
  for (let i=finished.length-1; i>=0; i--) moving.push(finished[i]);
  return moving;
}
