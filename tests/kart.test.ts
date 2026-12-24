import { gridSlot, subject } from '../src/kart/broadcast';
import { expect, it } from 'vitest';
import { courses, createRace, raceClock, lap, inTunnel, quicksand, railBoost } from '../src/kart/race';
import { CHARACTERS } from '../src/game/characters';

function run(n: number, map: number, laps: number, seed: number) {
  const race = createRace(
    CHARACTERS.slice(0, n).map((_, i) => i),
    map,
    laps,
    seed,
  );
  const events = new Set<string>();
  for (let i = 0; i < 60 * 700 && race.cars.some((c) => !c.finish); i++) {
    race.step();
    events.add(race.message);
    if (race.cars.some((c) => Math.abs(c.x) > race.limit || !isFinite(c.d))) throw Error('track');
  }
  expect(race.cars.every((c) => c.finish > 0 && c.d === race.goal)).toBe(true);
  expect([...events].some((e) => e.includes('꾸로'))).toBe(true);
  const order = race.sorted();
  expect(order.every((c, i) => !i || c.finish >= order[i - 1].finish)).toBe(true);
  return order.map((c) => [c.id, c.finish]);
}
it.each(courses.map((_, i) => i))('코스 %i에서 소수·전체 참가자 완주', (map) => {
  for (const n of [2, 6, 11]) run(n, map, n === 2 ? 1 : 2, 123 + map);
});
it('같은 시드의 카트 순서와 기록이 일치한다', () => expect(run(11, 1, 2, 8)).toEqual(run(11, 1, 2, 8)));

it('인원별 출발 폭을 늘리고 그리드가 도로 밖으로 벗어나지 않는다', () => {
  for (let n = 2; n <= 11; n++) {
    const r = createRace(
      Array.from({ length: n }, (_, i) => i),
      0,
      1,
      5,
    );
    expect(r.limit).toBe(n <= 4 ? 6 : n <= 8 ? 8 : 10);
    expect(r.cars.every((c) => Math.abs(c.x) <= r.limit)).toBe(true);
    expect(new Set(r.cars.map((c) => [c.d, c.x].join(','))).size).toBe(n);
  }
});

it('같은 상자는 먼저 닿은 카트만 획득하고 3초 뒤 다시 획득한다', () => {
  const r = createRace([0, 1, 2], 0, 1, 10);
  const item = r.items[1];
  const [first, second, miss] = r.cars;
  function approach(c: typeof first, x = item.x) {
    Object.assign(c, { d: item.d - 0.05, x, target: x, v: 42, next: 9, steer: 0 });
  }
  approach(first);
  approach(second);
  approach(miss, 0);
  r.step();
  expect(first.item + second.item).toBe(1);
  expect(miss.item).toBe(0);
  expect(item.ready - r.time).toBeCloseTo(3);
  while (r.time < 2.8) r.step();
  approach(miss);
  r.step();
  expect(miss.item).toBe(0);
  while (r.time < item.ready) r.step();
  approach(miss);
  r.step();
  expect(miss.item).toBe(1);
});

it.each(courses.map((_, i) => i))('꾸로 예고, 실제 감속, 실드 방어, 퇴장까지 확인 · 코스 %i', (map) => {
  const r = createRace([0, 9], map, 1, 10);
  while (r.attack < 0) r.step();
  const [a, b] = r.cars;
  for (const c of r.cars) {
    c.cast = 99;
    c.slow = 0;
    c.shield = 0;
    c.boost = 0;
    c.v = 30;
  }
  b.shield = r.time + 5;
  while (r.attack < 0.9) r.step();
  expect(a.hit).toBe(-10);
  while (r.attack < 1) r.step();
  expect(a.hit).toBeCloseTo(10.95, 1);
  expect(a.slow).toBeGreaterThan(r.time);
  expect(b.hit).toBe(-10);
  const speed = a.v;
  while (r.attack < 1.45) r.step();
  expect(a.v).toBeLessThan(speed);
  while (r.time < 14.1) r.step();
  expect(r.message).toContain('꾸로');
  while (r.time < 14.3) r.step();
  expect(r.attack).toBe(-1);
});

it.each(courses.map((_, i) => i))(
  '최대 도로 폭의 코너에서도 안쪽 경계가 역행하지 않는다 · 코스 %i',
  (map) => {
    const {
      frame,
      layout: { lap, width },
    } = createRace([0, 1], map, 1, 30).route;
    let min = Infinity;
    for (let i = 0; i < lap; i++) {
      const dir = frame(i + 1).p.sub(frame(i).p);
      for (const side of [-12.5 - width, 12.5 + width]) {
        const edge = frame(i + 1, side).p.sub(frame(i, side).p);
        min = Math.min(min, edge.dot(dir));
      }
    }
    expect(min).toBeGreaterThan(0.05);
  },
);

it.each(courses.map((_, i) => i))('지름길 %i · 양쪽 진입, 매끄러운 합류, 랩별 횟수와 완주', (map) => {
  for (const n of [2, 6, 11]) {
    const race = createRace(
      Array.from({ length: n }, (_, i) => i),
      map,
      2,
      711,
    );
    const {
      cuts,
      frame,
      layout: { lap },
    } = race.route;
    for (const cut of cuts) {
      expect(cut.length).toBeLessThan(cut.span);
      for (const d of [cut.start, cut.end]) {
        const a = frame(d - 0.001, 2, 0, true),
          b = frame(d + 0.001, 2, 0, true);
        expect(a.p.distanceTo(b.p)).toBeLessThan(0.01);
      }
    }
    const passes = Array.from({ length: cuts.length * (race.goal / lap) }, () => new Set<number>());
    const prev = race.cars.map((c) => c.d);
    for (let i = 0; i < 42000 && race.cars.some((c) => !c.finish); i++) {
      race.step();
      race.cars.forEach((c, j) => {
        if (
          (c.d < prev[j] && (c.returned !== race.time || prev[j] - c.d > 12.00001)) ||
          c.d - prev[j] > 1.5 ||
          Math.abs(c.x) > c.bound + 0.001
        )
          throw Error('경로 이탈');
        prev[j] = c.d;
        if (c.shortcut)
          passes[
            Math.floor(c.d / lap) * cuts.length +
              cuts.findIndex((k) => c.d % lap >= k.start && c.d % lap < k.end)
          ].add(c.id);
      });
    }
    for (const [index, set] of passes.entries()) {
      if (cuts[index % cuts.length].upper) continue;
      expect(set.size).toBeGreaterThan(0);
      expect(set.size).toBeLessThan(n);
    }
    for (const c of race.cars) {
      expect(c.finish).toBeGreaterThan(0);
      expect(c.shortcut).toBe(false);
      expect(c.shortcuts).toBe(passes.filter((s) => s.has(c.id)).length);
    }
  }
});

it('places all racers in distinct introduction slots', () => {
  for (let n = 2; n <= 11; n++) {
    const slots = Array.from({ length: n }, (_, i) => JSON.stringify(gridSlot(i, n)));
    expect(new Set(slots).size).toBe(n);
  }
});
it('cycles the camera and respects manual follow and the final straight', () => {
  const cars = createRace([0, 1, 2, 3, 4], 0, 1, 123).cars.sort((a, b) => a.id - b.id);
  const cycle = (n: number) =>
    [0, 1, 2, 3, 4].map((i) => subject(cars.slice(0, n), lap, i * 3.25, -1).car.id);
  expect(cycle(5)).toEqual([0, 2, 4, 2, 0]);
  expect(cycle(2)).toEqual([0, 1, 0, 1, 0]);
  expect(subject(cars, lap, 7, 1).car).toBe(cars[1]);
  cars[0].d = lap - 149;
  expect(subject(cars, lap, 7, -1).car).toBe(cars[0]);
});

it.each([1, 2, 3, 4, 5, 6])('피격 추락, 실드 방어와 12m 후방 복귀 · %i', (map) => {
  const r = createRace([0, 1, 2], map, 1, 33);
  while (r.attack < 0.93) r.step();
  const [a, b, c] = r.cars;
  for (const car of r.cars) {
    car.shortcut = false;
    car.d = r.route.layout.danger[0][0] + 12;
    car.shield = 0;
    car.cast = 99;
    car.x = car.target = r.limit;
    car.steer = 0;
  }
  b.shield = r.time + 4;
  b.x = -r.limit;
  c.x = 0;
  while (r.attack < 1) r.step();
  expect(a.falling).toBe(true);
  expect(b.falling || c.falling).toBe(false);
  const d = a.d;
  for (let i = 0; i < 100 && a.falling; i++) r.step();
  expect(a.falling).toBe(false);
  expect(a.d).toBeCloseTo(d - 12);
  expect(a.shield).toBeGreaterThan(r.time);
  expect(a.v).toBeGreaterThan(0);
});

it.each([1, 2, 3, 4, 5, 6])('터널 구간을 벗어나면 가속이 남지 않음 · %i', (map) => {
  const r = createRace([0, 1], map, 2, 71),
    c = r.cars[0];
  for (const [start, end] of r.route.layout.tunnel) {
    for (const offset of map === 4 ? [0] : [0, r.route.layout.lap]) {
      expect(inTunnel(map, offset + start - 0.1)).toBe(false);
      expect(inTunnel(map, offset + start)).toBe(true);
      expect(inTunnel(map, offset + end)).toBe(false);
      c.d = offset + end - 0.2;
      c.v = 30;
      const d = c.d;
      r.step();
      expect(c.d - d).toBeCloseTo(c.v / 60 + 0.2 * (1 - 1 / 1.36));
      expect(c.tunnel).toBe(false);
      const e = c.d;
      r.step();
      expect(c.d - e).toBeCloseTo(c.v / 60);
    }
  }
});
it.each([0, 1, 2, 3])('꾸로의 추가 방해 발동과 실드 방어 · %i', (seed) => {
  const r = createRace([0, 1], 4, 2, seed);
  while (r.time < 20 || r.attack < 0 || r.attack >= 1) r.step();
  const [a, b] = r.cars;
  for (const c of r.cars)
    Object.assign(c, { d: 70, x: 3, cast: 90, slow: 0, shield: 0, boost: 99, shortcut: false, hit: -10 });
  b.shield = 99;
  while (r.attack < 1) r.step();
  expect(r.trickId()).toBe(seed + 1);
  expect(a.hit).toBeGreaterThan(20);
  expect(b.hit).toBe(-10);
  if (seed === 2) expect(a.boost).toBe(0);
});

it('급행 철로 8자 교차로는 위아래 도로 간격을 충분히 둔다', () => {
  const {
    frame,
    layout: { lap },
  } = createRace([0, 1], 5, 1, 1).route;
  const points = Array.from({ length: lap / 2 }, (_, i) => frame(i * 2).p);
  let crossings = 0;
  points.forEach((a, i) =>
    points.forEach((b, j) => {
      const apart = Math.min(Math.abs(i - j), points.length - Math.abs(i - j));
      if (j <= i || apart < 40 || Math.hypot(a.x - b.x, a.z - b.z) > 24) return;
      crossings++;
      expect(Math.abs(a.y - b.y)).toBeGreaterThan(26);
    }),
  );
  expect(crossings).toBeGreaterThan(0);
});

it('레일 가속과 모래 늪은 해당 구간에서만 속도에 영향을 준다', () => {
  function cruise(map: number, d: number, x: number) {
    const r = createRace([0, 1], map, 1, 3);
    const [c, other] = r.cars;
    other.d = 0;
    for (let i = 0; i < 90; i++) {
      Object.assign(c, {
        d,
        x,
        target: x,
        steer: 0,
        next: 99,
        cast: 99,
        pace: 1,
        boost: 0,
        slow: 0,
        shortcut: false,
      });
      r.step();
    }
    return c.v;
  }
  expect(cruise(5, railBoost[0] + 20, 0)).toBeGreaterThan(cruise(5, railBoost[0] - 40, 0) + 4);
  expect(cruise(6, quicksand[0] + 20, 7)).toBeLessThan(cruise(6, quicksand[0] + 20, 0) - 3);
  expect(cruise(6, quicksand[0] - 40, 7)).toBeCloseTo(cruise(6, quicksand[0] - 40, 0), 0);
});
it.each([1, 2])('완주 제한은 배속에 관계없이 실제 5초 · %i배속', (speed) => {
  const r = createRace([0, 1], 1, 1, 5),
    clock = raceClock(r);
  const [winner, other] = r.cars;
  winner.d = r.goal - 0.01;
  winner.v = 30;
  clock.advance(1 / 60, speed);
  expect(clock.left).toBe(5);
  clock.advance(4.99, speed);
  expect(other.retired).toBe(false);
  clock.advance(0.01, speed);
  expect(other.retired).toBe(true);
  expect(other.finish).toBe(0);
  expect(clock.done).toBe(true);
});
it('전원 완주 시 남은 대기시간 없이 종료', () => {
  const r = createRace([0, 1], 1, 1, 5),
    clock = raceClock(r);
  for (const c of r.cars) {
    c.d = r.goal - 0.1;
    c.v = 30;
  }
  clock.advance(1 / 60, 2);
  expect(clock.done).toBe(true);
  expect(clock.left).toBeNull();
});
it('팩토리는 1바퀴 고정, 기본 배속에서 약 4분', () => {
  const r = createRace(
    Array.from({ length: 11 }, (_, i) => i),
    4,
    2,
    9,
  );
  expect(r.goal).toBe(r.route.layout.lap);
  const clock = raceClock(r);
  for (let i = 0; i < 2700 && !clock.done; i++) clock.advance(0.1, 2);
  expect(clock.done).toBe(true);
  expect(r.sorted()[0].finish / 2).toBeGreaterThan(225);
  expect(r.sorted()[0].finish / 2).toBeLessThan(255);
});

it('스피드전은 드리프트로 충전·사용하며 아이템, 스킬, 꾸로가 없다', () => {
  const r = createRace([0, 1, 2], 1, 1, 9, 'speed');
  let mini = false;
  for (let i = 0; i < 3600 && !r.cars.every((c) => c.finish); i++) {
    r.step();
    mini ||= r.cars.some((c) => c.mini > r.time);
    if (r.attack >= 0 || r.cars.some((c) => c.item || c.used >= 0 || c.stock > 2 || c.stock < 0))
      throw Error('mode');
  }
  expect(r.items).toHaveLength(0);
  expect(mini).toBe(true);
  expect(r.cars.some((c) => c.midDrift > 0)).toBe(true);
  expect(r.cars.every((c) => c.finish)).toBe(true);
});
it.each(['item', 'speed'] as const)('부스터 전용 고가, 벽 충돌 및 하단 합류 · %s', (mode) => {
  const r = createRace([0, 1, 2], 4, 1, 7, mode);
  const [fast, weak, plain] = r.cars;
  const gate = r.route.cuts.find((c) => c.upper)!;
  expect(gate.length).toBeLessThan(gate.span);
  expect(r.route.frame(gate.start + 120, 0, 0, true).p.y - r.route.frame(gate.start + 120).p.y).toBeCloseTo(
    12,
  );
  for (const c of r.cars)
    Object.assign(c, { d: gate.start - 0.1, v: 37, cast: 100, next: 100, pace: 1, target: c.x });
  fast.boost = fast.full = 2;
  weak.boost = weak.full = 0.15;
  r.step();
  expect(fast.upper).toBe(true);
  expect(weak.upper || plain.upper).toBe(false);
  expect(plain.rampStart).toBe(-1);
  for (let i = 0; i < 235; i++) r.step();
  expect(weak.misses).toBe(1);
  expect(weak.rampStart).toBe(-1);
  expect(plain.d).toBeGreaterThan(weak.d);
  for (let i = 0; i < 440; i++) r.step();
  expect(fast.shortcut || fast.upper).toBe(false);
  expect(fast.d).toBeGreaterThan(plain.d);
  expect(plain.shortcuts + weak.shortcuts).toBe(0);
});
it.each(['item', 'speed'] as const)('GO 신호 전 정지, 전원 동시 출발 가속 및 중복 방지 · %s', (mode) => {
  for (const map of [1, 3, 4]) {
    const race = createRace(
      Array.from({ length: 11 }, (_, i) => i),
      map,
      1,
      7,
      mode,
    );
    expect(race.cars.every((c) => !c.boost && !c.v)).toBe(true);
    race.launch();
    expect(race.cars.every((c) => c.boost === 1.6 && c.v === 27 && !c.spent && !c.stock)).toBe(true);
    for (let i = 0; i < 105; i++) race.step();
    race.launch();
    expect(race.cars.every((c) => c.boost <= race.time)).toBe(true);
  }
});
it('팩토리 고가 및 일반 지름길은 모두 본선보다 짧고 터널과 겹치지 않는다', () => {
  const { cuts, layout } = createRace([0, 1], 4, 1, 1).route;
  expect(cuts.filter((c) => c.upper)).toHaveLength(2);
  for (const c of cuts) {
    expect(c.length).toBeLessThan(c.span - 20);
    expect(layout.tunnel.every(([a, b]) => a >= c.end || b <= c.start)).toBe(true);
    expect(layout.zones.every((d) => d < c.start || d > c.end)).toBe(true);
  }
});
it('팩토리 스피드전은 양쪽 코너에서 길게 미끄러지고 직선에서는 충전하지 않는다', () => {
  const race = createRace([0, 1], 4, 1, 18, 'speed');
  const car = race.cars[0];
  let left = 0, right = 0, idleCharge = 0;
  for (let i = 0; i < 32000 && !car.finish && !car.retired; i++) {
    const before = car.charge;
    race.step();
    if (car.drift > 0) left++;
    else if (car.drift < 0) right++;
    else if (car.charge > before) idleCharge++;
  }
  expect(Math.min(left, right)).toBeGreaterThan(1500);
  expect(idleCharge).toBe(0);
});
it.each([1, 3, 4])('스피드전은 전 코스에서 주행 중 드리프트와 부스터를 연계한다 · %i', (map) => {
  const race = createRace([0, 1, 2], map, 1, 7, 'speed');
  let samples = 0, sliding = 0, boosted = 0;
  while (!race.cars.some(c => c.finish) && race.time < 600) {
    race.step();
    for (const c of race.cars) {
      samples++;
      if (c.drift) sliding++;
      if (c.boost > race.time) boosted++;
    }
  }
  expect(race.cars.some(c => c.finish)).toBe(true);
  expect(sliding / samples).toBeGreaterThan(0.4);
  expect(boosted / samples).toBeGreaterThan(0.4);
  expect(race.cars.every(c => c.midDrift >= 3)).toBe(true);
});
