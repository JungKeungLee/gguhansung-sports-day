import {useState,useEffect,useRef,useCallback,useMemo} from "react";
import type {FormEvent} from "react";
import "./anonymousChat.css";
function icon(symbol:string){return function Mark({size=18}:{size?:number;strokeWidth?:number}){return <span aria-hidden="true" className="ac-glyph" style={{fontSize:size,width:size,height:size}}>{symbol}</span>}}
const MessageCircle=icon('💬');
const Plus=icon('+');
const Lock=icon('🔒');
const Users=icon('♟');
const Shield=icon('🛡');
const Settings=icon('⚙');
const Send=icon('➤');
const ArrowLeft=icon('←');
const Check=icon('✓');
const X=icon('×');
const LogOut=icon('↪');
const RefreshCw=icon('↻');
const Flag=icon('⚑');
const Trash2=icon('⌫');
const Ban=icon('⊘');
const Link2=icon('🔗');
const EyeOff=icon('◉');
const MoreHorizontal=icon('···');
const ChevronRight=icon('›');
const MessageSquare=icon('▤');


type ChatTheme={background:string|null,bubble:string|null,fontSize:number|null};
const DEFAULT_THEME:ChatTheme={background:null,bubble:null,fontSize:null};
const THEME_PRESETS=[{name:"꾸한성 기본",theme:DEFAULT_THEME},{name:"미드나잇",theme:{background:"#142132",bubble:"#283f5c",fontSize:null}},{name:"벚꽃",theme:{background:"#f9e5ee",bubble:"#ffd5e3",fontSize:null}},{name:"숲",theme:{background:"#152d26",bubble:"#315648",fontSize:null}},{name:"크림",theme:{background:"#fff3dd",bubble:"#f2d5a0",fontSize:null}},{name:"모노",theme:{background:"#1b1b1b",bubble:"#414141",fontSize:null}}];
function safeTheme(t?:ChatTheme):ChatTheme{return {background:typeof t?.background==="string"&&/^#[0-9a-f]{6}$/i.test(t.background)?t.background:null,bubble:typeof t?.bubble==="string"&&/^#[0-9a-f]{6}$/i.test(t.bubble)?t.bubble:null,fontSize:typeof t?.fontSize==="number"&&Number.isInteger(t.fontSize)&&t.fontSize>=14&&t.fontSize<=30?t.fontSize:null}}
function contrastColor(hex:string){const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?"#000000":"#ffffff"}
function themeVars(t?:ChatTheme):React.CSSProperties{const a=safeTheme(t);return {...(a.background?{"--chat-room-bg":a.background,"--chat-room-fg":contrastColor(a.background)}:{}),...(a.bubble?{"--chat-bubble-bg":a.bubble,"--chat-bubble-fg":contrastColor(a.bubble)}:{}),...(a.fontSize?{"--chat-font-size":a.fontSize+"px","--chat-sender-size":Math.max(12,a.fontSize-4)+"px"}:{})} as React.CSSProperties}
function themeClasses(t?:ChatTheme){const a=safeTheme(t);return (a.background?" room-bg-custom":"")+(a.bubble?" room-bubble-custom":"")+(a.fontSize?" room-font-custom":"")}
function ThemeEditor({value,busy,apply}:{value?:ChatTheme,busy:boolean,apply:(t:ChatTheme)=>void}){
 const [draft,setDraft]=useState(()=>safeTheme(value));
 const changed=JSON.stringify(safeTheme(value))!==JSON.stringify(draft);
 return <div className="admin-section theme-editor"><b>채팅 디자인</b><p className="form-hint">방 전체에 적용됩니다. 색상에 맞춰 글자색은 자동으로 조절됩니다.</p>
 <div className="theme-presets">{THEME_PRESETS.map(p=><button type="button" key={p.name} className={"theme-preset "+(draft.background===p.theme.background&&draft.bubble===p.theme.bubble?"selected":"")} onClick={()=>setDraft({...p.theme,fontSize:draft.fontSize})}><span style={{background:p.theme.background||"#170c1b"}}/><span>{p.name}</span></button>)}</div>
 <div className="theme-colors"><label>채팅 배경색<input type="color" value={draft.background||"#170c1b"} onChange={e=>setDraft({...draft,background:e.target.value})}/></label><label>말풍선 색<input type="color" value={draft.bubble||"#412634"} onChange={e=>setDraft({...draft,bubble:e.target.value})}/></label></div>
 <label className="theme-size">채팅 글자 크기 <strong>{draft.fontSize??14}px</strong><input aria-label="채팅 글자 크기" type="range" min={14} max={30} step={1} value={draft.fontSize??14} onChange={e=>setDraft({...draft,fontSize:Number(e.target.value)})}/></label>
 <div className={"theme-preview"+themeClasses(draft)} style={themeVars(draft)}><span className="theme-preview-label">미리보기</span><div className="message"><div className="msg-inner"><span className="sender">익명</span><div className="bubble">꾸한성 오늘도 화이팅!</div></div></div><div className="message"><div className="msg-inner"><span className="sender">익명</span><div className="bubble">즐겁게 이야기해요.</div></div></div></div>
 <div className="theme-buttons"><button type="button" className="outline" disabled={busy} onClick={()=>setDraft(DEFAULT_THEME)}>기본값</button><button type="button" className="primary" disabled={busy||!changed} onClick={()=>apply(draft)}>디자인 적용</button></div></div>
}

type ChatMarker={id:string,created:number};
type Room={theme?:ChatTheme,marker?:ChatMarker|null,id:string,title:string,description:string,mode:"A"|"B"|"C",capacity:number,paused:boolean,locked?:boolean,private?:boolean,online:number};
type Msg={id:string,body:string,created:number,label:string};
type Admin={theme?:ChatTheme,mode:"A"|"B"|"C",capacity:number,paused:boolean,locked:boolean,filter:boolean,private:boolean,reports:{id:string,body:string,count:number}[]};
class ApiError extends Error{constructor(public status:number,message:string){super(message)}}
async function api<T=unknown>(action:string,body?:Record<string,unknown>,room?:string):Promise<T>{
 const response=await fetch("/api/anonymous-chat"+(body?"":"?"+new URLSearchParams({action,...(room?{room}:{})})),body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...body})}:{cache:"no-store"});
 const data=await response.json() as T & {error?:string};if(!response.ok)throw new ApiError(response.status,data.error||"요청을 처리하지 못했습니다.");return data;
}
const err=(e:unknown)=>e instanceof Error?e.message:"잠시 후 다시 시도해 주세요.";
const modes=[{id:"A" as const,title:"완전 익명",desc:"모두 ‘익명’으로 표시",icon:EyeOff},{id:"B" as const,title:"번호 익명",desc:"무작위 번호로 대화 구분",icon:MessageCircle},{id:"C" as const,title:"닉네임 익명",desc:"무작위 가상 닉네임으로 표시",icon:MessageSquare}];
const dayFormat=new Intl.DateTimeFormat("ko-KR",{year:"numeric",month:"long",day:"numeric"});
const timeFormat=new Intl.DateTimeFormat("ko-KR",{hour:"2-digit",minute:"2-digit"});
const modeName=(v:Room["mode"])=>v==="A"?"완전 익명":v==="B"?"번호 익명":"닉네임 익명";
function ModePicker({value,onChange}:{value:"A"|"B"|"C",onChange:(v:"A"|"B"|"C")=>void}){return <div className="mode-picker">{modes.map(m=><button key={m.id} type="button" className={"mode-option "+(value===m.id?"picked":"")} onClick={()=>onChange(m.id)}><m.icon size={20}/><span><b>{m.title}</b><small>{m.desc}</small></span>{value===m.id&&<Check size={16}/>}</button>)}</div>}
function Modal({title,children,close}:{title:string,children:React.ReactNode,close:()=>void}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section role="dialog" aria-modal="true" aria-label={title} className="modal"><header><h2>{title}</h2><button className="icon-button" aria-label="닫기" onClick={close}><X size={22}/></button></header>{children}</section></div>}
export default function AnonymousChat(){
 const [active,setActive]=useState<Room|null>(null),[messages,setMessages]=useState<Msg[]>([]),[loading,setLoading]=useState(true),[invite,setInvite]=useState(""),[draft,setDraft]=useState(""),[toast,setToast]=useState(""),[mobileChat,setMobileChat]=useState(false),[modal,setModal]=useState<"create"|"join"|"admin"|"nickname"|null>(null),[joining,setJoining]=useState<Room|null>(null),[busy,setBusy]=useState(false),[formError,setFormError]=useState(""),[title,setTitle]=useState(""),[desc,setDesc]=useState(""),[password,setPassword]=useState(""),[mode,setMode]=useState<"A"|"B"|"C">("A"),[capacity,setCapacity]=useState(50),[admin,setAdmin]=useState<Admin|null>(null),[menu,setMenu]=useState<string|null>(null),[connected,setConnected]=useState(true);
 const [canMark,setCanMark]=useState(false),[marking,setMarking]=useState(false),[nicknameDraft,setNicknameDraft]=useState("");
 const listRef=useRef<HTMLDivElement>(null),bottomRef=useRef(true),activeRef=useRef<string|null>(null),fetchSerial=useRef(0),toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const note=useCallback((s:string)=>{setToast(s);if(toastTimer.current)clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(""),3600)},[]);
 const getRoom=useCallback(async(id:string)=>{const d=await api<{room:Room}>("room",undefined,id);return d.room as Room},[]);
 const refresh=useCallback(async(id:string)=>{const serial=++fetchSerial.current;const d=await api<{room:Room;messages:Msg[]}>("chat",undefined,id);if(activeRef.current!==id||serial!==fetchSerial.current)return;const nextRoom=d.room as Room,nextMsgs=d.messages as Msg[];
 setActive(prev=>prev&&prev.id===nextRoom.id&&prev.title===nextRoom.title&&prev.description===nextRoom.description&&prev.mode===nextRoom.mode&&prev.capacity===nextRoom.capacity&&prev.paused===nextRoom.paused&&prev.online===nextRoom.online&&prev.marker?.id===nextRoom.marker?.id&&prev.marker?.created===nextRoom.marker?.created&&prev.theme?.background===nextRoom.theme?.background&&prev.theme?.bubble===nextRoom.theme?.bubble&&prev.theme?.fontSize===nextRoom.theme?.fontSize?prev:nextRoom);
 setMessages(prev=>prev.length===nextMsgs.length&&prev.every((m,i)=>m.id===nextMsgs[i].id&&m.body===nextMsgs[i].body&&m.label===nextMsgs[i].label&&m.created===nextMsgs[i].created)?prev:nextMsgs);
 setConnected(true);},[]);
 const resetRoom=useCallback(()=>{activeRef.current=null;setCanMark(false);setActive(null);setMessages([]);setMobileChat(false);setAdmin(null);setMenu(null);setModal(null);window.history.replaceState(null,"","?chat=1")},[]);
 const activate=useCallback(async(r:Room)=>{const previous=activeRef.current;if(previous&&previous!==r.id)void api("leave",{room:previous}).catch(()=>{});activeRef.current=r.id;bottomRef.current=true;setActive(r);setMessages([]);setMobileChat(true);setDraft("");setAdmin(null);setCanMark(false);setMenu(null);setConnected(true);void api("admin",undefined,r.id).then(()=>{if(activeRef.current===r.id)setCanMark(true)}).catch(()=>{});window.history.replaceState(null,"",`?chat=1&room=${encodeURIComponent(r.id)}`);try{await refresh(r.id)}catch(e){note(err(e))}},[refresh,note]);
 const openRoom=useCallback(async(r:Room)=>{
    if(activeRef.current===r.id){setMobileChat(true);return}
    // A returning participant can reuse membership without entering the password again.
    try{await api("chat",undefined,r.id);await activate(r);return}catch{}
    if(r.private){setJoining(r);setPassword("");setFormError("");setModal("join");return}
    try{await api("join",{room:r.id});await activate(r)}catch(e){note(err(e))}
 },[activate,note]);
 useEffect(()=>{
   let live=true;
   api("rooms").then(async()=>{if(!live)return;const id=new URLSearchParams(window.location.search).get("room");if(id){const r=await getRoom(id);if(live)await openRoom(r)}})
   .catch(e=>{if(live)note(err(e))}).finally(()=>{if(live)setLoading(false)});
   return()=>{live=false};
 },[getRoom,openRoom,note]);
 async function enterInvite(e:FormEvent){
   e.preventDefault();if(!invite.trim()||loading||busy)return;setBusy(true);
   try{
     const input=invite.trim();const id=/^[a-f0-9]{16}$/.test(input)?input:new URL(input,window.location.href).searchParams.get("room");
     if(!id||!/^[a-f0-9]{16}$/.test(id))throw new Error("올바른 채팅방 초대 링크를 입력해 주세요.");
     const room=await getRoom(id);setInvite("");await openRoom(room);
   }catch(e){note(err(e))}finally{setBusy(false)}
 }

 const activeId=active?.id;
 useEffect(()=>{if(!activeId)return;let cancelled=false,inFlight=false,failures=0;let timer:ReturnType<typeof setTimeout>;
   const schedule=()=>{clearTimeout(timer);if(!cancelled&&activeRef.current===activeId)timer=setTimeout(tick,document.visibilityState==="visible"?Math.min(2500*2**failures,20000):20000)};
   const tick=async()=>{if(cancelled||inFlight)return;inFlight=true;try{await refresh(activeId);failures=0}catch(e){if(!cancelled&&activeRef.current===activeId){if(e instanceof ApiError&&(e.status===404||e.status===403)){resetRoom();note(err(e));return}failures=Math.min(failures+1,3);setConnected(false)}}finally{inFlight=false;schedule()}};
   const visibility=()=>{clearTimeout(timer);if(document.visibilityState==="visible"){failures=0;void tick()}else if(!inFlight)schedule()};
   document.addEventListener("visibilitychange",visibility);schedule();return()=>{cancelled=true;clearTimeout(timer);document.removeEventListener("visibilitychange",visibility)};
 },[activeId,refresh,resetRoom,note]);
 useEffect(()=>{if(bottomRef.current&&listRef.current)listRef.current.scrollTop=listRef.current.scrollHeight},[messages,activeId,active?.theme?.fontSize]);
 function createDialog(){setTitle("");setDesc("");setPassword("");setCapacity(50);setMode("A");setFormError("");setModal("create")}
 async function create(e:FormEvent){e.preventDefault();setBusy(true);setFormError("");try{const d=await api<{room:string}>("create",{title,description:desc,password,mode,capacity});const r=await getRoom(d.room);setModal(null);await activate(r);note("채팅방이 만들어졌습니다.")}catch(e){setFormError(err(e))}finally{setBusy(false)}}
 async function join(e:FormEvent){e.preventDefault();if(!joining)return;setBusy(true);setFormError("");try{await api("join",{room:joining.id,password});setModal(null);await activate(joining)}catch(e){setFormError(err(e))}finally{setBusy(false)}}
 async function sendMessage(e:FormEvent){e.preventDefault();if(!active||!draft.trim()||busy)return;setBusy(true);const body=draft;try{await api("message",{room:active.id,body});setDraft("");bottomRef.current=true;await refresh(active.id)}catch(e){note(err(e))}finally{setBusy(false)}}
 async function leave(){if(!active)return true;try{const r=await api<{ok:boolean,deleted:boolean}>("leave",{room:active.id});resetRoom();note(r.deleted?"마지막 참가자가 나가 방과 채팅이 삭제되었습니다.":"채팅방에서 나왔습니다.");return true}catch(e){if(e instanceof ApiError&&(e.status===404||e.status===403)){resetRoom();note(err(e));return true}note(err(e));return false}}

 async function copyLink(){if(!active)return;try{await navigator.clipboard.writeText(new URL("?chat=1&room="+active.id,window.location.href).href);note("초대 링크를 복사했습니다.")}catch{note("주소창의 링크를 복사해 주세요.")}}
 async function openAdmin(){if(!active)return;setFormError("");setPassword("");try{const d=await api<Admin>("admin",undefined,active.id);setAdmin(d);setCanMark(true);setModal("admin")}catch(e){note(err(e))}}
 const manage=useCallback(async(action:string,extra:Record<string,unknown>={},confirmText?:string)=>{if(!activeId||!admin)return;if(confirmText&&!window.confirm(confirmText))return;setBusy(true);setFormError("");try{await api(action,{room:activeId,...extra});if(action==="password")setPassword("");setAdmin(await api<Admin>("admin",undefined,activeId));await refresh(activeId);note("변경 사항을 적용했습니다.")}catch(e){setFormError(err(e));note(err(e))}finally{setBusy(false)}} , [activeId,admin,refresh,note]);
 async function markHere(){
   const last=messages[messages.length-1];
   if(!active||!canMark||marking||!last||active.marker?.id===last.id)return;
   const roomId=active.id;
   setMarking(true);
   try{await api("mark",{room:roomId,message:last.id});if(activeRef.current===roomId){await refresh(roomId);note("여기까지 표시했습니다.")}}
   catch(e){note(err(e))}
   finally{setMarking(false)}
 }
 async function changeNickname(e:FormEvent){
   e.preventDefault();if(!active||active.mode!=="C"||busy)return;setBusy(true);setFormError("");
   try{await api("nickname",{room:active.id,nickname:nicknameDraft});setNicknameDraft("");setModal(null);note("새 채팅부터 닉네임이 변경됩니다.")}
   catch(e){setFormError(err(e))}finally{setBusy(false)}
 }
 const report=useCallback(async(m:Msg)=>{if(!activeId)return;setMenu(null);try{await api("report",{room:activeId,message:m.id});note("메시지를 신고했습니다.")}catch(e){note(err(e))}} , [activeId,note]);
 const formattedMessages=useMemo(()=>messages.map(m=>({...m,day:dayFormat.format(m.created),time:timeFormat.format(m.created)})),[messages]);
 const marker=active?.marker;
 const firstAfter=marker?messages.findIndex(m=>m.created>marker.created||(m.created===marker.created&&m.id>marker.id)):-1;
 const markerIndex=firstAfter<0?messages.length:firstAfter;
 const messageList=useMemo(()=>{const divider=<div className="chat-marker" role="separator" aria-label="여기까지 확인"><span>여기까지 확인</span></div>;return messages.length===0?<div className="chat-empty"><div className="empty-chat-icon"><MessageCircle size={36}/></div><h2>첫 이야기를 나눠보세요</h2><p>부담 없이 인사를 건네보세요.</p></div>:<div className="message-stack">{formattedMessages.map((m,i)=>{const day=m.day;const prev=formattedMessages[i-1]?.day??"";return <div key={m.id}>{marker&&i===markerIndex&&divider}{day!==prev&&<div className="date-separator">{day}</div>}<div className="message"><div className="msg-inner"><span className="sender">{m.label}</span><div className="bubble-row"><div className="bubble">{m.body}</div><div className="message-meta"><time>{m.time}</time>{<div className="message-menu"><button className="icon-button tiny" aria-label="메시지 메뉴" onClick={()=>setMenu(menu===m.id?null:m.id)}><MoreHorizontal size={16}/></button>{menu===m.id&&<div className="message-popover"><button onClick={()=>report(m)}><Flag size={14}/> 신고</button>{admin&&<><button onClick={()=>{setMenu(null);void manage("removeMessage",{message:m.id},"이 메시지를 삭제할까요?")}}><Trash2 size={14}/> 삭제</button><button onClick={()=>{setMenu(null);void manage("ban",{message:m.id},"이 작성자의 접속을 차단할까요?")}}><Ban size={14}/> 차단</button></>}</div>}</div>}</div></div></div></div></div>})}{marker&&markerIndex===messages.length&&divider}</div>;},[formattedMessages,marker?.id,markerIndex,menu,admin,manage,report]);

 return <div className={"ggu-anon-chat workspace "+(mobileChat?"mobile-chat":"")}>
  <aside className="sidebar"><div className="brand"><div className="brand-mark"><MessageCircle size={24} strokeWidth={2.5}/><span/></div><div><b>꾸한성 익명톡</b><small>익명 대화 공간</small></div></div>
   <a href={window.location.pathname} className="outline ac-home" onClick={e=>{if(active){e.preventDefault();void leave().then(left=>{if(left)window.location.assign(window.location.pathname)})}}}><ArrowLeft size={16}/> 운동회 메인</a>
   <button className="primary new-room" disabled={loading} onClick={createDialog}><Plus size={19}/> 채팅방 만들기</button>
   <form className="invite-box" onSubmit={enterInvite}>
    <label htmlFor="invite-link">초대 링크로 입장</label><input id="invite-link" value={invite} onChange={e=>setInvite(e.target.value)} placeholder="받은 초대 링크 붙여넣기" autoComplete="off"/>
    <button type="submit" className="outline" disabled={loading||busy||!invite.trim()}><Link2 size={16}/> 입장</button>
   </form>
   <div className="room-list"><div className="list-heading">현재 채팅방</div>{active?<button className="room-row selected" onClick={()=>setMobileChat(true)}><div className="room-icon"><MessageSquare size={20}/></div><div className="room-info"><b>{active.title}</b><small>{modeName(active.mode)}</small></div><span className="room-count"><Users size={14}/>{active.online}</span></button>:<p className="list-empty">참여 중인 채팅방이 없습니다.</p>}<p className="room-lifetime">방 목록은 공개되지 않으며, 모두 나가면 방과 대화가 삭제됩니다.</p></div>
   <div className="sidebar-footer"><Shield size={19}/><div><b>프로필 없는 대화</b><small>이름도, 사진도 필요 없어요.</small></div></div>
  </aside>
  <main className={"main"+themeClasses(active?.theme)} style={themeVars(active?.theme)}>
   {active?<><header className="chat-header"><button className="icon-button mobile-back" aria-label="채팅방 목록" onClick={()=>setMobileChat(false)}><ArrowLeft size={23}/></button><div className="chat-title"><h1>{active.title}</h1><div><span className={"live-dot "+(!connected?"offline":"")}/>{connected?"접속 중":"연결 재시도 중"} <span>·</span> <Users size={14}/> {active.online}/{active.capacity}명 <span>·</span> {modeName(active.mode)}</div></div><div className="chat-actions"><button className="outline share" onClick={copyLink}><Link2 size={17}/><span>초대 링크</span></button>{canMark&&<button className="icon-button" onClick={openAdmin} title="방 관리" aria-label="방 관리"><Settings size={21}/></button>}<button className="icon-button" onClick={leave} title="나가기 (마지막 참가자라면 채팅방과 대화가 삭제됩니다.)" aria-label="나가기"><LogOut size={21}/></button></div></header>
   <div className="chat-notice"><EyeOff size={16}/><span>{active.mode==="A"?"모든 참가자는 같은 익명으로 표시됩니다.":active.mode==="B"?"참가자는 무작위 익명 번호로 표시됩니다.":"참가자는 무작위 가상 닉네임으로 표시됩니다."} 역할이나 프로필은 공개되지 않습니다.</span></div>
   <div className="chat-scroll" ref={listRef} onScroll={()=>{const el=listRef.current;if(el)bottomRef.current=el.scrollHeight-el.scrollTop-el.clientHeight<100}}>
    {messageList}
   </div>
   <div className="composer-wrap">{(canMark||active.mode==="C")&&<div className="marker-toolbar">{active.mode==="C"&&<button type="button" className="outline nickname-button" onClick={()=>{setNicknameDraft("");setFormError("");setModal("nickname")}}>닉네임 변경</button>}{canMark&&<button type="button" className="outline marker-button" onClick={markHere} disabled={marking||!messages.length||marker?.id===messages[messages.length-1]?.id} title="현재 보이는 마지막 채팅 아래에 구분선을 표시합니다."><span aria-hidden="true">━</span> {marking?"표시 중…":"여기까지 표시"}</button>}</div>}{active.paused&&<div className="paused"><Lock size={15}/> 채팅이 일시 중지되었습니다.</div>}<form className="composer" onSubmit={sendMessage}><textarea aria-label="메시지" placeholder={active.paused?"지금은 메시지를 보낼 수 없습니다":"익명으로 메시지를 입력하세요…"} rows={2} value={draft} disabled={active.paused} maxLength={500} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit()}}}/><div className="composer-bottom"><span>Enter 전송 · Shift+Enter 줄바꿈</span><div><small>{draft.length}/500</small><button type="submit" aria-label="전송" disabled={!draft.trim()||busy||active.paused} className="primary send"><Send size={17}/> 전송</button></div></div></form></div>
   </>:<div className="welcome"><div className="welcome-inner"><div className="hero-symbol"><MessageCircle size={62} strokeWidth={1.6}/><div className="symbol-small"><EyeOff size={22}/></div></div><h1>꾸한성 한마당,<br/>익명으로 함께해요!</h1><p>꾸한성 멤버와 시청자가 신분을 드러내지 않고 소통하는 공간.<br className="desktop-only"/> 채팅방을 만들거나 받은 초대 링크로 입장해 보세요.</p><button className="primary hero-button" disabled={loading} onClick={createDialog}><Plus size={20}/> 첫 채팅방 만들기 <ChevronRight size={18}/></button><div className="welcome-features"><div><EyeOff size={20}/><b>완전 익명</b><span>모두 같은 이름</span></div><div><MessageCircle size={20}/><b>번호 익명</b><span>무작위 번호</span></div><div><Link2 size={20}/><b>링크 초대</b><span>가입 없이 바로</span></div></div></div><footer>서로를 존중하며 대화해 주세요. 개인정보는 공유하지 마세요.</footer></div>}
  </main>
 {modal==="create"&&<Modal title="새 채팅방 만들기" close={()=>setModal(null)}><form className="modal-form" onSubmit={create}><label>채팅방 이름<input autoFocus maxLength={36} required placeholder="예: 편하게 이야기해요" value={title} onChange={e=>setTitle(e.target.value)}/></label><label>방 소개 <small>선택</small><input maxLength={120} placeholder="어떤 이야기를 나눌까요?" value={desc} onChange={e=>setDesc(e.target.value)}/></label><label>익명 방식</label><ModePicker value={mode} onChange={setMode}/><label>입장 비밀번호 <small>선택 · 4자 이상</small><input type="password" autoComplete="new-password" value={password} maxLength={64} placeholder="비워 두면 누구나 입장" onChange={e=>setPassword(e.target.value)}/></label><label>최대 인원<select value={capacity} onChange={e=>setCapacity(Number(e.target.value))}>{[10,20,30,50,100].map(x=><option key={x} value={x}>{x}명</option>)}</select></label>{formError&&<p className="error">{formError}</p>}<button className="primary modal-submit" disabled={busy||!title.trim()}>만들고 입장하기</button><p className="form-hint">방장 권한은 이 브라우저에 저장됩니다. 쿠키를 지우면 관리 권한을 잃을 수 있어요.</p></form></Modal>}
 {modal==="join"&&joining&&<Modal title="비밀번호로 입장" close={()=>setModal(null)}><form className="modal-form" onSubmit={join}><p className="form-hint">{joining.title}</p><label>입장 비밀번호<input autoFocus type="password" required maxLength={64} value={password} onChange={e=>setPassword(e.target.value)}/></label>{formError&&<p className="error">{formError}</p>}<button className="primary modal-submit" disabled={busy}>입장하기</button></form></Modal>}
 {modal==="nickname"&&<Modal title="닉네임 변경" close={()=>setModal(null)}><form className="modal-form" onSubmit={changeNickname}><label>새 닉네임<input autoFocus value={nicknameDraft} onChange={e=>setNicknameDraft(e.target.value)} maxLength={40} required placeholder="2~20자 닉네임 입력" /></label><p className="form-hint">실제 이름이나 방송인 닉네임은 피해주세요. 이미 보낸 채팅의 이름은 바뀌지 않으며 새 메시지부터 적용됩니다.</p>{formError&&<p className="error">{formError}</p>}<button type="submit" className="primary modal-submit" disabled={busy||Array.from(nicknameDraft.trim()).length<2}>닉네임 변경</button></form></Modal>}
 {modal==="admin"&&admin&&<Modal title="채팅방 관리" close={()=>setModal(null)}><div className="modal-form"><ThemeEditor value={admin.theme} busy={busy} apply={theme=>void manage("theme",{theme})}/><label>익명 방식</label><ModePicker value={admin.mode} onChange={v=>setAdmin({...admin,mode:v})}/><p className="form-hint">보낸 메시지의 당시 이름은 유지됩니다. 완전 익명 모드에서는 모든 이름이 익명으로 가려집니다.</p><div className="settings-toggles">{([{key:"paused",name:"채팅 일시 중지"},{key:"locked",name:"신규 입장 잠금"},{key:"filter",name:"기본 비속어 필터"}] as const).map(t=><label className="toggle-row" key={t.key}>{t.name}<input type="checkbox" checked={admin[t.key]} onChange={e=>setAdmin({...admin,[t.key]:e.target.checked})}/></label>)}</div><label>최대 인원<select value={admin.capacity} onChange={e=>setAdmin({...admin,capacity:Number(e.target.value)})}>{[10,20,30,50,100].map(x=><option key={x} value={x}>{x}명</option>)}</select></label><button className="primary modal-submit" disabled={busy} onClick={()=>manage("settings",admin)}>설정 적용</button><div className="admin-section"><label>입장 비밀번호 <small>{admin.private?"설정됨":"없음"}</small><input type="password" autoComplete="new-password" placeholder="빈 값으로 적용하면 해제" value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="outline" disabled={busy} onClick={()=>manage("password",{password})}>비밀번호 적용</button></div><div className="admin-section"><button className="outline" disabled={busy} onClick={()=>manage("reroll",{mode:"B"},"번호 익명 방식으로 전환하고 모두의 번호를 새로 배정할까요?")}><RefreshCw size={16}/> 익명 번호 재배정</button><button className="outline" disabled={busy} onClick={()=>manage("reroll",{mode:"C"},"모두의 가상 닉네임을 새로운 닉네임으로 섞을까요?")}><RefreshCw size={16}/> 닉네임 랜덤 배치</button><button className="outline danger" disabled={busy} onClick={()=>manage("clear",{},"모든 채팅을 삭제할까요? 복구할 수 없습니다.")}><Trash2 size={16}/> 전체 채팅 삭제</button></div><div className="admin-section reports"><b>신고 내역 ({admin.reports.length})</b>{admin.reports.length===0?<p className="form-hint">신고된 메시지가 없습니다.</p>:admin.reports.map(r=><div className="report-row" key={r.id}><p>{r.body} <small>신고 {r.count}회</small></p><button className="outline" disabled={busy} onClick={()=>manage("removeMessage",{message:r.id},"메시지를 삭제할까요?")}>삭제</button><button className="outline danger" disabled={busy} onClick={()=>manage("ban",{message:r.id},"작성자를 차단할까요?")}>차단</button></div>)}</div>{formError&&<p className="error">{formError}</p>}</div></Modal>}
 {toast&&<div className="toast" role="status">{toast}<button onClick={()=>setToast("")} aria-label="알림 닫기"><X size={16}/></button></div>}
 </div>
}

