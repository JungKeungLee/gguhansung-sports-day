import type { CharId } from './types';

export const atlas = 'effects/signatures.webp';
const members = ['yappu','harunotsuki','manjo','moya','yuntami','yamuji','nanwony','kkutinho','kimokdok','damyu'];
const colors = [
  'ff623c','b997ff','38cbff','ff76b9','68fa84','cc70ff','ffdf38','ff8531','69acff','ff83de',
  'ff9930','3efa98','ff8543','549bff','ffc341','83ecff','ff6848','ff95de','a4fa47','75df40',
  'ff6a22','61dbff','75efb6','ffe649','ffb45e','ffdc42','22ffe0','38dbff','ff9ed9','ffa442', 'ffdb56',
];
const patterns = [
  'fizz','moon','wave','paw','focus','orbit','bolt','comet','focus','star',
  'comet','orbit','paw','fizz','focus','ice','comet','star','wave','leaf',
  'claw','ice','leaf','star','orbit','claw','bolt','wave','fizz','leaf', 'leaf',
] as const;

export function signature(id: CharId) {
  // Keep the original 20 animal frames at 10–29.
  const index = id === 'bomsei' ? 30 : id.startsWith('guest') ? 10+Number(id.slice(5)) : members.indexOf(id);
  const frame = colors[index] ? index : 0;
  return {frame, color: '#'+colors[frame], tint: parseInt(colors[frame],16), pattern:patterns[frame]};
}
export type Signature = ReturnType<typeof signature>;

export function effectDuration(level: number) {
  return level === 3 ? 1600 : level === 2 ? 800 : 640;
}
export function canPlayEffect(level:number, previous:number, age:number) {
  return level >= previous || age >= effectDuration(previous);
}
