import type { Race } from './race';
import type { Rng } from '../game/rng';

type Driver = Race['cars'][number];
export const icons = { 물폭탄: '💦', 로켓: '🚀', 우주선: '🛸', 자석: '🧲', 바나나: '🍌' };
type Kind = keyof typeof icons;
export interface ActiveItem {
  kind: Kind;
  owner: Driver;
  target: Driver;
  start: number;
  end: number;
  d: number;
  x: number;
  shortcut: boolean;
  resolved: boolean;
}

export function useBox(active: ActiveItem[], rng: Rng, cars: Driver[], c: Driver, time: number): string {
  const front = cars.filter(
    (a) => a !== c && a.d > c.d && !a.falling && !a.finish && !a.retired && a.rampStart < 0,
  );
  const near = front.at(-1);
  const pool: (Kind | '잉크탄' | '보호막' | '부스터')[] = ['보호막', '부스터', '바나나'];
  if (near) pool.push('잉크탄', '로켓', '우주선', '물폭탄', '자석');
  const kind = pool[rng.int(pool.length)];
  if (kind === '보호막') {
    c.shield = Math.max(c.shield, time + 3.4);
    c.slow = 0;
    return kind;
  }
  if (kind === '부스터') {
    c.boost = Math.max(c.boost, time + 1.45);
    return kind;
  }
  const target = kind === '바나나' ? c : kind === '우주선' ? front[0] : near!;
  if (kind === '잉크탄') {
    return hit(c, target, kind, time, 1.1) ? kind + ' ▸ ' + target.def.name : kind + ' 방어됨';
  }
  const duration = { 바나나: 10, 자석: 2.4, 물폭탄: 1.65, 로켓: 1.45, 우주선: 2.65 }[kind];
  active.push({
    kind,
    owner: c,
    target,
    start: time,
    end: time + duration,
    d: c.d,
    x: c.x,
    shortcut: c.shortcut,
    resolved: false,
  });
  return kind === '바나나' ? kind + ' 설치' : kind + ' ▸ ' + target.def.name;
}

function hit(owner: Driver, v: Driver, kind: string, t: number, seconds: number) {
  if (v === owner || v.finish || v.retired || v.falling || v.rampStart >= 0 || v.shield > t) return false;
  v.slow = Math.max(v.slow, t + seconds);
  v.struck = t;
  v.struckBy = owner.def.name + ' ' + kind;
  if (kind === '바나나') v.trapHit = t;
  if (kind === '로켓') v.v *= 0.48;
  return true;
}

// Resolve after movement, so kart iteration order cannot change a crossing.
export function resolveItems(active: ActiveItem[], cars: Driver[], t: number) {
  for (let i = active.length - 1; i >= 0; i--) {
    const a = active[i],
      { owner, target, kind } = a;
    if (
      t >= a.end ||
      (!a.resolved && kind !== '바나나' && (target.finish || target.retired || target.falling))
    ) {
      active.splice(i, 1);
      continue;
    }
    if (kind === '바나나') {
      for (const v of cars) {
        if (
          v === owner ||
          v.shortcut !== a.shortcut ||
          v.previousD >= a.d ||
          v.d < a.d ||
          Math.abs(v.x - a.x) > 1.8
        )
          continue;
        hit(owner, v, kind, t, 1.3);
        active.splice(i, 1);
        break;
      }
    } else if (kind === '자석') {
      if (owner.finish || owner.retired || owner.falling || target.d <= owner.d || target.shield > t)
        active.splice(i, 1);
      else owner.pullUntil = t + 1 / 60;
    } else if (!a.resolved && t - a.start >= 0.75) {
      a.resolved = true;
      a.d = target.d;
      a.x = target.x;
      a.shortcut = target.shortcut;
      if (kind === '물폭탄') {
        for (const v of cars)
          if (v.shortcut === a.shortcut && Math.hypot(v.d - a.d, v.x - a.x) <= 9)
            hit(owner, v, kind, t, 1.25);
      } else if (!hit(owner, target, kind, t, kind === '로켓' ? 1.55 : 1.9)) active.splice(i, 1);
    }
  }
}
