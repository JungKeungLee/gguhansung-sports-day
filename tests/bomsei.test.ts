import { it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { CHARACTERS } from '../src/game/characters';
import { signature } from '../src/game/signatures';
import { memberLines } from '../src/pinball/memberEntries';

it('봄세이는 공 추첨과 달리기에 한 번씩 등록되고 기존 동물 아이콘을 유지한다', () => {
  expect(CHARACTERS.filter(c => c.name === '봄세이').map(c => c.id)).toEqual(['bomsei']);
  expect(memberLines({bomsei: {on: true, count: '2'}}).lines).toEqual([{name: '봄세이', count: 2}]);
  expect(signature('guest0').frame).toBe(10);
  expect(signature('guest19').frame).toBe(29);
  expect(signature('bomsei').frame).toBe(30);
});

it('봄세이 프로필, 출발, 달리기, 스킬 및 시상식 이미지 8종이 존재한다', () => {
  for (const file of ['portraits/bomsei', 'ceremony/bomsei-ready', 'ceremony/bomsei-win', 'strides/bomsei',
    'characters/bomsei_run', 'characters/bomsei_skill', 'characters/bomsei_ultimate', 'characters/bomsei_victory']) {
    expect(existsSync('public/'+file+'.webp')).toBe(true);
  }
});
