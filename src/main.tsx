import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUpRight, Building2, Check, ChevronDown, Cloud, Layers3, MapPin, Presentation, Sun, Wifi, Zap } from 'lucide-react';
import { Chat, CloudModal, Dock, InviteModal, ProfileModal } from './Controls';
import { OfficeMap } from './OfficeMap';
import { AvatarIcon, People } from './People';
import { createInitialProfile, defaultProfile, demoAt, floors, HEIGHT, randomStartPoint, reactionOptions, signal, WIDTH, type Avatar, type ChatMessage, type Floor, type Profile } from './model';
import { useMedia } from './useMedia';
import { useRoom } from './useRoom';
import './index.css';

const floorIcons={office:Building2,rooftop:Sun,hall:Presentation};
const params=new URLSearchParams(location.search);
const roomName=(params.get('room')||'orbit-office').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64)||'orbit-office';
const initialFloor=(Object.hasOwn(floors,params.get('floor')||'')?params.get('floor'):'office') as Floor;
const id=globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2);
const movementKeys = new Set(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright']);
const initialPoint=randomStartPoint();
function loadProfile():Profile {try{const raw=localStorage.getItem('orbit-profile');if(raw)return {...defaultProfile,...JSON.parse(raw)};}catch{}const created=createInitialProfile();try{localStorage.setItem('orbit-profile',JSON.stringify(created));}catch{}return created;}

function App(){
  const [profile,setProfile]=useState(loadProfile),[floor,setFloor]=useState<Floor>(initialFloor);
  const [point,setPoint]=useState(initialPoint),[target,setTarget]=useState<{x:number;y:number}|null>(null);
  const [demo,setDemo]=useState(true),[demoTime,setDemoTime]=useState(0),[toast,setToast]=useState('');
  const [modal,setModal]=useState<'profile'|'cloud'|'invite'|null>(null),[floorMenu,setFloorMenu]=useState(false),[showChat,setShowChat]=useState(false);
  const [demoMessages,setDemoMessages]=useState<ChatMessage[]>([]),[demoReactions,setDemoReactions]=useState<Record<string,{emoji:string;time:number}>>({});
  const [mediaState,setMediaState]=useState({mic:false,camera:false,sharing:false});
  const position=useRef(initialPoint), destination=useRef<{x:number;y:number}|null>(null), keys=useRef(new Set<string>()), toastTimer=useRef(0);
  const menuRef=useRef<HTMLDivElement>(null);
  const demoReply=useRef<ReturnType<typeof setTimeout>|null>(null), demoTouched=useRef(false);
  const local=useMemo<Avatar>(()=>({...profile,...point,...mediaState,id,floor}),[profile,point,mediaState,floor]);
  const room=useRoom(roomName,local);
  const notify=useCallback((text:string)=>{setToast(text);window.clearTimeout(toastTimer.current);toastTimer.current=window.setTimeout(()=>setToast(''),3300);},[]);
  const media=useMedia({local,peers:room.peers,sendSignal:room.sendSignal,subscribeSignal:room.subscribeSignal,notify});
  useEffect(()=>setMediaState({mic:media.mic,camera:media.camera,sharing:media.sharing}),[media.mic,media.camera,media.sharing]);
  useEffect(()=>{if(room.peers.length>0&&!demoTouched.current)setDemo(false);},[room.peers.length]);
  const peers=useMemo(()=>[...room.peers.filter(p=>p.floor===floor),...(demo?demoAt(demoTime,floor):[])],[room.peers,floor,demo,demoTime]);
  const move=useCallback((x:number,y:number)=>{const p={x:Math.min(WIDTH-27,Math.max(27,x)),y:Math.min(HEIGHT-37,Math.max(35,y))};destination.current=p;setTarget(p);},[]);
  useEffect(()=>{
    let t=0,frame=0;
    const tick=(now:number)=>{
      const step=Math.min(.035,(now-t)/1000)*170;t=now;
      const k=keys.current,p=position.current;
      let dx=Number(k.has('d')||k.has('arrowright'))-Number(k.has('a')||k.has('arrowleft'));
      let dy=Number(k.has('s')||k.has('arrowdown'))-Number(k.has('w')||k.has('arrowup'));
      if(dx||dy){if(destination.current){destination.current=null;setTarget(null);}}
      else if(destination.current){dx=destination.current.x-p.x;dy=destination.current.y-p.y;}
      const d=Math.hypot(dx,dy);
      if(d){const scale=destination.current?Math.min(1,step/d):step/d;
        const next={x:Math.min(WIDTH-27,Math.max(27,p.x+dx*scale)),y:Math.min(HEIGHT-37,Math.max(35,p.y+dy*scale))};
        if(next.x!==p.x||next.y!==p.y){position.current=next;setPoint(next);}
        if(destination.current&&d<=step){destination.current=null;setTarget(null);}
      }else if(destination.current){destination.current=null;setTarget(null);}
      frame=requestAnimationFrame(tick);
    };frame=requestAnimationFrame(tick);
    const down=(e:KeyboardEvent)=>{const key=e.key.toLowerCase();if(!movementKeys.has(key)||e.ctrlKey||e.metaKey||e.altKey||(e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable], dialog'))return;e.preventDefault();keys.current.add(key);};
    const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());
    const blur=()=>keys.current.clear();
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
    return()=>{cancelAnimationFrame(frame);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);};
  },[]);
  useEffect(()=>{if(!demo)return;const start=performance.now();const timer=window.setInterval(()=>setDemoTime((performance.now()-start)/1000),40);const reactTimer=window.setInterval(()=>{const people=demoAt(0,floor);const who=people[Math.floor(Math.random()*people.length)];setDemoReactions(old=>({...old,[who.id]:{emoji:reactionOptions[Math.floor(Math.random()*reactionOptions.length)],time:Date.now()}}));},13000);return()=>{clearInterval(timer);clearInterval(reactTimer);};},[demo,floor]);
  useEffect(()=>{
    const close=(e:PointerEvent)=>{if(!menuRef.current?.contains(e.target as Node))setFloorMenu(false);};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setFloorMenu(false);if(!document.querySelector('dialog[open]'))setShowChat(false);}};
    window.addEventListener('pointerdown',close);window.addEventListener('keydown',escape);return()=>{window.removeEventListener('pointerdown',close);window.removeEventListener('keydown',escape);};
  },[]);
  useEffect(()=>()=>{if(demoReply.current)clearTimeout(demoReply.current);window.clearTimeout(toastTimer.current);},[]);
  const chooseFloor=(next:Floor)=>{setFloorMenu(false);if(next===floor)return;const entry=randomStartPoint();setFloor(next);setDemoTime(0);setPoint(entry);position.current=entry;destination.current=null;setTarget(null);};
  const walkToPerson=useCallback((person:Avatar)=>{if(person.floor!==floor){setFloorMenu(false);const entry=randomStartPoint();setFloor(person.floor);setDemoTime(0);setPoint(entry);position.current=entry;}move(person.x,person.y);},[floor,move]);
  const inviteUrl=new URL(location.pathname,location.origin);inviteUrl.searchParams.set('room',roomName);inviteUrl.searchParams.set('floor',floor);
  const copy=async()=>{try{await navigator.clipboard.writeText(inviteUrl.href);notify('Invite link copied');setModal(null);}catch{notify('Select the link to copy it manually');}};
  const react=(emoji:string)=>{room.react(emoji);if(demo){const peer=peers.find(p=>p.demo&&signal(local,p)>0);if(peer)setDemoReactions(old=>({...old,[peer.id]:{emoji:emoji==='👋'?'👋':'❤️',time:Date.now()+150}}));}};
  const send=(text:string,scope:'room'|'nearby')=>{room.chat(text,scope);if(!demo||room.mode==='live')return;const peer=peers.find(p=>p.demo&&(scope==='room'||signal(local,p)>0));if(!peer)return;if(demoReply.current)clearTimeout(demoReply.current);demoReply.current=setTimeout(()=>setDemoMessages(prev=>[...prev.slice(-59),{id:`demo-${Date.now()}`,sender:peer.id,name:peer.name,text:scope==='nearby'?'Hey! I can hear you from here. 👋':'Hey, welcome to the office! 👋',time:Date.now(),scope,floor}]),950);};
  const FloorIcon=floorIcons[floor];
  return <>
    <header className="topbar"><div className="topbar-inner">
      <div className="brand"><img src="/orbit.svg" width="38" height="38" alt=""/><div><strong>orbit<span>.</span></strong><small>VIRTUAL OFFICE</small></div></div>
      <div className="header-divider"/>
      <div className="floor-control" ref={menuRef}><button className="floor-button" aria-haspopup="menu" aria-expanded={floorMenu} onClick={()=>setFloorMenu(!floorMenu)}><Layers3 size={17}/><span>{floors[floor].name}</span><ChevronDown size={14}/></button>
        {floorMenu&&<div className="floor-menu" role="menu"><div>SWITCH FLOOR</div>{(Object.keys(floors) as Floor[]).map(f=>{const Icon=floorIcons[f];return <button key={f} role="menuitem" onClick={()=>chooseFloor(f)}><Icon size={16}/><span>{floors[f].name}</span>{f===floor&&<Check size={15}/>}</button>;})}</div>}
      </div>
      <div className="header-spacer"/>
      <button className="cloud-button" onClick={()=>setModal('cloud')}><Cloud size={17}/><span>Cloudflare Ready</span><ArrowUpRight size={13}/></button>
      <div className="header-divider right"/>
      <button className="header-profile" aria-label="Open profile settings" onClick={()=>setModal('profile')}><AvatarIcon person={profile} status/><ChevronDown size={14}/></button>
    </div></header>
    <main className="workspace">
      <div className="workspace-heading"><div><div className="eyebrow"><span/><FloorIcon size={13}/> YOUR WORKSPACE</div><h1>{floor==='office'?'The Main Office':floors[floor].name}</h1><p>{floors[floor].description}</p></div><button className={`mode-pill ${room.mode==='live'?'live':''}`} onClick={()=>setModal('cloud')}><span className="mode-dot"/>{room.mode==='live'?'Live room':room.mode==='connecting'?'Connecting…':'Preview mode'}</button></div>
      <div className="workspace-grid">
        <div className="left-column"><OfficeMap key={floor} local={local} peers={peers} streams={media.streams} reactions={{...room.reactions,...(demo?demoReactions:{})}} move={move} target={target}/>
          <Dock {...media} onReact={react} chat={showChat} onChat={()=>setShowChat(s=>!s)} onProfile={()=>setModal('profile')} onInvite={()=>setModal('invite')}/>
          {showChat&&<Chat messages={[...room.messages,...(demo?demoMessages:[])].filter(m=>m.floor===floor).sort((a,b)=>a.time-b.time)} send={send} close={()=>setShowChat(false)} localId={id}/>}
        </div>
        <People local={local} peers={peers} allRoomPeers={room.peers} onMove={move} onWalkTo={walkToPerson} demo={demo} onDemo={()=>{demoTouched.current=true;setDemo(!demo);setDemoTime(0);}} streams={media.streams} localStream={media.localStream} peerStates={media.peerStates} hasTurn={media.hasTurn}/>
      </div>
      <footer className="workspace-footer"><span><MapPin size={13}/> {floors[floor].name} <b>·</b> Orbit Workspace</span><span>{room.mode==='live'?<Wifi size={13}/>:<Zap size={13}/>} {room.mode==='live'?'Connected to Cloudflare':'Running in local preview'}</span></footer>
    </main>
    {modal==='profile'&&<ProfileModal value={profile} close={()=>setModal(null)} save={next=>{setProfile(next);try{localStorage.setItem('orbit-profile',JSON.stringify(next));}catch{/* storage not available */}setModal(null);notify('Profile updated');}}/>}
    {modal==='cloud'&&<CloudModal mode={room.mode} close={()=>setModal(null)}/>}
    {modal==='invite'&&<InviteModal url={inviteUrl.href} copy={()=>void copy()} close={()=>setModal(null)}/>}
    {toast&&<div className="toast" role="status"><span/><div>{toast}</div></div>}
  </>;
}

createRoot(document.getElementById('root')!).render(<App/>);
