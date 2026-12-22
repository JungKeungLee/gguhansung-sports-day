import { CHARACTERS } from '../game/characters';
import { Rng } from '../game/rng';

export const courses = [
  {
    name: '꾸한성 붉은밤',
    theme: '빛의 도심',
    neon: '#ff4867',
    sky: '#611538',
    road: '#272736',
    turns: 3,
    hazard: '불꽃 폭발',
  },
  {
    name: '워니의 번개 협곡',
    theme: '고속 연속 코너',
    neon: '#c28bff',
    sky: '#361263',
    road: '#242145',
    turns: 5,
    hazard: '낙뢰',
  },
  {
    name: '만조의 바다',
    theme: '푸른 파도',
    neon: '#28faff',
    sky: '#00417c',
    road: '#153c55',
    turns: 4,
    hazard: '너울',
  },
  {
    name: '꾸로의 용암 성',
    theme: '급커브와 용암',
    neon: '#ff9528',
    sky: '#731708',
    road: '#422334',
    turns: 6,
    hazard: '용암 분출',
  },
];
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
export const lap = 720;
export const dt = 1 / 60;
export function bend(distance: number, map: number) {
  return Math.sin((distance / lap) * Math.PI * 2 * courses[map].turns);
}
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
export function createRace(ids: number[], map: number, laps: number, seed: number) {
  const rng = new Rng(seed);
  const grid = [...ids];
  for (let i = grid.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [grid[i], grid[j]] = [grid[j], grid[i]];
  }
  const cars = grid.map((id, i) => ({
    id,
    def: CHARACTERS[id],
    d: -4 - 4.6 * Math.floor(i / 3),
    x: ((i % 3) - 1) * 4,
    v: 0,
    steer: 0,
    target: ((i % 3) - 1) * 4,
    pace: 1,
    next: 0,
    cast: 3 + i * 1.29,
    boost: 0,
    slow: 0,
    shield: 0,
    drift: 0,
    grip: 0,
    charge: 0,
    finish: 0,
    item: 0,
  }));
  const goal = lap * laps;
  let t = 0,
    trouble = 10,
    news = '',
    announced = 0;
  const sorted = () => [...cars].sort((a, b) => (a.finish && b.finish ? a.finish - b.finish : b.d - a.d));
  function announce(s: string) {
    news = s;
    announced = t;
  }
  function step() {
    t += dt;
    const live = sorted().filter((c) => !c.finish);
    if (!live.length) return;
    if (t >= trouble) {
      trouble += rng.range(12, 17);
      announce('꾸로의 장난  ·  ' + courses[map].hazard);
      for (const c of live)
        if (c.shield <= t) {
          const hit = rng.range(0.35, 1.25);
          if (map === 0) c.slow = t + hit;
          if (map === 1) {
            c.boost = 0;
            c.slow = t + hit * 0.8;
          }
          if (map === 2) {
            c.steer = -Math.sign(c.x || 1) * 12;
            c.slow = t + hit * 0.55;
          }
          if (map === 3) c.slow = t + hit * (Math.abs(c.x) > 3 ? 1.3 : 0.55);
          c.target = -Math.sign(c.x || 1) * 5;
        }
    }
    live.forEach((c, i) => {
      const ahead = live[i - 1];
      if (t >= c.cast) {
        c.cast = t + rng.range(12, 17);
        announce(c.def.name + '  ·  ' + powers[c.id]);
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
              ahead.steer = 12;
              ahead.target = 5;
              ahead.slow = t + 1;
            }
            c.boost = t + (ahead ? 1 : 1.5);
            break;
          case 3:
            if (ahead && ahead.shield <= t) {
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
            if (i && live[0].shield <= t) live[0].slow = t + 1.15;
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
      if (c.d >= (c.item + 0.5) * lap) {
        c.item++;
        const victim = live
          .slice(0, i)
          .reverse()
          .find((a) => a.shield <= t);
        if (victim && rng.chance(0.45, 1)) {
          victim.slow = t + 1.1;
          announce(c.def.name + '  ▸  ' + victim.def.name + '  ·  잉크탄');
        } else {
          c.boost = Math.max(c.boost, t + 1.2);
          announce(c.def.name + '  ·  부스터 획득');
        }
      }
      if (t >= c.next) {
        c.next = t + rng.range(1.1, 2.2);
        c.pace = rng.range(0.88, 1.12);
        c.target = rng.range(-5.6, 5.6);
      }
      const corner = bend(c.d, map);
      c.drift = Math.abs(corner) > 0.78 && c.v > 17 ? corner : 0;
      if (c.drift) c.charge += dt;
      else if (c.charge > 0.65) {
        c.boost = Math.max(c.boost, t + 0.45);
        c.charge = 0;
      }
      const draft = ahead && ahead.d - c.d < 10 && Math.abs(ahead.x - c.x) < 2.2;
      if (draft && ahead.d - c.d < 5) c.target = ahead.x > 0 ? ahead.x - 3 : ahead.x + 3;
      c.steer += (clamp((c.target - c.x) * 2, 5) - c.steer) * 0.12;
      c.x = clamp(c.x + c.steer * dt, 6);
      const catchup = Math.min(4, (live[0].d - c.d) * 0.08);
      const speed =
        (30 * c.pace + catchup + (draft ? 3 : 0) - (c.grip > t ? 0 : Math.abs(c.drift) * 3)) *
        (c.boost > t ? 1.4 : 1) *
        (c.slow > t ? 0.55 : 1);
      c.v += (speed - c.v) * dt * 3;
      c.d += dt * c.v;
      if (c.d >= goal) {
        c.finish = t - (c.d - goal) / c.v;
        c.d = goal;
      }
    });
    // Resolve tyre contact in track coordinates. No forward teleport across the line.
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i],
          b = live[j];
        if (a.finish || b.finish || Math.abs(a.d - b.d) > 3.2) continue;
        const gap = a.x - b.x;
        if (Math.abs(gap) >= 2.35) continue;
        const push = Math.sign(gap || 1) * (2.35 - Math.abs(gap)) * 0.5;
        a.x = clamp(a.x + push, 6);
        b.x = clamp(b.x - push, 6);
        const rear = a.d > b.d ? b : a;
        rear.v = Math.min(rear.v, (a.v + b.v) * 0.5);
      }
  }
  return {
    cars,
    sorted,
    step,
    goal,
    map,
    get time() {
      return t;
    },
    get message() {
      return t - announced < 1.55 ? news : '';
    },
  };
}
export type Race = ReturnType<typeof createRace>;
