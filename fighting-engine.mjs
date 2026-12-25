const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const moves=[
{key:"jab",label:"상단 잽",damage:42,range:1.8,delay:.45},
{key:"kick",label:"중단 킥",damage:72,range:2.2,delay:.8},
{key:"low",label:"하단 공격",damage:48,range:1.8,delay:.65},
{key:"grab",label:"잡기",damage:85,range:1.5,delay:1},
{key:"launch",label:"띄우기",damage:55,range:1.8,delay:.85},
{key:"combo",label:"공중 콤보",damage:38,range:2.3,delay:.32}];
function tick(fighters,dt,rng,onHit){
const [a,b]=fighters;
const gap=b.x-a.x, depth=Math.abs(a.z-b.z), intents=[];
for(const i of (rng()<.5?[0,1]:[1,0])){const f=fighters[i];
 const enemy=fighters[1-i], dir=i?-1:1;
 for(const k of ["cool","attack","hit","guard","dodge","stun","retreat"])f[k]=Math.max(0,f[k]-dt);
 if(f.air>0||f.vy>0){f.air=Math.max(0,f.air+f.vy*dt);f.vy-=9*dt;if(!f.air&&f.vy<0){f.vy=0;f.combo=0;}}
 if(f.stun||f.air>0)continue;
 if(f.dodge){f.z=clamp(f.z+f.side*dt*3,-1.3,1.3);continue;}
 if(f.retreat){f.x=clamp(f.x-dir*dt*1.6,-4,4);continue;}
 if(f.guard||f.attack)continue;
 if(gap>2.1){f.x+=dir*dt*1.7;continue;}
 if(depth>.35){f.z+=Math.sign(enemy.z-f.z)*Math.min(depth,dt*1.6);continue;}
 if(f.cool>0)continue;
 const roll=rng();
 if(enemy.air<=0&&gap<=2.1&&(f.power>=100||(f.hp<=200&&!f.rageUsed))&&roll<.55){const rage=f.hp<=200&&!f.rageUsed;intents.push({i,m:{key:"special",label:rage?"RAGE":"SPECIAL",damage:rage?160:125,range:2.1,delay:1.4,rage}});}
 else if(enemy.air>0&&enemy.combo<3){intents.push({i,m:moves[5]});}
 else if(roll<.16){f.guard=.55;f.move=rng()<.35?"lowGuard":"guard";f.cool=.65;}
 else if(roll<.25){f.dodge=.32;f.side=rng()<.5?-1:1;f.move="dodge";f.cool=.55;}
 else if(roll<.33){f.retreat=.35;f.move="retreat";f.cool=.55;}
 else {const available=moves.slice(0,5).filter(m=>gap<=m.range);if(available.length)intents.push({i,m:available[Math.floor(rng()*available.length)]});else f.x+=dir*dt*1.7;}
}
const hits=[];
for(const {i,m} of intents){const f=fighters[i],e=fighters[1-i];f.move=m.key;f.attack=.28;f.cool=m.delay;if(m.key==="special"){f.power=0;if(m.rage)f.rageUsed=true;f.attack=.65;}
 if(e.dodge||Math.abs(f.z-e.z)>.65||Math.abs(f.x-e.x)>m.range)continue;
 if(m.key==="combo"&&(e.air<=0||e.combo>=3))continue;
 if(m.key!=="combo"&&e.air>0)continue;
 const blocked=e.guard>0&&m.key!=="grab"&&(m.key==="low"?e.move==="lowGuard":e.move!=="lowGuard");
 hits.push({i,m,blocked});
}
for(const {i,m,blocked} of hits){const e=fighters[1-i],f=fighters[i];const damage=blocked?Math.round(m.damage*.12):m.damage;e.hp=Math.max(0,e.hp-damage);e.hit=.18;e.power=Math.min(100,e.power+damage*.09);if(m.key!=="special")f.power=Math.min(100,f.power+(blocked?5:12));if(m.key==="special"&&!blocked){e.stun=.55;}
 if(!blocked){e.stun=Math.max(e.stun,.24);if(m.key==="launch"){e.air=.05;e.vy=4.8;e.combo=0;e.stun=.8;}if(m.key==="combo"){e.combo++;e.vy=Math.max(e.vy,1.6);}if(m.key==="grab"){e.stun=.6;e.x=clamp(e.x+(i?-1:1)*.35,-4,4);}}
 onHit?.(e,m,blocked,i);
}
}
function state(i,rng){return {hp:1000,x:i?2:-2,cool:.2+rng()*.4,attack:0,hit:0,z:0,air:0,vy:0,move:"idle",guard:0,dodge:0,stun:0,combo:0,retreat:0,power:0,rageUsed:false};}
export {tick,state};
