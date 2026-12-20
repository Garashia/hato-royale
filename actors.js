/* Original, procedurally drawn stage performers, birds and flying cards. */
(function (T) {
  'use strict';

  const PI = Math.PI, TAU = 2 * PI, sin = Math.sin, cos = Math.cos;
  const ink = 0x17152e, black = 0x222342, plum = 0x3d3659, gold = 0xffb837,
    lightGold = 0xffeb89, paper = 0xfffdf0, white = 0xffffff, coral = 0xf33651;
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const mix = (a, b, f) => new T.Color(a).lerp(new T.Color(b), f).getHex();
  const painted = new T.MeshBasicMaterial({vertexColors: true});
  const sphere = new T.SphereGeometry(1, 10, 7);
  const fine = new T.SphereGeometry(1, 16, 11);
  const small = new T.SphereGeometry(1, 7, 5);
  const cube = new T.BoxGeometry();
  const cylinders = new Map();
  const magicians = new Map(), decks = new Map(), sparks = new Map();
  const group = () => new T.Group();

  // Combine ink silhouettes, highlights and colored faces into a single draw per part.
  // Lighting is painted into vertex colors so the colors read even in backlight.
  class Paint {
    constructor() {
      this.p = [];
      this.c = [];
      this.i = [];
      this.stroke = ink;
    }
    part(geo, col, pos, size, rot, edge, flat = false) {
      const q = rot && rot.isQuaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0,0,0])));
      const C = new T.Color(col), line = new T.Color(this.stroke);
      const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index;
      const u = v(), n = v(), base = this.p.length / 3;
      for (let k = 0; k < P.count; k++) {
        u.fromBufferAttribute(P,k);
        u.set(u.x * size[0],u.y * size[1],u.z * size[2]).applyQuaternion(q).add(pos);
        this.p.push(u.x, u.y, u.z);
        n.fromBufferAttribute(N,k).applyQuaternion(q);
        const l = n.y * .72 + n.z * .5 - n.x * .32;
        const d = flat ? 1 : l < -.32 ? .49 : l < .02 ? .68 : l < .48 ? .93 : 1.1;
        this.c.push(C.r * d, C.g * (.19 + .81*d), C.b * (.43 + .57*d) + (1-d)*.048);
      }
      for (let k = 0; k < I.count; k++) this.i.push(base + I.array[k]);
      if (!edge) return;
      const second = base + P.count;
      for (let k = 0; k < P.count; k++) {
        u.fromBufferAttribute(P,k);
        u.set(u.x*(size[0]+edge),u.y*(size[1]+edge),u.z*(size[2]+edge)).applyQuaternion(q).add(pos);
        this.p.push(u.x,u.y,u.z);
        this.c.push(line.r, line.g, line.b);
      }
      for (let k = 0; k < I.count; k+=3)
        this.i.push(second + I.array[k],second + I.array[k+2],second + I.array[k+1]);
    }
    ball(color, x,y,z, w,h,d, line=0, rotation, shape=sphere) {
      this.part(shape,color,v(x,y,z),[w,h,d],rotation,line);
    }
    tube(color, from, to, r, s=r, line=0, sides=10) {
      const axis = v(...to).sub(v(...from));
      const q = new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.clone().normalize());
      const ratio = s / r, key = sides + '/' + ratio;
      if (!cylinders.has(key)) cylinders.set(key, new T.CylinderGeometry(ratio,1,1,sides));
      this.part(cylinders.get(key),color,v(...from).lerp(v(...to),.5),[r,axis.length(),r],q,line);
    }
    box(color,x,y,z,w,h,d,rot,line=0) {
      this.part(cube,color,v(x,y,z),[w,h,d],rot,line);
    }
    face(color,a,b,c,reverse=true) {
      const j = this.p.length/3, col = new T.Color(color);
      this.p.push(...a,...b,...c);
      for (let n = 0; n < 3; n++) this.c.push(col.r,col.g,col.b);
      this.i.push(j,j+1,j+2);
      if (reverse) this.i.push(j+2,j+1,j);
    }
    quad(color,a,b,c,d) {
      this.face(color,a,b,c);
      this.face(color,a,c,d);
    }
    finish() {
      const geom = new T.BufferGeometry();
      geom.setIndex(this.i);
      geom.setAttribute('position', new T.Float32BufferAttribute(this.p,3));
      geom.setAttribute('color', new T.Float32BufferAttribute(this.c,3));
      return geom;
    }
  }

  function attach(root, g, x=0,y=0,z=0, material=painted) {
    const mesh = new T.Mesh(g,material);
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }

  function birdGeometry() {
    const b = new Paint();
    b.stroke = 0x342c4a;
    // Fan tail, feet, body and a generous forehead.
    for (let i=-1; i<=1; i++) {
      b.ball(paper,i*.073,.017,-.235,.07,.038,.18,.01,[.28,-i*.39,0],small);
    }
    for (const s of [-1,1]) b.ball(0xff9921,s*.072,-.154,.013,.041,.038,.068,.008,null,small);
    b.ball(0xf3f9ff,0,0,-.012,.193,.176,.245,.014,[.24,0,0]);
    b.ball(white,0,.143,.126,.168,.158,.163,.013);
    for (const s of [-1,1]) {
      b.ball(ink,s*.105,.161,.247,.03,.039,.021,0,[0,s*.52,0],small);
      b.ball(white,s*.107,.173,.265,.009,.011,.009,0,null,small);
      b.ball(0xffb499,s*.13,.11,.219,.023,.013,.022,0,null,small);
    }
    b.tube(0xff9518,[0,.126,.259],[0,.104,.361],.051,.004,.007,6);
    b.ball(gold,0,.144,.285,.033,.015,.044,0,null,small);
    // Bind wing shapes to the shoulder. Two morph keys maintain their curved silhouette.
    const firstWing = b.p.length;
    for (const s of [-1,1]) {
      b.ball(0xe8f5ff,s*.284,.055,0,.182,.063,.155,.012,[0,0,s*.24]);
      for (let i=0; i<4; i++) {
        b.ball(i===0 ? paper : 0xfafaff, s*(.398-i*.028), .107-i*.014, .088-i*.071,
          .177-i*.011,.046,.056,.007,[0,s*i*.094,s*(.36-i*.048)], small);
      }
    }
    const bird = b.finish();
    bird.morphAttributes.position = [.94,-.89].map(angle=>{
      const p = b.p.slice();
      for (let j=firstWing; j<p.length; j+=3) {
        const s = Math.sign(p[j]), dx = Math.abs(p[j])-.142, dy = p[j+1]-.035;
        p[j] = s*(.142 + cos(angle)*dx - sin(angle)*dy);
        p[j+1] = .035 + sin(angle)*dx + cos(angle)*dy;
      }
      return new T.Float32BufferAttribute(p,3);
    });
    // Independent bobbing, rotating catch marker and starbursts.
    const marker = new Paint();
    function band(y, r, width, col) {
      const point = (angle, radius)=>[sin(angle)*radius,y,cos(angle)*radius];
      for (let i=0; i<40; i++) {
        const a = TAU*i/40, b = TAU*(i+1)/40;
        marker.quad(col,point(a,r),point(b,r),point(b,r+width),point(a,r+width));
      }
    }
    band(.018,.352,.087,0xaf570d);
    band(.021,.363,.064,gold);
    band(.024,.383,.033,0xfff89b);
    for (let i=0; i<4; i++) {
      const a = i*PI/2;
      const point = (r,t)=>[r*sin(a)+t*cos(a),.026,r*cos(a)-t*sin(a)];
      marker.quad(lightGold,point(.29,0),point(.397,.055),point(.505,0),point(.397,-.055));
    }
    const star = new Paint();
    for (const [x,y,z,size] of [[.4,.32,.075,.13],[-.366,.214,-.05,.092],[-.48,-.146,.04,.058]]) {
      for (const tilt of [0,PI/2]) for (let i=0;i<4;i++) {
        const point = (j,r)=> {
          const u = r*size*.67*sin(j*PI/4);
          return [x+cos(tilt)*u,y+r*size*cos(j*PI/4),z+sin(tilt)*u];
        };
        star.quad(i%2===0 ? gold : 0xffec69,[x,y,z],point(i*2-1,.31),point(i*2,1),point(i*2+1,.31));
      }
    }
    return {
      bird, halo:marker.finish(), stars:star.finish(),
      shade: new T.CircleGeometry(.335,24).rotateX(-PI/2),
      shadeMat:new T.MeshBasicMaterial({color:0x241939,transparent:true,opacity:.25,depthWrite:false})
    };
  }
  let birdParts;
  function dove() {
    const data = birdParts || (birdParts=birdGeometry());
    const root=group(), bird=attach(root,data.bird,0,.78,0);
    const halo=attach(root,data.halo), stars=attach(root,data.stars,0,.78,0);
    const shadow=attach(root,data.shade,0,.028,0,data.shadeMat);
    const phase=Math.random()*TAU;
    root.tick = (t) => {
      const wave=sin(t*12+phase), lift=sin(t*3.7+phase);
      bird.morphTargetInfluences[0]=Math.max(wave,0);
      bird.morphTargetInfluences[1]=Math.max(-wave,0);
      bird.position.y=.78+.078*lift-.018*wave;
      bird.rotation.set(.038*wave,.29*sin(t*1.9+phase),.049*lift);
      halo.rotation.y=t*1.24+phase;
      halo.scale.setScalar(1+.036*lift);
      stars.position.y=bird.position.y;
      stars.rotation.y=-t*1.1+phase;
      stars.scale.setScalar(1+.24*sin(t*6.8+phase));
      shadow.scale.setScalar(.92-.07*lift);
    };
    root.tick(0);
    return root;
  }

  // A tailored cape with a contrasting border and a white diamond on the back.
  function cloak(color) {
    const b = new Paint();
    function pt(u,a,dz=0) {
      const fold = cos(PI*u*3) * Math.min(1, Math.max(0,(Math.abs(u)-.265)*8));
      return [u*(.35+.34*a),1.36-a*(1.055-.16*u*u+.057*fold),
        -.23-.48*a*a-.05*a+.19*u*u+.083*a*fold+dz];
    }
    for (let n=0;n<18;n++) {
      const a=n/9-1, bnd=(n+1)/9-1, light=.5+.5*cos((n+.5)/3*PI);
      const tint = mix(mix(color,ink,.44),color,light);
      let last = 0;
      for (const h of [.3,.59,.85,.905,.96,1]) {
        const c = h===.96 ? gold : h===1 || n===0 || n===17 ? ink : tint;
        b.quad(c,pt(a,last),pt(bnd,last),pt(bnd,h),pt(a,h));
        last=h;
      }
    }
    // Sample the fabric's triangles so the insignia follows the folds even at a sprint.
    const corner = (sign, a, width, dz) => {
      const d = pt(0,a,dz);
      d[0] = sign * width;
      return d;
    };
    for (const side of [-1,1]) {
      b.face(paper,pt(0,.28,-.021),corner(side,.458,.137,-.019),pt(0,.458,-.025));
      b.face(paper,pt(0,.458,-.025),corner(side,.458,.137,-.019),pt(0,.635,-.021));
      b.face(color,pt(0,.37,-.039),corner(side,.458,.068,-.036),pt(0,.458,-.04));
      b.face(color,pt(0,.458,-.04),corner(side,.458,.068,-.036),pt(0,.546,-.039));
    }
    const cape = b.finish(), flying = b.p.slice();
    for (let i=0;i<flying.length;i+=3) {
      const k=Math.max(0,1.36-flying[i+1]);
      flying[i+1]+=k*k*.44;
      flying[i+2]-=k*.51;
      flying[i]+=.15*k*sin(k*6);
    }
    cape.morphAttributes.position=[new T.Float32BufferAttribute(flying,3)];
    return cape;
  }

  function makeHead(color) {
    const b = new Paint(), peach=0xffc495, hair=0x302745;
    b.ball(hair,0,.01,-.051,.365,.335,.324,.018,null,fine);
    b.ball(peach,0,-.037,.035,.316,.298,.282,.012,null,fine);
    for (const s of [-1,1]) {
      b.ball(peach,.306*s,-.08,.034,.05,.074,.035,.008);
      b.ball(hair,.284*s,.019,.11,.066,.168,.097,.011,[.12,0,s*-.17]);
      b.tube(hair,[.23*s,.015,-.18],[.41*s,-.258,-.23],.127,0,.01);
      // Half-mask with angular tips, white eyes and a glint.
      b.ball(ink,.141*s,-.036,.281,.146,.088,.035,0,[0,s*.43,s*.15]);
      b.face(ink,[.197*s,-.091,.279],[.336*s,.081,.178],[.158*s,.047,.275]);
      b.ball(white,.136*s,-.04,.311,.079,.049,.013,0,[0,s*.434,s*.215]);
      b.ball(ink,.117*s,-.039,.326,.033,.047,.014,0,[0,s*.4,s*.12]);
      b.ball(white,.11*s,-.024,.341,.011,.012,.006,0,null,small);
      b.tube(ink,[.059*s,.025,.329],[.223*s,.069,.261],.019,.009,0,6);
    }
    b.ball(ink,0,-.019,.316,.054,.022,.013);
    b.tube(ink,[-.07,-.177,.282],[.04,-.182,.29],.01,.011,0,5);
    b.tube(ink,[.035,-.182,.29],[.091,-.15,.288],.011,.004,0,5);
    for (let j=0;j<4;j++) {
      const x=(j-1.5)*.139;
      b.tube(hair,[x,.207,.191],[x-.122,.01+(j%3)*.045,.305-Math.abs(x)*.24],.119,.005,.008);
    }
    // Top hat, satin band and plume.
    b.tube(black,[0,.199,0],[0,.248,0],.494,.48,.014,26);
    b.tube(plum,[0,.248,0],[0,.262,0],.478,.475,0,26);
    b.tube(black,[0,.255,0],[0,.682,0],.306,.365,.014,22);
    b.tube(color,[0,.26,0],[0,.391,0],.325,.34,.004,22);
    b.tube(gold,[0,.393,0],[0,.414,0],.343,.347,0,22);
    b.tube(plum,[0,.678,0],[0,.7,0],.371,.37,.008,22);
    b.ball(paper,.347,.493,.105,.056,.194,.031,.009,[0,0,-.52]);
    b.tube(gold,[.235,.29,.167],[.438,.67,.124],.009,.002,0,6);
    b.box(lightGold,.206,.329,.257,.133,.133,.034,[0,.608,PI/4],.009);
    b.box(color,.223,.332,.275,.079,.079,.026,[0,.608,PI/4]);
    return b.finish();
  }

  function makeBody(color) {
    const b=new Paint();
    b.tube(black,[0,.725,0],[0,1.276,0],.202,.278,.015,12);
    b.tube(color,[0,.732,0],[0,.877,0],.227,.23,.01,12);
    b.tube(gold,[0,.848,0],[0,.877,0],.232,.237,0,12);
    b.face(paper,[-.182,1.313,.249],[.182,1.313,.249],[0,.919,.26]);
    for (const s of [-1,1]) {
      b.tube(black,[s*.132,.809,0],[s*.26,.387,-.301],.127,.034,.009,6);
      b.face(plum,[s*.253,1.273,.21],[s*.19,1.102,.226],[s*.025,.9,.266]);
      b.face(gold,[s*.23,1.247,.235],[s*.191,1.161,.236],[s*.033,.926,.264]);
      b.ball(color,s*.276,1.261,.016,.153,.092,.208,.012,[0,0,s*-.111]);
      b.ball(gold,s*.298,1.252,.023,.147,.047,.223);
      b.ball(color,s*.145,1.248,.283,.144,.091,.047,.009,[0,s*.4,s*.148]);
      b.face(color,[s*.385,1.231,-.06],[s*.449,1.577,-.192],[s*.067,1.281,-.337]);
    }
    b.ball(lightGold,0,1.239,.322,.07,.072,.045,.01);
    b.ball(color,0,1.239,.361,.038,.038,.019);
    for (let i=0;i<3;i++) b.ball(gold,0,.949+i*.081,.264,.024,.024,.013,.004,null,small);
    return b.finish();
  }

  function makeLeg(color) {
    const b=new Paint();
    b.tube(black,[0,0,0],[0,-.414,.017],.112,.085,.011);
    b.tube(plum,[0,-.368,.017],[0,-.616,-.004],.092,.074,.009);
    b.tube(color,[0,-.536,0],[0,-.586,0],.097,.093,.006);
    b.ball(ink,0,-.666,.073,.112,.093,.196,.009);
    b.box(gold,0,-.62,.157,.097,.04,.04,[.27,0,0]);
    return b.finish();
  }

  function makeArm(color,s) {
    const b=new Paint(), raised=s<0;
    const elbow=[s*.167,-.272,.116], wrist=[s*.183,raised?.016:-.387,raised?.413:.403];
    const palm=[s*.18,wrist[1]+(raised?.078:-.036),wrist[2]+.064];
    b.tube(black,[0,0,0],elbow,.103,.074,.012);
    b.ball(black,...elbow,.082,.079,.08,.009);
    const cuff=elbow.map((n,i)=>n*.24+wrist[i]*.76);
    b.tube(plum,elbow,cuff,.076,.092,.009);
    b.tube(paper,cuff,wrist,.097,.105,.009);
    b.ball(gold,cuff[0]+s*.089,cuff[1],cuff[2],.033,.032,.032,0,null,small);
    b.ball(paper,...palm,.099,.108,.083,.012);
    for (let i=0; i<3; i++) {
      b.ball(white,palm[0]+s*(.06-i*.05),palm[1]+(raised?.047:-.067),palm[2]+.043,
        .034,.055,.046,.003,null,small);
    }
    b.ball(white,palm[0]-s*.072,palm[1]+.021,palm[2]+.056,.047,.059,.039,.006);
    if (raised) {
      for (let j=-1; j<=1;j++) {
        const angle=j*.54, x=palm[0]-.154*sin(angle), y=palm[1]+.161*cos(angle), z=palm[2]+j*.017+.006;
        b.box(paper,x,y,z,.151,.231,.01,[0,0,angle],.009);
        b.box(j===0?ink:coral,x-.023*sin(angle),y+.023*cos(angle),z+.01,.068,.068,.01,[0,0,angle+PI/4]);
      }
    }
    return b.finish();
  }

  function magician(color) {
    if (!magicians.has(color)) {
      magicians.set(color,{cape:cloak(color),head:makeHead(color),chest:makeBody(color),
        leg:makeLeg(color),left:makeArm(color,1),right:makeArm(color,-1)});
    }
    const parts=magicians.get(color), root=group(), pivot=group();
    root.add(pivot);
    const cape=attach(pivot,parts.cape), head=attach(pivot,parts.head,0,1.671,.027);
    const chest=attach(pivot,parts.chest);
    const left=attach(pivot,parts.left,.303,1.228,0), right=attach(pivot,parts.right,-.303,1.228,0);
    const legs=[attach(pivot,parts.leg,-.127,.769,0),attach(pivot,parts.leg,.127,.769,0)];
    let stride=Math.random()*TAU;
    const phase=stride;
    root.tick=(t,dt,speed=0,action=0)=>{
      stride+=dt*(6+speed*9);
      const run=sin(stride)*speed, breath=sin(t*3.9+phase);
      const snap=sin(action*PI);
      pivot.position.y=.019*breath+.093*run*run;
      pivot.rotation.y=.088*run-.21*snap;
      cape.morphTargetInfluences[0]=.13+.71*speed+.09*breath;
      cape.rotation.y=.093*run;
      chest.rotation.z=.019*run;
      head.rotation.z=-.066+.023*breath+.036*run;
      head.rotation.y=-pivot.rotation.y+.056*breath;
      head.rotation.x=.044*breath+.075*snap;
      left.rotation.x=.59*run+.44*snap;
      left.rotation.z=.104+.089*breath+.51*snap;
      right.rotation.y=.154+.18*breath-.99*snap+.65*action;
      right.rotation.x=.21*run-.25*breath+.37*snap-.71*action;
      legs[0].rotation.set(.81*run,0,-.065);
      legs[1].rotation.set(-.81*run,0,.065);
    };
    root.tick(0,0);
    return root;
  }

  function faceMaterial(suit) {
    const canvas=document.createElement('canvas');
    canvas.width=256;
    canvas.height=376;
    const c=canvas.getContext('2d');
    const color=suit===1||suit===2?'#e42347':'#201c39';
    function plate(n,fill) {
      c.fillStyle=fill;
      c.beginPath();
      c.roundRect(n,n,256-2*n,376-2*n,21-n*.47);
      c.fill();
    }
    plate(0,'#1b1236');
    plate(7,'#fffef0');
    plate(16,'#ffb533');
    plate(21,'#fffef0');
    c.fillStyle=color;
    c.textAlign='center';
    c.textBaseline='middle';
    const symbol=['♠','♥','♦','♣'][suit];
    c.font='bold 221px "DejaVu Sans", sans-serif';
    c.fillText(symbol,128,199,186);
    for(let i=0;i<2;i++) {
      c.font='bold 59px Georgia, serif';
      c.fillText('A',50,59);
      c.font='36px "DejaVu Sans", sans-serif';
      c.fillText(symbol,50,104);
      c.translate(256,376);
      c.rotate(PI);
    }
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    return new T.MeshBasicMaterial({map,alphaTest:.45});
  }

  // A thin, rounded stock edge keeps a spinning ace visible even edge-on.
  const halfDepth=.008;
  const plane=new T.BufferGeometry();
  plane.setAttribute('position',new T.Float32BufferAttribute([
    -.22,-.32,halfDepth, .22,-.32,halfDepth, .22,.32,halfDepth, -.22,.32,halfDepth,
    -.22,-.32,-halfDepth, .22,-.32,-halfDepth, .22,.32,-halfDepth, -.22,.32,-halfDepth],3));
  plane.setAttribute('uv',new T.Float32BufferAttribute([
    0,0, 1,0, 1,1, 0,1, 1,0, 0,0, 0,1, 1,1],2));
  plane.setIndex([0,1,2,0,2,3,4,6,5,4,7,6]);
  const edge=(()=>{
    const rim=new Paint(),points=[];
    for(let k=0;k<4;k++){
      const x=(k===0||k===3)? .184:-.184, y=k<2?.284:-.284;
      for(let j=0;j<=3;j++){
        const a=(k+j/3)*PI/2;
        points.push([x+.036*cos(a),y+.036*sin(a)]);
      }
    }
    points.forEach((u,i)=>{
      const w=points[(i+1)%points.length];
      rim.quad(i%4===3?lightGold:gold,[...u,-halfDepth],[...w,-halfDepth],[...w,halfDepth],[...u,halfDepth],false);
    });
    return rim.finish();
  })();
  // Streamers follow the line of flight, independent of the card's spin.
  function makeTrail(color) {
    const p=[], c=[], indices=[], tint=new T.Color(color);
    function streak(x,y,w,h,start,end,shade,opacity) {
      const j=p.length/3;
      p.push(x-w,y-h,start, x+w,y+h,start, x*.56,y*.4,end);
      c.push(shade.r,shade.g,shade.b,opacity,shade.r,shade.g,shade.b,opacity,shade.r,shade.g,shade.b,0);
      indices.push(j,j+1,j+2);
    }
    streak(0,0,.31,0,.08,1.84,tint,.34);
    streak(0,0,0,.05,.09,1.68,tint,.55);
    for(const side of [-1,1]){
      const x=side*.235,length=side<0?2.05:1.53;
      streak(x,0,.07,.022,.06,length,tint,.92);
      streak(x,0,.019,.009,.06,length*.88,new T.Color(white),.95);
      streak(side*.31,0,.017,.005,.17,length*.71,tint,.75);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(c,4));
    g.setIndex(indices);
    return g;
  }
  const shine = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending});
  shine.forceSinglePass=true;
  function card(color,suitIndex=0) {
    const suit=suitIndex&3;
    if (!decks.has(suit)) decks.set(suit,faceMaterial(suit));
    if (!sparks.has(color)) sparks.set(color,makeTrail(color));
    const root=group(), paperFace=attach(root,plane,0,0,0,decks.get(suit));
    attach(paperFace,edge);
    const trail=attach(root,sparks.get(color),0,0,0,shine);
    // Local -Z is travel. Spin inside the paper plane, leaving only a narrow
    // sliver of the face visible from the thrower's and receiver's viewpoints.
    root.tick=(age,stuck=false)=>{
      const spin=suit*1.37+.46+age*31;
      paperFace.rotation.set(-PI/2-.155-.033*sin(spin),0,spin,'XYZ');
      trail.visible=!stuck;
      trail.scale.z=Math.min(1,age*10);
    };
    root.tick(0);
    return root;
  }

  window.Actors={magician,dove,card};
})(window.THREE);
