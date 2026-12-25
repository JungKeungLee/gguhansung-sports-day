import * as T from 'three';
import { expect, it } from 'vitest';
import { CHARACTERS } from '../src/game/characters';
import { buildDriver } from '../src/kart/drivers';
import { effectOf } from '../src/kart/hud';
import { boosts, buildWheels, kartNames } from '../src/kart/karts';
import { createRace } from '../src/kart/race';

const ids = CHARACTERS.map((_, i) => i);

it('멤버 11명 모두 전용 카트 이름과 부스터 색이 있다', () => {
  expect(kartNames).toHaveLength(ids.length);
  expect(new Set(kartNames).size).toBe(ids.length);
  expect(boosts).toHaveLength(ids.length);
});

it('모든 카트의 바퀴 위치·지름이 같다 (크기 이점 없음, 물리는 모델을 쓰지 않음)', () => {
  const footprint = (id: number) =>
    buildWheels(id, '#ff0000', '#00ff00').map((w) => {
      const box = new T.Box3().setFromObject(w);
      return [...w.position.toArray(), box.max.y - box.min.y].map((v) => +v.toFixed(2));
    });
  const first = footprint(0);
  for (const id of ids) expect(footprint(id)).toEqual(first);
});

it('표정 전환은 인덱스만 바꾸고 정점 버퍼는 그대로 둔다', () => {
  const driver = buildDriver(6);
  const head = driver.head as T.Mesh;
  const position = head.geometry.attributes.position;
  const seen = new Set<T.BufferAttribute | null>();
  for (const mood of [0, 1, 2, 3, 4] as const) {
    driver.pose(mood, 0, 0, 1);
    seen.add(head.geometry.index);
    expect(head.geometry.attributes.position).toBe(position);
  }
  expect(seen.size).toBe(5);
});

it('효과 표시는 우선순위대로 하나만 고른다', () => {
  const race = createRace(ids.slice(0, 2), 0, 1, 7);
  const c = race.cars[0];
  expect(effectOf(c, 10)).toBeNull();
  c.boost = 12;
  expect(effectOf(c, 10)).toMatchObject({ tone: 'boost', left: 2 });
  c.shield = 11;
  expect(effectOf(c, 10)?.tone).toBe('guard');
  c.slow = 11;
  c.struck = 9.5;
  c.struckBy = '야뿌 잉크탄';
  expect(effectOf(c, 10)).toMatchObject({ tone: 'hit', label: '감속 · 야뿌 잉크탄' });
  c.falling = true;
  expect(effectOf(c, 10)?.tone).toBe('fall');
  c.finish = 30;
  expect(effectOf(c, 10)?.tone).toBe('done');
  // 효과가 끝나면 자연스럽게 사라진다
  const d = race.cars[1];
  d.boost = 12;
  expect(effectOf(d, 12.01)).toBeNull();
});
