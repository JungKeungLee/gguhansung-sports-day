import type { PublicRunner } from '../game/types';

const clamp = (n:number, lo:number, hi:number) => Math.max(lo, Math.min(n, hi));
const smooth = (n:number) => {
  const t = clamp(n, 0, 1);
  return t*t*(3-2*t);
};

// Progress is measured along the race direction, including after a reversal.
export function frameRace(runners: Pick<PublicRunner,'pos'|'finished'>[], finish:number) {
  const pack = runners.map(r => r.finished ? finish : r.pos).sort((a,b) => b-a);
  const lead = pack[0];
  const gap = Math.max(0, finish-lead);
  const close = smooth((19-gap)/16);
  const front = pack[Math.min(2,pack.length-1)];
  const spread = smooth((lead-pack[pack.length-1]-15)/15);
  const capacity = pack.length <= 4 ? .29 : .14;
  // Ease out when the field spreads. Hold the line once the winner crosses.
  const zoom = 1 + capacity * smooth(lead/14) * (.31*(1-spread) + .69*close);
  const focus = lead - Math.min(5,(lead-front)*.34)*(1-close) + gap*close;
  return { focus, zoom, anchor: .61+.105*close };
}

export function laneOffset(i:number, n:number, height:number) {
  const t = i/n;
  return height * (t + .09*t*(t-1));
}
