import { expect, it } from 'vitest';
import { clockText, secondsLeft } from '../src/pinball/timer';

it('마감 시각 전까지 마지막 1초를 표시한다', () => {
  expect(secondsLeft(60000, 59001)).toBe(1);
  expect(secondsLeft(60000, 60000)).toBe(0);
});
it('백그라운드에서 늦게 갱신해도 실제 남은 시간을 표시한다', () => {
  expect(clockText(secondsLeft(180000, 97000))).toBe('01:23');
  expect(clockText(secondsLeft(180000, 300000))).toBe('00:00');
});

import { durationSeconds } from '../src/pinball/timer';
it('리롤 대기 시간은 1초부터 99분 59초 사이의 정수만 허용한다', () => {
  for (const input of ['', '0', '-1', '0.5', '1e2', '6000']) expect(durationSeconds(input)).toBe(0);
  expect(durationSeconds('1')).toBe(1);
  expect(clockText(durationSeconds('5999'))).toBe('99:59');
});
