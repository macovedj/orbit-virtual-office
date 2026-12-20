import { AudioLines, CircleHelp, LockKeyhole, Maximize, Maximize2, Mic, MicOff, Radio, Sparkles, Users, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { acoustic, floors, signal, type Avatar } from './model';
import type { PeerConnState } from './useMedia';

export function AvatarIcon({person, status=false}:{person:{emoji:string;color:string;status:string};status?:boolean}) {
  return <span className="person-avatar" style={{background:person.color}}>{person.emoji}{status&&<i className={`status-dot ${person.status.toLowerCase().replaceAll(' ','-')}`}/>}</span>;
}

export function MediaElement({stream,volume=1,video=false,muted=false,onAutoplayBlocked,retryTick=0}:{stream:MediaStream;volume?:number;video?:boolean;muted?:boolean;onAutoplayBlocked?:()=>void;retryTick?:number}) {
  const ref=useRef<HTMLMediaElement|null>(null);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    el.srcObject=stream;
    void el.play().catch((err)=>{if(!muted&&err?.name==='NotAllowedError')onAutoplayBlocked?.();});
    return()=>{el.srcObject=null;};
  },[stream,video,muted,retryTick,onAutoplayBlocked]);
  useEffect(()=>{
    const el=ref.current;if(!el||video)return;
    try{el.volume=Math.max(0,Math.min(1,volume));}catch{/* iOS volume is read-only */}
  },[volume,video]);
  return video?<video ref={el=>{ref.current=el;}} autoPlay playsInline muted={muted}/>:<audio ref={el=>{ref.current=el;}} autoPlay muted={muted}/>;
}

export function ExpandableVideo({stream,title,subtitle}:{stream:MediaStream;title:string;subtitle:string}) {
  const [open,setOpen]=useState(false);
  const dialogRef=useRef<HTMLDialogElement|null>(null);
  useEffect(()=>{
    const el=dialogRef.current;
    if(open&&el&&!el.open) el.showModal();
  },[open]);
  return <>
    <button type="button" className="video-expand" title={`Expand ${title}`} aria-label={`Expand ${title} – ${subtitle}`} onClick={()=>setOpen(true)}>
      <MediaElement stream={stream} video muted/>
      <Maximize2 size={14} className="video-expand-icon"/>
    </button>
    {open&&createPortal(
      <dialog ref={dialogRef} className="video-dialog" aria-label={`${title} – ${subtitle}`} onClose={()=>setOpen(false)} onClick={e=>{if(e.target===e.currentTarget)dialogRef.current?.close();}}>
        <header>
          <strong>{title}</strong>
          <span>{subtitle}</span>
          <button type="button" title="Full screen" aria-label="Full screen" onClick={()=>{
            const videoEl=dialogRef.current?.querySelector('video') as (HTMLVideoElement&{webkitEnterFullscreen?:()=>void})|null;
            if(videoEl){if(videoEl.requestFullscreen)void videoEl.requestFullscreen().catch(()=>{});else videoEl.webkitEnterFullscreen?.();}
          }}><Maximize size={15}/></button>
          <button type="button" title="Close" aria-label="Close" onClick={()=>dialogRef.current?.close()}><X size={16}/></button>
        </header>
        <MediaElement stream={stream} video muted/>
      </dialog>,
      document.body
    )}
  </>;
}

export function People({local,peers,allRoomPeers=[],onMove,onWalkTo,demo,onDemo,streams,localStream,peerStates={},hasTurn=false}:{local:Avatar;peers:Avatar[];allRoomPeers?:Avatar[];onMove:(x:number,y:number)=>void;onWalkTo?:(person:Avatar)=>void;demo:boolean;onDemo:()=>void;streams:Record<string,MediaStream>;localStream:MediaStream|null;peerStates?:Record<string,PeerConnState>;hasTurn?:boolean}) {
  const [audioBlocked,setAudioBlocked]=useState(false);
  const [audioRetryTick,setAudioRetryTick]=useState(0);
  const handleAudioBlocked=useCallback(()=>{setAudioBlocked(true);},[]);
  const unlockAudio=useCallback(()=>{setAudioBlocked(false);setAudioRetryTick(t=>t+1);},[]);
  useEffect(()=>{
    if(!audioBlocked)return;
    const retry=()=>unlockAudio();
    window.addEventListener('pointerdown',retry,{once:true});
    window.addEventListener('keydown',retry,{once:true});
    return()=>{window.removeEventListener('pointerdown',retry);window.removeEventListener('keydown',retry);};
  },[audioBlocked,unlockAudio]);

  const offFloorPeers=allRoomPeers.filter(p=>p.floor!==local.floor);
  const listPeople=[local,...peers,...offFloorPeers];
  const connected=peers.map(person=>({person,volume:signal(local,person)})).filter(({volume})=>volume>0).sort((a,b)=>b.volume-a.volume);
  return <aside className="sidebar">
    <section className="team-panel panel">
      <div className="panel-header"><div className="panel-icon"><Users size={17}/></div><h2>People</h2><span className="online-count"><i/>{peers.length+offFloorPeers.length+1} online</span></div>
      <div className="people-list">{listPeople.map(person=>{const self=person.id===local.id, offFloor=person.floor!==local.floor;return <button className="person-row" key={person.id} title={self?person.status:offFloor?`Go to ${floors[person.floor].name} · ${person.name}`:`Walk to ${person.name}`} onClick={()=>{if(self)return;if(onWalkTo)onWalkTo(person);else onMove(person.x,person.y);}} disabled={self}><AvatarIcon person={person} status/><span className="person-info"><strong>{person.name} {self&&<em>You</em>}</strong><small>{offFloor?`${floors[person.floor].name} · ${person.role}`:person.role}</small></span>{person.mic?<Mic size={15} className={signal(local,person)>0?'mic-live':''}/>:<MicOff size={15}/>}</button>;})}</div>
      <div className="demo-control"><div className="demo-icon"><Sparkles size={15}/></div><div><strong>Demo Teammates</strong><small>Simulated coworkers</small></div><button type="button" role="switch" className="switch" aria-label="Demo Teammates" aria-checked={demo} onClick={onDemo}><span/></button></div>
    </section>
    <section className="near-panel panel">
      <div className="panel-header"><div className="panel-icon violet"><Radio size={17}/></div><h2>Nearby audio</h2><span className="near-count">{connected.length}</span></div>
      <div className="near-content">
        {acoustic(local)&&<div className="private-label"><LockKeyhole size={13}/> Private acoustic zone</div>}
        {audioBlocked&&<button type="button" className="audio-unlock-button" onClick={unlockAudio}><Volume2 size={14}/> Tap to enable audio</button>}
        {!connected.length&&<div className="near-empty">No one in range yet. Walk over to a teammate to connect.</div>}
        {connected.map(({person,volume})=>{
          const rawState=peerStates[person.id]??'connecting';
          const connLabel=rawState==='connected'?'Live':rawState==='failed'?(hasTurn?'Connection failed':'NAT blocked (needs TURN)'):rawState==='disconnected'?'Reconnecting…':'Connecting…';
          return <div className="peer-card" key={person.id}>
            {streams[person.id]&&(person.camera||person.sharing)&&<div className="peer-video"><ExpandableVideo stream={streams[person.id]} title={person.name} subtitle={person.sharing?'Sharing screen':'Camera'}/></div>}
            {streams[person.id]&&<MediaElement stream={streams[person.id]} volume={volume/100} onAutoplayBlocked={handleAudioBlocked} retryTick={audioRetryTick}/>}
            <div className="peer-line"><AvatarIcon person={person}/><strong>{person.name.split(' ')[0]}</strong><AudioLines size={15}/><span>{volume}%</span></div><div className="volume-track"><span style={{width:`${volume}%`}}/></div>
            {!person.demo&&<div className="peer-meta"><span className={`conn-badge ${rawState}`}>{connLabel}</span></div>}
          </div>;
        })}
        {localStream&&(local.camera||local.sharing)&&<div className="peer-card"><div className="peer-video"><ExpandableVideo stream={localStream} title="You" subtitle={local.sharing?'Your screen':'Your camera'}/></div><div className="local-label">Your {local.sharing?'screen':'camera'}</div></div>}
      </div>
    </section>
    <section className="tip-panel"><CircleHelp size={17}/><div><strong>First time here?</strong><p>Use <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys to move. You can also click anywhere on the floor.</p></div></section>
  </aside>;
}
