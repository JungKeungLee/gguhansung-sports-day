import {speeds,timeline} from './timeline';
import { useEffect,useMemo,useRef,useState,type CSSProperties } from 'react';
import { CHAR_BY_ID } from '../game/characters';
import { assetUrl } from '../game/images';
import {animal,type Entry} from '../ui/roster';
import {isGuest} from '../game/guests';
import { Avatar } from '../ui/Avatar';
import { playBgm,sfx,survivalCue } from '../ui/sound';
import {tower} from './tower';
import { gap,type Round,type Tile,type Move } from './sim';
import {icons,type Item} from './items';
import './survival.css';

function Medal({kind}:{kind:Item}){
  const [color,path]=icons[kind];
  return <svg className="sv-medal" viewBox="0 0 40 40" aria-hidden="true" style={{color}}>
    <circle cx="20" cy="20" r="18" fill="#200d28" stroke="currentColor" strokeWidth="2"/>
    <path d={path} transform="translate(6 6) scale(.875)" fill="currentColor" fillRule="evenodd" stroke="white" strokeWidth=".8"/>
  </svg>;
}

type Props={entries:Entry[];seed:number;home:()=>void;edit:()=>void;replay:()=>void;settings:()=>void;soundOpen:boolean};
const trickNames={swap:'두 명 자리 교환',vortex:'세 명 소용돌이 이동',ufo:'UFO로 빈 발판 이동'};
const xy=(t:Tile)=>({x:176*(t.q+t.r/2),y:110*t.r});
const tileKey=(t:Tile)=>t.q+','+t.r;
const art=(name:string)=>new URL(assetUrl('survival/'+name+'.webp'),document.baseURI).href;

function bounds(r:Round,limit:number){
  const points=r.tiles.map(xy);
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const cx=(Math.max(...xs)+Math.min(...xs))/2,cy=(Math.max(...ys)+Math.min(...ys))/2;
  return {cx,cy,zoom:Math.min(limit,1290/(Math.max(...xs)-Math.min(...xs)+190),735/(Math.max(...ys)-Math.min(...ys)+200))};
}
function dropTile(m:Move,r:Round){
  const hit=m.via??m.at;
  return m.out&&m.via?r.danger.reduce((best,t)=>gap(hit,t)<gap(hit,best)?t:best):m.to;
}
export default function Survival({entries,seed,home,edit,replay,settings,soundOpen}:Props){
  const defs=useMemo(()=>entries.map(e=>isGuest(e.id)?{...animal(e.id),name:e.name,portrait:e.photo}:CHAR_BY_ID[e.id]),[entries]);
  const {rounds,winner,eliminated}=useMemo(()=>tower(entries.length,seed),[entries.length,seed]);
  const frames=useMemo(()=>timeline(rounds),[rounds]);
  const [step,setStep]=useState(0);
  const [rate,setRate]=useState(0);
  const [finalRate,setFinalRate]=useState(0);
  const root=useRef<HTMLElement>(null);
  const [paused,setPaused]=useState(false);
  const [copied,setCopied]=useState('');
  const {phase,index,ms,label}=frames[step];
  const round=rounds[index];
  const final=round.duel&&phase!=='count'&&phase!=='win';
  const crown=final&&round.tiles.length===2;
  // Keep sides fixed independently of each round's shuffled move priority.
  const finalists=final?[...round.moves].sort((a,b)=>a.id-b.id):[];
  const ended=phase==='win',fall=phase==='fall',jump=phase==='jump';
  const stopped=paused||soundOpen;
  const speed=speeds[final?finalRate:rate];
  const advanceRate=()=>{
    const next=((final?finalRate:rate)+1)%speeds.length;
    const animations=root.current?.getAnimations({subtree:true})??[];
    const scale=speed/speeds[next];
    for(const anim of animations){
      if(anim.playState!=='finished'&&typeof anim.currentTime==='number'&&anim instanceof CSSAnimation&&
         !['sv-ember','sv-furnace','sv-heat','sv-ready'].includes(anim.animationName)){
        anim.currentTime*=scale;
      }
    }
    (final?setFinalRate:setRate)(next);
  };
  const clock=useRef({step:0,remaining:ms});
  const sounded=useRef(-1);
  useEffect(()=>{
    if(stopped||ended) return;
    if(clock.current.step!==step) clock.current={step,remaining:ms};
    const start=performance.now();
    // Match the impact keyframe, including pause and playback-rate changes.
    let cue:number|undefined;
    if(crown&&jump&&sounded.current!==step){
      const wait=Math.max(0,clock.current.remaining-ms*.62);
      cue=window.setTimeout(()=>{sounded.current=step;survivalCue('clash');},wait/speed);
    }
    const timer=setTimeout(()=>setStep(s=>s+1),clock.current.remaining/speed);
    return ()=>{
      clearTimeout(timer);
      clearTimeout(cue);
      clock.current.remaining=Math.max(0,clock.current.remaining-(performance.now()-start)*speed);
    };
  },[step,stopped,ended,ms,speed,crown,jump]);
  useEffect(()=>{
    if(phase==='prank') sfx.kkuro();
    if(phase==='count') survivalCue('tick');
    if(phase==='duel'||phase==='standoff') sfx.heartbeat();
    if(phase==='warn') (index===0?sfx.go:sfx.debuff)();
    if(phase==='jump'){
      if(crown) sfx.heartbeat();
      else if(round.item) survivalCue('item');
      else sfx.dodge();
    }
    if(phase==='fall'){
      if(round.arrivals.length) survivalCue('drop');
      else if((round.basement??round).moves.some(m=>m.out)) survivalCue('knockout');
      else sfx.hit();
    }
    if(phase==='win'){playBgm('victory');survivalCue('champion');}
  },[step,phase,index,round,crown]);
  useEffect(()=>{playBgm('race');},[]);
  const exits=eliminated.filter(e=>e.round<=index+Number(fall||ended));
  const alive=entries.length-exits.length;
  const lower=round.basement;
  const descending=fall&&!!lower&&!!(round.arrivals.length||lower.moves.length);
  const upperBounds=useMemo(()=>bounds(round,crown?2.55:final?2.05:1.65),[round,crown,final]);
  const lowerBounds=useMemo(()=>lower?bounds(lower,1.65):undefined,[lower]);
  const upstairs=new Set(lower?round.moves.filter(m=>!fall||!m.out).map(m=>m.id):[]);
  const lost=(lower??round).moves.filter(m=>m.out);
  const rank=(n:number)=>entries.length-eliminated.filter(e=>e.round<=n).length+1;
  const roster=defs.map((_,id)=>({id,exit:exits.find(e=>e.id===id)}))
    .sort((a,b)=>(b.exit?.round??99)-(a.exit?.round??99));
  const champ=defs[winner];
  const runnerUp=eliminated.at(-1)!.id;
  const podium=new URL(assetUrl('ceremony/arena.webp'),document.baseURI).href;
  const item=phase==='warn'||jump||fall?round.item:undefined;
  const contacts=new Map(round.moves.filter(m=>m.via).map(m=>[m.via!,m]));
  const trick=phase==='prank'?round.trick:undefined;
  // Keep the latest elimination visible through the next warning, even at 2x.
  const lastExit=exits.at(-1)?.round;
  const report=lastExit?rounds[lastExit-1]:undefined;
  const reportBoard=report?.basement??report;
  const recent=reportBoard?.moves.filter(m=>m.out)??[];
  const shortName=(id:number)=>{
    const letters=Array.from(defs[id].name);
    return letters.length>10?letters.slice(0,10).join('')+'…':defs[id].name;
  };
  const threatened=round.moves.filter(m=>round.danger.includes(m.at));
  const recovered=round.moves.find(m=>m.via&&!m.out);
  const rescue=item&&(item.kind==='부활'||item.kind==='보호막');
  const lead=lost.length===1?shortName(lost[0].id):lost.length+'명';
  function commentary(){
    if(phase==='rise') return '다시 상층으로!';
    if(lower&&fall){
      const names=round.arrivals.map(a=>shortName(a.id));
      const transfer=names.length>2?names.length+'명':names.join(' · ');
      return [transfer&&transfer+' 하층 착지',lost.length&&lost.length+'명 탈락',alive+'명 생존'].filter(Boolean).join('　·　');
    }
    if(lower&&round.event==='상층 붕괴') return '상층이 닫힙니다! 모두 하층으로 이동합니다';
    if(crown&&!fall){
      if(phase==='standoff') return '두 개의 발판, 단 하나의 왕관!';
      if(phase==='warn') return '금빛 발판을 차지하면 우승!';
      return '마지막 충돌! 누가 버틸까요?';
    }
    if(final&&fall&&alive===2) return (round.tiles.length-round.danger.length)+'칸 남았습니다! 두 선수 모두 생존!';
    if(final&&phase==='warn') return round.event+'! 발판이 '+round.tiles.length+'칸에서 '+(round.tiles.length-round.danger.length)+'칸으로 줄어듭니다!';

    if(trick) return trick.targets.map(p=>shortName(p.id)).join(trick.kind==='swap'?' ↔ ':' · ')+'　|　'+trickNames[trick.kind];
    if(fall){
      if(alive===1) return shortName(winner)+' 우승! 마지막까지 버텼습니다!';
      if(alive===2&&!round.duel) return lead+' 탈락! 이제 두 명만 남았습니다!';
      if(lost.length) return lead+' 탈락!　'+alive+'명 생존';
      if(rescue) return shortName(item.owner)+' '+item.kind+' 성공! 전원 생존!';
      if(recovered) return shortName(recovered.id)+', 밀려났지만 착지 성공! 전원 생존!';
      return '이번 라운드는 전원 생존!　'+alive+'명이 다음 라운드로!';
    }
    if(jump){
      if(item) return shortName(item.owner)+'의 '+item.kind+'!　'+(item.owner!==item.target?shortName(item.target)+' 대상 · ':'')+icons[item.kind][2];
      if(contacts.size) return shortName([...contacts.values()][0].id)+', 발판을 두고 충돌!';
      return round.duel?'마지막 한 자리를 차지할 선수는?':'안전한 발판으로 점프!';
    }
    if(phase==='warn'){
      const risk=threatened.length===1?shortName(threatened[0].id)+' 위기!':threatened.length?threatened.length+'명 위기!':'';
      return round.event+'　·　발판 '+round.danger.length+'개 붕괴 예고　'+risk;
    }
    return '마지막까지 남은 한 명이 우승합니다';
  }
  function board(round:Round,transfer:boolean){
    const {cx,cy,zoom}=round===lower?lowerBounds!:upperBounds;
    const boardContacts=new Map(round.moves.filter(m=>m.via).map(m=>[m.via!,m]));
    return (
        <div className="sv-world" data-event={round.event} style={{transform:`scale(${zoom}) translate(${-cx}px,${-cy}px)`}}>
          {round.tiles.map(t=>{
            const order=round.danger.indexOf(t);
            const hot=order>=0&&(phase==='warn'||jump||fall);
            const golden=crown&&order<0&&(phase==='warn'||jump||fall);
            return <div key={tileKey(t)} className={'sv-tile'+(hot?' hot':golden?' golden':'')} style={{left:xy(t).x,top:xy(t).y,zIndex:10+t.r,'--order':order,'--flip-x':t.q%2?-1:1,'--flip-y':t.r%2?-1:1} as CSSProperties}>
              <i/><b/>{golden&&<img className="sv-prize" src={art('crown')} alt="왕관"/>}{hot&&<><span aria-hidden="true">!</span><u aria-hidden="true">{round.event==='꾸로의 장난'&&<img src={assetUrl('characters/kkuro.webp')} alt=""/>}{round.event==='연쇄 붕괴'&&order+1}</u></>}
            </div>;
          })}
          {fall && round.danger.map(t=><div key={'shards'+tileKey(t)} className="sv-break" aria-hidden="true" style={{left:xy(t).x,top:xy(t).y,'--order':round.danger.indexOf(t)} as CSSProperties}>
            {[0,1,2,3,4,5].map(n=>{
              const angle=n*Math.PI/3+t.q;
              return <i key={n} style={{'--x':Math.cos(angle)*96+'px','--y':Math.sin(angle)*58+'px'} as CSSProperties}/>;
            })}
          </div>)}
          {jump && Array.from(boardContacts.keys(),t=>
            <i aria-hidden="true" key={'impact'+tileKey(t)} className="sv-impact" style={{left:xy(t).x,top:xy(t).y-26}}/>
          )}
          {round.moves.map(m=>{
            // A knocked-out player clears the occupied platform before sinking.
            const hit=m.via??m.at;
            const drop=dropTile(m,round);
            const dest=jump||fall?drop:phase==='rise'?round.trick?.targets.find(p=>p.id===m.id)?.at??m.at:m.at;
            if(transfer&&fall&&m.out) return null;
            const attacker=!m.out && boardContacts.get(m.to);
            const incoming=attacker ? xy(attacker.at) : xy(m.at);
            const center=xy(attacker?m.to:hit);
            const length=Math.hypot(center.x-incoming.x,center.y-incoming.y)||1;
            const pushX=(center.x-incoming.x)/length;
            const pushY=(center.y-incoming.y)/length;
            const before=trick?.targets.find(p=>p.id===m.id);
            const pos=xy(dest), start=xy(before?.at??m.at), target=xy(drop);
            const effect=item?.target===m.id?item:undefined;
            const redirect=effect&&(effect.kind==='장갑'||effect.kind==='자석'||effect.kind==='부활');
            const via=xy(redirect?effect.from:m.via??m.at);
            const dx=target.x-start.x;
            // Face right at rest. Never reveal the next landing during the warning.
            const travel=before?pos.x-start.x:jump?(redirect||m.via?via.x-start.x:dx):0;
            const lift=effect?.kind==='날개'?130:Math.min(96,42+Math.hypot(dx,target.y-start.y)*.19);
            return <div key={m.id} data-side={final?(m.id===finalists[0].id?'red':'blue'):undefined} data-trick={before?trick?.kind:undefined} data-power={effect?.kind} className={'sv-unit'+(m.out&&fall?' out':'')+(jump&&(redirect||m.via)?' bump':'')+(jump&&attacker?' brace':'')}
              style={{left:pos.x,top:pos.y,zIndex:before?140+dest.r:100+dest.r+(m.out?10:0),
                '--arc':before?(-70-55*trick!.targets.indexOf(before))+'px':undefined,
                '--px':pushX*24+'px','--py':pushY*18+'px','--spin':(pushX>0?-1:1)*310+'deg',
                '--dx':start.x-pos.x+'px','--dy':start.y-pos.y+'px',
                '--vx':via.x-pos.x+'px','--vy':via.y-pos.y+'px',
                '--lift':-lift+'px','--face':travel<0?-1:1,'--rebound':target.x<via.x?-1:1,'--beat':-(m.id%7)*.13+'s'} as CSSProperties}>
              <div>{item?.owner===m.id&&<Medal kind={item.kind}/>}<span className="sv-body" data-runner={defs[m.id].id}><Avatar def={defs[m.id]} size={80}/></span><b title={defs[m.id].name}>{defs[m.id].name}</b></div>
            </div>;
          })}
        </div>
    );
  }
  async function copy(){
    try{
      await navigator.clipboard.writeText(roster.map(({id,exit})=>(exit?rank(exit.round):1)+'위 '+defs[id].name).join('\n'));
      setCopied('복사 완료');
    }catch{setCopied('복사 권한을 확인해 주세요');}
  }
  const actions=<><button className="btn primary" onClick={replay}>다시 하기</button><button className="btn" onClick={edit}>참가자 변경</button><button className="btn ghost" onClick={home}>메인</button></>;
  return <main ref={root} className={'sv '+phase+(!lower&&!ended?' underground':'')+(final?' finale':'')+(crown?' crown-round':'')+(stopped?' stopped':'')} style={{'--speed':speed,'--arena':`url("${art('colosseum')}")`,'--rock':`url("${art('basalt')}")`} as CSSProperties}>
    <div aria-hidden="true" className="sv-embers">{Array.from({length:24},(_,i)=><i key={i} style={{left:(i*43%100)+'%',animationDelay:-i*.41+'s',animationDuration:3+i%5+'s'}}/>)}</div>
    <header>
      <h1>최후의 생존자</h1>
      <strong>{ended?'최종 결과':crown?'왕관 쟁탈전':round.duel?'최후의 두 명':'라운드 '+(index+1)+' / '+rounds.length}</strong>
      {!ended&&!final&&<div className="sv-levels"><b className={lower&&!descending?'watch':''}>상층 {upstairs.size}</b><b className={!lower||descending?'watch':''}>하층 {alive-upstairs.size}</b></div>}
      <div className="sv-meter"><div style={{width:100*(index+Number(fall||ended))/rounds.length+'%'}}/></div>
      {!ended&&<><button className="sv-rate" title="1 → 1.5 → 2 → 3배속 · 결승 시작 시 1배속" onClick={advanceRate}>{speed}배속</button>
      <button onClick={()=>setPaused(!paused)}>{paused?'계속하기':'일시정지'}</button></>}
      <button onClick={settings}>사운드 설정</button><button onClick={home}>나가기</button>
    </header>
    <section className="sv-field" data-event={round.event}>
      {!ended && <>
        {final&&phase!=='duel'&&<div className="sv-final-strip">
          {finalists.map(({id,out})=><span key={id} className={fall&&out?'lost':''}>
            <Avatar def={defs[id]} size={58} art="profile"/><b>{defs[id].name}</b>
          </span>)}
          <strong>{crown?'왕관 쟁탈전':'결승 · '+(round.tiles.length-(fall?round.danger.length:0))+'칸'}</strong>
        </div>}
        {lower?<div className={'sv-lift'+(descending?' down':phase==='rise'?' up':'')}>
          <div className="sv-floor upper">{board(round,true)}</div>
          <div className="sv-floor lower" data-event={lower.event}>{(descending||phase==='rise')&&board(lower,false)}</div>
          {descending&&round.arrivals.map(({id,at})=>{
            const from=xy(dropTile(round.moves.find(m=>m.id===id)!,round)),to=xy(at);
            const a=upperBounds,b=lowerBounds!;
            return <div className="sv-unit sv-diver" key={id} style={{
              '--ax':(from.x-a.cx)*a.zoom+'px','--ay':(from.y-a.cy)*a.zoom+'px',
              '--bx':(to.x-b.cx)*b.zoom+'px','--by':(to.y-b.cy)*b.zoom+980+'px',
              '--az':a.zoom,'--bz':b.zoom} as CSSProperties}>
              <div><span className="sv-body" data-runner={defs[id].id}><Avatar def={defs[id]} size={80}/></span><b>{defs[id].name}</b></div>
            </div>;
          })}
        </div>:board(round,false)}
        {trick&&<div className="sv-prank-card">
          <img src={assetUrl('kkuro/'+trick.kind+'.webp')} alt=""/>
          <div><strong>꾸로 난입!</strong><span>{trickNames[trick.kind]}</span></div>
        </div>}
        {item&&!descending&&<div className="sv-loot" key={index}>
          <Medal kind={item.kind}/><div><strong>{item.kind}</strong> · {icons[item.kind][2]}
          <span>{defs[item.owner].name}{item.target!==item.owner?' → '+defs[item.target].name:''}</span></div>
        </div>}
        {lastExit&&!final&&<div className="sv-report" key={lastExit}>
          <section>{lastExit}R 탈락 {recent.length}명 <strong>{recent.length>1?'공동 ':''}{rank(lastExit)}위</strong></section>
          {recent.slice(0,2).map(m=><div key={m.id}>
            <Avatar def={defs[m.id]} size={38} art="profile"/>
            <b title={defs[m.id].name}>{defs[m.id].name}</b>
            <small>{m.via?'자리 쟁탈 실패':reportBoard?.danger.includes(m.at)?'발판 붕괴':'착지 실패'}</small>
          </div>)}
          {recent.length>2&&<small>외 {recent.length-2}명 · 생존 현황에서 확인</small>}
        </div>}
        <div className="sv-call" role="status" aria-atomic="true"><b>{fall&&lost.length?'결과':'중계'}</b>{commentary()}</div>
        {(label||phase==='duel'||paused)&&<div className="sv-banner">{paused?'일시정지':label||<><img className="sv-duel-crown" src={art('crown')} alt=""/><small>최후의 두 명</small><div className="sv-vs">
              {finalists.map(({id})=><div key={id}><Avatar def={defs[id]} size={226} art="profile"/><strong>{defs[id].name}</strong></div>)}
              <em>VS</em>
            </div><p>아이템과 꾸로의 방해 없이 마지막 발판을 차지하세요!</p></>}</div>}
      </>}
      {ended&&<div className="sv-win" style={{'--stadium':`url("${podium}")`} as CSSProperties}>
        <div className="sv-rays"/>
        <div className="sv-confetti" aria-hidden="true">{Array.from({length:54},(_,i)=>
          <i key={i} style={{left:(i*37%101)+'%',animationDelay:(i%13)*.105+'s',animationDuration:2.8+i%7*.33+'s'}}/>
        )}</div>
        <h2>최후의 생존자</h2>
        <div className="sv-champion">
          <img className="sv-award" src={art('crown')} alt="우승"/>
          <Avatar def={champ} art="win" pose={champ.portrait?'run':'victory'} size={315}/>
        </div>
        <div className="sv-podium" aria-hidden="true">1</div>
        <strong title={champ.name} aria-live="polite">{champ.name}</strong>
        <p className="sv-record"><span>참가 <b>{entries.length}명</b></span>
          <span>생존 <b>{rounds.length}라운드</b></span>
          <span>준우승 <b title={defs[runnerUp].name}>{shortName(runnerUp)}</b></span></p>
        <div>{actions}</div>
      </div>}
    </section>
    <aside>
      <h2>{ended?'최종 순위':'생존 현황'} <b>{ended?entries.length+'명':alive+' / '+entries.length}</b></h2>
      <div className="sv-list">{roster.map(({id,exit})=><div key={id} className={exit?(!ended&&exit.round===lastExit?'gone fresh':'gone'):item?.owner===id?'powered':''}>
        <Avatar def={defs[id]} size={38} art="profile"/>
        <strong title={defs[id].name}>{defs[id].name}</strong>
        <small>{exit?(ended?(eliminated.filter(e=>e.round===exit.round).length>1?'공동 ':'')+rank(exit.round)+'위':exit.round+'R 탈락'):ended?'우승':item?.owner===id&&!fall?item.kind:final?'결승':upstairs.has(id)?'상층':'하층'}</small>
      </div>)}</div>
      {ended?<button onClick={copy}>{copied||'순위 복사'}</button>:<p>같은 라운드에 탈락하면 공동 순위</p>}
    </aside>
  </main>;
}
