import * as T from "./three.module.min.js";
import { worlds,points } from "./mission.js";

const noise=`
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float n(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fb(vec2 p){return .55*n(p)+.26*n(p*2.11)+.13*n(p*4.3)+.06*n(p*9.1);}
`;
const skyFragment=`
varying vec3 ray;
uniform vec3 zenith,horizon,lightColor,moon;
uniform float stage,clock;
${noise}
void main(){
  vec3 d=normalize(ray);
  float h=max(d.y,0.);
  vec3 c=mix(horizon,zenith,1.-exp(-h*4.7));
  vec2 uv=d.xz/(h+.14);
  float haze=fb(uv*vec2(1.,3.)+clock*.005);
  c=mix(c,lightColor,.17*smoothstep(.42,.81,haze)*exp(-h*2.));
  vec2 cell=vec2(atan(d.z,d.x),asin(d.y))*380.;
  float star=hash(floor(cell));
  c+=smoothstep(.994,1.,star)*smoothstep(.12,.58,h)*(1.-smoothstep(.02,.4,length(fract(cell)-.5)));
  vec3 sun=normalize(vec3(-.66,.29,-1.));
  float r=length(d-sun);
  c+=lightColor*(.38*exp(-r*3.)+.7*exp(-r*18.)+1.6*(1.-smoothstep(.037,.041,r)));
  vec3 center=normalize(vec3(.23,.38,-1.));
  vec3 right=normalize(cross(center,vec3(0,1,0)));
  vec2 q=vec2(dot(d,right),dot(d,cross(right,center)))/(.175+.018*stage);
  q=mat2(.94,.342,-.342,.94)*q;
  float radius=length(q);
  float ring=length(q*vec2(1.,4.8));
  float bands=(.6+.18*sin(ring*86.)+.22*sin(ring*183.))*smoothstep(1.12,1.18,ring)*(1.-smoothstep(1.81,1.86,ring));
  if(dot(d,center)>.5){
    c+=moon*.24*exp(-abs(radius-1.)*7.);
    if(radius<1.){
      vec3 normal=vec3(q,sqrt(1.-radius*radius));
      float light=smoothstep(-.37,.9,dot(normal,normalize(vec3(-1.,.62,.35))));
      float tex=fb(q*vec2(3.,14.)+vec2(0.,fb(q*4.)*2.));
      vec3 globe=mix(zenith*.67,moon*(.49+.64*tex),light);
      globe+=moon*pow(radius,9.)*.38;
      c=mix(c,globe,smoothstep(.01,.24,h));
    }
    if(radius>1. || q.y<0.) c=mix(c,lightColor,bands*.68);
  }
  if(stage==1. || stage==4.){
    float ribbon=.45+.12*sin(d.x*6.+clock*.14)+.07*sin(d.z*11.);
    c+=moon*.25*exp(-abs(h-ribbon)*13.)*fb(vec2(d.x*95.,d.z*3.+clock*.07));
  }
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;
const groundFragment=`
varying vec3 p,N;
uniform vec3 stone,dust,horizon;
uniform vec3 astronaut;
uniform float lift;
uniform float stage,clock;
${noise}
void main(){
  vec2 v=p.xz;
  float grit=fb(v*1.7);
  float contour=fb(v*.12+grit*.22);
  float ripples=.5+.5*sin(v.y*12.+6.*sin(v.x*.36)+contour*12.);
  float a=clamp(.18+.6*contour+.29*grit-.2*(1.-N.y),0.,1.);
  if(stage==0.) a+=.06*ripples;
  if(stage==1.) a+=.22*smoothstep(.45,.52,grit);
  if(stage==2.) a+=.15*sin(contour*15.);
  if(stage==4.) a+=.12*sin(contour*35.);
  vec3 c=mix(stone,dust,a);
  float diffuse=max(0.,dot(normalize(N),normalize(vec3(-.67,.68,-.5))));
  c*=.45+.85*diffuse+.18*(grit-.5);
  c*=.92+.08*hash(floor(v*60.));
  vec2 offset=v-astronaut.xz;
  float aShadow=length((offset-vec2(.47,.37))*vec2(1.3,1.7));
  float sShadow=length((v-vec2(1.15,10.7))*vec2(.32,.48));
  c*=1.-.46*(1.-smoothstep(.34,1.32,aShadow))*exp(-astronaut.y);
  c*=1.-.5*(1.-smoothstep(.5,1.22,sShadow))*exp(-lift*5.);
  if(stage==1.) c+=vec3(.31,.58,.74)*pow(max(0.,1.-abs(grit-.43)*50.),3.);
  if(stage==3.){
    float edge=min(abs(v.y-5.-sin(v.x*.32)*1.2)-.93,abs(v.y+8.-cos(v.x*.25)*1.5)-1.12);
    c+=vec3(1.,.16,.008)*exp(-abs(edge)*3.);
    if(edge<0.)c=vec3(1.6,.17+.34*fb(v*2.+clock*.38),.022);
  }
  float dist=length(cameraPosition-p);
  c=mix(c,horizon,1.-exp(-.013*max(0.,dist-16.)));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;
const V=T.Vector3;
const TAU=Math.PI*2;
const unitBox=new T.BoxGeometry();
const ball=new T.SphereGeometry(1,28,18);
const tube=new T.CylinderGeometry(1,1,1,24);
const rock=new T.IcosahedronGeometry(1,0);
const cone=new T.CylinderGeometry(.07,1,1,6);
const mats=new Map();
function mat(color,lit=true) {
  const key=color+String(lit);
  if(!mats.has(key)) mats.set(key,lit?new T.MeshStandardMaterial({color,roughness:.62,metalness:.22}):new T.MeshBasicMaterial({color}));
  return mats.get(key);
}
function part(parent,geo,color,x,y,z,w,h,d,lit=true) {
  const mesh=new T.Mesh(geo,typeof color==="string"?mat(color,lit):color);
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);
  mesh.castShadow=lit;mesh.receiveShadow=lit;
  parent.add(mesh);return mesh;
}
function group(parent,x=0,y=0,z=0) {
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
}
function haloTexture(){
  const c=document.createElement("canvas");c.width=c.height=128;
  const ctx=c.getContext("2d"),g=ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,"#fff");g.addColorStop(.18,"#ffffff8c");g.addColorStop(.5,"#ffffff25");g.addColorStop(1,"#ffffff00");
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}
const glowMap=haloTexture();
function halo(parent,color,y,size,opacity=.65){
  const s=new T.Sprite(new T.SpriteMaterial({map:glowMap,color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  s.position.y=y;s.scale.setScalar(size);parent.add(s);return s;
}
function buildSuit(scene){
  const suit=group(scene),body=group(suit),limbs=[],jets=[];
  const white="#eee8d9",black="#192638",orange="#e95c1e";
  part(body,ball,white,0,1.06,0,.36,.44,.245);
  part(body,tube,black,0,.83,0,.32,.14,.25);
  part(body,tube,black,0,1.399,0,.3,.13,.29);
  part(body,ball,white,0,1.69,0,.385,.365,.37);
  const visor=new T.ShaderMaterial({vertexShader:`varying vec3 v;void main(){
    vec4 pos=modelMatrix*vec4(position,1.);
    v=reflect(normalize(pos.xyz-cameraPosition),normalize(mat3(modelMatrix)*normal));
    gl_Position=projectionMatrix*viewMatrix*pos;}`,
    fragmentShader:`varying vec3 v;void main(){
      vec3 c=mix(vec3(.14,.033,.003),vec3(.96,.43,.045),smoothstep(-.3,.22,v.y));
      c=mix(c,vec3(.09,.055,.04),smoothstep(.3,.9,v.y));
      c+=vec3(.9,.54,.22)*exp(-abs(v.y-.15-.025*sin(v.x*24.))*24.);
      c+=vec3(1.,.92,.73)*smoothstep(.96,.99,dot(normalize(v),normalize(vec3(-.3,.62,.7))));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
  part(body,ball,visor,0,1.69,-.15,.341,.29,.289);
  part(body,unitBox,"#475367",0,1.13,-.246,.35,.22,.064);
  part(body,unitBox,"#87ffff",0,1.15,-.283,.22,.045,.012,false);
  part(body,unitBox,black,0,1.08,.245,.62,.72,.32);
  part(body,unitBox,white,0,1.09,.345,.55,.64,.21);
  part(body,unitBox,orange,0,1.27,.458,.54,.105,.02);
  part(body,unitBox,black,0,1.05,.458,.36,.15,.025);
  for(let i=0;i<3;i++) part(body,unitBox,"#79faee",-.1+i*.1,1.05,.48,.055,.055,.02,false);
  for(const side of [-1,1]){
    part(body,ball,black,side*.35,1.68,0,.07,.14,.14);
    part(body,ball,orange,side*.391,1.68,0,.04,.086,.085);
    const arm=group(body,side*.385,1.27,0),leg=group(body,side*.17,.79,0);
    arm.rotation.z=side*.13;
    for(const limb of [arm,leg]){
      const r=limb===leg?.143:.12;
      part(limb,ball,white,0,-.14,0,r,.25,r);
      part(limb,tube,black,0,-.346,0,r*.91,.105,r*.91);
      part(limb,ball,white,0,-.49,0,r,.192,r);
      part(limb,tube,orange,0,-.218,0,r*1.02,.079,r*1.02);
      part(limb,ball,black,0,-.668,-.043,r,.118,r*1.39);
    }
    limbs.push({side,arm,leg});
    part(body,tube,black,side*.26,.736,.28,.095,.16,.095);
    const jet=part(body,cone,"#80f3ff",side*.26,.475,.28,.071,.46,.071,false);
    jet.rotation.z=Math.PI;jets.push(jet);
  }
  part(body,tube,black,.246,1.57,.3,.012,.45,.012);
  return {suit,body,limbs,jets};
}
function buildLander(scene){
  const ship=group(scene),white="#ede6d1",dark="#25303f";
  part(ship,new T.CylinderGeometry(1.22,1.65,2.6,12),white,0,2.35,0,1,1,1);
  part(ship,new T.CylinderGeometry(.69,1.24,1,12),dark,0,4.1,0,1,1,1);
  part(ship,tube,white,0,4.65,0,.71,.17,.71);
  part(ship,tube,"#f56a29",0,1.27,0,1.65,.28,1.65);
  part(ship,tube,dark,0,.88,0,1.1,.42,1.1);
  part(ship,unitBox,dark,0,2.19,1.47,1.02,1.92,.22);
  part(ship,unitBox,"#8efaff",0,3,1.6,.85,.065,.06,false);
  for(let j=0;j<4;j++){
    const leg=group(ship);leg.rotation.y=j*TAU/4+.78;
    part(leg,tube,dark,1.77,1,0,.087,2.5,.087).rotation.z=.65;
    part(leg,tube,white,2.49,.13,0,.398,.23,.398);
    part(leg,unitBox,"#ffb452",1.33,2.48,0,.23,.34,.18,false);
  }
  const flame=halo(ship,"#87eeff",.71,5);flame.visible=false;
  return {ship,flame};
}
function height(level,x,z){
  const r=Math.hypot(x,z),a=Math.atan2(x,z);
  const ridges=Math.sin(a*9+level)*2.3+Math.sin(a*17)*1.7+Math.sin(a*36)*.8;
  const peak=Math.max(0,1-Math.abs(r-51-6*Math.sin(a*5))/25);
  const hills=peak*(9+ridges*1.6+Math.abs(Math.sin(a*4+level))*6);
  return hills*.54+.33*Math.sin(x*.24)*Math.cos(z*.29)+.19*Math.sin((x+z)*.44);
}
export function createView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
  const camera=new T.PerspectiveCamera(55,1,.06,360);
  const resize=()=>{
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.55,Math.sqrt(2300000/(innerWidth*innerHeight))));
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  };
  resize();addEventListener("resize",resize);
  const scene=new T.Scene(),{suit,body,limbs,jets}=buildSuit(scene),{ship,flame}=buildLander(scene);
  const sun=new T.DirectionalLight("#ffe2ba",3.7);
  sun.position.set(-24,32,-17);
  const ambient=new T.HemisphereLight("#d9edff","#997563",1.8);
  scene.add(sun,ambient);
  let world,sky,particles,signals,level,uniforms;
  const direction=new V(),look=new V(),cam=new V();
  const pose=new T.Object3D();
  let gait=0;
  function load(index){
    if(world){
      scene.remove(world);
      world.traverse(o=>{
        if(o.isInstancedMesh)o.dispose();
        if(o.geometry && ![unitBox,rock,cone,ball,tube].includes(o.geometry)) o.geometry.dispose();
        if(o.material && ![...mats.values()].includes(o.material))o.material.dispose();
      });
    }
    level=index;
    const [top,haze,light,base,surface,accent]=worlds[index].colors;
    scene.fog=new T.FogExp2(haze,.017);
    sun.color.set(light);ambient.groundColor.set(surface);
    world=group(scene);
    let seed=23+index*903;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    uniforms={stage:{value:index},clock:{value:0},astronaut:{value:new V()},lift:{value:0}};
    for(const [key,value] of Object.entries({zenith:top,horizon:haze,lightColor:light,moon:accent,stone:base,dust:surface}))uniforms[key]={value:new T.Color(value)};
    sky=new T.Mesh(new T.SphereGeometry(230,48,28),new T.ShaderMaterial({
      uniforms,vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:skyFragment,side:T.BackSide,depthWrite:false
    }));
    sky.renderOrder=-2;world.add(sky);
    const land=new T.PlaneGeometry(160,160,240,240);land.rotateX(-Math.PI/2);
    const pos=land.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setY(i,height(level,pos.getX(i),pos.getZ(i)));
    land.computeVertexNormals();
    world.add(new T.Mesh(land,new T.ShaderMaterial({uniforms,vertexShader:`
      varying vec3 p,N; void main(){p=position;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader:groundFragment})));
    function batch(geo,color,count,make,lit=true){
      const mesh=new T.InstancedMesh(geo,mat(color,lit),count);
      for(let i=0;i<count;i++){
        const [x,y,z,w,h,d,tilt=0]=make(i);
        pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(0,rand()*TAU,tilt);pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);
      }
      world.add(mesh);
    }
    function place(r){const a=TAU*rand();return [Math.sin(a)*r,Math.cos(a)*r];}
    batch(rock,base,1300,()=>{
      const [x,z]=place(4+rand()*46),s=.035+rand()**3*(Math.hypot(x,z)<25?.24:1.7);
      return [x,height(index,x,z),z,s*1.5,s*.75,s,rand()*.6];
    });
    const outer=Array.from({length:125},()=>{
      const [x,z]=place(27+rand()*33);
      return {x,z,y:height(index,x,z),s:(1+rand()**2*5)*(index===0?.65:1)};
    });
    if(index===0){
      for(let layer=0;layer<4;layer++)batch(rock,layer%2?surface:base,outer.length,i=>{
        const {x,y,z,s}=outer[i],w=s*(1-layer*.13);
        return [x,y+s*layer*.55,z,w,s*.58,w,.06];
      });
    }else if(index===1){
      batch(cone,surface,460,()=>{
        const [x,z]=place(26+rand()*28),s=.7+rand()*3;
        return [x,height(index,x,z)+s*1.4,z,s*.57,s*4,s*.5,rand()*.6-.3];
      });
    }else if(index===2){
      batch(tube,base,outer.length,i=>{const {x,y,z,s}=outer[i];return [x,y+s,z,s*.14,s*2,s*.14];});
      batch(ball,"#296e79",outer.length,i=>{const {x,y,z,s}=outer[i];return [x,y+2*s,z,s,.56*s,s];});
      batch(ball,accent,outer.length,i=>{const {x,y,z,s}=outer[i];return [x,y+1.82*s,z,s*.99,.13*s,s*.99];},false);
      batch(cone,"#58a495",1000,()=>{const [x,z]=place(2+rand()*30);return [x,height(index,x,z)+.16,z,.06,.45+rand()*.45,.06,rand()-.5];});
    }else if(index===3){
      batch(new T.CylinderGeometry(.8,1,1,6),base,outer.length,i=>{const {x,y,z,s}=outer[i];return [x,y+s*.6,z,s*.55,s*2.5,s*.55,.16];});
    }else{
      batch(rock,base,outer.length,i=>{const {x,y,z,s}=outer[i];return [x,y+4+s*2.2,z,s,s*.63,s,rand()];});
      batch(new T.TorusGeometry(1,.035,8,50),accent,12,i=>{const {x,y,z,s}=outer[i];return [x,y+12,z,s,s,s,rand()];},false);
    }
    const dust=new T.BufferGeometry(),xyz=[];
    for(let i=0;i<850;i++)xyz.push(rand()*78-39,rand()*22,rand()*78-39);
    dust.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
    particles=new T.Points(dust,new T.PointsMaterial({color:index===3?"#ff7432":accent,size:index===2?.19:.095,map:glowMap,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending}));
    world.add(particles);
    signals=points.slice(0,3).map(([x,z],i)=>{
      const root=group(world,x,height(index,x,z),z);
      part(root,tube,"#263446",0,.24,0,.7,.46,.7);
      part(root,tube,"#d9d5be",0,.72,0,.26,.72,.26);
      const active=group(root);
      const core=part(active,new T.OctahedronGeometry(.45),index===2?accent:"#ffe59b",0,1.8,0,1,1.34,1,false);
      part(active,tube,new T.MeshBasicMaterial({color:"#fff1a3",transparent:true,opacity:.33,depthWrite:false}),0,5,0,.045,7,.045,false);
      const ring=part(active,new T.TorusGeometry(.92,.036,8,48),"#ffda81",0,.17,0,1,1,1,false);
      ring.rotation.x=Math.PI/2;
      halo(active,"#ffb63a",1.9,3);
      const flag=part(root,ball,"#71ffcd",0,1.17,0,.19,.19,.19,false);
      return {core,active,flag};
    });
    ship.position.set(0,height(level,0,10),10);
    gait=0;
  }
  function render(s,t,dt,yaw,pitch,mode,flight){
    uniforms.clock.value=t;
    particles.rotation.y=t*.022;
    particles.position.y=Math.sin(t*.55)*.65;
    const ground=height(level,s.x,s.z);
    suit.position.set(s.x,ground+s.y,s.z);
    suit.visible=mode!=="flight";
    uniforms.astronaut.value.set(s.x,suit.visible?s.y:20,s.z);
    uniforms.lift.value=flight;
    const speed=Math.hypot(s.vx,s.vz);
    if(speed>.15){
      const angle=Math.atan2(-s.vx,-s.vz)-suit.rotation.y;
      suit.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-15*dt));
    }
    gait+=dt*speed*1.95;
    body.position.y=.045*Math.abs(Math.sin(gait))*speed/7+.012*Math.sin(t*2);
    for(const {side,arm,leg} of limbs){
      leg.rotation.x=side*(s.y>.05?.36:Math.sin(gait)*speed*.103);
      arm.rotation.x=-leg.rotation.x*.72;
    }
    for(const jet of jets)jet.visible=s.y>.05 && s.vy>0;
    for(let i=0;i<3;i++){
      const {active,core,flag}=signals[i];
      active.visible=!(s.mask&(1<<i)) && s.carry!==i;
      flag.visible=!active.visible;core.rotation.y=t*1.8;core.position.y=1.8+.2*Math.sin(t*2+i);
    }
    flame.visible=mode==="flight";
    ship.position.y=height(level,0,10)+flight*flight*24;
    if(mode==="flight"){
      cam.set(9,4,22);look.set(0,ship.position.y+2,10);
    }else if(mode==="menu"){
      const narrow=camera.aspect<.85;
      cam.set(s.x-.95,ground+1.41,s.z+(narrow?6.4:4.25));
      look.set(s.x-(narrow?.85:1.8),ground+2.48,s.z-2.6);
      suit.rotation.y=2.65;
    }else{
      direction.set(Math.sin(yaw),0,Math.cos(yaw));
      cam.copy(suit.position).addScaledVector(direction,6.1*Math.cos(pitch));
      cam.y+=1.52+6.1*Math.sin(pitch);
      look.copy(suit.position).addScaledVector(direction,-2.3);look.y+=1.51;
      const toShip=new V().subVectors(ship.position,look);
      const along=toShip.dot(direction);
      ship.visible=!(along>0 && along<9 && Math.abs(toShip.x*direction.z-toShip.z*direction.x)<1.9);
    }
    if(mode==="flight"||mode==="menu")ship.visible=true;
    camera.position.copy(cam);camera.lookAt(look);sky.position.copy(cam);
    renderer.render(scene,camera);
  }
  return {load,render};
}
