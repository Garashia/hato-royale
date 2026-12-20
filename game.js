/* HATO ROYALE — client-side arena, no network or account required. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const {abs,sin,cos,hypot,min,max,PI,random,atan2} = Math, TAU=PI*2;
const clamp=(n,l,h)=>max(l,min(h,n)), rand=(a,b)=>a+random()*(b-a);
const dist=(a,b)=>hypot(b.x-a.x,b.z-a.z);
const wrap=a=>atan2(sin(a),cos(a));
const ink='#101526',sun='#ffe345';
const T=window.THREE, view=$('view'), fx=$('fx'), ctx=fx.getContext('2d');
let player, scene, camera, renderer, arena, width,height,scale,ratio, renderScale;
let state='title', previous, elapsed=0,remaining=90, countdown, charge, pickups,hits,losses, shotIndex, respawn, shake, red, hitMark, gold, bannerLife, toastLife, rainbow, recoil, lastClock, locked=false;
let touch=matchMedia('(pointer: coarse)').matches, muted=false, yaw=0,pitch=0, sensitivity=1;
const keys=new Set(), arrows={}, stick={x:0,y:0}, pointers=new Map(), slots={}, queue=[];
let fireHeld=false,incoming=0;
const players=[], birds=[], cards=[], embedded=[], effects=[], birdPool=[], cardPool=new Map();
const rainbowColors=[0x00e9fa,0xff2954,0xffb000,0xb366ff];
const colors=['#0ad8d3','#ff3458','#ac5cff','#ff8a1c'];
const names=['YOU','ROSE','VIOLET','SUNNY'];
const abilities=[
 ['fan','E','セブンファン','♥',3.4],
 ['seek','Q','チェイス','♦',5.8],
 ['super','F','ロイヤルストーム','♠',100],
 ['dash','SHIFT','ダッシュ','»',1.6]
];
const storage={
 get(k,d){try{return localStorage.getItem('hato.'+k)??d}catch{return d}},
 set(k,v){try{localStorage.setItem('hato.'+k,v)}catch{}}
};
let best=Number(storage.get('best',0));
$('best').textContent=best;
$('bgm').checked=storage.get('music','1')==='1';
$('sens').value=storage.get('sens',100);
$('sens').oninput=()=>{sensitivity=$('sens').value/100; $('sens').nextElementSibling.textContent=$('sens').value+'%';storage.set('sens',$('sens').value)};
$('sens').oninput();
$('bgm').onchange=()=>storage.set('music',+$('bgm').checked);
function soundSetting(value){
  muted=value;SFX.mute(muted);
  $('audio').querySelector('use').setAttribute('href',muted?'#silent':'#sound');
  $('audio').setAttribute('aria-label',muted?'音を出す':'音を消す');
}
soundSetting(storage.get('mute','0')==='1');
$('audio').onclick=()=>{SFX.init();soundSetting(!muted);storage.set('mute',+muted);SFX.play('click')};
if(!document.fullscreenEnabled) $('screen').hidden=true;
$('screen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('screen').hidden=true}};
document.addEventListener('fullscreenchange',()=>{
  const active=!!document.fullscreenElement;
  $('screen').querySelector('use').setAttribute('href',active?'#exitFull':'#full');
  $('screen').setAttribute('aria-label',active?'全画面を解除':'全画面表示');
});
for(const [x,y,s,d] of [[31,22,2.8,0],[57,15,1.7,1.2],[6,80,2,1],[88,33,2.1,2.3],[61,65,2.6,1.6],[93,82,1.9,.5],[32,73,2.2,2.1],[50,11,2,.4]]){
  $('shine').insertAdjacentHTML('beforeend','<svg style="left:'+x+'%;top:'+y+'%;--size:'+s+'vw;animation-delay:-'+d+'s"><use href="#star"/></svg>');
}
for (const [id,key,label,symbol] of abilities){
  const btn=document.createElement('button');
  btn.className='skill '+id;btn.dataset.action=id;
  btn.innerHTML='<i></i><b>'+symbol+'</b><span>'+label+'</span><em>'+key+'</em><small></small>';
  $('skills').appendChild(btn);
  slots[id]={btn,bar:btn.querySelector('i'),txt:btn.querySelector('small')};
}
function setTouch(value){
  touch=value;document.body.classList.toggle('touch',touch);
}
setTouch(touch);
function dialog(id){
  $('dialog').hidden=!id;
  for(const panel of ['help','paused','end','errorPanel']) $(panel).hidden=panel!==id;
  if(id) $(id).parentElement.scrollTop=0;
}
function showHelp(){SFX.init();SFX.play('click');dialog('help')}
$('guide').onclick=$('guidePause').onclick=showHelp;
$('closeHelp').onclick=()=>{SFX.play('click');dialog(state==='pause'?'paused':null)};
$('pauseBtn').onclick=()=>pause();
$('resume').onclick=()=>{if(state==='pause'){SFX.init();run()}};
$('start').onclick=$('again').onclick=start;
for(const el of document.querySelectorAll('.homeBtn')) el.onclick=home;
function home(){
  state='title';clearInput();releaseLock();SFX.music(false);dialog(null);
  $('home').hidden=false;$('hud').hidden=true;$('pauseBtn').hidden=true;
  $('stage').hidden=true;document.body.classList.remove('inGame');
}
function start(){
  SFX.init();
  try{
    if(!arena) initScene();
    reset();
    $('home').hidden=true;$('hud').hidden=false;$('stage').hidden=false;
    $('pauseBtn').hidden=false;document.body.classList.add('inGame');
    run();SFX.play('start');
  }catch(err){
    console.error(err);state='title';
    $('error').textContent='ゲームの読み込みに失敗しました。ページを再読み込みしてください。';
    dialog('errorPanel');
  }
}
function run(){
  state='play';previous=0;dialog(null);clearInput();
  SFX.music($('bgm').checked);
  if(!touch)requestLock();
  raf=requestAnimationFrame(frame);
}
function pause(){
  if(state!=='play')return;
  state='pause';clearInput();releaseLock();SFX.music(false);dialog('paused');
}
function finish(){
  state='end';clearInput();releaseLock();SFX.music(false);
  let ranked=ranking(), won=player.score===ranked[0].score, tie=won&&ranked[1].score===player.score;
  $('verdict').textContent=tie?'同点優勝！':won?'優勝！':(1+ranked.filter(p=>p.score>player.score).length)+'位';
  $('results').innerHTML=ranked.map((p,i)=>'<div class="'+(p===player?'you':'')+'" style="--col:'+p.color+'"><span>#'+(1+ranked.findIndex(o=>o.score===p.score))+'</span>'+p.name+'<strong>'+p.score+' 羽</strong></div>').join('');
  $('stats').textContent=(player.score>best?'自己ベスト！　':'')+'捕獲 '+pickups+' 羽　落下 '+losses+' 羽　命中 '+hits+' 回';
  best=max(best,player.score);storage.set('best',best);$('best').textContent=best;
  SFX.play(won?'win':'lose');dialog('end');
}
function initScene(){
  scene=new T.Scene();camera=new T.PerspectiveCamera(76,1,.055,300);
  const config={antialias:true,alpha:false,powerPreference:'high-performance'};
  const gl=view.getContext('webgl2',config)||view.getContext('webgl',config);
  renderer=gl?new T.WebGLRenderer({canvas:view,context:gl,...config}):softwareRenderer(view,T);
  arena=buildArena(scene,T);
  const shadowGeo=new T.CircleGeometry(.76,18), shadowMat=new T.MeshBasicMaterial({color:0x101427,transparent:true,opacity:.3,depthWrite:false});
  for(let i=0;i<4;i++){
    let p={i,name:names[i],color:colors[i]};
    if(i){
      p.mesh=Actors.magician(parseInt(p.color.slice(1),16));scene.add(p.mesh);
      p.shadow=new T.Mesh(shadowGeo,shadowMat);p.shadow.rotation.x=-PI/2;scene.add(p.shadow);
    } else player=p;
    players.push(p);
  }
  renderScale=1;resize();
}
function resize(){
  width=innerWidth;height=innerHeight;
  if(!renderer)return;
  scale=clamp(min(width/1200,height/690),.66,1.55);
  ratio=min(devicePixelRatio||1,1.8);
  fx.width=Math.round(width*ratio);fx.height=Math.round(height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  camera.aspect=width/height;camera.updateProjectionMatrix();
  resize3d();
}
function resize3d(){
  const pixel=min(devicePixelRatio||1,1.5,Math.sqrt(2250000/(width*height)))*renderScale;
  renderer.setSize(Math.round(width*pixel),Math.round(height*pixel),false);
}
window.addEventListener('resize',resize);
function reset(){
  for(const b of birds){scene.remove(b.mesh);birdPool.push(b.mesh)}
  for(const c of cards)recycle(c);
  for(const c of embedded)recycle(c);
  embedded.length=effects.length=queue.length=cards.length=birds.length=0;
  const starts=[[0,17],[-3.3,11.6],[3,10.7],[-1,-7]];
  for(const p of players){
    const [x,z]=starts[p.i];
    Object.assign(p,{x,z,y:0,vy:0,vx:0,vz:0,score:0,jumps:0,ground:true,fireCD:1.5+p.i*.3,
      aiCD:.4+p.i*.25,aimYaw:0,target:null,goal:null,throwing:0,flinch:0,dash:0,dx:0,dz:0,
      cd:{fan:0,seek:0,dash:0},padCD:0,hop:0,turn:rand(-1,1)});
  }
  player.fireCD=0;
  for(const [x,z] of [[.45,13.25],[-1.35,7.2],[7.5,15],[-9,14],[1,0],[6.8,3],[-6.5,2],[-16,4],[15,-7],[-1,-15],[-9,-11],[11,-13]]) addBird(x,z);
  yaw=0;pitch=-.085;elapsed=0;remaining=90;countdown=1.55;charge=20;lastClock=90;
  pickups=hits=losses=shotIndex=shake=red=hitMark=gold=rainbow=recoil=0;
  respawn=1.75;toastLife=0;bannerLife=0;
  $('toast').textContent='';$('clock').textContent='1:30';$('clock').classList.remove('urgent');
  updateBoard();drawSkills();
}
function ranking(){return [...players].sort((a,b)=>b.score-a.score)}
function updateBoard(){
  $('count').textContent=player.score;
  $('board').innerHTML=ranking().map((p,i)=>'<div class="'+(p.i?'':'you')+'" style="--col:'+p.color+'"><span>'+p.name+'</span><b>'+p.score+'</b></div>').join('');
}
function announce(msg,life=.8){
  bannerLife=life;$('banner').textContent=msg;
  $('banner').classList.remove('pop');void $('banner').offsetHeight;$('banner').classList.add('pop');
}
function toast(msg,col=sun){
  toastLife=1.05;$('toast').textContent=msg;$('toast').style.color=col;
}
function inside(x,z,b,pad){return abs(x-b.x)<b.w*.5+pad && abs(z-b.z)<b.d*.5+pad}
function groundAt(x,z,margin=0){
  for(const b of arena.blocks)if(inside(x,z,b,margin))return b.h;
  return 0;
}
function clearLane(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,steps=Math.ceil(hypot(dx,dz)/.9);
  for(let k=1;k<steps;k++){
    const t=k/steps;
    if(groundAt(a.x+t*dx,a.z+t*dz)>(1-t)*(a.y+1.5)+t*(b.y+1.15))return false;
  }
  return true;
}
function addBird(x,z,from){
  const mesh=birdPool.pop()||Actors.dove();
  scene.add(mesh);
  const b={mesh,x,z,y:0,angle:rand(-1.4,1.4),vel:0};
  if(from){
    const a=rand(0,TAU);
    // Pick an open landing spot. Drops cannot vanish in scenery or under the owner.
    for(let n=0;n<18;n++){
      const X=x+sin(a+n*2.4)*3.55,Z=z+cos(a+n*2.4)*3.55;
      if(hypot(X,Z)<arena.radius-.8&&!groundAt(X,Z,.65)){
        b.x=X;b.z=Z;break;
      }
    }
    b.drop={x,z,y:from.y+.9,age:0,owner:from};
  }
  birds.push(b);
}
function randomBird(){
  for(let i=0;i<60;i++){
    const a=rand(0,TAU),r=20.8*Math.sqrt(random()),x=sin(a)*r,z=cos(a)*r;
    if(!groundAt(x,z,1.2)&&!birds.some(b=>dist(b,{x,z})<3)&&!players.some(p=>dist(p,{x,z})<3)){
      addBird(x,z);return;
    }
  }
}
function energy(v){
  const old=charge;charge=min(100,charge+v);
  if(charge===100&&old<100){toast('必殺技 READY！');SFX.play('start')}
}
function stepBirds(dt){
  for(let i=birds.length-1;i>=0;i--){
    const b=birds[i];
    if(b.drop){
      b.drop.age+=dt;
      if(b.drop.age<.48)continue;
      if(b.drop.age>1.18)b.drop=null;
    }
    let winner=null,closest=Infinity;
    for(const p of players){
      if(b.drop&&b.drop.owner===p)continue;
      const d=dist(b,p);
      if(d<(p.i?1.36:1.7)&&p.y<1.55&&d<closest){winner=p;closest=d}
    }
    if(!winner)continue;
    winner.score++;scene.remove(b.mesh);birdPool.push(b.mesh);birds.splice(i,1);
    effect(b.x,1.1,b.z,sun,10,'star');
    if(!winner.i){
      pickups++;gold=.3;SFX.play('pickup');toast('ハト +1');energy(9);
    }
    updateBoard();
  }
  respawn-=dt;
  if(respawn<=0){
    if(birds.length<12)randomBird();
    respawn=birds.length<5?.8:1.65;
  }
}
function jump(p,pad=false){
  if(!pad&&p.jumps>=2)return;
  p.vy=pad?17:p.jumps?9.7:10.5;
  p.ground=false;p.jumps=pad?1:p.jumps+1;
  if(pad)effect(p.x,.15,p.z,sun,20,'star');
  if(!p.i){SFX.play(pad?'pad':'jump');if(pad)shake=.17}
}
function move(p,dx,dz,speed,dt){
  let n=max(1,hypot(dx,dz)), ease=min(1,dt*(p.ground?17:9));
  p.vx+=(speed*dx/n-p.vx)*ease;p.vz+=(speed*dz/n-p.vz)*ease;
  if(p.dash>0){p.vx=p.dx*32;p.vz=p.dz*32;p.dash-=dt}
  const r=.47;
  for(const axis of ['x','z']){
    const old=p[axis];p[axis]+=p['v'+axis]*dt;
    for(const b of arena.blocks){
      if(p.y<b.h-.02&&inside(p.x,p.z,b,r)){p[axis]=old;p['v'+axis]=0;break}
    }
  }
  const range=hypot(p.x,p.z),bound=arena.radius-.65;
  if(range>bound){p.x*=bound/range;p.z*=bound/range}
  p.vy-=25*dt;p.y+=p.vy*dt;
  const floor=groundAt(p.x,p.z,r);
  if(p.y<=floor&&p.vy<=0){
    p.y=floor;p.vy=0;p.jumps=0;p.ground=true;
    if(p.padCD<=0&&arena.pads.some(b=>dist(b,p)<b.r)){jump(p,true);p.padCD=2}
  }else{p.ground=false;p.jumps=max(1,p.jumps)}
}
function ai(p,dt){
  p.aiCD-=dt;p.hop-=dt;
  if(p.aiCD<=0){
    p.aiCD=rand(.28,.58);
    const candidates=players.filter(o=>o!==p&&clearLane(p,o));
    let minD=Infinity;
    for(const o of candidates){
      let d=dist(p,o)-.55*min(o.score,7)+rand(-2,2);
      if(d<minD){minD=d;p.target=o}
    }
    if(!candidates.length)p.target=null;
    if(!birds.includes(p.goal)||random()<.2){
      let bestD=Infinity;p.goal=null;
      for(const b of birds){
        const d=dist(p,b)+rand(0,4)+(b.drop?.owner===p?7:0);
        if(d<bestD){bestD=d;p.goal=b}
      }
    }
    p.turn=rand(-1.25,1.25);
    if(p.hop<=0&&p.ground&&random()<.12){jump(p);p.hop=1.7}
  }
  const target=p.target, goal=p.goal||target||{x:0,z:0};
  const d=dist(p,goal)||1;
  let x=(goal.x-p.x)/d,z=(goal.z-p.z)/d;
  if(!p.goal&&target&&d<6){x=-x;z=-z}
  const block=groundAt(p.x+1.5*x,p.z+1.5*z,.57);
  if(block>p.y+.05&&(p.ground||(block>2.5&&p.vy<2&&p.jumps===1)))jump(p);
  if(target){
    const range=dist(target,p);
    p.aimYaw=atan2(target.x-p.x,target.z-p.z);
    if(p.fireCD<=0&&range<24&&clearLane(p,target)){
      const t=range/22,ax=target.x+target.vx*t*.5-p.x,az=target.z+target.vz*t*.5-p.z;
      const a=atan2(ax,-az)+rand(-.105,.105);
      const tilt=atan2(target.y-p.y-.27,range)+rand(-.064,.064);
      const spread=random()<.17?2:0;
      for(let j=-spread;j<=spread;j++) launch(p,a+j*.16,tilt,22,parseInt(p.color.slice(1),16));
      SFX.play('enemy',clamp((cos(yaw)*(p.x-player.x)+sin(yaw)*(p.z-player.z))/10,-1,1));
      p.throwing=.28;p.fireCD=rand(1.35,2.25)+(spread?.45:0);
    }
  }else p.aimYaw=atan2(x,z);
  const wobble=p.turn*min(.31,d/18);
  move(p,x+wobble*z,z-wobble*x,3.65+.24*p.i,dt);
}
// Push bodies apart without teleporting either player into a prop.
function separate(){
  function nudge(p,x,z){
    if(hypot(x,z)>arena.radius-.65||groundAt(x,z,.47)>p.y+.02)return false;
    p.x=x;p.z=z;return true;
  }
  for(let i=0;i<3;i++)for(let j=i+1;j<4;j++){
    const a=players[i],b=players[j],d=dist(a,b);
    if(d>=1.62||abs(a.y-b.y)>1.95)continue;
    const dx=d?(b.x-a.x)/d:1,dz=d?(b.z-a.z)/d:0;
    const gap=1.62-d;
    let push=a.i===0?gap:gap*.5;
    if(!nudge(b,b.x+dx*push,b.z+dz*push))push=0;
    if(push<gap)nudge(a,a.x-dx*(gap-push),a.z-dz*(gap-push));
  }
}
function recycle(c){scene.remove(c.mesh);cardPool.get(c.key).push(c.mesh)}
function launch(p,a,e,speed,color,target=null,power=false){
  const suit=shotIndex++%4,key=color+'-'+suit;
  if(!cardPool.has(key))cardPool.set(key,[]);
  const mesh=cardPool.get(key).pop()||Actors.card(color,suit);
  const dx=sin(a)*cos(e), dz=-cos(a)*cos(e), dy=sin(e);
  // Start low on the throwing side, then meet the sight line tangentially.
  // The offset is expressed in the aim frame, including when aiming straight up.
  const side=power?.08:p.i?.2:.46,low=power?.05:p.i?0:.25;
  const ox=cos(a)*side+sin(a)*dy*low,oy=-cos(e)*low,oz=sin(a)*side-cos(a)*dy*low;
  const release=target?.07:.16,lead=p.i?.48:.72;
  const c={mesh,key,p,target,power,color:'#'+color.toString(16).padStart(6,'0'),age:0,
    bank:-.64+(suit-1.5)*.063,
    x:p.x+dx*lead+ox,y:p.y+(p.i?1.38:1.62)+dy*lead+oy,z:p.z+dz*lead+oz,
    vx:dx*speed-2*ox/release,vy:dy*speed-2*oy/release,vz:dz*speed-2*oz/release,
    release,ax:2*ox/(release*release),ay:2*oy/(release*release),az:2*oz/(release*release)};
  mesh.scale.setScalar(1);
  cards.push(c);scene.add(mesh);
}
function poseCard(c,stuck=false){
  const m=c.mesh;
  m.position.set(c.x,c.y,c.z);
  const roll=c.bank-.18*max(0,1-c.age*5);
  m.rotation.set(atan2(c.vy,hypot(c.vx,c.vz)),atan2(-c.vx,-c.vz),roll,'YXZ');
  m.tick(c.age,stuck);
}
function lodge(c,x,y,z){
  // Find the surface along this tick's path, even on high speed throws.
  let lo=0,hi=1;
  for(let i=0;i<7;i++){
    const f=(lo+hi)/2;
    if(y+(c.y-y)*f<=groundAt(x+(c.x-x)*f,z+(c.z-z)*f))hi=f;
    else lo=f;
  }
  c.x=x+(c.x-x)*hi;c.y=y+(c.y-y)*hi;c.z=z+(c.z-z)*hi;
  c.life=.86;
  poseCard(c,true);
  embedded.push(c);
  if(embedded.length>32)recycle(embedded.shift());
}
function effect(x,y,z,color,count,type){
  if(effects.length>245)return;
  for(let n=0;n<count;n++){
    const a=rand(0,TAU),v=rand(1,6),life=rand(.23,.52);
    effects.push({x,y,z,vx:cos(a)*v,vy:rand(-1,5),vz:sin(a)*v,color:n%3?color:'#fff5ca',type,life,max:life,a});
  }
}
function contact(c,o){
  const dropped=o.score>0;
  if(dropped){
    o.score--;addBird(o.x,o.z,o);updateBoard();
  }
  o.flinch=.16;
  effect(c.x,c.y,c.z,c.color,13,'star');
  if(!o.i){
    incoming=atan2(-c.vx,c.vz);shake=.2;red=.34;SFX.play('hurt');
    if(dropped){losses++;toast('ハト −1','#ff8294')}else toast('HIT !','#ff8294');
  }else if(!c.p.i){
    hitMark=.24;hits++;SFX.play('hit');
    if(!c.power)energy(6);
    effects.push({x:o.x,y:o.y+2.6,z:o.z,vx:0,vy:2,vz:0,type:'hit',text:dropped?'−1':'HIT!',life:.68,max:.68});
  }
}
function stepCards(dt){
  for(let i=embedded.length-1;i>=0;i--){
    const c=embedded[i];c.life-=dt;
    if(c.life<=0){recycle(c);embedded.splice(i,1)}
    else if(c.life<.14)c.mesh.scale.setScalar(c.life/.14);
  }
  for(let i=cards.length-1;i>=0;i--){
    const c=cards[i],x=c.x,y=c.y,z=c.z;
    const h=clamp(c.release-c.age,0,dt);
    c.age+=dt;
    if(c.target&&h===0){
      const a=c.target.x-c.x,b=c.target.y+1.1-c.y,d=c.target.z-c.z;
      const f=33/max(.01,hypot(a,b,d)),turn=min(1,dt*9);
      c.vx+=(a*f-c.vx)*turn;c.vy+=(b*f-c.vy)*turn;c.vz+=(d*f-c.vz)*turn;
    }
    // Integrate the short release arc exactly, then continue along the aim ray.
    const f=h*(dt-.5*h);
    c.x+=c.vx*dt+c.ax*f;c.y+=c.vy*dt+c.ay*f;c.z+=c.vz*dt+c.az*f;
    c.vx+=c.ax*h;c.vy+=c.ay*h;c.vz+=c.az*h;
    if(c.y<=groundAt(c.x,c.z)){
      lodge(c,x,y,z);
      effect(c.x,c.y,c.z,c.color,5,'spark');
      cards.splice(i,1);continue;
    }
    let gone=c.age>2.25||hypot(c.x,c.z)>23.4||c.y>16;
    if(!gone){
      for(const o of players){
        if(o===c.p||c.y<o.y-.1||c.y>o.y+2.3||dist(c,o)>(o.i?.79:.59))continue;
        contact(c,o);gone=true;break;
      }
    }else if(c.y<9)effect(c.x,c.y,c.z,c.color,4,'spark');
    if(gone){recycle(c);cards.splice(i,1)}
  }
}
function aim(enemy){
  return {a:atan2(enemy.x-player.x,player.z-enemy.z),e:atan2(enemy.y-player.y-.58,dist(player,enemy))};
}
function nearestAim(range){
  let choice,weight=range;
  for(const o of players.slice(1)){
    const {a,e}=aim(o);
    const score=hypot(wrap(a-yaw),e-pitch);
    if(score<weight&&clearLane(player,o)){choice=o;weight=score}
  }
  return choice;
}
function attack(type){
  const p=player;
  if(type==='fire'){
    if(p.fireCD>0)return;
    const target=nearestAim(touch?.21:.07),dir=target?aim(target):{a:yaw,e:pitch};
    launch(p,dir.a,dir.e,43,0x1aeaff);
    p.fireCD=.164;recoil=1;SFX.play('throw');
  }else if(type==='fan'&&p.cd.fan<=0){
    p.cd.fan=3.4;
    for(let i=-3;i<=3;i++)launch(p,yaw+i*.145,pitch,37,0xff395b);
    shake=.14;recoil=1.3;SFX.play('fan');announce('SEVEN FAN !',.58);
  }else if(type==='seek'&&p.cd.seek<=0){
    p.cd.seek=5.8;
    const target=nearestAim(1.34);
    for(let i=-2;i<=2;i++)launch(p,yaw+i*(target?.55:.08),pitch+(target?.38-.09*abs(i):0),27,0xffae15,target);
    shake=.16;recoil=1.3;SFX.play('burst');announce('CHASE !',.65);
  }else if(type==='super'&&charge>=100){
    charge=0;rainbow=1;shake=.31;recoil=1.55;
    for(let j=0;j<3;j++)queue.push({at:elapsed+.135*j,a:yaw+.078*j,e:pitch,index:j});
    SFX.play('ultimate');announce('ROYAL STORM !!',1.04);
  }
}
function controls(dt){
  if(keys.has('ArrowLeft'))yaw-=2.25*dt;
  if(keys.has('ArrowRight'))yaw+=2.25*dt;
  pitch=clamp(pitch+((+keys.has('ArrowUp'))-(+keys.has('ArrowDown')))*1.65*dt,-1.37,1.37);
  let f=(+keys.has('KeyW'))-(+keys.has('KeyS'))-stick.y,r=(+keys.has('KeyD'))-(+keys.has('KeyA'))+stick.x;
  let dx=f*sin(yaw)+r*cos(yaw),dz=-f*cos(yaw)+r*sin(yaw);
  if(arrows.dash&&player.cd.dash<=0){
    player.cd.dash=1.6;player.dash=.155;
    const l=hypot(dx,dz);
    player.dx=l>.01?dx/l:sin(yaw);player.dz=l>.01?dz/l:-cos(yaw);
    shake=.1;SFX.play('dash');
  }
  if(arrows.jump)jump(player);
  move(player,dx,dz,8.8,dt);
  for(const type of ['fan','seek','super'])if(arrows[type])attack(type);
  for(const type in arrows)arrows[type]=false;
  if(fireHeld||keys.has('KeyJ')||keys.has('Enter'))attack('fire');
  while(queue.length&&queue[0].at<=elapsed){
    const q=queue.shift();
    for(let j=0;j<24;j++)launch(player,q.a+j*TAU/24,.04*sin(j*1.31)-.025,33,rainbowColors[(j+q.index)%4],null,true);
    for(let j=-2;j<=2;j++)launch(player,q.a+j*.095,q.e,40,0xffec4b,null,true);
  }
}
function update(dt){
  bannerLife-=dt;toastLife-=dt;
  if(countdown>0){
    countdown-=dt;
    if(countdown<=0){announce('SHOWTIME !');player.fireCD=0}
    else if(bannerLife<=0)announce('READY ?',countdown+.01);
    return;
  }
  elapsed+=dt;remaining=max(0,90-elapsed);
  const now=Math.ceil(remaining);
  if(lastClock!==now){
    lastClock=now;$('clock').textContent=Math.floor(now/60)+':'+String(now%60).padStart(2,'0');
    if(now<=10){$('clock').classList.add('urgent');SFX.play('tick')}
  }
  for(const p of players){
    p.fireCD-=dt;p.padCD-=dt;p.throwing=max(0,p.throwing-dt);p.flinch=max(0,p.flinch-dt);
    for(const key in p.cd)p.cd[key]=max(0,p.cd[key]-dt);
  }
  controls(dt);
  for(let i=1;i<4;i++)ai(players[i],dt);
  separate();stepCards(dt);stepBirds(dt);energy(dt*1.25);
  for(let i=effects.length-1;i>=0;i--){
    const f=effects[i];
    f.life-=dt;
    if(f.life<=0){effects.splice(i,1);continue}
    f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;f.vy-=(f.type==='hit'?2:10)*dt;
  }
  red=max(0,red-dt);gold=max(0,gold-dt);hitMark=max(0,hitMark-dt);
  shake=max(0,shake-dt);recoil=max(0,recoil-dt*5.6);rainbow=max(0,rainbow-dt);
  if(!remaining)finish();
}
function drawSkills(){
  for(const [id,key,label,symbol,cd] of abilities){
    const {bar,btn,txt}=slots[id],sup=id==='super',v=sup?100-charge:player.cd[id];
    bar.style.transform='scaleX('+(1-v/cd)+')';btn.classList.toggle('cool',v>0);
    const text=v>0?(sup?Math.floor(charge)+'%':v.toFixed(1)):'';
    if(txt.textContent!==text)txt.textContent=text;
  }
}
function draw(dt){
  const p=player,speed=min(1,hypot(p.vx,p.vz)/8.8),t=elapsed+1.55-max(countdown,0);
  const walk=sin(t*16)*speed*(p.ground?1:.17);
  const boost=clamp((p.cd.dash-1.25)*5,0,1);
  camera.position.set(p.x,p.y+1.62+.045*walk,p.z);
  camera.rotation.set(pitch+shake*rand(-.028,.028),-yaw+shake*rand(-.035,.035),-.0019*(p.vx*cos(yaw)+p.vz*sin(yaw)),'YXZ');
  camera.fov=(width/height<.9?89:75)+boost*14+speed*2.7+3*rainbow;
  camera.updateProjectionMatrix();
  arena.update(t,dt);
  for(let i=1;i<4;i++){
    const o=players[i];
    o.mesh.visible=dist(o,p)>1.05||abs(o.y-p.y)>2;
    o.mesh.position.set(o.x,o.y,o.z);o.mesh.rotation.y=o.aimYaw;
    o.mesh.rotation.z=o.flinch*sin(o.flinch*22)*1.6;
    o.mesh.tick(t,dt,min(1,hypot(o.vx,o.vz)/4.1),o.throwing/.28);
    o.shadow.position.set(o.x,groundAt(o.x,o.z)+.035,o.z);
    o.shadow.scale.setScalar(1-min(.7,o.y*.12));
  }
  for(const b of birds){
    const mesh=b.mesh;
    if(b.drop&&b.drop.age<.48){
      const k=b.drop.age/.48;
      mesh.position.set(b.drop.x*(1-k)+b.x*k,(1-k)*b.drop.y+sin(k*PI)*1.5,b.drop.z*(1-k)+b.z*k);
    }else mesh.position.set(b.x,0,b.z);
    mesh.rotation.y=b.angle;mesh.tick(t,dt);
  }
  for(const c of cards)poseCard(c);
  renderer.render(scene,camera);
  const r=min(1,recoil),swing=sin((1-r*r)*PI);
  const x=-swing*6+walk*1.7+2*cos(t*3)*speed,y=swing*8+sin(t*2)*1.4+walk*2.6+boost*16+p.vy*.55;
  $('hand').style.transform='translate('+x+'%,'+y+'%) rotate('+(swing*5+2*sin(t*2))+'deg) rotateX('+(swing*50)+'deg)';
  drawOverlay(t,boost);drawSkills();
  $('banner').style.opacity=clamp(bannerLife*5,0,1);
  $('toast').style.opacity=clamp(toastLife*4,0,1);
}
const projected=T?new T.Vector3():null;
function project(x,y,z){
  projected.set(x,y,z).project(camera);
  if(projected.z<=0||projected.z>=1||abs(projected.x)>1.1||abs(projected.y)>1.1)return;
  return [(1+projected.x)*width*.5,(1-projected.y)*height*.5];
}
function radar(){
  const r=clamp(min(width*.053,height*.097),31,88),x=width-r-max(15,width*.021),y=r+max(15,height*.03);
  const factor=r/24;
  ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fillStyle='#14182cd9';ctx.fill();
  ctx.strokeStyle=ink;ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle='#fffce5';ctx.lineWidth=2;ctx.stroke();
  ctx.clip();ctx.rotate(-yaw);
  ctx.fillStyle='#ffffff38';
  for(const b of arena.blocks)ctx.fillRect((b.x-b.w/2)*factor,(b.z-b.d/2)*factor,b.w*factor,b.d*factor);
  function dot(o,color,size){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(o.x*factor,o.z*factor,size,0,TAU);ctx.fill();
  }
  for(const b of birds)dot(b,sun,max(1.6,r*.036));
  for(const p of players)if(p.i)dot(p,p.color,r*.065);
  ctx.translate(player.x*factor,player.z*factor);ctx.rotate(yaw);
  ctx.scale(r/60,r/60);
  ctx.fillStyle='#73fffb45';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(23,-24);ctx.lineTo(-23,-24);ctx.fill();
  ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,6);ctx.lineTo(0,3);ctx.lineTo(-6,6);ctx.closePath();
  ctx.strokeStyle='#101526';ctx.lineWidth=2;ctx.stroke();ctx.fill();ctx.restore();
}
function drawOverlay(t,boost){
  const midX=width/2,midY=height/2,s=scale;
  ctx.clearRect(0,0,width,height);ctx.save();
  if(red||gold||boost||rainbow){
    const tone=red?'#fe193f':gold?'#ffe141':rainbow?'#f52feb':'#3deefa';
    const g=ctx.createRadialGradient(midX,midY,height*.23,midX,midY,hypot(midX,midY));
    g.addColorStop(0,tone+'00');g.addColorStop(1,tone);
    ctx.globalAlpha=min(1,max(red*3,gold*2,boost*.6,rainbow*.5));ctx.fillStyle=g;ctx.fillRect(0,0,width,height);ctx.globalAlpha=1;
  }
  if(boost||rainbow){
    ctx.save();ctx.translate(midX,midY);ctx.scale(midX,midY);ctx.globalAlpha=max(boost,rainbow);
    for(let i=0;i<54;i++){
      const a=i*2.4;
      ctx.fillStyle=rainbow?['#fef812','#ff3753','#00ffff','#ffffff'][i%4]:'#ffffff';
      const f=.49+((t*2.3+i*.36)%1)*.85;
      ctx.beginPath();ctx.moveTo(cos(a)*f,sin(a)*f);ctx.lineTo(cos(a-.01)*1.6,sin(a-.01)*1.6);ctx.lineTo(cos(a+.008)*1.65,sin(a+.008)*1.65);ctx.fill();
    }
    ctx.restore();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  for(const o of players.slice(1)){
    const point=project(o.x,o.y+2.78,o.z);
    if(!point||!clearLane(player,o))continue;
    const [x,y]=point;
    ctx.save();ctx.translate(x,y);const size=s*clamp(12/(dist(o,player)+4),.67,1.05);ctx.scale(size,size);
    ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(-45,-12);ctx.lineTo(46,-12);ctx.lineTo(42,12);ctx.lineTo(5,12);ctx.lineTo(0,18);ctx.lineTo(-5,12);ctx.lineTo(-48,12);ctx.fill();
    ctx.fillStyle=o.color;ctx.fillRect(-42,-9,5,18);
    ctx.font='15px Anton, sans-serif';ctx.fillStyle='white';ctx.fillText(o.name,-9,1);ctx.fillStyle=sun;ctx.fillText(o.score,27,1);ctx.restore();
  }
  for(const f of effects){
    const q=project(f.x,f.y,f.z);if(!q)continue;
    const [x,y]=q,k=f.life/f.max;
    ctx.globalAlpha=min(1,k*3);
    if(f.type==='hit'){
      ctx.font='italic '+Math.floor(28*s)+'px Anton, sans-serif';ctx.strokeStyle=ink;ctx.lineWidth=6;
      ctx.strokeText(f.text,x,y);ctx.fillStyle=sun;ctx.fillText(f.text,x,y);
    }else{
      const r=s*k*(f.type==='star'?11:6);
      ctx.fillStyle=f.color;ctx.beginPath();
      for(let i=0;i<8;i++){
        const a=f.a+i*PI/4+3*k,l=i%2?r*.22:r;
        ctx.lineTo(x+cos(a)*l,y+sin(a)*l);
      }
      ctx.fill();
    }
  }
  ctx.restore();radar();
  ctx.save();ctx.translate(midX,midY);ctx.scale(s,s);
  if(red>0){
    ctx.save();ctx.rotate(incoming-yaw);
    ctx.beginPath();ctx.moveTo(-33,-54);ctx.lineTo(0,-70);ctx.lineTo(33,-54);ctx.lineTo(0,-59);ctx.closePath();
    ctx.globalAlpha=min(1,red*6);ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#ff2845';ctx.fill();ctx.restore();
  }
  if(rainbow>.18){
    ctx.save();ctx.rotate(t*3);
    const r=105+180*(1-rainbow);
    ctx.globalAlpha=.78*(rainbow-.18);
    ctx.strokeStyle='#fffacc';ctx.lineWidth=2.6;ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();
    for(let i=0;i<16;i++){
      ctx.rotate(PI/8);ctx.beginPath();ctx.moveTo(0,r+20);ctx.lineTo(6,r);ctx.lineTo(0,r-20);ctx.lineTo(-6,r);ctx.closePath();
      ctx.fillStyle=i%2?'#ffe627':'white';ctx.fill();
    }
    ctx.restore();
  }
  ctx.beginPath();ctx.arc(0,0,2.4,0,TAU);ctx.fillStyle='white';ctx.strokeStyle=ink;ctx.lineWidth=2.8;ctx.stroke();ctx.fill();
  for(let n=0;n<4;n++){
    ctx.rotate(PI/2);
    const gap=7+recoil*4;
    ctx.beginPath();ctx.moveTo(0,gap);ctx.lineTo(0,gap+8);ctx.strokeStyle=ink;ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=2.6;ctx.stroke();
    if(hitMark){ctx.beginPath();ctx.moveTo(10,10);ctx.lineTo(19+hitMark*13,19+hitMark*13);ctx.strokeStyle='#e41638';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle=sun;ctx.lineWidth=3;ctx.stroke()}
  }
  ctx.restore();
}
let samples=0,cost=0,raf;
function frame(ms){
  if(state!=='play')return;
  const dt=previous?min(.25,max(0,(ms-previous)/1000)):0;
  previous=ms;
  // Bound projectile travel per simulation tick, including on slow devices.
  let left=dt;
  while(left>0&&state==='play'){const step=min(left,1/100);update(step);left-=step}
  draw(dt);
  if(dt>0){
    samples++;
    cost+=dt;
    if(samples>=24){
      const old=renderScale;
      if(cost/samples>.031)renderScale=max(.55,renderScale-.15);
      else if(cost/samples<.018)renderScale=min(1,renderScale+.05);
      if(old!==renderScale)resize3d();
      cost=samples=0;
    }
  }
  if(state==='play')raf=requestAnimationFrame(frame);
}
function clearInput(){
  if(raf)cancelAnimationFrame(raf);
  fireHeld=false;keys.clear();pointers.clear();
  for(const key in arrows)arrows[key]=false;
  stick.x=stick.y=0;$('stick').firstElementChild.style.transform='';
}
function releaseLock(){if(document.pointerLockElement)document.exitPointerLock()}
function requestLock(){
  if(!view.requestPointerLock||document.pointerLockElement||state!=='play')return;
  try{const req=view.requestPointerLock();if(req)req.catch(()=>{})}catch{}
}
document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement===view)locked=true;
  else {if(locked&&state==='play')pause();locked=false}
});
function look(dx,dy,sens){
  yaw+=dx*sens*sensitivity;
  pitch=clamp(pitch-dy*sens*sensitivity,-1.37,1.37);
}
document.addEventListener('mousemove',e=>{
  // A pointer warp on capture or focus may report a whole window of motion.
  if(state!=='play'||touch||(!locked&&!e.buttons))return;
  if(abs(e.movementX)>max(260,width*.42)||abs(e.movementY)>max(190,height*.49))return;
  look(e.movementX,e.movementY,.00245);
});
document.addEventListener('contextmenu',e=>{if(state==='play')e.preventDefault()});
window.addEventListener('keydown',e=>{
  if(e.code==='Escape'&&!e.repeat){
    if(!$('help').hidden&& !$('dialog').hidden)$('closeHelp').click();
    else if(state==='play')pause();
    else if(state==='pause')run();
    return;
  }
  if(state!=='play')return;
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  if(['KeyP','KeyM'].includes(e.code)&&!e.repeat){
    if(e.code==='KeyP')pause();else $('audio').click();return;
  }
  if(e.code==='Space'||e.code.startsWith('Arrow')||e.code==='Enter'||e.code==='Tab')e.preventDefault();
  keys.add(e.code);
  const cmd={KeyE:'fan',KeyQ:'seek',KeyF:'super',Space:'jump',ShiftLeft:'dash',ShiftRight:'dash'}[e.code];
  if(cmd&&!e.repeat)arrows[cmd]=true;
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
function joystick(e){
  const r=$('stick').getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2;
  const d=max(hypot(x,y),r.width*.38);
  stick.x=x/d;stick.y=y/d;
  $('stick').firstElementChild.style.transform='translate('+stick.x*67+'%,'+stick.y*67+'%)';
}
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'&&!touch)setTouch(true);
  if(state!=='play'||e.target.closest('.tools, .overlay'))return;
  const act=e.target.closest('[data-action]')?.dataset.action;
  if(e.pointerType==='mouse'&&!act){
    if(!locked)requestLock();
    if(e.button===0)fireHeld=true;
    if(e.button===2)arrows.fan=true;
    return;
  }
  e.preventDefault();
  const role=act||(e.clientX<width*.39&&e.clientY>height*.4?'stick':'look');
  pointers.set(e.pointerId,{role,x:e.clientX,y:e.clientY});
  try{e.target.setPointerCapture(e.pointerId)}catch{}
  if(role==='stick')joystick(e);
  else if(role==='fire')fireHeld=true;
  else if(act)arrows[act]=true;
},{passive:false});
document.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId);
  if(!p||state!=='play')return;
  if(p.role==='stick')joystick(e);
  if(p.role==='look'||p.role==='fire')look(e.clientX-p.x,e.clientY-p.y,3.9/max(height,width));
  p.x=e.clientX;p.y=e.clientY;
});
function release(e){
  const p=pointers.get(e.pointerId);
  if(e.pointerType==='mouse'||p?.role==='fire')fireHeld=false;
  if(p?.role==='stick'){stick.x=stick.y=0;$('stick').firstElementChild.style.transform=''}
  pointers.delete(e.pointerId);
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(event,release);
home();
})();
