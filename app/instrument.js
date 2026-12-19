'use strict';
// DKOMBI4 M_GmbH_Init foregrounds. This module is used only by the central display.
// The PNG preview caches one transparent bitmap at the current panel size.
const png=require('./kit/png');
const textures=require('./m-scales.json');

// Integrate the area of each source pixel, including fractional edge coverage.
// The source's luminance retains the shading of both the rim and the tick marks.
function coverage(img,scale,w,h,pad){
 const out=new Float32Array(w*h),d=img.data;
 for(let y=0;y<img.h;y++){
  const t=pad+y*scale,b=t+scale;
  for(let x=0;x<img.w;x++){
   const j=(y*img.w+x)*4;
   if(!d[j+3])continue;
   const intensity=d[j+3]*(.4+.6*d[j+1]/255);
   const l=pad+x*scale,r=l+scale;
   for(let dy=Math.floor(t);dy<b;dy++){
    const weight=intensity*(Math.min(b,dy+1)-Math.max(t,dy));
    for(let dx=Math.floor(l);dx<r;dx++)
     out[dy*w+dx]+=weight*(Math.min(r,dx+1)-Math.max(l,dx));
   }
  }
 }
 return out;
}

// Separable bloom from the actual silhouette. No synthetic ticks or needles.
function blur(src,w,h,r){
 const tmp=new Float32Array(src.length),dst=new Float32Array(src.length),div=2*r+1;
 for(let y=0;y<h;y++){
  let sum=0;
  for(let x=-r;x<w;x++){
   if(x+r<w)sum+=src[y*w+x+r];
   if(x>r)sum-=src[y*w+x-r-1];
   if(x>=0)tmp[y*w+x]=sum/div;
  }
 }
 for(let x=0;x<w;x++){
  let sum=0;
  for(let y=-r;y<h;y++){
   if(y+r<h)sum+=tmp[(y+r)*w+x];
   if(y>r)sum-=tmp[(y-r-1)*w+x];
   if(y>=0)dst[y*w+x]=sum/div;
  }
 }
 return dst;
}
function instrument(c,w,h,detail){
 const scale=detail?Math.min(w/1920,h/720):Math.min((w-270)/1552,(h-36)/629);
 const radius=detail?4:2,pad=radius*3+1;
 const mx=detail?Math.round((w-scale*1820)/2):12;
 const my=detail?Math.round((h-scale*628)/2):Math.round((h-scale*629)/2);
 for(const right of [false,true]){
  const img=png.decode(Buffer.from(right?textures.tach:textures.kmh,'base64'));
  const width=Math.ceil(img.w*scale)+2*pad,height=Math.ceil(img.h*scale)+2*pad;
  const mask=coverage(img,scale,width,height,pad);
  const glow=blur(blur(mask,width,height,radius),width,height,radius);
  // Paint adjacent pixels with the same opacity as a single span.
  for(let y=0;y<height;y++){
   let start=0,prev=0;
   for(let x=0;x<=width;x++){
    let alpha=0;
    if(x<width){
     const idx=y*width+x;
     const a=mask[idx]*(detail?1.13:1.55);
     const value=a+glow[idx]*(1-Math.min(1,a/255))*.59;
     const quantum=value<64?5:3;
     alpha=Math.min(255,Math.round(value/quantum)*quantum);
    }
    if(alpha===prev)continue;
    if(prev){
     const left=right?w-mx+pad-x:mx-pad+start;
     c.fillRect(left,my-pad+y,x-start,1,[157,211,255,prev]);
    }
    start=x;prev=alpha;
   }
  }
 }
}
module.exports={instrument};
