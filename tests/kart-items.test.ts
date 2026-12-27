import { it, expect } from 'vitest';
import { createRace } from '../src/kart/race';
import { Rng } from '../src/game/rng';
import { resolveItems, useBox } from '../src/kart/pickups';

function setup(index: number) {
  const r = createRace([0, 1, 2], 1, 1, 8);
  const [leader, near, owner] = r.cars;
  r.cars.forEach((c, i) => Object.assign(c, { d: 100 - i * 4, x: 0, v: 32 }));
  const rng = new Rng(1);
  rng.int = () => index;
  useBox(r.active, rng, r.cars, owner, 0);
  return { r, leader, near, owner, step: () => resolveItems(r.active, r.cars, 0.8) };
}
it('물폭탄은 같은 경로의 주변 차량만 감속', () => {
  const { leader, near, owner, step } = setup(6);
  step();
  expect([leader.slow > 0, near.slow > 0, owner.slow > 0]).toEqual([true, true, false]);
  const other = setup(6);
  other.leader.shortcut = true;
  other.step();
  expect(other.leader.slow).toBe(0);
});
it('로켓은 바로 앞, 우주선은 선두를 공격하고 적중 시 보호막 확인', () => {
  const rocket = setup(4);
  rocket.step();
  expect(rocket.near.v).toBeLessThan(20);
  expect(rocket.leader.slow).toBe(0);
  const ufo = setup(5);
  ufo.step();
  expect(ufo.leader.slow).toBeGreaterThan(2);
  expect(ufo.near.slow).toBe(0);
  const blocked = setup(4);
  blocked.near.shield = 2;
  blocked.step();
  expect(blocked.near.v).toBe(32);
});
it('자석 추격은 역전하면 해제', () => {
  const { r, owner, step } = setup(7);
  step();
  expect(owner.pullUntil).toBeGreaterThan(0.8);
  owner.d = 110;
  step();
  expect(r.active).toHaveLength(0);
});
it('바나나는 설치한 차량을 제외하고 처음 통과한 차량만 회전', () => {
  const { r, owner, leader, near, step } = setup(2);
  leader.previousD = 99;
  near.previousD = 91;
  step();
  expect(near.trapHit).toBe(0.8);
  expect(owner.slow).toBe(0);
  expect(r.active).toHaveLength(0);
});
it.each([1, 3, 4])('맵 %i 아이템전 상자에서 여덟 종 모두 등장', (map) => {
  const kinds = new Set<string>();
  for (let seed = 1; seed <= 3; seed++) {
    const r = createRace(
      Array.from({ length: 11 }, (_, i) => i),
      map,
      1,
      seed,
    );
    while (r.time < 60 && !r.cars.every((c) => c.finish)) {
      r.step();
      for (const a of r.active) kinds.add(a.kind);
    }
  }
  expect(kinds.size).toBe(8);
});
it('냉동탄 감속과 번개의 주변 부스터 차단', () => {
  const ice = setup(8);
  ice.step();
  expect(ice.near.v).toBeLessThan(22);
  expect(ice.near.slow).toBeGreaterThan(1);
  const bolt = setup(9);
  bolt.leader.boost = bolt.near.boost = 3;
  bolt.step();
  expect([bolt.leader.boost, bolt.near.boost]).toEqual([0, 0]);
});
it('후방 충격파는 같은 길 뒤쪽에만 적용', () => {
  const { r, near, owner, leader } = setup(0);
  const rng = new Rng(1);
  rng.int = (n) => n - 1;
  owner.shield = 0;
  useBox(r.active, rng, r.cars, near, 0);
  resolveItems(r.active, r.cars, 0.8);
  expect(owner.slow).toBeGreaterThan(0);
  expect(leader.slow).toBe(0);
});
