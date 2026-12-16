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
