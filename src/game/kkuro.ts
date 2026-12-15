export const tricks = {
  quake: { name: '대지진', color: '#ffb45d', icon: '💥' },
  vortex: { name: '블랙홀', color: '#d39aff', icon: '🌀' },
  ufo: { name: 'UFO 납치', color: '#61ffdd', icon: '🛸' },
  wave: { name: '물폭탄', color: '#69dbff', icon: '🌊' },
  clock: { name: '시간 정지', color: '#ffdc70', icon: '⏱' },
  swap: { name: '자리 바꾸기', color: '#ff99df', icon: '🔀' },
} as const;
export type Trick = keyof typeof tricks;
export const trickList = Object.keys(tricks) as Trick[];
export const hitLabels = {
  slow: '감속',
  push: '밀려남',
  blocked: '방어',
  freeze: '정지',
  exchange: '교환',
  pull: '흡입',
  lift: '납치',
};
export type TrickHit = keyof typeof hitLabels;
