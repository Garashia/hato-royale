// CPU renderer for browsers where WebGL is unavailable. Reads the same meshes,
// skeleton transforms, wing morphs, camera, and canvas textures as the GPU path.
window.softwareRenderer = function softwareRenderer(canvas,T){
  'use strict';
  const ctx=canvas.getContext('2d',{alpha:false});
  const {max,min,round,floor,ceil}=Math;
  const cache=new WeakMap(),maps=new WeakMap(),matrix=new T.Matrix4(),vp=new T.Matrix4();
  const frustum=new T.Frustum();
  const lut=new Uint8Array(4097);
  for(let n=0;n<lut.length;n++){
    const v=n/4096;
    lut[n]=round(255*(v<.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055));
  }
  function srgb(v){return lut[clamp(round(v*4096),0,4096)]}
  function clamp(v,a,b){return max(a,min(b,v))}
  let width,height,image,pixels,depth,focal;
  function setSize(w,h){
    const k=min(1,Math.sqrt(440000/(w*h)));
    width=canvas.width=round(w*k);height=canvas.height=round(h*k);
    image=ctx.createImageData(width,height);
    pixels=new Uint32Array(image.data.buffer);
    depth=new Float32Array(width*height);
  }
  function readMap(map){
    if(!map)return null;
    if(!maps.has(map)){
      const src=map.image, w=src.width,h=src.height;
      const bytes=src.getContext('2d').getImageData(0,0,w,h).data;
      maps.set(map,{w,h,data:new Uint32Array(bytes.buffer)});
    }
    return maps.get(map);
  }
  function blend(c,d,a){
    const b=256-a;
    return (0xff000000|(((c&0xff00ff)*a+(d&0xff00ff)*b)>>>8&0xff00ff)|(((c&65280)*a+(d&65280)*b)>>>8&65280))>>>0;
  }
  function colorData(g,m){
    if(cache.has(g))return cache.get(g);
    const attr=g.attributes.color,n=g.attributes.position.count;
    const obj={colors:new Uint32Array(n),p:new Float32Array((n+4)*5),flags:new Uint8Array(n)};
    for(let i=0;i<n;i++){
      const r=attr?attr.getX(i):m.color.r,b=attr?attr.getZ(i):m.color.b,h=attr?attr.getY(i):m.color.g;
      obj.colors[i]=0xff000000|srgb(r)|(srgb(h)<<8)|(srgb(b)<<16);
    }
    cache.set(g,obj);return obj;
  }
  // The buffer uses reciprocal view depth. Interpolate u/z and v/z across a
  // triangle so runway lines, card suits and artwork stay in perspective.
  function triangle(p,i,j,k,col,texture,backFaces,alpha,fog){
    const ax=p[i],ay=p[i+1],bx=p[j],by=p[j+1],cx=p[k],cy=p[k+1];
    const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay;
    const area=ux*vy-uy*vx;
    if((!backFaces&&area>=0)||(area<.01&&area>-.01))return;
    const L=max(0,ceil(min(ax,bx,cx))),R=min(width-1,floor(max(ax,bx,cx)));
    if(R<L)return;
    const top=max(0,ceil(min(ay,by,cy))),bottom=min(height-1,floor(max(ay,by,cy)));
    if(bottom<top)return;
    const a=1/area,dx=vy*a,dy=-vx*a,ex=-uy*a,ey=ux*a;
    const az=p[i+2],bz=p[j+2]-az,cz=p[k+2]-az;
    const dd=bz*dx+cz*ex;
    let au,av,bu,bv,cu,cv,tw,th,tex;
    if(texture){
      tw=texture.w;th=texture.h;tex=texture.data;
      au=p[i+3]*az;av=p[i+4]*az;bu=p[j+3]*p[j+2]-au;bv=p[j+4]*p[j+2]-av;
      cu=p[k+3]*p[k+2]-au;cv=p[k+4]*p[k+2]-av;
    }else if(fog&&az<.05)col=blend(0xffadc7ff,col,min(174,((1/az-20)*2.1)|0));
    for(let y=top;y<=bottom;y++){
      let b=dx*(L-ax)+dy*(y-ay),c=ex*(L-ax)+ey*(y-ay),z=az+bz*b+cz*c;
      let f=y*width+L;
      for(let x=L;x<=R;x++,f++,b+=dx,c+=ex,z+=dd){
        if(b<-.000001||c<-.000001||b+c>1.000001||z<=depth[f])continue;
        let pixel=col;
        if(texture){
          const u=clamp(((au+bu*b+cu*c)*tw/z)|0,0,tw-1);
          const v=clamp(((1-(av+bv*b+cv*c)/z)*th)|0,0,th-1);
          pixel=tex[v*tw+u];
          if(pixel>>>24<110)continue;
        }
        if(alpha<256)pixels[f]=blend(pixel,pixels[f],alpha);
        else {depth[f]=z;pixels[f]=pixel}
      }
    }
  }
  // Generate a vertex along an edge crossing the near clipping plane.
  const near=.055;
  function cut(p,a,b,out){
    const za=1/p[a+2],zb=1/p[b+2];
    const t=(near-za)/(zb-za);
    for(let n=0;n<2;n++){
      p[out+n]=(p[a+n]*za*(1-t)+p[b+n]*zb*t)/near;
      p[out+n+3]=p[a+n+3]*(1-t)+p[b+n+3]*t;
    }
    p[out+2]=1/near;
    return out;
  }
  function mesh(obj,camera){
    const g=obj.geometry,m=obj.material;
    if(!m.visible||(obj.frustumCulled&&!frustum.intersectsObject(obj)))return;
    if(!obj.frustumCulled)obj.onBeforeRender(null,null,camera);
    const mat=matrix.multiplyMatrices(camera.matrixWorldInverse,obj.matrixWorld).elements;
    const source=g.attributes.position.array,uv=g.attributes.uv?.array;
    const n=g.attributes.position.count,indices=g.index?.array;
    const tex=readMap(m.map),both=m.side===T.DoubleSide;
    const alpha=m.transparent?(m.blending===T.AdditiveBlending?92:round(256*m.opacity)):256;
    const {colors,p,flags}=colorData(g,m);
    const morph=g.morphAttributes.position;
    const k0=morph?obj.morphTargetInfluences[0]:0,k1=morph?(obj.morphTargetInfluences[1]||0):0;
    const x0=width*.5-.5,y0=height*.5-.5;
    let mask=31;
    for(let i=0,k=0,j=0;i<n;i++,k+=3,j+=5){
      let x=source[k],y=source[k+1],z=source[k+2];
      if(morph){
        const u=morph[0].array,v=morph[1]?.array||source;
        x+=k0*(u[k]-x)+k1*(v[k]-x);
        y+=k0*(u[k+1]-y)+k1*(v[k+1]-y);
        z+=k0*(u[k+2]-z)+k1*(v[k+2]-z);
      }
      const d=-(mat[2]*x+mat[6]*y+mat[10]*z+mat[14])||.000001;
      const X=x0+(mat[0]*x+mat[4]*y+mat[8]*z+mat[12])*focal/d;
      const Y=y0-(mat[1]*x+mat[5]*y+mat[9]*z+mat[13])*focal/d;
      p[j]=X;p[j+1]=Y;p[j+2]=1/d;
      if(tex){p[j+3]=uv[i*2];p[j+4]=uv[i*2+1]}
      const bits=d<near?16:(X<0?1:X>=width?2:0)|(Y<0?4:Y>=height?8:0);
      flags[i]=bits;mask&=bits;
    }
    if(mask)return;
    const end=indices?indices.length:n;
    for(let k=0;k<end;k+=3){
      const i=indices?indices[k]:k,j=indices?indices[k+1]:k+1,l=indices?indices[k+2]:k+2;
      if(flags[i]&flags[j]&flags[l])continue;
      let a=5*i,b=5*j,c=5*l;
      const col=colors[i];
      if(((flags[i]|flags[j]|flags[l])&16)===0){
        triangle(p,a,b,c,col,tex,both,alpha,m.fog);continue;
      }
      const ai=flags[i]===16,bi=flags[j]===16,ci=flags[l]===16;
      // Rotate to make a the lone clipped (or lone visible) vertex.
      if(ai===bi){const t=c;c=b;b=a;a=t}
      else if(ai===ci){const t=a;a=b;b=c;c=t}
      const ab=cut(p,a,b,5*n),ac=cut(p,a,c,5*n+5);
      if(flags[a/5]===16){
        triangle(p,ab,b,c,col,tex,both,alpha,m.fog);
        triangle(p,ab,c,ac,col,tex,both,alpha,m.fog);
      }else triangle(p,a,ab,ac,col,tex,both,alpha,m.fog);
    }
  }
  function render(scene,camera){
    camera.updateMatrixWorld();scene.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    focal=height*camera.projectionMatrix.elements[5]/2;
    depth.fill(0);pixels.fill(0xffadc7ff);
    const transparent=[];
    scene.traverseVisible(obj=>{
      if(!obj.isMesh)return;
      if(obj.material.transparent)transparent.push(obj);else mesh(obj,camera);
    });
    for(const obj of transparent)mesh(obj,camera);
    ctx.putImageData(image,0,0);
  }
  return {render,setSize};
};
