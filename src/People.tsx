import { AudioLines, CircleHelp, LockKeyhole, Mic, MicOff, Radio, Sparkles, Users } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { acoustic, signal, type Avatar } from './model';

export function AvatarIcon({person, status=false}:{person:{emoji:string;color:string;status:string};status?:boolean}) {
  return <span className="person-avatar" style={{background:person.color}}>{person.emoji}{status&&<i className={`status-dot ${person.status.toLowerCase().replaceAll(' ','-')}`}/>}</span>;
}

export function MediaElement({stream,volume=1,video=false,muted=false}:{stream:MediaStream;volume?:number;video?:boolean;muted?:boolean}) {
  const ref=useRef<HTMLMediaElement|null>(null);
  useEffect(()=>{const el=ref.current;if(!el)return;el.srcObject=stream;void el.play().catch(()=>{});return()=>{el.srcObject=null;};},[stream,video]);
  useEffect(()=>{if(ref.current)ref.current.volume=Math.max(0,Math.min(1,volume));},[volume,video]);
  return video?<video ref={el=>{ref.current=el;}} autoPlay playsInline muted={muted}/>:<audio ref={el=>{ref.current=el;}} autoPlay muted={muted}/>;
}

export function People({local,peers,onMove,demo,onDemo,streams,localStream}:{local:Avatar;peers:Avatar[];onMove:(x:number,y:number)=>void;demo:boolean;onDemo:()=>void;streams:Record<string,MediaStream>;localStream:MediaStream|null}) {
  const connected=peers.map(person=>({person,volume:signal(local,person)})).filter(({volume})=>volume>0).sort((a,b)=>b.volume-a.volume);
  return <aside className="sidebar">
    <section className="team-panel panel">
      <div className="panel-header"><div className="panel-icon"><Users size={17}/></div><h2>People</h2><span className="online-count"><i/>{peers.length+1} online</span></div>
      <div className="people-list">{[local,...peers].map(person=>{const self=person.id===local.id;return <button className="person-row" key={person.id} title={self?person.status:`Walk to ${person.name}`} onClick={()=>{if(!self)onMove(person.x,person.y);}} disabled={self}><AvatarIcon person={person} status/><span className="person-info"><strong>{person.name} {self&&<em>You</em>}</strong><small>{person.role}</small></span>{person.mic?<Mic size={15} className={signal(local,person)>0?'mic-live':''}/>:<MicOff size={15}/>}</button>;})}</div>
      <div className="demo-control"><div className="demo-icon"><Sparkles size={15}/></div><div><strong>Demo Teammates</strong><small>Simulated coworkers</small></div><button type="button" role="switch" className="switch" aria-label="Demo Teammates" aria-checked={demo} onClick={onDemo}><span/></button></div>
    </section>
    <section className="near-panel panel">
      <div className="panel-header"><div className="panel-icon violet"><Radio size={17}/></div><h2>Nearby audio</h2><span className="near-count">{connected.length}</span></div>
      <div className="near-content">
        {acoustic(local)&&<div className="private-label"><LockKeyhole size={13}/> Private acoustic zone</div>}
        {!connected.length&&<div className="near-empty">No one in range yet. Walk over to a teammate to connect.</div>}
        {connected.map(({person,volume})=><div className="peer-card" key={person.id}>
          {streams[person.id]&&(person.camera||person.sharing)&&<div className="peer-video"><MediaElement stream={streams[person.id]} video volume={volume/100}/></div>}
          {streams[person.id]&&!person.camera&&!person.sharing&&<MediaElement stream={streams[person.id]} volume={volume/100}/>}
          <div className="peer-line"><AvatarIcon person={person}/><strong>{person.name.split(' ')[0]}</strong><AudioLines size={15}/><span>{volume}%</span></div><div className="volume-track"><span style={{width:`${volume}%`}}/></div>
        </div>)}
        {localStream&&(local.camera||local.sharing)&&<div className="peer-card"><div className="peer-video"><MediaElement stream={localStream} video muted/></div><div className="local-label">Your {local.sharing?'screen':'camera'}</div></div>}
      </div>
    </section>
    <section className="tip-panel"><CircleHelp size={17}/><div><strong>First time here?</strong><p>Use <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys to move. You can also click anywhere on the floor.</p></div></section>
  </aside>;
}
