import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, Cloud, Code2, Copy, Link2, MessageCircle, Mic, MicOff, MonitorUp, Radio, Settings2, SmilePlus, Video, VideoOff, X, Zap } from 'lucide-react';
import { colors, emojis, reactionOptions, statuses, type ChatMessage, type Profile } from './model';
import { AvatarIcon } from './People';

type DockProps={mic:boolean;camera:boolean;sharing:boolean;toggleMic:()=>void;toggleCamera:()=>void;toggleShare:()=>void;onReact:(emoji:string)=>void;chat:boolean;onChat:()=>void;onProfile:()=>void;onInvite:()=>void};
export function Dock(p:DockProps){
  const [reactions,setReactions]=useState(false);
  useEffect(()=>{if(!reactions)return;const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setReactions(false);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[reactions]);
  const buttons=[
    {label:'Mic',title:p.mic?'Mute microphone':'Unmute microphone',Icon:p.mic?Mic:MicOff,onClick:p.toggleMic,on:p.mic,off:!p.mic},
    {label:'Camera',title:p.camera?'Turn camera off':'Turn camera on',Icon:p.camera?Video:VideoOff,onClick:p.toggleCamera,on:p.camera,off:!p.camera},
    {label:'Share',title:p.sharing?'Stop screen sharing':'Share screen',Icon:MonitorUp,onClick:p.toggleShare,on:p.sharing},
    {label:'React',title:'Emoji reactions',Icon:SmilePlus,onClick:()=>setReactions(!reactions),on:reactions},
    {label:'Chat',title:'Open chat',Icon:MessageCircle,onClick:p.onChat,on:p.chat},
    {label:'Profile',title:'Edit profile',Icon:Settings2,onClick:p.onProfile},
  ];
  return <div className="dock-toolbar" aria-label="Office controls"><div className="dock">
    {buttons.map(({label,title,Icon,onClick,on,off},i)=><div className={`dock-item dock-${label.toLowerCase()}`} key={label}>{i===3&&<span className="dock-sep"/>}<button className={`${on?'active':''} ${off?'media-off':''}`} title={title} aria-label={title} aria-pressed={on} onClick={onClick}><span className="dock-icon"><Icon size={19}/></span><span>{label}</span></button>{label==='React'&&reactions&&<div className="reaction-menu">{reactionOptions.map(emoji=><button key={emoji} title={`React ${emoji}`} onClick={()=>{p.onReact(emoji);setReactions(false);}}>{emoji}</button>)}</div>}</div>)}
    <span className="dock-sep last"/><button className="invite-button" onClick={p.onInvite}><Link2 size={16}/><span>Invite</span></button>
  </div></div>;
}

export function Modal({title,subtitle,icon,children,close}:{title:string;subtitle:string;icon:ReactNode;children:ReactNode;close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal();},[]);
  return <dialog ref={dialog} className="modal" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}} aria-labelledby="dialog-title"><div className="modal-inner"><button className="close-button" aria-label="Close dialog" onClick={close}><X size={19}/></button><div className="modal-icon">{icon}</div><h2 id="dialog-title">{title}</h2><p>{subtitle}</p>{children}</div></dialog>;
}

export function ProfileModal({value,save,close}:{value:Profile;save:(p:Profile)=>void;close:()=>void}) {
  const [profile,setProfile]=useState(value);
  return <Modal title="Edit your profile" subtitle="Make yourself at home in Orbit." icon={<Settings2 size={22}/>} close={close}>
    <form className="profile-form" onSubmit={e=>{e.preventDefault();if(profile.name.trim()&&profile.role.trim())save({...profile,name:profile.name.trim(),role:profile.role.trim()});}}>
      <div className="profile-preview"><AvatarIcon person={profile} status/><div><strong>{profile.name||'Your name'}</strong><small>{profile.status}</small></div></div>
      <div className="form-grid"><label>Display name<input required maxLength={32} value={profile.name} onChange={e=>setProfile({...profile,name:e.target.value})}/></label><label>Role<input required maxLength={46} value={profile.role} onChange={e=>setProfile({...profile,role:e.target.value})}/></label></div>
      <label>Status<select value={profile.status} onChange={e=>setProfile({...profile,status:e.target.value})}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
      <fieldset><legend>Avatar color</legend><div className="swatches">{colors.map(color=><button key={color} type="button" aria-label={`Color ${color}`} aria-pressed={profile.color===color} style={{background:color}} onClick={()=>setProfile({...profile,color})}/>)}</div></fieldset>
      <fieldset><legend>Avatar emoji</legend><div className="emoji-pick">{emojis.map(emoji=><button key={emoji} type="button" aria-pressed={profile.emoji===emoji} onClick={()=>setProfile({...profile,emoji})}>{emoji}</button>)}</div></fieldset>
      <button className="primary-button" type="submit">Save profile</button>
    </form>
  </Modal>;
}

export function CloudModal({mode,close}:{mode:string;close:()=>void}){
  return <Modal title="Cloudflare Ready" subtitle="Deploy Orbit to Cloudflare Workers to bring your whole team into the same space." icon={<Cloud size={23}/>} close={close}>
    <div className="deploy-summary"><div><Radio size={16}/><strong>Connection mode</strong><span>{mode==='live'?'Live WebSocket':mode==='connecting'?'Connecting…':'Local preview'}</span></div><div><Zap size={16}/><strong>Durable Object</strong><code>OFFICE_ROOM → OfficeRoom</code></div><div><Code2 size={16}/><strong>Static assets</strong><code>./dist → ASSETS</code></div></div>
    <p>{mode==='live'?'Your room is connected. Presence, chat and reactions sync in real time.':'The demo works without a Worker. Deploy to synchronize presence, chat and reactions across browsers.'}</p>
    <pre className="deploy-code">npm run build{'\n'}npx wrangler login{'\n'}npm run deploy</pre>
  </Modal>;
}

export function InviteModal({url,copy,close}:{url:string;copy:()=>void;close:()=>void}){
  return <Modal title="Invite a teammate" subtitle="Send this link to someone you’d like in your office. Live multiplayer requires a running Worker." icon={<Link2 size={23}/>} close={close}><div className="invite-form"><input value={url} readOnly aria-label="Office invitation link" onFocus={e=>e.target.select()}/><button className="primary-button" onClick={copy}><Copy size={16}/> Copy link</button></div></Modal>;
}

export function Chat({messages,send,close,localId}:{messages:ChatMessage[];send:(text:string,scope:'room'|'nearby')=>void;close:()=>void;localId:string}) {
  const [scope,setScope]=useState<'room'|'nearby'>('room'),[draft,setDraft]=useState('');
  const list=useRef<HTMLDivElement>(null);
  const visible=messages.filter(m=>m.scope===scope);
  useEffect(()=>{if(list.current)list.current.scrollTop=list.current.scrollHeight;},[visible.length,scope]);
  return <section className="chat-drawer" aria-label="Office chat"><div className="chat-title"><MessageCircle size={17}/><h2>Office chat</h2><button className="close-button" onClick={close} aria-label="Close chat"><X size={17}/></button></div><div className="chat-tabs" aria-label="Chat channels"><button aria-pressed={scope==='room'} onClick={()=>setScope('room')}>Room</button><button aria-pressed={scope==='nearby'} onClick={()=>setScope('nearby')}>Nearby</button></div><div ref={list} className="chat-log" role="log">{visible.length?visible.map(m=><div key={m.id} className={`chat-bubble ${m.sender===localId?'own':''}`}><strong>{m.sender===localId?'You':m.name}</strong><p>{m.text}</p></div>):<div className="chat-empty"><MessageCircle size={25}/><strong>Start a conversation</strong><span>{scope==='room'?'Say hello to everyone on this floor.':'Only people in your audio range receive these messages.'}</span></div>}</div><form className="chat-form" onSubmit={e=>{e.preventDefault();if(draft.trim()){send(draft,scope);setDraft('');}}}><input autoFocus value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a message…" aria-label="Write a message" maxLength={500}/><button className="primary-button" aria-label="Send message" disabled={!draft.trim()}><ArrowUp size={18}/></button></form></section>;
}
