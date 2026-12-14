export const worlds = [
  {name:"Sirocco", biome:"The amber basin", goal:"Recover the three navigation cores", action:"Recover core",
    brief:"A dust storm scattered your navigation array. Find all three amber cores, then return to the lander to plot the next jump.",
    colors:["#17234f","#ef936b","#ffd99c","#9b4731","#fbb371","#96e4ff"], gravity:13},
  {name:"Nivea", biome:"The glass shelf", goal:"Tune the ice towers in order: 2, 1, 3", action:"Tune tower",
    brief:"The ice remembers a three-note signal. Tune towers 2, 1, then 3. Your boots slide on the frozen shelf, so brake early.",
    colors:["#071745","#4f91ba","#b9f5fa","#4e89ac","#dfecff","#a8f8ff"], gravity:11},
  {name:"Vesper", biome:"The lantern grove", goal:"Carry each spore sample back to the lander", action:"Collect sample",
    brief:"These luminous spores cannot travel together. Carry one sample at a time to the lander and seal it before collecting the next.",
    colors:["#110c30","#344186","#79c6b5","#132f40","#437e6e","#ff89d2"], gravity:12},
  {name:"Cinder", biome:"The fracture line", goal:"Vent three thermal wells. Jump the lava!", action:"Vent well",
    brief:"Molten fissures split the caldera. Jet-jump over the glowing rivers to reach three pressure wells. Falling in returns you to the ship without undoing repairs.",
    colors:["#190f27","#9e3940","#ff8c4a","#241c29","#77413c","#ffaf6d"], gravity:15},
  {name:"Orison", biome:"The last orbit", goal:"Link all three beacons within 35 seconds", action:"Link beacon",
    brief:"Home is almost in range. The first beacon starts a 35-second window. Link all three before it closes, then board the lander. Gravity is low here.",
    colors:["#080827","#583989","#e0a4e9","#433862","#ad8cca","#9beeff"], gravity:5}
];
export const points = [[-15,0],[0,-17],[15,0],[0,10]];
export const order = [1,0,2];
export function create(level = 0) {
  return {level,x:0,z:17,vx:0,vz:0,y:0,vy:0,mask:0,carry:-1,time:0};
}
export function goal(s) {
  if (s.mask === 7 || s.carry !== -1) return 3;
  if (s.level === 1) return order.find(i => !(s.mask & (1 << i)));
  let best = Infinity, target = -1;
  for (let i=0;i<3;i++) {
    if (s.mask & (1<<i)) continue;
    const d = distance(s,i);
    if (d < best) { target=i; best=d; }
  }
  return target;
}
export function distance(s,i) {
  return Math.hypot(s.x-points[i][0],s.z-points[i][1]);
}
export function nearby(s) {
  if (s.y > .5) return -1;
  for (let i=0;i<4;i++) if (distance(s,i)<(i===3?4.6:2.8)) return i;
  return -1;
}
export function interact(s) {
  const i=nearby(s);
  if (i<0) return "Move closer to a signal.";
  if (i===3) {
    if (s.carry!==-1) {
      s.mask |= 1<<s.carry;
      s.carry=-1;
      return s.mask===7?"All samples sealed. Board the lander.":"Sample sealed. Find the next spore.";
    }
    return s.mask===7?"launch":"The lander is waiting for the mission to finish.";
  }
  if (s.carry!==-1) return "Take your sample to the lander first.";
  if (s.mask & (1<<i)) return "Signal already secured.";
  if (s.level===1 && i!==goal(s)) return `Tune tower ${goal(s)+1} next.`;
  if (s.level===2) { s.carry=i; return "Sample collected. Return to the lander."; }
  if (s.level===4 && !s.mask) s.time=35;
  s.mask |= 1<<i;
  if (s.mask===7) { s.time=0; return "Route restored. Return to the lander."; }
  return ["Core secured.","Frequency locked.","","Well vented.","Signal linked."][s.level];
}
export function lava(x,z) {
  return Math.abs(z-5-Math.sin(x*.32)*1.2)<.93 || Math.abs(z+8-Math.cos(x*.25)*1.5)<1.12;
}
export function step(s,dx,dz,jump,dt) {
  const blend=1-Math.exp(-dt*(s.level===1?3.1:13));
  s.vx+=(dx*6.8-s.vx)*blend;
  s.vz+=(dz*6.8-s.vz)*blend;
  s.x+=s.vx*dt; s.z+=s.vz*dt;
  const radius=Math.hypot(s.x,s.z);
  if (radius>25) {s.x*=25/radius;s.z*=25/radius;}
  const ship=distance(s,3);
  if (ship<1.85 && s.y<3.5) {
    const angle=Math.atan2(s.z-10,s.x);
    s.x=1.85*Math.cos(angle); s.z=10+1.85*Math.sin(angle);
  }
  if (jump && s.y===0) s.vy=7.7;
  s.vy-=worlds[s.level].gravity*dt;
  s.y=Math.max(0,s.y+s.vy*dt);
  if (!s.y) s.vy=0;
  if (s.level===3 && s.y<.08 && lava(s.x,s.z)) {
    Object.assign(s,{x:0,z:13,vx:0,vz:0,y:0,vy:0});
    return "Suit recovered. Jump just before the lava.";
  }
  if (s.time>0) {
    s.time=Math.max(0,s.time-dt);
    if (!s.time) {s.mask=0; return "Link expired. Activate any beacon to retry.";}
  }
}
