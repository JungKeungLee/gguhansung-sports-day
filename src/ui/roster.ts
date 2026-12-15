import { CHARACTERS } from '../game/characters';
import { guests, isGuest } from '../game/guests';
import type { CharId } from '../game/types';
import type { StadiumTheme } from '../game/images';
import { MAX_PLAYERS } from './selection';

export interface Entry {id: CharId; name:string; photo?:string}
export interface Preset {title:string; theme:StadiumTheme; entries:Entry[]}
export const STORE='gguhansung.race.rosters.v1';
export const animal = (id: CharId) => guests.find(g=>g.id===id)!;
export function checkEntries(entries:Entry[]) {
  if(entries.length>MAX_PLAYERS) throw Error('최대 20명까지 참가할 수 있어요.');
  const ids=new Set<CharId>(), names=new Set<string>();
  for(const e of entries){
    if(!e || typeof e.id!=='string' || typeof e.name!=='string' || !e.name.trim() || [...e.name].length>12)
      throw Error('닉네임은 1~12자로 입력하세요.');
    if(isGuest(e.id) ? !animal(e.id) : !CHARACTERS.some(c=>c.id===e.id && c.name===e.name))
      throw Error('알 수 없는 선수예요.');
    if(ids.has(e.id)) throw Error('같은 캐릭터를 두 번 선택할 수 없어요.');
    const name=e.name.trim().normalize('NFC').toLowerCase();
    if(names.has(name)) throw Error(e.name+' 이름이 중복돼요.');
    if(e.photo!==undefined && (typeof e.photo!=='string'||!/^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(e.photo)))
      throw Error('사진을 확인해 주세요.');
    ids.add(e.id); names.add(name);
  }
  return entries;
}
export function changeGuest(entries:Entry[], id:CharId, replacement:Entry) {
  if(!animal(id)||!animal(replacement.id)||!entries.some(e=>e.id===id)) throw Error('선수를 확인하세요.');
  return checkEntries(entries.map(e=>e.id===id ? replacement : e.id===replacement.id ? {...e,id} : e));
}

export function savedRosters():Preset[] {
  const list:Preset[]=JSON.parse(localStorage.getItem(STORE)??'[]');
  if(!Array.isArray(list)) throw Error('명단을 읽을 수 없어요.');
  return list.filter(p=>{
    try {
      return typeof p.title==='string' && (p.theme==='day'||p.theme==='night') &&
        Array.isArray(p.entries) && checkEntries(p.entries).length>0;
    } catch {return false;}
  });
}

export async function thumbnail(file:File) {
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024)
    throw Error('10MB 이하의 JPG, PNG, WebP를 선택하세요.');
  const image=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=144;
    const size=Math.min(image.width,image.height);
    const ctx=canvas.getContext('2d')!;
    ctx.drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,144,144);
    return canvas.toDataURL('image/webp',.84);
  } finally {image.close();}
}
