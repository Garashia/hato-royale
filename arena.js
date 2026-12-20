// Le Grand Toit — the entire set is drawn and lit locally.
window.buildArena = function buildArena(scene, THREE) {
  const radius = 23, blocks = [], pads = [];
  const PI = Math.PI, TAU = 2 * PI, { sin, cos } = Math;
  const ink = '#162541', blue = '#225379', gold = '#ffbd53', light = '#fff3bd';
  const crimson = '#ba2342', red = '#fa4146', turquoise = '#39e9df';
  let seed = 357913;
  function rand() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
  for (let x of [-1,1]) for (let z of [-1,1]) {
    blocks.push({x:x*5.4,z:z*9.5,w:3.65,d:2.6,h:x*z>0?1.38:3.08},
                {x:x*11.9,z:z*4.2,w:2.8,d:3.9,h:x*z<0?1.38:3.08});
    pads.push({x:x*13,z:z*13,r:1.65});
  }
  scene.background = new THREE.Color('#ffdbab');
  scene.fog = new THREE.Fog('#ffc7ad', 20, 112);
  scene.add(new THREE.HemisphereLight('#fff6ed', '#c0b4c9', 1.76));
  const sun = new THREE.DirectionalLight('#fff3d7', 2.03);
  sun.position.set(5, 9, -7);
  scene.add(sun);

  function paint(w,h) {
    const c=document.createElement('canvas');
    c.width=w; c.height=h;
    return c.getContext('2d',{willReadFrequently:true});
  }
  function texture(ctx,anisotropy=1) {
    const tex=new THREE.CanvasTexture(ctx.canvas);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=anisotropy;
    tex.generateMipmaps=false;
    if (anisotropy===1) tex.minFilter=THREE.LinearFilter;
    else {
      let src=ctx.canvas;
      tex.mipmaps.push(src);
      while(src.width>1) {
        let small=paint(src.width/2,src.height/2);
        small.drawImage(src,0,0,small.canvas.width,small.canvas.height);
        src=small.canvas;
        tex.mipmaps.push(src);
      }
    }
    return tex;
  }
  function polygon(ctx, color, ...p) {
    ctx.beginPath();
    for (let i=0;i<p.length;i+=2) ctx.lineTo(p[i],p[i+1]);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
  function disk(ctx,r,color,x=0,y=0) {
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);
    ctx.fillStyle=color;ctx.fill();
  }
  function mesh(geo, opts, target=scene) {
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial(opts));
    target.add(m);
    return m;
  }

  // A cylindrical panorama with a seamless low horizon. The sun and clouds
  // share the same projection, so both remain fixed while the player turns.
  function skyDome() {
    const w=4096,h=1280, sky=paint(w,h), sx=2202,sy=736;
    const grad=sky.createLinearGradient(0,0,0,h);
    for (let [p,c] of [[0,'#1754b6'],[.34,'#158edd'],[.53,'#41c9e9'],[.68,'#98e4eb'],[.755,'#ffe9b1'],[.821,'#ffb28e'],[1,'#ee8a9a']]) grad.addColorStop(p,c);
    sky.fillStyle=grad;sky.fillRect(0,0,w,h);
    sky.save();sky.translate(sx,sy);
    for (let i=0;i<39;i++) {
      sky.rotate(TAU/39);
      polygon(sky,'#ffe49818',0,0,1220,-27,1220,rand()*100);
    }
    sky.restore();
    const glow=sky.createRadialGradient(sx,sy,40,sx,sy,595);
    glow.addColorStop(0,'#fffbc9');glow.addColorStop(.23,'#ffeda0b0');glow.addColorStop(1,'#fff1bc00');
    disk(sky,595,glow,sx,sy);
    disk(sky,85,'#ffefac60',sx,sy);disk(sky,71,'#fffede',sx,sy);

    // Thin wind streaks between banks of scalloped clouds.
    function clouds(x,y,s) {
      const lobes=[];
      for(let i=0;i<=10;i++) lobes.push([i*21,0,(11+rand()*20)*(1+1.35*sin(PI*i/10))]);
      for(let offset of [-w,0,w]) {
        if(x+offset>4300||x+offset< -600)continue;
        sky.save();sky.translate(x+offset,y);sky.scale(s,s*.74);
        for(let color of ['#fff9d6','#ffe5b1','#ffc8a2']) {
          sky.beginPath();
          for(let [cx,cy,r] of lobes) {sky.moveTo(cx+r,cy);sky.arc(cx,cy,r,0,PI,true);}
          sky.fillStyle=color;sky.fill();
          sky.translate(-7,0);sky.scale(1,.77);
        }
        sky.restore();
      }
    }
    for(let i=0;i<100;i++) {
      let x=rand()*w,y=450+rand()*470,l=40+rand()*210;
      polygon(sky,'#fffde95c',x,y,x+l,y-4,x+l*1.5,y,x+l*.7,y+3);
    }
    for(let i=0;i<17;i++) clouds(i*248+rand()*50-100,595+rand()*270,.65+rand()*.87);
    for(let i=0;i<22;i++) clouds(i*190-60,855+rand()*110,.63+rand()*1.33);
    // Distant rooftops.
    for(let j=0;j<2;j++) for(let x=0;x<w;) {
      let a=16+rand()*38, y=927+j*43+rand()*64;
      let col=j?'#e8a69c':'#f9c29e';
      polygon(sky,col,x,h,x,y,x+a*.15,y-13,x+a*.8,y-13,x+a,y,x+a,h);
      if(rand()<.3)polygon(sky,col,x,y,x+a*.17,y-58,x+a*.31,y);
      x+=a-.3;
    }
    for(let i=0;i<5;i++) {
      let x=[1610,2165,2990,916,340][i], y=[817,662,831,722,649][i];
      for(let j=0;j<8;j++){
        const bx=x+13*j,by=y+Math.abs(j-4)*8+rand()*14;
        const s=2.2+rand()*4;
        polygon(sky,'#264776ae',bx-s,by-s*.48,bx,by,bx+s,by-s*.66,bx,by+s*.38);
      }
    }
    const g=new THREE.SphereGeometry(155,64,24);
    const uv=g.attributes.uv, pos=g.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const a=(uv.getX(i)-.5)*TAU, b=(uv.getY(i)-.5)*PI;
      pos.setXYZ(i,sin(a)*cos(b)*155,sin(b)*155,-cos(a)*cos(b)*155);
      uv.setY(i,(h-1024+b*w/TAU)/h);
    }
    const dome=mesh(g,{map:texture(sky),side:THREE.DoubleSide,depthWrite:false,fog:false});
    dome.frustumCulled=false;dome.renderOrder=100;
    dome.onBeforeRender=(_r,_s,cam)=>{
      dome.matrixWorld.copyPosition(cam.matrixWorld);
    };
    // Depth at the far plane also fits cameras with short clipping distances.
    dome.material.onBeforeCompile=s=>{
      s.vertexShader=s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\ngl_Position.z=gl_Position.w;');
    };
  }
  skyDome();

  function floorPainting() {
    const ctx=paint(2048,2048), scale=1024/23.7;
    ctx.translate(1024,1024);ctx.scale(scale,scale);
    function ring(r,w,c) {
      ctx.beginPath();ctx.arc(0,0,r,0,TAU);
      ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();
    }
    // Staggered slabs of ivory marble with small brass inlays.
    ctx.save();ctx.rotate(PI/4);
    ctx.fillStyle='#d1ae91';ctx.fillRect(-30,-30,60,60);
    for(let x=-26;x<26;x+=2.6) for(let y=-26;y<26;y+=2.6) {
      ctx.fillStyle=['#ffe2b0','#ffebb9','#ffe7b5','#ffebbf'][Math.floor(rand()*4)];
      ctx.fillRect(x+.025,y+.025,2.57,2.57);
      polygon(ctx,'#eab77a',x-.145,y,x,y-.145,x+.145,y,x,y+.145);
    }
    ctx.restore();
    // Royal blue enamel curbs.
    ring(22.42,2.2,ink);ring(22.42,1.95,gold);ring(22.42,1.78,blue);
    ring(20.99,.06,'#bb7a4c');ring(15.6,.08,'#bc8a5e');ring(15.24,.055,'#bc8a5e');
    ring(6.7,.06,'#bc8a5e');ring(6.53,.04,'#bc8a5e');
    for(let i=0;i<64;i++) {
      ctx.rotate(TAU/64);
      polygon(ctx,gold,-.43,22.38,0,21.94,.43,22.38,0,22.82);
      polygon(ctx,light,-.14,22.38,0,22.14,.14,22.38,0,22.62);
      if(i%4===0) {
        polygon(ctx,ink,-.37,21.44,0,20.0,.37,21.44);
        polygon(ctx,gold,-.22,21.44,0,20.38,.22,21.44);
      }
    }
    for(let i=0;i<4;i++) {
      ctx.rotate(PI/2);
      // Velvet walkways.
      ctx.fillStyle=ink;ctx.fillRect(-2.32,5,4.64,16.5);
      ctx.fillStyle='#c93445';ctx.fillRect(-2.22,5,4.44,16.4);
      for(let s of [-1,1]) {
        ctx.fillStyle=gold;ctx.fillRect(s*2-.035,5,.07,16.3);ctx.fillRect(s*1.88-.024,5,.048,16.3);
        for(let z=6;z<22;z+=.48) disk(ctx,.031,light,s*2.125,z);
      }
      for(let z=7;z<22;z+=1.65) {
        polygon(ctx,'#da4048',-1.845,z,0,z-.81,1.845,z,0,z+.81);
        polygon(ctx,'#f55a52',-.27,z,0,z-.48,.27,z,0,z+.48);
      }
      for(let s of [-1,1]) {
        polygon(ctx,gold,s*1.5,21.35,s*1.78,21.35,s*1.78,19.72,s*.65,21.01,s*1.5,20.52);
      }
    }
    disk(ctx,6.35,ink);disk(ctx,6.25,gold);disk(ctx,6.1,'#195379');
    ring(5.85,.055,light);ring(4.68,.06,gold);
    for(let i=0;i<32;i++) {
      ctx.rotate(TAU/32);
      disk(ctx,.062,light,0,-6);
      if(i%4===0) {
        polygon(ctx,gold,-.65,-4.2,0,-6.96,.65,-4.2);
        polygon(ctx,'#fff1aa',0,-4.2,0,-6.96,.65,-4.2);
      } else {
        polygon(ctx,'#e6ae61',-.12,-4.89,0,-5.57,.12,-4.89,0,-4.73);
      }
    }
    for(let i=0;i<16;i++) {
      ctx.rotate(TAU/16);
      const l=i%2?3.65:4.97;
      polygon(ctx,'#ffbb60',-.56,-1.61,0,-l,.56,-1.61);
      polygon(ctx,'#fff4bb',0,-1.61,0,-l,.56,-1.61);
    }
    disk(ctx,2.4,ink);ring(2.25,.09,gold);ring(2.1,.03,light);
    ctx.fillStyle=light;ctx.font='bold 3.4px serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('♠',0,.15);
    for(let p of pads) {
      ctx.save();ctx.translate(p.x,p.z);
      disk(ctx,1.9,ink);ring(1.77,.08,gold);ring(1.58,.1,turquoise);
      disk(ctx,1.41,'#1a759c');
      ctx.rotate(Math.atan2(-p.x,p.z));
      for(let i of [-.5,.06,.62]) polygon(ctx,'#affff4',-.85,i,0,i-.46,.85,i,.85,i+.32,0,i-.14,-.85,i+.32);
      ctx.restore();
    }
    // Project each trunk's silhouette into the floor art once.
    for(let {x,z,w,d,h} of blocks) {
      ctx.save();ctx.translate(x-w/2,z-d/2);
      const q=h*.73,r=h*.84;
      polygon(ctx,'#342e585e',0,0,w,0,w,d,w-q,d+r,-q,d+r,-q,r);
      ctx.fillStyle='#27305045';ctx.fillRect(-.095,-.075,w+.19,d+.2);
      ctx.restore();
    }
    const shadow=ctx.createRadialGradient(0,0,22,0,0,23.7);
    shadow.addColorStop(0,'#19284f00');shadow.addColorStop(1,'#19284f79');
    disk(ctx,23.7,shadow);
    ctx.globalCompositeOperation='destination-in';
    disk(ctx,23.7,'#fff');
    // Keep projected triangles small enough for smooth mip selection near the camera.
    const ground=mesh(new THREE.PlaneGeometry(47.4,47.4,24,24),{map:texture(ctx,4),alphaTest:.45});
    ground.rotation.x=-PI/2;
  }
  floorPainting();

  // Bake flat shading into a single batch of colored triangles per set piece.
  const colors=new Map(), pictPos=[], pictUV=[];
  let pos=[],rgb=[], cx=0, cz=0, C=1, S=0;
  function place(x=0,z=0,a=0) {cx=x;cz=z;C=cos(a);S=sin(a);}
  function around(a,r) {place(r*sin(a),-r*cos(a),-a);}
  function pt(x,y,z){return [cx+x*C+z*S,y,cz+z*C-x*S];}
  function face(a,b,c,d,col,t=1) {
    if(!colors.has(col))colors.set(col,new THREE.Color(col));
    const {r,g,b:bl}=colors.get(col);
    pos.push(...a,...b,...c);
    if(d)pos.push(...a,...c,...d);
    for(let i=d?6:3;i>0;i--)rgb.push(r*t,g*t,bl*t);
  }
  function flush() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    pos=[];rgb=[];
    return mesh(g,{vertexColors:true,side:THREE.DoubleSide});
  }
  function box(x,y,z,w,h,d,col,topColor=col,taper=1) {
    let l=x-w/2,r=x+w/2,u=y+h/2,b=y-h/2,f=z+d/2,k=z-d/2;
    const p=pt(l,b,f),q=pt(r,b,f),a=pt(r,b,k),b0=pt(l,b,k);
    const L=x-taper*w/2,R=x+taper*w/2,F=z+taper*d/2,K=z-taper*d/2;
    const P=pt(L,u,F),Q=pt(R,u,F),A=pt(R,u,K),B=pt(L,u,K);
    const ix=(.5*C+.7*S)*.4, iz=(.5*S-.7*C)*.4;
    face(p,q,Q,P,col,.77+iz);face(q,a,A,Q,col,.77+ix);
    face(a,b0,B,A,col,.77-iz);face(b0,p,P,B,col,.77-ix);
    face(P,Q,A,B,topColor,1.12);
    if(b>0)face(p,b0,a,q,col,.48);
  }
  function panel(x,y,z,w,h,col) {
    face(pt(x-w/2,y-h/2,z),pt(x+w/2,y-h/2,z),pt(x+w/2,y+h/2,z),pt(x-w/2,y+h/2,z),col);
  }
  function beam(x,y,u,v,z,w,col) {
    const k=w*.5/(Math.hypot(y-v,u-x)||1);
    const dx=k*(y-v),dy=k*(u-x);
    face(pt(x-dx,y-dy,z),pt(x+dx,y+dy,z),pt(u+dx,v+dy,z),pt(u-dx,v-dy,z),col);
  }
  function jewel(x,y,z,w,h,col) {
    face(pt(x-w,y,z),pt(x,y+h,z),pt(x+w,y,z),pt(x,y-h,z),col);
  }
  function frill(x,y,z,r,n,col) {
    for(let i=0;i<n;i++) {
      const a=i*TAU/n,b=a+TAU/n;
      face(pt(x+r*sin(a),y+r*cos(a),z),pt(x+r*sin(b),y+r*cos(b),z),pt(x,y,z),null,col);
    }
  }

  // All suit medallions and illuminated signs share an atlas.
  const atlas=paint(1024,1024);
  atlas.textAlign='center';atlas.textBaseline='middle';
  for(let i=0;i<4;i++) {
    atlas.save();atlas.translate(i*256+128,128);
    disk(atlas,122,ink);disk(atlas,115,gold);disk(atlas,108,light);
    disk(atlas,103,'#c77637');disk(atlas,100,'#fff3cf');
    atlas.fillStyle=i%2?crimson:ink;atlas.font='bold 160px serif';
    atlas.fillText('♠♥♣♦'[i],0,9);
    atlas.restore();
  }
  for (let i=0;i<3;i++) {
    atlas.save();atlas.translate(512,384+256*i);
    atlas.fillStyle=ink;atlas.fillRect(-512,-128,1024,256);
    atlas.fillStyle=gold;atlas.fillRect(-507,-122,1014,244);
    atlas.fillStyle='#7e2541';atlas.fillRect(-496,-113,992,226);
    atlas.fillStyle='#281f3b';atlas.fillRect(-463,-88,926,176);
    for(let x=-480;x<=480;x+=32) for(let j of [-1,1]) disk(atlas,8,light,x,100*j);
    for(let x of [-480,480]) for(let y=-2;y<=2;y++)disk(atlas,8,light,x,y*33);
    atlas.font='bold 154px Georgia,serif';
    atlas.shadowColor=red;atlas.shadowBlur=20;atlas.fillStyle=light;
    atlas.fillText(['C A S I N O','R O Y A L E','É T O I L E'][i],0,13,862);
    atlas.restore();
  }
  function imagePanel(x,y,z,w,h,index) {
    let u=index<4?index*.25:0,v=index<4?1:1-(index-3)*.25;
    let u1=u+(index<4?.25:1),v1=v-.25;
    const bleed=index<4?5/1024:2/1024;
    u+=bleed;v-=bleed;u1-=bleed;v1+=bleed;
    let a=pt(x-w/2,y+h/2,z),b=pt(x+w/2,y+h/2,z),c=pt(x+w/2,y-h/2,z),d=pt(x-w/2,y-h/2,z);
    pictPos.push(...a,...b,...c,...a,...c,...d);
    pictUV.push(u,v,u1,v,u1,v1,u,v,u1,v1,u,v1);
  }

  for(let i=0;i<blocks.length;i++) {
    const {x,z,w,d,h}=blocks[i], tall=h>2;
    const body=tall?'#d43148':'#13788c', edge=tall?'#812349':'#153d62';
    place(x,z);
    box(0,h/2,0,w,h,d,ink,edge);
    box(0,h/2,0,w+.014,h-.1,d+.014,body,body);
    for(let y of [.12,h-.13])box(0,y,0,w+.05,.11,d+.05,gold,light);
    for(let dir=0;dir<4;dir++) {
      place(x,z,dir*PI/2);
      const width=dir%2?d:w, near=(dir%2?w:d)/2, badge=tall?1.62:.9;
      for(let hand of [-1,1]) {
        let u=hand*(width*.5-.22),f=near+.02;
        panel(u,h/2,f,.31,h,ink);
        panel(u,h/2,f+.01,.21,h,gold);
        panel(u,h/2,f+.017,.1,h,'#c8763e');
        for(let yy of [.145,h-.145]) {
          panel(u,yy,f+.021,.49,.23,gold);
          jewel(u,yy,f+.025,.067,.069,ink);
        }
        const outer=hand*(width*.5-.37);
        for(let yy of [-1,1]) {
          let y=h/2+yy*(h/2-.2);
          beam(outer,y,hand*.52*badge,h/2,f+.002,.047,edge);
          beam(outer,y,outer-hand*.29,y-yy*.29,f+.004,.062,gold);
        }
      }
      panel(0,h/2,near+.016,width-.75,.22,edge);
      panel(0,h/2,near+.021,width-.75,.037,gold);
      imagePanel(0,h/2,near+.042,badge,badge,tall?(i%2?1:3):(i%2?2:0));
      face(pt(-width/2+.37,h+.009,near),pt(-width/2+.08,h+.009,near),pt(-width/2+.08,h+.009,-near),pt(-width/2+.37,h+.009,-near),gold);
    }
    place(x,z);
    face(pt(-.48,h+.008,0),pt(0,h+.008,.73),pt(.48,h+.008,0),pt(0,h+.008,-.73),gold);
    face(pt(-.32,h+.011,0),pt(0,h+.011,.5),pt(.32,h+.011,0),pt(0,h+.011,-.5),ink);
  }

  // Low gilt parapet and lightbulbs. Never place solid cover in a launch lane.
  for(let i=0;i<64;i++){
    const a=i*TAU/64;
    around(a,23.68);
    box(0,.13,0,2.38,.34,.53,ink,gold);
    box(0,.68,0,2.37,.105,.21,ink,gold);
    panel(0,.43,0,2.32,.28,blue);
    jewel(0,.455,.05,.215,.146,gold);
    around(a+PI/64,23.68);
    box(0,.4,0,.17,.86,.25,ink,gold);
    if(i%4===1) {
      box(0,.72,0,.5,1.48,.59,blue,gold);
      box(0,1.48,0,.64,.15,.68,gold,light);
      box(0,1.8,0,.36,.5,.36,'#fff4b9');
      box(0,2.13,0,.6,.2,.58,ink,gold,.27);
      jewel(0,.73,.31,.115,.35,gold);
    }
  }
  flush();

  // Parisian apartment blocks. Only the inward-facing elevations need windows.
  for(let i=0;i<28;i++) {
    around(i*TAU/28,46+rand()*5);
    const roof=rand()*7+1.4-(i===26?6:i===27?3:0);
    const stone=['#f9af7e','#ffe3a3','#e69c7a','#ffcc88'][i%4], slate=i%3?'#37507a':'#1d4866';
    box(0,roof/2-7,0,11,roof+14,9,stone);
    box(0,roof+.11,0,11.45,.5,9.5,light);
    box(0,roof+1.84,0,11,3.21,9,slate,blue,.67);
    box(0,roof+3.49,0,7.5,.19,6.12,ink);
    for(let j=0;j<3;j++) {
      const xx=3.18*(j-1);
      box(xx,roof+4.1,-1.28,.65,2.09,.74,'#b86459',ink);
      box(xx,roof+5.09,-1.28,.89,.23,.87,slate);
      box(xx,roof+1.31,3.92,1.78,1.6,.91,stone);
      box(xx,roof+2.38,3.88,2,.66,1.17,slate,gold,.04);
      panel(xx,roof+1.31,4.41,1.17,1.14,rand()<.47?light:ink);
    }
    for(let j=0;j<5;j++){
      const y=roof-1.7-3*j;
      panel(0,y-1.3,4.54,11,.24,light);
      for(let k=-2;k<=2;k++){
        const x=k*2.06;
        panel(x,y,4.55,1.19,2,rand()<.21?light:slate);
        panel(x,y,4.57,.1,2,stone);
        panel(x,y-.65,4.62,1.41,.15,ink);
      }
    }
  }
  flush();

  // Wrought-iron tower with a curved silhouette and crossed latticework.
  around(-.345,57);
  const levels=[[10,-7],[6,2],[4.5,6],[2.68,12],[1.65,17],[1.08,23],[.64,29]];
  for(let faceIndex=0;faceIndex<4;faceIndex++){
    place(-sin(.345)*57,-cos(.345)*57,.345+faceIndex*PI/2);
    const iron=faceIndex%2?'#192752':'#423757';
    for(let i=1;i<levels.length;i++) {
      const [a,h]=levels[i-1],[b,H]=levels[i];
      const m=a*.69,n=b*.69;
      for(let s of [-1,1]){
        face(pt(s*a,h,a),pt(s*(a-.39),h,a),pt(s*(b-.35),H,b),pt(s*b,H,b),iron);
        face(pt(s*m,h,a),pt(s*(m-.22),h,a),pt(s*(n-.21),H,b),pt(s*n,H,b),iron);
        face(pt(s*a,h,a),pt(s*m,h,a),pt(s*n,H,b),pt(s*b,H,b),iron,.68);
        const steps=i<4?4:6;
        for(let j=0;j<steps;j++) {
          let y=h+(H-h)*j/steps,Y=y+(H-h)/steps,z=a+(b-a)*j/steps,Z=z+(b-a)/steps;
          let x1=s*z,x2=s*Z,x3=i<2?s*z*.68:0,x4=i<2?s*Z*.68:0;
          for(let [x,X] of [[x1,x4],[x3,x2]]){
            face(pt(x,y,z+.05),pt(X,Y,Z+.05),pt(X,Y+.18,Z+.05),pt(x,y+.18,z+.05),'#3a324f');
          }
        }
      }
    }
    for(let i=0;i<14;i++){
      let a=PI*i/14,b=PI*(i+1)/14;
      beam(6.55*cos(a),5.1*sin(a)-3.2,6.55*cos(b),5.1*sin(b)-3.2,6,.4,iron);
    }
  }
  for(let [w,y] of [[14,2.35],[7.35,11.9],[2.86,29.25]]) {
    box(0,y,0,w,.94,w,ink,gold);
    box(0,y+.4,0,w+.15,.085,w+.15,gold);
  }
  box(0,30.45,0,1.63,1.58,1.63,ink,gold,.58);
  box(0,32.46,0,.31,3,.31,ink,red,.3);
  const tower=flush();tower.scale.y=1.09;tower.position.y=1.5;tower.position.z=4.5;

  // Three theatres make the non-tower sides recognizable at a glance.
  for(let i=0;i<3;i++) {
    around([.99,2.97,-1.62][i],35);
    const tone=[crimson,blue,'#14808d'][i];
    box(0,1,0,15,15,8,'#ffe3b0');
    box(0,5,3.85,15,6,1,tone);
    for(let s of [-1,1]){
      box(7.99*s,2,0,3,19.3,8.5,light,gold);
      box(7.99*s,12,0,3.38,.78,8.88,ink,gold);
      box(7.99*s,14,0,3.2,3.7,8,blue,gold,.035);
      box(7.99*s,5,4.3,1.75,12,.45,ink,gold);
      for(let j=-1;j<=1;j++)panel(7.99*s+.46*j,5,4.55,.096,11.95,gold);
      jewel(7.99*s,8,4.6,1.38,2.44,gold);
      jewel(7.99*s,8,4.63,1.14,2.22,tone);
      jewel(7.99*s,8,4.67,.59,1.3,light);
    }
    for(let j=-5;j<=5;j++){
      let y=10.4+3.4*cos(j*.29);
      box(1.11*j,8,2.2,1.06,2*(y-8),1.93,tone,gold);
      panel(1.11*j,8,3.2,.22,2*(y-8.19),gold);
      frill(1.11*j,y-.37,3.24,.187,8,light);
    }
    box(0,7.81,4.9,13.21,3.36,1.44,ink,gold);
    imagePanel(0,7.81,5.65,13.2,3.3,4+i);
    imagePanel(0,11.19,4.44,3.31,3.31,i+1);
    for(let j=-3;j<=3;j++){
      panel(1.93*j,2,4.45,1.24,6,ink);
      panel(1.93*j,3,4.48,.77,3.16,gold);
      panel(1.93*j,3,4.55,.23,3.16,red);
    }
  }
  flush();
  const pg=new THREE.BufferGeometry();
  pg.setAttribute('position',new THREE.Float32BufferAttribute(pictPos,3));
  pg.setAttribute('uv',new THREE.Float32BufferAttribute(pictUV,2));
  mesh(pg,{map:texture(atlas,2),side:THREE.DoubleSide,alphaTest:.45});

  // Slow drifting silk balloons. Each is one very small animated mesh.
  const balloons=[];
  for(let i=0;i<6;i++){
    place();
    const silk=[red,blue,red,'#0b99b4',red,crimson][i];
    const rim=[[.64,-3.8],[.8,-3.5],[1.33,-2.5],[2.73,-.55],[3.02,.56],[2.87,1.66],[2.12,2.8],[1.14,3.32],[0,3.46]];
    for(let k=0;k<20;k++) {
      let a=TAU*k/20,b=TAU*(k+1)/20;
      for(let j=1;j<rim.length;j++) {
        let [r,y]=rim[j-1],[R,Y]=rim[j];
        face(pt(sin(a)*r,y,cos(a)*r),pt(sin(b)*r,y,cos(b)*r),
             pt(sin(b)*R,Y,cos(b)*R),pt(sin(a)*R,Y,cos(a)*R),
             j===1?gold:(k%2?silk:light),.72+(sin(a)*.15-cos(a)*.24)+(j-5)*.04);
      }
    }
    box(0,-5,0,1.17,.79,1.17,ink,gold,1.1);
    for(let s of [-1,1])for(let h of [-1,1])box(.48*s,-4.25,.48*h,.055,1.1,.055,'#61334c');
    const m=flush();m.scale.setScalar([1.33,.76,1.19,1.05,.67,.62][i]);
    balloons.push(m);
  }

  // Bright rotating notches identify the jump pad even at a low angle.
  place();
  for(let j=0;j<4;j++) {
    for(let k=0;k<11;k++) {
      const a=j*PI/2+k*.098, b=a+.1;
      face(pt(1.64*sin(a),.045,1.64*cos(a)),pt(1.64*sin(b),.045,1.64*cos(b)),
           pt(1.64*sin(b),.15,1.64*cos(b)),pt(1.64*sin(a),.15,1.64*cos(a)),turquoise);
    }
    const angle=j*PI/2;
    place(0,0,angle);
    for(let s of [-1,1]) {
      beam(.36*s,.29,0,.56,1.45,.091,turquoise);
      beam(.36*s,.56,0,.83,1.45,.091,'#bdfff2');
    }
    place();
  }
  const rotor=flush();
  const rotors=pads.map((p,i)=>{
    let m=i?rotor.clone():rotor;
    m.position.set(p.x,0,p.z);scene.add(m);
    return m;
  });
  function update(t) {
    balloons.forEach((m,i)=>{
      const angle=[.585,-1.08,2.18,-2.55,1.76,-.745][i]+.047*sin(t*.113+i*2.7);
      const range=47+i*3;
      m.position.set(range*sin(angle),[22,17,22,15,18,28][i]+1.31*sin(t*.34+i*3),-range*cos(angle));
      m.rotation.z=.067*cos(t*.54+i*.92);
    });
    for(let m of rotors) {
      m.rotation.y=t*.97;
      m.scale.y=1+.21*sin(t*5);
    }
  }
  update(0);
  return {blocks,pads,radius,update};
};
