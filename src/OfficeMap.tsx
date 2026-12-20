import { memo, useMemo, useRef, useState } from 'react';
import { Crosshair, Hand, Map, Minus, Plus, Radio, ScanLine } from 'lucide-react';
import { FloorArt, FloorDefs } from './FloorArt';
import { AvatarIcon, ExpandableVideo } from './People';
import { HEIGHT, RADIUS, WIDTH, signal, zones, type Avatar } from './model';

const Art = memo(FloorArt);
const Defs = memo(FloorDefs);
type Props = {local:Avatar;peers:Avatar[];streams:Record<string,MediaStream>;reactions:Record<string,{emoji:string;time:number}>;move:(x:number,y:number)=>void;target:{x:number;y:number}|null};
const clamp = (n:number,min:number,max:number) => Math.min(max,Math.max(min,n));

export function OfficeMap({local,peers,streams,reactions,move,target}:Props) {
  const [zoom,setZoom]=useState(1), [follow,setFollow]=useState(false), [pan,setPan]=useState(false), [offset,setOffset]=useState({x:0,y:0});
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<{x:number;y:number;ox:number;oy:number;scale:number}|null>(null);
  const cx=follow?clamp(local.x,WIDTH/2/zoom,WIDTH-WIDTH/2/zoom):WIDTH/2+offset.x;
  const cy=follow?clamp(local.y,HEIGHT/2/zoom,HEIGHT-HEIGHT/2/zoom):HEIGHT/2+offset.y;
  const viewX=cx-WIDTH/2/zoom, viewY=cy-HEIGHT/2/zoom;
  const all=[...peers,local];
  const rendered=useMemo(()=>{const c=all.map(p=>({id:p.id,x:p.x,y:p.y}));for(let i=0;i<c.length;i++){for(let j=0;j<i;j++){if(Math.hypot(c[i].x-c[j].x,c[i].y-c[j].y)<22){const a=(i*2.39996)%(Math.PI*2);c[i].x+=Math.cos(a)*16;c[i].y+=Math.sin(a)*16;}}}const m:Record<string,{x:number;y:number}>={};for(const v of c)m[v.id]={x:v.x,y:v.y};return m;},[all]);
  function reset(){setZoom(1);setPan(false);setFollow(false);setOffset({x:0,y:0});}
  return <div className="map-shell">
    <div className="map-stage">
      <div className="map-tag"><Map size={14}/> FLOOR PLAN <span/> {local.floor==='office'?'01':local.floor==='rooftop'?'02':'03'}</div>
      <div className="map-top-actions">
        <button className={pan?'selected':''} title="Drag to pan" aria-label="Drag to pan" aria-pressed={pan} onClick={()=>{if(!pan&&follow)setOffset({x:cx-WIDTH/2,y:cy-HEIGHT/2});setPan(!pan);setFollow(false);}}><Hand size={15}/></button>
        <button className={follow?'selected':''} title="Follow my avatar" aria-label="Follow my avatar" aria-pressed={follow} onClick={()=>{if(follow)setOffset({x:cx-WIDTH/2,y:cy-HEIGHT/2}); if(!follow&&zoom===1)setZoom(1.4);setFollow(!follow);setPan(false);}}><Crosshair size={16}/></button>
      </div>
      <svg ref={svg} className={`office-svg ${pan?'pan':''}`} viewBox={`${viewX} ${viewY} ${WIDTH/zoom} ${HEIGHT/zoom}`} aria-label="Interactive office floor plan"
        onPointerDown={e=>{
          const matrix=svg.current?.getScreenCTM(); if(!matrix || e.button!==0) return;
          if(pan){drag.current={x:e.clientX,y:e.clientY,ox:offset.x,oy:offset.y,scale:matrix.a};e.currentTarget.setPointerCapture(e.pointerId);return;}
          const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());move(p.x,p.y);
        }} onPointerMove={e=>{const d=drag.current;if(d)setOffset({x:clamp(d.ox-(e.clientX-d.x)/d.scale,-300,300),y:clamp(d.oy-(e.clientY-d.y)/d.scale,-180,180)});}} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
        <Defs/><rect x="-3000" y="-2000" width="7000" height="5000" fill="url(#grid)"/>
        <Art floor={local.floor}/>
        <circle cx={local.x} cy={local.y} r={RADIUS} fill="url(#range)" stroke="#ab92ff" strokeOpacity=".67" strokeDasharray="5 5" strokeWidth="1.35"/>
        {target&&<g><circle cx={target.x} cy={target.y} r="8" fill="none" stroke="#c4b3ff" strokeDasharray="2 2"/><circle cx={target.x} cy={target.y} r="2" fill="#d5c7ff"/></g>}
        {peers.map(p=>{const s=signal(local,p);if(!s)return null;const x=(p.x+local.x)/2,y=(p.y+local.y)/2;return <g key={p.id}><path d={`M${local.x} ${local.y}L${p.x} ${p.y}`} stroke="#ae8dff" strokeWidth="5" opacity=".8" filter="url(#glow)"/><path d={`M${local.x} ${local.y}L${p.x} ${p.y}`} stroke="#baa1ff" strokeWidth="1.5" strokeDasharray="4 3"/><rect x={x-16} y={y-9} width="32" height="17" rx="7" fill="#312946" stroke="#765fa6"/><text x={x} y={y+3} className="signal-label" textAnchor="middle">{s}%</text></g>;})}
        {all.map(p=>{const self=p.id===local.id, near=signal(local,p)>0, reaction=reactions[p.id], label=self?'You':p.name.split(' ')[0], labelW=Math.max(34,label.length*6.3+15);const pos=rendered[p.id]??p;return <g key={p.id} transform={`translate(${pos.x} ${pos.y})`} className={!p.demo&&!self?'remote-avatar':undefined}>
          <title>{p.name} · {p.status}</title>
          {(near||self)&&<circle r="21" fill="none" stroke={self?'#b997ff':'#9de3c0'} strokeWidth="3" opacity=".61" filter="url(#glow)"/>}
          <circle cy="3" r="18" fill="#131421" opacity=".58"/><circle r="17.5" fill={p.color} stroke={self?'#e6d7ff':near?'#d0ffeb':'#262737'} strokeWidth={self?2.4:1.6}/>
          <text textAnchor="middle" y="6.5" fontSize="20">{p.emoji}</text>
          {!self&&<circle cx="13" cy="12" r="4.5" fill={p.status==='Available'?'#79e4b4':p.status==='In Meeting'?'#f2c086':'#a999eb'} stroke="#222635" strokeWidth="1.5"/>}
          <rect x={-labelW/2} y="23" width={labelW} height="18" rx="6" fill={self?'#b79afa':'#212333'} stroke={self?'#cfb9ff':'#49475d'} strokeWidth=".7"/>
          <text x="0" y="35.5" textAnchor="middle" className={`map-name ${self?'self':''}`}>{label}</text>
          {reaction&&Date.now()-reaction.time<2700&&<text key={reaction.time} textAnchor="middle" y="-26" className="map-reaction">{reaction.emoji}</text>}
        </g>;})}
      </svg>
      <div className="floating-peers">{peers.filter(p=>streams[p.id]&&(p.camera||p.sharing)&&signal(local,p)>0).slice(0,2).map(p=><div className="floating-peer" key={p.id}><ExpandableVideo stream={streams[p.id]} title={p.name} subtitle={p.sharing?'Sharing screen':'Camera'}/><div><AvatarIcon person={p}/><strong>{p.name}</strong><span>{p.sharing?'Sharing screen':`${signal(local,p)}%`}</span></div></div>)}</div>
      <div className="map-bottom-actions"><button aria-label="Zoom out" title="Zoom out" disabled={zoom<=.7} onClick={()=>setZoom(z=>Math.max(.7,Math.round((z-.15)*100)/100))}><Minus size={16}/></button><span>{Math.round(zoom*100)}%</span><button aria-label="Zoom in" title="Zoom in" disabled={zoom>=2.5} onClick={()=>setZoom(z=>Math.min(2.5,Math.round((z+.15)*100)/100))}><Plus size={16}/></button><i/><button aria-label="Reset map view" title="Reset map view" onClick={reset}><ScanLine size={15}/></button></div>
      <div className="minimap"><div><span>MINIMAP</span><Map size={11}/></div><svg viewBox="0 42 1000 535" onPointerDown={e=>{const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());setFollow(false);setZoom(z=>Math.max(z,1.4));setOffset({x:clamp(p.x-500,-300,300),y:clamp(p.y-310,-180,180)});}} aria-label="Minimap">
        {local.floor==='office'?zones.map(z=><rect key={z.id} x={z.x} y={z.y} width={z.w} height={z.h} rx="20" fill={z.fill} stroke={z.edge} strokeWidth="7"/>):<rect x="48" y="64" width="904" height="492" rx="30" fill={local.floor==='hall'?'#574c69':'#435f50'}/>}
        {all.map(p=><circle key={p.id} cx={p.x} cy={p.y} r={p.id===local.id?29:20} fill={p.color}/>)}<rect x={Math.max(15,viewX)} y={Math.max(49,viewY)} width={Math.min(970,WIDTH/zoom-Math.max(0,15-viewX))} height={Math.min(520,HEIGHT/zoom-Math.max(0,49-viewY))} rx="18" fill="none" stroke="#c5b5fd" strokeOpacity=".55" strokeWidth="8"/>
      </svg></div>
    </div>
    <div className="map-caption"><div><span className="legend-range"/> Your audio range <span className="legend-link"/> Proximity connection</div><div className="map-help"><Radio size={14}/> Walk up to someone to talk</div></div>
  </div>;
}
