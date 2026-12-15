import {it,expect,vi} from 'vitest';
import {guests} from '../src/game/guests';
import {checkEntries,changeGuest,savedRosters} from '../src/ui/roster';
const entries=guests.map(({id,name})=>({id,name}));
it('keeps the photo and name together when swapping animals',()=>{
 const photo='data:image/webp;base64,YQ==';
 const next=changeGuest(entries,entries[0].id,{...entries[0],id:entries[1].id,photo});
 expect(next[0]).toEqual({...entries[0],id:entries[1].id,photo});
 expect(next[1]).toEqual({...entries[1],id:entries[0].id});
});
it('checks capacity and duplicate identities',()=>{
 expect(checkEntries(entries)).toHaveLength(20);
 expect(()=>checkEntries([...entries,entries[0]])).toThrow(/20/);
 expect(()=>checkEntries([entries[0],entries[0]])).toThrow(/캐릭터/);
 expect(()=>checkEntries(entries.map(e=>({...e,name:'동일'})))).toThrow(/중복/);
});
it('restores valid presets and skips invalid photo URLs',()=>{
 const valid={title:'테스트',entries,theme:'night'};
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify([valid,{...valid,entries:[{...entries[0],photo:'https://example.org'}]}])});
 try{expect(savedRosters()).toEqual([valid]);}finally{vi.unstubAllGlobals();}
});
