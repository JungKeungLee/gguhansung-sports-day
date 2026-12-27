import { useBox, resolveItems, type ActiveItem } from './pickups';
import { CHARACTERS } from '../game/characters';
import { factory, layouts, track } from './track';
export { lap } from './track';
import { Rng } from '../game/rng';

export const launchDuration = 1.6;
export const belts = [
  [210, 1260],
  [1950, 2640],
  [7002, 7752],
  [13320, 14100],
  [14610, 15000],
  [15480, 15594],
];
export const courses = [
  {
    name: '꾸한성 붉은밤',
    theme: '빛의 도심',
    neon: '#ff4867',
    sky: '#611538',
    road: '#272736',
    hazard: '불꽃 폭발',
  },
  {
    name: '해적단의 황금 만',
    theme: '보물선 갑판',
    neon: '#ffcf54',
    sky: '#065568',
    road: '#744334',
    hazard: '대포 충격파',
  },
  {
    name: '별빛 광산',
    theme: '갱도 지름길',
    neon: '#62fbd7',
    sky: '#30233d',
    road: '#40323a',
    hazard: '낙석',
  },
  {
    name: '오로라 빙하',
    theme: '설산 빙판',
    neon: '#85fffa',
    sky: '#246495',
    road: '#447da6',
    hazard: '눈보라',
  },
  {
    name: '미완성 팩토리',
    theme: '7구간 장거리',
    neon: '#ffac29',
    sky: '#453549',
    road: '#303846',
    hazard: '전력 차단',
  },
  {
    name: '꾸한성 급행 철로',
    theme: '8자 고가 철교',
    neon: '#ffd23f',
    sky: '#2d2350',
    road: '#3a3346',
    hazard: '급행 열차 돌풍',
  },
  {
    name: '흙빛 병사 고분',
    theme: '지하 계단 고분',
    neon: '#ff8a3d',
    sky: '#3a1f14',
    road: '#5a3f2c',
    hazard: '돌기둥 붕괴',
  },
];
// 급행 철로: 가운데 레일 위에서 가속 · 고분: 모래 늪 가장자리에서 감속
export const railBoost = [1730, 1830],
  quicksand = [1800, 1900];
export const powers = [
  '탄산 로켓',
  '달빛 실드',
  '파도 밀치기',
  '고양이 슬립',
  '정밀 가속',
  '전략 방어',
  '번개 추월',
  '터보 킥',
  '지휘관의 견제',
  '행운 터보',
  '봄바람 질주',
];
export const dt = 1 / 60;
export const respawn = 3;
export const tricks = ['자석 소용돌이', '돌풍 밀치기', '부스터 낙뢰', '스프링 발사'];
export const tunnelFactor = 1.36;
export function inTunnel(map: number, d: number) {
  const { lap, tunnel } = layouts[map];
  const m = d % lap;
  return tunnel.some(([a, b]) => m >= a && m < b);
}
export function obstacleX(d: number, t: number, limit: number) {
  return Math.sin(d + t * 1.75) * limit * 0.78;
}
export const warning = 0.95,
  duration = 4.2;
export const descriptions = [
  '단숨에 로켓 가속',
  '감속 해제 후 4초 보호',
  '앞 카트를 옆으로 밀기',
  '앞 카트 미끄러짐',
  '코너 감속 없이 가속',
  '실드와 짧은 가속',
  '추격 중 더 오래 가속',
  '즉시 속도를 높여 추월',
  '선두 카트 견제',
  '지속 시간 무작위 가속',
  '감속을 지우고 질주',
];
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));
export const fallTime = 1.45;
export function exposed(map: number, d: number) {
  const m = d % layouts[map].lap;
  return layouts[map].danger.some(([a, b]) => m >= a && m < b);
}
export type Mode = 'item' | 'speed';
export const gaugeSeconds = 1.95;
function jumpStart(map: number, d: number) {
  return map === factory && d > 15300 ? 15396 : layouts[map].jump;
}
export function overGap(map: number, d: number) {
  if (!map) return false;
  const u = (d % layouts[map].lap) - jumpStart(map, d % layouts[map].lap);
  return u >= 12 && u < 42;
}
export function jumpHeight(map: number, d: number) {
  if (!map) return 0;
  const u = (d % layouts[map].lap) - jumpStart(map, d % layouts[map].lap);
  if (u < 0 || u >= 42) return 0;
  if (u <= 12) return u / 4;
  const f = (u - 12) / 30;
  return (1 - f) * (3 + 13 * f);
}
export function createRace(ids: number[], map: number, laps: number, seed: number, mode: Mode = 'item') {
  if (map === factory) laps = 1;
  const rng = new Rng(seed);
  const grid = [...ids];
  for (let i = grid.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [grid[i], grid[j]] = [grid[j], grid[i]];
  }
  const route = track(map);
  const limit = (ids.length > 8 ? 10 : ids.length > 4 ? 8 : 6) + route.layout.width;
  const {
    cuts,
    layout: { lap, zones: originalZones, traps },
  } = route;
  const active: ActiveItem[] = [];
  const boxes = new Rng(seed ^ 0x7ab25);
  const forkRng = new Rng(seed ^ 0x7621);
  const columns = Math.min(ids.length, Math.floor(limit / 2));
  const startX = (i: number) =>
    ((i % columns) - (Math.min(columns, ids.length - Math.floor(i / columns) * columns) - 1) / 2) * 4;
  const strategy = new Rng(seed ^ 0x321fa);
  const speedMode = mode === 'speed';
  const upperCuts = cuts.filter((k) => k.upper);
  const zones = speedMode ? [] : originalZones.flatMap((d, i) => {
    const next = originalZones[i + 1] ?? lap;
    const gap = next - d;
    for (const fraction of [0.5, 0.25, 0.75]) {
      const mid = d + Math.round(gap * fraction);
      if (Math.min(mid - d, next - mid) < 75) continue;
      if (cuts.some(k => mid >= k.start - 10 && mid <= k.end + 10)) continue;
      if (route.layout.tunnel.some(([a,b]) => mid >= a && mid <= b)) continue;
      return [d, mid];
    }
    return [d];
  });
  const items = zones.flatMap((d) =>
    Array.from({ length: columns + 1 }, (_, i) => ({
      d,
      x: (i / columns - 0.5) * 2 * (limit - 0.45),
      ready: 0,
    })),
  );
  const cars = grid.map((id, i) => ({
    id,
    def: CHARACTERS[id],
    d: -4 - 5.2 * Math.floor(i / columns),
    x: startX(i),
    v: 0,
    steer: 0,
    target: startX(i),
    pace: 1,
    next: 0,
    cast: 3 + i * 1.29,
    boost: 0,
    slow: 0,
    shield: 0,
    drift: 0,
    grip: 0,
    charge: 0,
    reserve: strategy.range(450, 1550),
    stock: 0,
    mini: 0,
    full: 0,
    spent: 0,
    midDrift: 0,
    upper: false,
    climbs: 0,
    misses: 0,
    rampStart: -1,
    missAt: -10,
    finish: 0,
    retired: false,
    elapsed: 0,
    bound: limit,
    shortcut: false,
    shortcuts: 0,
    previousD: 0,
    pullUntil: 0,
    item: 0,
    pickup: -10,
    reward: '',
    // 화면 표시 전용 기록(판정에는 쓰지 않음): 스킬 사용 시각·대상, 마지막 피격 원인
    used: -10,
    aim: '',
    struck: -10,
    struckBy: '',
    hit: -10,
    tunnel: false,
    trapHit: -10,
    falling: false,
    falls: 0,
    returned: -10,
  }));
  const forks = Array.from({ length: laps * cuts.length }, () => ({ seen: 0, taken: 0 }));
  const goal = lap * laps;
  let t = 0,
    trouble = 10,
    trick = 0,
    round = 0,
    attack = -10,
    news = '',
    announced = 0;
  const sorted = () => [...cars].sort((a, b) => (a.finish && b.finish ? a.finish - b.finish : b.d - a.d));
  function announce(s: string) {
    news = s;
    announced = t;
  }
  // Reuse a private order buffer. Public snapshots remain independent.
  const live = cars.slice();
  let launched = false;
  function launch() {
    if (launched || t > 0) return;
    launched = true;
    for (const c of cars) {
      if (c.d >= 0 || c.v > 0) continue;
      c.boost = launchDuration;
      c.v = 27;
    }
  }
  function step() {
    if (!launched) launch();
    t += dt;
    live.length = 0;
    for (const car of cars) if (!car.finish && !car.retired) live.push(car);
    live.sort((a, b) => b.d - a.d);
    if (!live.length) return;
    if (!speedMode && t >= trouble) {
      trouble += rng.range(10, 13);
      trick = round++ % 2 === 0 ? 0 : 1 + (((seed >>> 0) + Math.floor(round / 2) - 1) % tricks.length);
      attack = t;
    }
    // A visible wind-up precedes the impact. Shields are checked at impact time.
    const phase = t - attack;
    if (phase >= warning && phase < warning + dt) {
      for (const c of live) {
        if (c.shield > t || c.falling) continue;
        if (!c.shortcut && exposed(map, c.d) && Math.abs(c.x) > limit * 0.52) {
          c.falling = true;
          c.falls++;
          c.boost = 0;
          c.steer = 0;
        }
        c.hit = t;
        c.struck = t;
        c.struckBy = '꾸로';
        const hit = rng.range(1.1, 2.1);
        if (!trick) {
          if (map === 4) c.boost = 0;
          if (map === 2) c.charge = 0;
          if (map === 1 || map === 3 || map === 5) c.steer = -Math.sign(c.x || 1) * 17;
          if (map === 5) c.boost = 0;
          if (map === 6) {
            c.charge = 0;
            c.boost = 0;
            c.slow = Math.max(c.slow, t + 0.4);
          }
        }
        if (trick === 3) {
          c.boost = 0;
          c.charge = 0;
          c.cast = Math.max(c.cast, t + 2);
        }
        c.slow = Math.max(c.slow, t + (trick === 4 ? 0.55 : hit));
        c.target = trick === 1 ? 0 : trick === 2 ? limit - 1 : -Math.sign(c.x || 1) * (limit - 1);
        c.next = Math.max(c.next, t + 0.9);
      }
    }
    live.forEach((c, i) => {
      c.previousD = c.d;
      if (t - c.missAt < 1.25) return;
      if (c.rampStart >= 0 && c.missAt >= 0) {
        c.rampStart = -1;
        c.v = 22;
        c.steer = 0;
        c.target = c.x = 0;
      }
      if (c.falling) {
        c.v = Math.max(0, c.v - 60 * dt);
        if (t - c.hit >= fallTime) {
          // Never rewind across a fork or merge and count the same split twice.
          const m = c.d % lap;
          let checkpoint = 0;
          for (const cut of cuts) if (m >= cut.start) checkpoint = m >= cut.end ? cut.end : cut.start;
          c.d -= Math.min(12, m - checkpoint);
          c.falling = false;
          c.returned = t;
          c.x = c.target = 0;
          c.steer = c.charge = c.drift = c.slow = 0;
          c.v = 14;
          c.shield = t + 1.8;
        }
        return;
      }
      const ahead = live[i - 1]?.falling ? undefined : live[i - 1];
      if (!speedMode && t >= c.cast) {
        c.cast = t + rng.range(12, 17);
        announce(c.def.name + '  ·  ' + powers[c.id]);
        c.used = t;
        c.aim = '';
        const mark = (v: (typeof cars)[number]) => {
          c.aim = v.def.name;
          v.struck = t;
          v.struckBy = c.def.name;
        };
        switch (c.id) {
          case 0:
            c.boost = t + 1.65;
            break;
          case 1:
            c.shield = t + 4;
            c.slow = 0;
            c.boost = t + 1;
            break;
          case 2:
            if (ahead && ahead.shield <= t) {
              mark(ahead);
              ahead.steer = 12;
              ahead.target = 5;
              ahead.slow = t + 1;
            }
            c.boost = t + (ahead ? 1 : 1.5);
            break;
          case 3:
            if (ahead && ahead.shield <= t) {
              mark(ahead);
              ahead.slow = t + 1.3;
              ahead.target = -ahead.x;
            }
            c.boost = t + (ahead ? 0.85 : 1.5);
            break;
          case 4:
            c.grip = t + 4;
            c.boost = t + 1.25;
            break;
          case 5:
            c.shield = t + 2.5;
            c.boost = t + 1.25;
            break;
          case 6:
            c.boost = t + (i ? 1.9 : 1.2);
            break;
          case 7:
            c.v = Math.max(c.v, 46);
            c.boost = t + 1.2;
            break;
          case 8:
            if (i && live[0].shield <= t) {
              mark(live[0]);
              live[0].slow = t + 1.15;
            }
            c.boost = t + (i ? 1 : 1.55);
            break;
          case 9:
            c.boost = t + rng.range(0.7, 2.7);
            break;
          case 10:
            c.slow = 0;
            c.boost = t + 1.55;
            break;
        }
      }
      if (t >= c.next) {
        c.next = t + rng.range(1.1, 2.2);
        if (c.d > goal * (map === factory ? 0.8 : 0.55)) {
          c.pace = rng.range(0.7, 1.3);
          c.next += 1.8;
        } else c.pace = rng.range(0.88, 1.12);
        c.target = rng.range(-limit + 0.4, limit - 0.4);
      }
      if (trick === 4 && t - c.hit < 0.68) c.steer = 0;
      if (c.shortcut) c.target = clamp(c.target, c.bound);
      const corner = c.shortcut ? 0 : route.bend(c.d + 4);
      const previousDrift = c.drift;
      const arc = speedMode && t > launchDuration && !c.shortcut && c.rampStart < 0 ? route.slide(c.d) : 0;
      c.drift = c.v <= 17 ? 0 : speedMode ? arc : Math.abs(corner) > .51 ? corner : 0;
      // Set up wide, clip the inside of the bend and unwind on exit.
      if (speedMode && !c.shortcut && c.rampStart < 0) {
        const next = route.slide(c.d + 38);
        const line = arc ? (next * arc > 0 ? .56 * arc : -.23 * arc) : -.58 * next;
        if (arc || next) c.target = limit * line + (c.id % 3 - 1) * .65;
      }
      if (speedMode) {
        if (c.drift && c.stock < 2) {
          // Reward distance carried through the bend, including boosted drifting.
          c.charge += dt * Math.min(1.28, c.v / 30) * (0.75 + 0.46 * Math.abs(c.drift));
          if (c.charge >= gaugeSeconds - 1e-9) {
            c.stock++;
            c.charge = Math.max(0, c.charge - gaugeSeconds);
          }
        }
        if (previousDrift && previousDrift * c.drift <= 0) {
          c.mini = t + 0.85;
          c.boost = Math.max(c.boost, c.mini);
        }
        const ramp = upperCuts.find((k) => k.start >= c.d && k.start - c.d < c.reserve);
        const ready = ramp && ramp.start - c.d < 28;
        // Preserve one charge for a nearby ramp. Spend surplus even during a drift.
        if (
          c.stock > 0 &&
          c.full <= t &&
          c.slow <= t &&
          (ready ||
            c.stock === 2 ||
            (!ramp && ((c.drift && (c.reserve < 1250 || Math.abs(c.drift) > 0.65)) || (!c.drift && c.mini <= t) || goal - c.d < 120)))
        ) {
          c.stock--;
          c.spent++;
          if (c.drift) c.midDrift++;
          c.full = t + 1.45;
          c.boost = c.full;
        }
      } else if (c.drift) c.charge += dt;
      else if (c.charge > 0.65) {
        c.boost = Math.max(c.boost, t + 0.45);
        c.charge = 0;
      }
      const draft =
        ahead && ahead.shortcut === c.shortcut && ahead.d - c.d < 10 && Math.abs(ahead.x - c.x) < 2.2;
      if (draft && ahead.d - c.d < 5) c.target = ahead.x > 0 ? ahead.x - 3 : ahead.x + 3;
      const section = c.d % lap;
      const ice = map === 3 && section >= 150 && section < 360 && c.grip <= t;
      const belt =
        Math.abs(c.x) < 3 &&
        ((map === 4 && belts.some(([a, b]) => section >= a && section < b)) ||
          (map === 5 && section >= railBoost[0] && section < railBoost[1]));
      const sand =
        map === 6 &&
        section >= quicksand[0] &&
        section < quicksand[1] &&
        Math.abs(c.x) > limit * 0.5 &&
        c.grip <= t;
      c.steer += (clamp((c.target - c.x) * 2, 5) - c.steer) * (ice ? 0.032 : 0.12);
      if (c.hit >= attack && c.hit > 0 && t - c.hit < 0.9 && c.shield <= t) {
        if (trick === 1) c.steer = -c.x * 4;
        if (trick === 2) c.steer = 10;
      }
      c.x = clamp(c.x + c.steer * dt, limit);
      const catchup =
        Math.min(4, (live[0].d - c.d) * 0.08) * (c.d > goal * (map === factory ? 0.8 : 0.55) ? 0 : 1);
      const speed =
        ((belt ? 37 : 30) * c.pace + catchup + (draft ? 3 : 0) - (c.grip > t ? 0 : Math.abs(c.drift) * (speedMode ? 5 : 7))) *
        (c.pullUntil > t ? 1.58 : c.boost > t ? (speedMode ? 1.52 : 1.4) : 1) *
        (c.mini > t && c.full > t ? 1.08 : 1) *
        (speedMode && c.upper ? 1.12 : 1) *
        (c.slow > t ? 0.55 : 1) *
        (sand ? 0.8 : 1);
      c.v += (speed - c.v) * dt * 3;
      const before = c.d;
      const base = Math.floor(before / lap) * lap;
      // Tunnel speed is a distance modifier, never stored in the engine or boost timer.
      let distance = dt * c.v;
      for (const [entry, exit] of route.layout.tunnel) {
        if (section >= exit || section + distance <= entry) continue;
        const inside = Math.min(
          distance - Math.max(0, entry - section),
          (exit - Math.max(section, entry)) / tunnelFactor,
        );
        distance += inside * (tunnelFactor - 1);
        break;
      }
      if (
        !speedMode &&
        map === 1 &&
        before < base + 540 &&
        before + distance >= base + 540 &&
        Math.abs(c.x - limit * 0.6) < 2.3
      ) {
        c.reward = '황금 보물 · 가속';
        c.pickup = t;
        c.boost = Math.max(c.boost, t + 1.7);
        announce(c.def.name + '  ·  황금 보물 발견!');
      }
      const cut = cuts.find((k) => before < base + k.end && before + distance >= base + k.start);
      if (cut) {
        const fork = base + cut.start,
          merge = base + cut.end;
        if (before < fork && before + distance >= fork) {
          const chance = 0.24 + (0.34 * i) / Math.max(1, live.length - 1);
          const split = forks[(base / lap) * cuts.length + cut.id];
          const last = split.seen === cars.length - 1;
          if (cut.upper) {
            const boostEnd = speedMode ? c.full : c.boost;
            const trying = boostEnd > t;
            c.upper = c.shortcut = trying && c.v >= 31.5 && boostEnd - t >= 0.24;
            if (c.upper) {
              c.climbs++;
              announce(c.def.name + ' · 2층 진입!');
            } else if (trying) {
              c.rampStart = fork;
              c.missAt = -10;
            }
          } else {
            // Keep both paths in play even in a two-kart race.
            c.shortcut =
              last && split.taken === 0
                ? true
                : last && split.taken === split.seen
                  ? false
                  : forkRng.next() < chance;
          }
          split.seen++;
          if (c.shortcut) split.taken++;
          if (c.shortcut) {
            c.shortcuts++;
            if (!c.upper) announce(c.def.name + '  ·  지름길 진입');
          }
        }
        if (c.shortcut) {
          const enter = Math.max(before, fork);
          const remaining = distance - (enter - before);
          const toExit = (merge - enter) / cut.ratio;
          if (remaining >= toExit) {
            c.d = merge + remaining - toExit;
            c.shortcut = false;
            c.upper = false;
          } else c.d = enter + remaining * cut.ratio;
        } else c.d += distance;
        c.bound = c.shortcut ? cut.width(c.d % lap, limit) : limit;
      } else {
        c.d += distance;
        c.bound = limit;
      }
      if (c.rampStart >= 0 && c.d >= c.rampStart + 68) {
        c.missAt = t;
        c.misses++;
        c.v = 0;
        c.boost = c.full = c.mini = 0;
        c.struck = t;
        c.struckBy = '2층 진입 실패';
        announce(c.def.name + ' · 벽 충돌! 1층 복귀');
      }
      c.tunnel = inTunnel(map, c.d);
      if (
        !c.shortcut &&
        c.shield <= t &&
        traps.some(
          (d) => before < base + d && c.d >= base + d && Math.abs(c.x - obstacleX(d, t, limit)) < 2.35,
        )
      ) {
        c.trapHit = t;
        c.slow = Math.max(c.slow, t + 1.05);
        c.v *= 0.68;
        c.steer = -Math.sign(c.x || 1) * 9;
        announce(c.def.name + '  ·  이동 장애물 충돌');
      }
      c.x = clamp(c.x, c.bound);
      // Sweep the kart through the pickup plane, including fast boosted frames.
      // Only inspect the row actually crossed, not every box on every step.
      const zone = speedMode ? -1 : zones.findIndex((d) => before < base + d && c.d >= base + d);
      if (zone >= 0)
        for (let k = zone * (columns + 1); k < (zone + 1) * (columns + 1); k++) {
          const item = items[k];
          if (item.ready > t || Math.abs(item.x - c.x) > Math.min(2.15, 0.9 * (limit - 0.45) / columns)) continue;
          item.ready = t + respawn;
          c.item++;
          c.pickup = t;
          c.reward = useBox(active, boxes, live, c, t);
          announce(c.def.name + '  ·  ' + c.reward);
          break;
        }
      if (c.d >= goal) {
        c.finish = t - (c.d - goal) / c.v;
        c.d = goal;
      }
    });
    if (active.length) resolveItems(active, live, t);
    // Resolve tyre contact in track coordinates. No forward teleport across the line.
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i],
          b = live[j];
        if (
          (trick === 4 && t - Math.max(a.hit, b.hit) < 0.68) ||
          a.rampStart >= 0 ||
          b.rampStart >= 0 ||
          a.falling ||
          b.falling ||
          a.finish ||
          b.finish ||
          Math.abs(a.d - b.d) > 3.2
        )
          continue;
        if (a.shortcut !== b.shortcut) {
          const m = (a.shortcut ? a.d : b.d) % lap;
          const cut = cuts.find((k) => m >= k.start && m < k.end);
          if (!cut) continue;
          const s = Math.round(m - cut.start);
          if (cut.away[s] > 1) continue;
        }
        const gap = a.x - b.x;
        if (Math.abs(gap) >= 2.35) continue;
        const push = Math.sign(gap || 1) * (2.35 - Math.abs(gap)) * 0.5;
        a.x = clamp(a.x + push, a.bound);
        b.x = clamp(b.x - push, b.bound);
        const rear = a.d > b.d ? b : a;
        rear.v = Math.min(rear.v, (a.v + b.v) * 0.5);
      }
  }
  return {
    cars,
    launch,
    mode,
    items,
    active,
    zones,
    limit,
    route,
    trickId: () => trick,
    get attack() {
      return t - attack < duration ? t - attack : -1;
    },
    sorted,
    step,
    goal,
    map,
    get time() {
      return t;
    },
    get message() {
      if (map === factory && !cars.some((c) => c.finish) && cars.some((c) => c.d > goal - 350))
        return 'FINAL 350 m · 마지막 점프!';
      const fallen = cars.filter((c) => c.falling);
      if (fallen.length)
        return (
          '꾸로의 ' +
          (trick ? tricks[trick - 1] : courses[map].hazard) +
          '  ·  ' +
          fallen[0].def.name +
          (fallen.length > 1 ? ' 외 ' + (fallen.length - 1) + '명' : '') +
          ' 추락!'
        );
      if (t - attack < duration)
        return (
          '꾸로의 장난  ·  ' +
          (trick ? tricks[trick - 1] : courses[map].hazard) +
          (t - attack < warning ? ' 주의!' : '')
        );
      return t - announced < 1.55 ? news : '';
    },
  };
}
export type Race = ReturnType<typeof createRace>;

// Advance only during active play. The finish window consumes real seconds,
// while the fixed physics steps consume simulated seconds at the selected speed.
export function raceClock(race: Race) {
  let activeTime = 0,
    remaining = 0,
    windowLeft: number | null = null,
    done = false;
  return {
    get left() {
      return windowLeft;
    },
    get done() {
      return done;
    },
    advance(seconds: number, speed: number) {
      if (done || seconds <= 0) return;
      const closing = windowLeft !== null;
      if (windowLeft !== null) {
        seconds = Math.min(windowLeft, seconds);
        windowLeft = Math.max(0, windowLeft - seconds);
      }
      activeTime += seconds;
      remaining += seconds * speed;
      while (remaining + 1e-10 >= dt) {
        race.step();
        remaining -= dt;
        for (const c of race.cars)
          if (c.finish && !c.elapsed) c.elapsed = activeTime - (remaining + race.time - c.finish) / speed;
        if (race.cars.every((c) => c.finish)) {
          done = true;
          windowLeft = null;
          return;
        }
        if (!closing && race.cars.some((c) => c.finish)) {
          windowLeft = 5;
          remaining = 0;
          return;
        }
      }
      if (windowLeft !== null && windowLeft < 1e-9) {
        for (const c of race.cars) if (!c.finish) c.retired = true;
        windowLeft = 0;
        done = true;
      }
    },
  };
}
