import {createView} from "./scene.js";
import {create,step,worlds,points,distance,nearby,goal,interact} from "./mission.js";

const $=id=>document.getElementById(id);
const saveKey="farshore:journey:1";
const held=new Set(),stick={x:0,z:0};
const touch=matchMedia("(pointer:coarse)").matches;
let s=create(),mode="menu",yaw=0,pitch=.22,queuedJump=false;
let flight=0,clock=0,last=0,acc=0,notice="",expires=0,audio,muted=true,view;
const ctx=$("map").getContext("2d");
const count=()=>[1,2,4].filter(bit=>s.mask&bit).length;
const pad=n=>String(n).padStart(2,"0");
const label=()=>`${pad(s.level+1)} / 05  ·  ${worlds[s.level].name}`;
function save(){
  try{
    const {level,mask,carry,time,x,z}=s;
    localStorage.setItem(saveKey,JSON.stringify({level,mask,carry,time,x,z,complete:mode==="complete"}));
  }catch(e){$("error").textContent="Saving is unavailable in this browser. Keep this tab open to continue.";console.warn(e);}
}
function restore(){
  try{
    const raw=localStorage.getItem(saveKey);
    if(!raw)return;
    const r=JSON.parse(raw);
    if(!Number.isInteger(r.level)||!worlds[r.level]||!Number.isInteger(r.mask)||r.mask<0||r.mask>7||
      !Number.isInteger(r.carry)||r.carry< -1||r.carry>2||!Number.isFinite(r.time)||r.time<0||r.time>35||
      !Number.isFinite(r.x)||!Number.isFinite(r.z)||Math.hypot(r.x,r.z)>25.01)throw Error("Invalid expedition save");
    s={...create(r.level),mask:r.mask,carry:r.carry,time:r.time,x:r.x,z:r.z};
    if(r.complete && s.level===4 && s.mask===7)mode="complete";
  }catch(e){$("error").textContent="Could not restore this expedition. Starting a new one.";console.warn(e);}
}
function tone(hz,duration=.3){
  if(muted||!audio)return;
  const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  osc.frequency.value=hz;gain.gain.setValueAtTime(.001,now);
  gain.gain.exponentialRampToValueAtTime(.11,now+.02);
  gain.gain.exponentialRampToValueAtTime(.001,now+duration);
  osc.connect(gain).connect(audio.destination);osc.start();osc.stop(now+duration);
}
$("audio").onclick=async()=>{
  try{
    audio??=new AudioContext();await audio.resume();muted=!muted;
    $("audio").textContent=muted?"Sound off":"Sound on";tone(440);
  }catch(e){$("error").textContent="Audio unavailable. You can still play.";console.warn(e);}
};
function clear(){
  held.clear();queuedJump=false;stick.x=stick.z=0;
  $("pad").firstElementChild.style.transform="";
}
function showMenu(next){
  clear();mode=next;
  const done=mode==="complete",paused=mode==="paused",first=mode==="menu"&&!s.level&&!s.mask&&s.z===17;
  $("menu").hidden=false;$("hud").hidden=$("pause").hidden=true;
  document.body.classList.remove("active");
  $("title").textContent=done?"Home at last":paused?"Paused":first?"Farshore":worlds[s.level].name;
  $("story").textContent=done?"You brought the five signals home. Beyond the last orbit, the blue light of Earth fills the cabin. Expedition complete.":first?
    "Five planets. One way home. Recover three scattered navigation cores on Sirocco, then return to your lander.":worlds[s.level].brief;
  $("route").replaceChildren();
  for(let i=0;i<5;i++){
    const dot=document.createElement("i");
    dot.className=done||i<s.level?"done":i===s.level?"here":"";
    $("route").append(dot);
  }
  $("route").append(done?"5 / 5 worlds":first?"01 · Sirocco":worlds[s.level].biome);
  $("start").textContent=done?"New expedition":paused||s.mask||s.carry!==-1||s.z!==17?"Resume mission":first?"Begin expedition":"Explore planet";
  $("start").disabled=false;
  $("reset").hidden=done||first;
  if(touch)$("keys").textContent="Use the left stick to move. Drag the landscape to look around. Tap actions when you reach a signal.";
}
function start(){
  if(mode==="complete"){s=create();view.load(0);mode="play";save();}
  clear();mode="play";acc=0;notice="";expires=0;
  $("menu").hidden=true;$("hud").hidden=$("pause").hidden=false;
  document.body.classList.add("active");
  $("planet").textContent=label();tone(330);
  hud();
}
function pause(){if(mode==="play"){save();showMenu("paused");}}
$("start").onclick=start;$("pause").onclick=pause;
$("reset").onclick=()=>{s=create(s.level);yaw=0;pitch=.29;save();start();};
function tell(message){notice=message;expires=clock+2.4;}
function action(){
  if(mode!=="play")return;
  const result=interact(s);
  if(result==="launch"){
    mode="flight";flight=0;clear();$("hud").hidden=$("pause").hidden=true;
    tone(82,1.8);tone(164,1.6);
  }else{tell(result);tone(310+count()*100);}
  save();hud();
}
$("interact").onclick=action;
$("jump").onpointerdown=()=>{queuedJump=true;};
function fly(dt){
  flight=Math.min(1,flight+dt/2.5);
  $("fade").classList.toggle("on",flight>.8);
  if(flight<1)return;
  const done=s.level===4;
  if(!done){s=create(s.level+1);view.load(s.level);}
  yaw=0;pitch=.22;flight=0;
  showMenu(done?"complete":"brief");
  save();tone(done?880:550,.8);
  requestAnimationFrame(()=>$("fade").classList.remove("on"));
}
const keys=["KeyW","KeyS","KeyA","KeyD","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","KeyE","Space","KeyQ","KeyR"];
addEventListener("keydown",e=>{
  if(e.code==="Escape"&&!e.repeat){if(mode==="paused")start();else pause();return;}
  if(mode!=="play"||!keys.includes(e.code))return;
  e.preventDefault();held.add(e.code);
  if(!e.repeat && e.code==="Space")queuedJump=true;
  if(!e.repeat && e.code==="KeyE")action();
});
addEventListener("keyup",e=>held.delete(e.code));
addEventListener("blur",pause);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
addEventListener("pagehide",()=>{if(mode==="play")save();});
const canvas=$("world"),joystick=$("pad");
let drag=null,stickId=null;
canvas.onpointerdown=e=>{
  if(mode!=="play")return;
  canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};
};
canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId||mode!=="play")return;
  yaw-=(e.clientX-drag.x)*.006;
  pitch=Math.max(.08,Math.min(.92,pitch+(e.clientY-drag.y)*.005));
  drag.x=e.clientX;drag.y=e.clientY;
};
canvas.onlostpointercapture=()=>{drag=null;};
function steer(e){
  if(stickId!==e.pointerId)return;
  const b=joystick.getBoundingClientRect();
  const x=e.clientX-b.left-b.width/2,z=e.clientY-b.top-b.height/2,k=Math.max(32,Math.hypot(x,z));
  stick.x=x/k;stick.z=z/k;
  joystick.firstElementChild.style.transform=`translate(${stick.x*30}px,${stick.z*30}px)`;
}
joystick.onpointerdown=e=>{stickId=e.pointerId;joystick.setPointerCapture(stickId);steer(e);};
joystick.onpointermove=steer;
joystick.onlostpointercapture=()=>{stickId=null;stick.x=stick.z=0;joystick.firstElementChild.style.transform="";};
function advance(dt){
  yaw+=(Number(held.has("KeyQ"))-Number(held.has("KeyR")))*dt*1.9;
  const x=stick.x+Number(held.has("KeyD")||held.has("ArrowRight"))-Number(held.has("KeyA")||held.has("ArrowLeft"));
  const z=stick.z+Number(held.has("KeyS")||held.has("ArrowDown"))-Number(held.has("KeyW")||held.has("ArrowUp"));
  const len=Math.max(1,Math.hypot(x,z)),c=Math.cos(yaw),sn=Math.sin(yaw);
  if(queuedJump&&!s.y)tone(180);
  const event=step(s,(x*c+z*sn)/len,(z*c-x*sn)/len,queuedJump,dt);
  queuedJump=false;
  if(event){tell(event);tone(120);save();}
}
function radar(target){
  ctx.clearRect(0,0,260,260);
  ctx.save();ctx.translate(130,130);
  ctx.beginPath();ctx.arc(0,0,119,0,Math.PI*2);ctx.fillStyle="#071325bb";ctx.fill();
  ctx.strokeStyle="#ffffff88";ctx.lineWidth=2;ctx.stroke();
  ctx.rotate(yaw);
  ctx.strokeStyle="#ffffff2e";
  ctx.beginPath();ctx.moveTo(-118,0);ctx.lineTo(118,0);ctx.moveTo(0,-118);ctx.lineTo(0,118);ctx.stroke();
  ctx.font="bold 23px Arial";ctx.textAlign="center";ctx.textBaseline="middle";
  for(let i=0;i<4;i++){
    const [x,z]=points[i],collected=i!==3&&((s.mask&(1<<i))||s.carry===i);
    ctx.save();ctx.translate(x*4.3,z*4.3);ctx.rotate(-yaw);
    ctx.beginPath();ctx.arc(0,0,i===target?19:15,0,Math.PI*2);
    ctx.fillStyle=collected?"#355966":i===target?"#ffcc81":i===3?"#92faff":"#f5f0e3";ctx.fill();
    ctx.fillStyle="#142237";ctx.fillText(i===3?"H":collected?"✓":String(i+1),0,1);ctx.restore();
  }
  ctx.translate(s.x*4.3,s.z*4.3);ctx.rotate(-yaw);
  ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(9,10);ctx.lineTo(0,6);ctx.lineTo(-9,10);ctx.closePath();
  ctx.fillStyle="white";ctx.strokeStyle="#081323";ctx.lineWidth=3;ctx.stroke();ctx.fill();ctx.restore();
}
function hud(){
  const target=goal(s),i=nearby(s),done=s.mask===7;
  $("task").textContent=done?"Return to the lander and launch.":s.carry!==-1?"Deliver your sample to the lander.":worlds[s.level].goal;
  $("progress").textContent=`${count()} / 3 secured${s.time>0?"   ·   "+Math.ceil(s.time)+"s remaining":""}`;
  $("distance").textContent=`${target===3?"H · Lander":`Signal ${target+1}`} · ${Math.ceil(distance(s,target))} m`;
  $("hint").textContent=clock<expires?notice:Math.hypot(s.x,s.z)>24.5?"Edge of landing zone — turn back.":"";
  $("interact").hidden=i===-1||(i===3&&!done&&s.carry<0)||(i!==3&&((s.mask&(1<<i))||s.carry!==-1));
  $("interact").textContent=(touch?"":"E  ·  ")+(i===3?(done?"Launch":"Seal sample"):`${worlds[s.level].action} ${i+1}`);
  radar(target);
}
let lastHud=0;
function frame(now){
  const dt=Math.min(.12,(now-(last||now))/1000);last=now;
  if(mode!=="paused")clock+=dt;
  if(mode==="play"){
    acc+=dt;
    while(acc>=1/60){advance(1/60);acc-=1/60;}
    if(now-lastHud>=65){hud();lastHud=now;}
  }else if(mode==="flight")fly(dt);
  view.render(s,clock,dt,yaw,pitch,mode==="play"||mode==="paused"?"play":mode==="flight"?"flight":"menu",flight);
  requestAnimationFrame(frame);
}
try{
  restore();view=createView(canvas);view.load(s.level);
  showMenu(mode);
  requestAnimationFrame(frame);
}catch(e){
  console.error(e);$("error").textContent="Unable to load 3D graphics. Enable WebGL 2 or try another browser.";
  $("start").disabled=true;$("start").textContent="Graphics unavailable";
}
