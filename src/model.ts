export type Floor = 'office' | 'rooftop' | 'hall';
export type Profile = { name: string; role: string; color: string; emoji: string; status: string };
export type Avatar = Profile & { id: string; x: number; y: number; floor: Floor; mic: boolean; camera: boolean; sharing: boolean; demo?: boolean };
export type ChatMessage = { id: string; sender: string; name: string; text: string; scope: 'room' | 'nearby'; floor: Floor; time: number };
export const WIDTH = 1000, HEIGHT = 620, RADIUS = 150;
export const floors: Record<Floor, {name:string; description:string}> = {
  office: {name:'Main Office',description:'A little closer, from anywhere.'},
  rooftop: {name:'Rooftop Patio',description:'A change of scenery and a little fresh air.'},
  hall: {name:'Town Hall',description:'Make space for the whole team.'},
};
export const statuses = ['Available','Heads Down','In Meeting','Coffee Break'];
export const colors = ['#aa8cf4','#f6ae7b','#79d6ba','#ef92b6','#7ebafa','#f3d077'];
export const emojis = ['🧑‍🚀','🦊','🐱','🐼','🐸','🤖','🦄','🐻','🐙'];
export const reactionOptions = ['👋','🎉','❤️','💡','😂'];
export const defaultProfile: Profile = {name:'Alex Morgan',role:'Product Designer',color:colors[0],emoji:'🧑‍🚀',status:'Available'};
export const zones = [
  {id:'lounge', name:'Lounge', x:48,y:64,w:405,h:224, fill:'#435747', edge:'#697b5b', accent:'#cee1a9', pattern:'boards', private:false},
  {id:'meeting', name:'Meeting Room', x:547,y:64,w:405,h:224, fill:'#45455e', edge:'#6e668d', accent:'#d3c4fb', pattern:'boards', private:true},
  {id:'focus', name:'Focus Pods', x:48,y:332,w:405,h:224, fill:'#35555a', edge:'#50777a', accent:'#a5e2da', pattern:'boards', private:true},
  {id:'cafe', name:'Café & Bar', x:547,y:332,w:405,h:224, fill:'#725444', edge:'#9b7455', accent:'#f6cc9a', pattern:'tiles', private:false},
];
export function acoustic(a: Avatar) {
  if (a.floor !== 'office') return '';
  const zone = zones.find(z => z.private && a.x >= z.x && a.x <= z.x+z.w && a.y >= z.y && a.y <= z.y+z.h);
  if (zone?.id === 'focus' && a.y > 405 && a.y < 510 && a.x > 71 && a.x < 429) return `pod-${Math.min(3, Math.floor((a.x-71)/90))}`;
  return zone?.id ?? '';
}
export function signal(a:Avatar,b:Avatar) {
  if (a.id === b.id || a.floor !== b.floor || acoustic(a) !== acoustic(b)) return 0;
  return Math.max(0, Math.round((1 - Math.hypot(a.x-b.x,a.y-b.y)/RADIUS)*100));
}
export const startPoint = {x:470,y:306};
export const demoPeople: Avatar[] = [
  {id:'mia',name:'Mia Chen',role:'Design Lead',color:'#f1ba94',emoji:'👩🏻‍🎨',status:'Available',x:376,y:257,floor:'office',mic:true,camera:false,sharing:false,demo:true},
  {id:'jordan',name:'Jordan Lee',role:'Engineering',color:'#99c3fa',emoji:'👨🏽‍💻',status:'In Meeting',x:784,y:228,floor:'office',mic:false,camera:false,sharing:false,demo:true},
  {id:'priya',name:'Priya Patel',role:'Product Manager',color:'#9edbc2',emoji:'👩🏽‍💼',status:'Available',x:543,y:324,floor:'office',mic:true,camera:false,sharing:false,demo:true},
  {id:'sam',name:'Sam Rivera',role:'Developer',color:'#e9a8cb',emoji:'🧑🏼‍💻',status:'Heads Down',x:212,y:476,floor:'office',mic:false,camera:false,sharing:false,demo:true},
];
const paths = [
  [[376,257],[420,255],[445,274],[483,313],[445,311],[389,278]],
  [[784,228],[818,235],[831,250],[769,250],[720,250],[695,228]],
  [[543,324],[568,367],[676,367],[672,399],[634,372],[572,350]],
  [[212,476],[205,519],[259,520],[287,483],[285,519],[222,523]],
];
export function demoAt(seconds:number,floor:Floor):Avatar[] {
  return demoPeople.map((person,i) => {
    const route = paths[i], phase = (seconds/(6+i)) % route.length;
    const p = Math.floor(phase), t = phase-p, smooth = t*t*(3-2*t);
    const a=route[p], b=route[(p+1)%route.length];
    return {...person,floor,x:a[0]+(b[0]-a[0])*smooth,y:a[1]+(b[1]-a[1])*smooth};
  });
}

const guestNames = ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Avery', 'Quinn', 'Skyler', 'Rowan', 'Kai', 'Sage'];
const guestRoles = ['Product Designer', 'Frontend Engineer', 'Systems Architect', 'Creative Technologist', 'Design Engineer', 'Platform Lead'];
export function createInitialProfile(): Profile {
  const name = guestNames[Math.floor(Math.random() * guestNames.length)] + ' ' + (10 + Math.floor(Math.random() * 90));
  const role = guestRoles[Math.floor(Math.random() * guestRoles.length)];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const emoji = emojis[Math.floor(Math.random() * emojis.length)];
  return { name, role, color, emoji, status: 'Available' };
}
export function randomStartPoint(): { x: number; y: number } {
  return {
    x: Math.round(startPoint.x + (Math.random() * 110 - 55)),
    y: Math.round(startPoint.y + (Math.random() * 70 - 35)),
  };
}
