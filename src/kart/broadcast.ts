import type { Race } from './race';

export const introSeconds = 4;
// 출발 전 개인 소개 한 명당 시간 → 전체 라인업 introSeconds
export const spotSeconds = 0.9;
export const introLength = (count: number) => count * spotSeconds + introSeconds;
export function gridSlot(index: number, count: number) {
  const cols = count > 6 ? Math.ceil(count / 2) : count;
  const row = index >= cols ? 1 : 0;
  const width = row ? count - cols : cols;
  return {
    x: (index - row * cols - (width - 1) / 2) * Math.min(3.9, 22 / cols),
    y: count <= 6 ? 0 : row ? -2.94 : 2.34,
  };
}

export function subject(order: Race['cars'], goal: number, seconds: number, follow: number) {
  const chosen = order.find((c) => c.id === follow && !c.finish&&!c.retired);
  const moving = order.filter((c) => !c.finish&&!c.retired);
  const first = moving[0] ?? order[0];
  if(order[0].finish&&moving.length)return {car:chosen??first,zone:'완주 도전'};
  if (chosen) return { car: chosen, zone: '선수 추적' };
  if (first.d >= goal - 150 || moving.length < 2) return { car: first, zone: '결승 중계' };
  const falling = moving.find((c) => c.falling);
  if (falling) return { car: falling, zone: '추락 중계' };
  const turn = Math.floor(seconds / 3.25) % 4;
  if (moving.length === 2 ? turn % 2 === 1 : turn === 2)
    return { car: moving[moving.length - 1], zone: '후미' };
  if (turn % 2 && moving.length > 2) return { car: moving[Math.floor(moving.length / 2)], zone: '중위권' };
  return { car: first, zone: '선두' };
}

// Downsample locally so captions and individual faces are not reproduced on the suit.
export async function liveFabric(member: string, signal: AbortSignal) {
  const response = await fetch('/api/kart-live?member=' + encodeURIComponent(member), { signal });
  if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('image/jpeg')) return;
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const tile = document.createElement('canvas');
    tile.width = 12;
    tile.height = 8;
    const ctx = tile.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.filter = 'saturate(170%) contrast(115%) brightness(125%)';
    ctx.drawImage(bitmap, 0, 0, 12, 8);
    return tile;
  } finally {
    bitmap.close();
  }
}
