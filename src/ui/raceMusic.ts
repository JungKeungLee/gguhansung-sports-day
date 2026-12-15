import { venues, type StadiumTheme } from '../game/images';
export const tracks = {auto:'경기장 자동',day:'낮 · 스타트 대시',night:'야간 · 네온 스텝',race:'기존 음악'};
export type Track = keyof typeof tracks;
export function raceTrack(choice:Track, theme:StadiumTheme){
  return choice==='auto' ? venues[theme].music : choice;
}
export function mixForRace(counting:boolean, remaining:number, slow:boolean, finished:boolean) {
  if(finished) return {rate:1, level:.24};
  if(counting) return {rate:1, level:.32};
  if(slow) return {rate:.92, level:.23};
  if(remaining<=20) return {rate:1.09, level:.85};
  return {rate:1, level:1};
}
