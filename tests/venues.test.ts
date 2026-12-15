import {expect,it,vi} from 'vitest';
import {existsSync} from 'node:fs';
import {STADIUM,themes,venues} from '../src/game/images';
import {raceTrack} from '../src/ui/raceMusic';
import {savedRosters} from '../src/ui/roster';

it.each(themes)('loads %s artwork, music and saved lineup',theme=>{
  expect(existsSync('public/'+STADIUM[theme])).toBe(true);
  expect(raceTrack('auto',theme)).toBe(venues[theme].music);
  expect(raceTrack('race',theme)).toBe('race');
  const preset={title:'테스트',theme,entries:[{id:'guest0',name:'참가자'}]};
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify([preset,{...preset,theme:'invalid'}])});
  try{expect(savedRosters()).toEqual([preset]);}finally{vi.unstubAllGlobals();}
});
