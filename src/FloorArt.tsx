import { Armchair, Coffee, Headphones, LockKeyhole, Presentation, Sun, Users } from 'lucide-react';
import { zones, type Floor } from './model';

export function FloorDefs() {
  return <defs>
    <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r=".85" fill="#9d98c3" opacity=".21"/></pattern>
    <pattern id="boards" width="112" height="16" patternUnits="userSpaceOnUse"><path d="M0 0h112M0 8h112M20 0v8M74 8v8" stroke="#fff" opacity=".055"/><path d="M0 1h112M0 9h112" stroke="#15151d" opacity=".16"/></pattern>
    <pattern id="tiles" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" stroke="#e4be8c" opacity=".18" fill="none"/><path d="M1 1h22v22H1Z" stroke="#41271c" opacity=".25" fill="none"/></pattern>
    <pattern id="rug" width="9" height="9" patternUnits="userSpaceOnUse"><path d="m0 4.5 4.5-4.5 4.5 4.5L4.5 9Z" fill="none" stroke="#fff" opacity=".12" strokeWidth=".7"/></pattern>
    <radialGradient id="map-bg"><stop stopColor="#222532"/><stop offset="1" stopColor="#171925"/></radialGradient>
    <radialGradient id="range"><stop stopColor="#b397ff" stopOpacity=".16"/><stop offset="1" stopColor="#aa8cff" stopOpacity=".035"/></radialGradient>
    <linearGradient id="wood" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#bb8b69"/><stop offset="1" stopColor="#986648"/></linearGradient>
    <filter id="furniture" x="-50%" y="-50%" width="200%" height="220%"><feDropShadow dx="0" dy="5" stdDeviation="3" floodColor="#12141b" floodOpacity=".52"/></filter>
    <filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4"/></filter>
  </defs>;
}

function Plant({x,y,s=1,tone='#7fa367'}:{x:number;y:number;s?:number;tone?:string}) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}><ellipse cx="2" cy="7" rx="15" ry="11" fill="#172216" opacity=".35"/><path d="M-11 1 -8 12Q0 17 8 12L11 1" fill="#a56d51"/><ellipse rx="11" ry="8" fill="#c38f69"/><ellipse rx="8" ry="5.5" fill="#40392b"/>{[0,60,120,180,240,300].map((a,i)=><path key={a} transform={`rotate(${a})`} d={`M0 2Q-12 -2 -3 ${-16-i%2*4}Q7 -14 0 2Z`} fill={i%2?tone:'#527749'} stroke="#bad48a" strokeOpacity=".2"/>)}<circle r="3" fill="#a9bb74"/></g>;
}
function Sofa({x,y,w=118,angle=0,color='#95a77c'}:{x:number;y:number;w?:number;angle?:number;color?:string}) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`} filter="url(#furniture)"><rect width={w} height="38" y="3" rx="8" fill="#3d4638"/><rect width={w} height="35" rx="7" fill={color}/><rect x="7" y="10" width={w-14} height="21" rx="4" fill="#121711" opacity=".24"/>{[0,1].map(i=><g key={i}><rect x={9+i*(w-16)/2} y="12" width={(w-22)/2} height="17" rx="3" fill={color} stroke="#fff" strokeOpacity=".17"/><path d={`M${12+i*(w-16)/2} 26h${(w-34)/2}`} stroke="#283222" opacity=".3"/></g>)}<rect x="2" width={w-4} height="11" rx="4" fill={color} stroke="#e9edcd" strokeOpacity=".35"/><rect y="7" width="10" height="27" rx="4" fill={color} stroke="#fff" strokeOpacity=".22"/><rect x={w-10} y="7" width="10" height="27" rx="4" fill={color} stroke="#fff" strokeOpacity=".22"/><rect x="13" y="12" width="12" height="11" rx="2" transform="rotate(12 19 16)" fill="#d9b88a"/><rect x={w-25} y="13" width="12" height="10" rx="2" fill="#e1d6a3" transform={`rotate(-13 ${w-20} 18)`}/></g>;
}
function Chair({x,y,angle=0,scale=1,color='#9290ab'}:{x:number;y:number;angle?:number;scale?:number;color?:string}) {
  return <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`} filter="url(#furniture)"><path d="M-9-6v18m18-18v18" stroke="#2e2934" strokeWidth="3"/><rect x="-12" y="-11" width="24" height="23" rx="7" fill={color}/><rect x="-9" y="-8" width="18" height="15" rx="4" fill="#fff" opacity=".13"/><rect x="-13" y="5" width="26" height="8" rx="4" fill="#211e2a" opacity=".52"/><path d="M-9 8H9" stroke="#fff" opacity=".25"/></g>;
}
function Cup({x,y}:{x:number;y:number}) {return <g transform={`translate(${x} ${y})`}><circle cx="4" r="2.2" fill="none" stroke="#f7e7ca" strokeWidth="1.2"/><circle r="4.2" fill="#f7e7ca"/><circle r="2.7" fill="#784932"/><path d="M-1 0q1-2 2 0" stroke="#edd1a3" strokeWidth=".8" fill="none"/></g>;}
function Rug({x,y,w,h,color}:{x:number;y:number;w:number;h:number;color:string}) {return <g><rect x={x} y={y} width={w} height={h} rx="10" fill={color} stroke="#1a2023" strokeOpacity=".35" strokeWidth="2"/><rect x={x+5} y={y+5} width={w-10} height={h-10} rx="7" fill="url(#rug)" stroke="#f7e3c8" strokeOpacity=".3"/><rect x={x+9} y={y+9} width={w-18} height={h-18} rx="5" fill="none" stroke="#f7e3c8" strokeOpacity=".17" strokeDasharray="2 3"/></g>;}
function Bistro({x,y}:{x:number;y:number}) {return <g transform={`translate(${x} ${y})`}><Chair x={-31} y={1} scale={.7} angle={90} color="#c5916c"/><Chair x={31} y={1} scale={.7} angle={-90} color="#c5916c"/><circle cy="4" r="22" fill="#674531" filter="url(#furniture)"/><circle r="22" fill="url(#wood)" stroke="#e3b88b"/><circle r="17.5" fill="none" stroke="#e3b88b" opacity=".4"/><Cup x={-8} y={-3}/><Cup x={8} y={5}/><circle cx="6" cy="-9" r="4" fill="#769668"/></g>;}
function ZoneTitle({x,y,name,color,icon:Icon,priv}:{x:number;y:number;name:string;color:string;icon:typeof Coffee;priv?:boolean}) {
  return <g transform={`translate(${x} ${y})`}><rect width="28" height="28" rx="8" fill={color} fillOpacity=".15" stroke={color} strokeOpacity=".21"/><Icon x={6.5} y={6.5} size={15} color={color} strokeWidth={1.7}/><text x="38" y="12" fill={color} className="zone-name">{name}</text><text x="38" y="25" className="zone-hint" fill={color}>{priv?'PRIVATE AUDIO':'OPEN AUDIO'}</text>{priv&&<LockKeyhole x="348" y="6" size={13} color={color} opacity=".7"/>}</g>;
}
function RoomBase({x,y,w,h,fill,edge,pattern}:{x:number;y:number;w:number;h:number;fill:string;edge:string;pattern:string}) {
  return <g><rect x={x} y={y+7} width={w} height={h} rx="15" fill="#0e111a" filter="url(#furniture)"/><rect x={x} y={y} width={w} height={h} rx="15" fill={fill} stroke={edge} strokeWidth="2"/><rect x={x+1} y={y+1} width={w-2} height={h-2} rx="14" fill={`url(#${pattern})`}/><rect x={x+6} y={y+6} width={w-12} height={h-12} rx="10" fill="none" stroke={edge} opacity=".48"/></g>;
}
function Lounge() {return <g>
  <Rug x={100} y={121} w={242} h={139} color="#737c55"/>
  <Sofa x={133} y={115} w={148}/><Sofa x={103} y={249} w={104} angle={-90} color="#a7a984"/>
  <Chair x={312} y={187} angle={-90} scale={1.25} color="#a9a681"/><Chair x={308} y={235} angle={-126} scale={1.14} color="#a9a681"/>
  <g filter="url(#furniture)"><rect x="172" y="175" width="101" height="55" rx="18" fill="#684831"/><rect x="172" y="171" width="101" height="55" rx="18" fill="url(#wood)" stroke="#d3a37b"/><rect x="181" y="177" width="83" height="43" rx="13" fill="none" stroke="#d3a37b" opacity=".42"/><rect x="190" y="184" width="19" height="24" rx="2" fill="#61735f" transform="rotate(-12 200 195)"/><path d="M195 191h10m-10 4h7" stroke="#e5dfb6" opacity=".65"/><Cup x={245} y={190}/><circle cx="229" cy="208" r="7" fill="#c2a174"/><path d="M226 211Q219 196 230 202Q239 198 231 212" fill="#607d53"/></g>
  <g filter="url(#furniture)"><rect x="370" y="122" width="56" height="89" rx="5" fill="#604f3a"/><rect x="374" y="125" width="48" height="82" rx="3" fill="#997653"/><path d="M375 151h46m-46 30h46" stroke="#56412f" strokeWidth="3"/>{[381,389,398,407,415].map((x,i)=><rect key={x} x={x} y={130+i%2*3} width="5" height={16-i%2*3} rx="1" fill={['#bc986e','#7a8a6c','#e5b687','#aa785b','#b5ac85'][i]}/>)}<Cup x={388} y={167}/><rect x="400" y="160" width="13" height="14" rx="2" fill="#bd9d70"/><ellipse cx="395" cy="193" rx="12" ry="5" fill="#c3ad84"/></g>
  <Plant x={76} y={245} s={1.13}/><Plant x={421} y={103} s={.93}/><Plant x={75} y={131} s={.78}/>
</g>;}
function Meeting() {return <g>
  <Rug x={609} y={117} w={271} h={143} color="#595671"/>
  {[663,722,781,839].map(x=><g key={x}><Chair x={x} y={132} angle={180}/><Chair x={x} y={235}/></g>)}<Chair x={621} y={184} angle={90}/><Chair x={880} y={184} angle={-90}/>
  <g filter="url(#furniture)"><rect x="636" y="150" width="231" height="76" rx="22" fill="#3d333e"/><rect x="636" y="144" width="231" height="76" rx="22" fill="#a67f70" stroke="#c8a59a" strokeWidth="1.4"/><rect x="644" y="151" width="215" height="61" rx="16" fill="none" stroke="#d8b8a9" strokeOpacity=".49"/><path d="M749 152v59" stroke="#795f59" opacity=".55" strokeDasharray="4 3"/><rect x="715" y="172" width="73" height="17" rx="8" fill="#675760" stroke="#baa095"/><circle cx="752" cy="181" r="4" fill="#c4b5dc"/><circle cx="752" cy="181" r="1.5" fill="#4a3c5b"/>{[665,699,816,838].map((x,i)=><g key={x} transform={`rotate(${i%2?10:-8} ${x} ${i%2?195:166})`}><rect x={x-8} y={i%2?186:157} width="17" height="16" rx="2" fill={i%2?'#d2c4ac':'#524d62'}/><path d={`M${x-5} ${i%2?191:162}h10m-10 3h6`} stroke={i%2?'#797080':'#ac9dc9'} opacity=".75"/></g>)}<Cup x={677} y={202}/><Cup x={833} y={182}/></g>
  <g transform="translate(922 172) rotate(90)" filter="url(#furniture)"><rect x="-48" y="-13" width="96" height="26" rx="4" fill="#77708b"/><rect x="-44" y="-10" width="88" height="20" rx="2" fill="#e2dfeb"/><path d="M-36 5h70m-65-4 10-6 11 5 10-4" stroke="#8776ac" fill="none"/><path d="M17-4h17m-17 4h12" stroke="#9d9cb2"/></g>
  <Plant x={579} y={249} s={1}/><Plant x={925} y={251} s={.92}/>
</g>;}
function Focus() {return <g>
  {[71,161,251,341].map((x,i)=><g key={x} transform={`translate(${x} 0)`}><rect y="395" width="80" height="118" rx="6" fill={i%2?'#43676b':'#416465'} stroke="#80a2a0" strokeOpacity=".42"/><path d="M2 508V398Q2 395 7 395H73Q78 395 78 398V508" fill="none" stroke="#1f3940" strokeWidth="7" opacity=".49"/><path d="M1 500V395H79V500" fill="none" stroke="#83a8a5" strokeWidth="3"/><g filter="url(#furniture)"><rect x="10" y="408" width="60" height="41" rx="4" fill="#436065"/><rect x="10" y="405" width="60" height="40" rx="4" fill={i%2?'#be9779':'#ac866f'} stroke="#d4b299"/><rect x="25" y="411" width="32" height="14" rx="2" fill="#263744"/><rect x="28" y="413" width="26" height="9" rx="1" fill={i%2?'#609ba2':'#6b9fb2'}/><path d="M30 416h10m-10 2h15" stroke="#c8e6e3" opacity=".7"/><rect x="38" y="425" width="7" height="4" rx="1" fill="#333c48"/><rect x="30" y="431" width="22" height="5" rx="1" fill="#e2d4bc"/><circle cx="58" cy="433" r="2.4" fill="#e2d4bc"/><Cup x={17} y={430}/></g><Chair x={40} y={469} color={['#83a8aa','#809ea0','#86aeac','#7a969d'][i]}/><text x="40" y="504" textAnchor="middle" className="floor-number">0{i+1}</text></g>)}
  <Plant x={72} y={531} s={.7}/><Plant x={426} y={534} s={.9}/>
</g>;}
function Cafe() {return <g>
  <Bistro x={640} y={448}/><Bistro x={702} y={508}/><Bistro x={620} y={515}/>
  <g filter="url(#furniture)"><path d="M735 395h190v100h-45v-54H735Z" fill="#4b332b"/><path d="M735 390h190v100h-45v-54H735Z" fill="url(#wood)" stroke="#d6a779" strokeWidth="1.4"/><path d="M740 396h178v88m-172-53h140v52" stroke="#eac29a" opacity=".36" fill="none"/>
  <rect x="759" y="398" width="48" height="27" rx="4" fill="#3d3d42"/><rect x="762" y="399" width="42" height="11" rx="3" fill="#aeb0aa"/><path d="M765 417h36" stroke="#757574" strokeWidth="5" strokeDasharray="2 2"/><circle cx="798" cy="404" r="2" fill="#a0cb96"/><Cup x={772} y={416}/><Cup x={784} y={416}/><path d="M818 400h35v22h-35Z" fill="#70533e" stroke="#c49b76"/><path d="M825 402v18m7-18v18m7-18v18m7-18v18" stroke="#a58465"/><Cup x={896} y={405}/><Cup x={907} y={405}/><rect x="889" y="429" width="20" height="35" rx="3" fill="#74574b"/><circle cx="899" cy="444" r="7" fill="#363946"/><circle cx="899" cy="444" r="4" fill="#979485"/></g>
  {[756,798,840].map(x=><g key={x} filter="url(#furniture)"><circle cx={x} cy="455" r="11" fill="#5e4032"/><circle cx={x} cy="452" r="10" fill="#bd8e64" stroke="#dfb592"/><circle cx={x} cy="452" r="6" fill="none" stroke="#dfb592" opacity=".5"/></g>)}<Chair x={864} y={482} scale={.72} angle={90} color="#bd8e64"/>
  <Plant x={575} y={455} s={.9}/><Plant x={923} y={528} s={1.15}/><Plant x={760} y={530} s={.77}/>
</g>;}

export function FloorArt({floor}:{floor:Floor}) {
  if (floor==='rooftop') return <g>
    <RoomBase x={48} y={64} w={904} h={492} fill="#42584e" edge="#72907b" pattern="boards"/>
    <ZoneTitle x={66} y={83} name="The Rooftop" color="#c9e4a5" icon={Sun}/>
    <Rug x={125} y={160} w={283} h={188} color="#707d57"/><Sofa x={161} y={169} w={192}/><Sofa x={145} y={315} w={122} angle={-90}/><Bistro x={257} y={250}/><Bistro x={355} y={299}/>
    <Rug x={567} y={158} w={307} h={177} color="#6e7560"/>{[640,791].map(x=><g key={x}><Bistro x={x} y={246}/><path d={`M${x-45} 211q45-60 90 0Z`} fill="#c69876" stroke="#e0bf90" strokeWidth="2"/><path d={`M${x} 181v30`} stroke="#e0bf90" opacity=".65"/></g>)}
    {[88,198,312,426,540,654,768,882].map((x,i)=><g key={x}><rect x={x-26} y="491" width="70" height="37" rx="8" fill="#78664b" stroke="#a88e69"/><Plant x={x-7} y={505} s={.9+i%2*.2}/><Plant x={x+24} y={508} s={1.15}/></g>)}<Plant x={914} y={108} s={1.35}/><Plant x={910} y={450} s={1.35}/><Plant x={83} y={406} s={1.2}/>
  </g>;
  if(floor==='hall') return <g>
    <RoomBase x={48} y={64} w={904} h={492} fill="#47485f" edge="#756c93" pattern="boards"/>
    <ZoneTitle x={66} y={83} name="The Assembly" color="#d5c5ff" icon={Users}/>
    <Rug x={216} y={129} w={568} h={125} color="#695b82"/><rect x="333" y="146" width="334" height="52" rx="9" fill="#252737" stroke="#a299be" strokeWidth="3"/><rect x="344" y="155" width="312" height="32" rx="4" fill="#656083"/><text x="500" y="177" textAnchor="middle" fill="#e7dbfa" fontSize="11" letterSpacing="4">ORBIT STAGE</text><rect x="473" y="214" width="54" height="24" rx="4" fill="url(#wood)"/>
    {[299,351,403,455,507].map(y=><g key={y}>{[247,293,339,385,431,569,615,661,707,753].map(x=><Chair key={x} x={x} y={y} color="#8f83ae"/>)}</g>)}<Plant x={104} y={157} s={1.3}/><Plant x={896} y={157} s={1.3}/><Plant x={115} y={506} s={1.4}/><Plant x={885} y={506} s={1.4}/>
  </g>;
  return <g>
    <path d="M500 78v465M58 310h884" stroke="#3f4157" strokeWidth="29" strokeOpacity=".27"/>
    <path d="M500 81v455M63 310h874" stroke="#74718c" strokeDasharray="3 8" opacity=".23"/>
    {zones.map((z,i)=><g key={z.id}><RoomBase {...z}/><ZoneTitle x={z.x+17} y={z.y+14} name={z.name.toUpperCase()} color={z.accent} icon={[Armchair,Presentation,Headphones,Coffee][i]} priv={z.private}/></g>)}
    <Lounge/><Meeting/><Focus/><Cafe/>
  </g>;
}
