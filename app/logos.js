'use strict';
const fs=require('fs'),path=require('path'),zlib=require('zlib');
const all=require('./logos.json'), groups=['Drive','ALPINA','M Performance','BMW M','BMW X и Z','Особые серии'];
const byGroup=groups.map((_,g)=>all.filter(i=>i.group===g));
const cache=new Map();
function paeth(a,b,c){
 const x=Math.abs(b-c),y=Math.abs(a-c),z=Math.abs(a+b-c-c);
 return x<=y&&x<=z?a:y<=z?b:c;
}
// The local catalog is hash-checked at build time. Its PNGs are non-interlaced RGBA8.
function decode(item){
 if(cache.has(item.id))return cache.get(item.id);
 const bytes=Buffer.from(item.png,'base64'),w=item.w,h=item.h,stride=w*4,chunks=[];
 if(bytes.readUInt32BE(16)!==w||bytes.readUInt32BE(20)!==h||w>448||h>200)throw Error('PNG size');
 for(let i=8;i<bytes.length;){
  const n=bytes.readUInt32BE(i);
  if(bytes.toString('ascii',i+4,i+8)==='IDAT')chunks.push(bytes.slice(i+8,i+8+n));
  i+=n+12;
 }
 const buf=zlib.inflateSync(Buffer.concat(chunks)),rgba=Buffer.alloc(stride*h);
 if(buf.length!==(stride+1)*h)throw Error('PNG length');
 let src=0,dst=0;
 for(let y=0;y<h;y++){
  const mode=buf[src++];if(mode>4)throw Error('PNG filter');
  for(let x=0;x<stride;x++){
   const a=x<4?0:rgba[dst-4],b=y?rgba[dst-stride]:0,c=x<4||!y?0:rgba[dst-stride-4];
   const q=mode===0?0:mode===1?a:mode===2?b:mode===3?(a+b)>>1:paeth(a,b,c);
   rgba[dst++]=buf[src++]+q;
  }
 }
 if(cache.size>=9)cache.delete(cache.keys().next().value);
 cache.set(item.id,rgba);return rgba;
}
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function position(item,w,h,pos){
 const cx=Math.round((w-item.w)/2);
 const dx=pos&&Number.isSafeInteger(pos.dx)?pos.dx:0,top=pos&&Number.isSafeInteger(pos.y)?pos.y:127;
 const x=clamp(cx+dx,0,w-item.w);
 return {x,y:clamp(top,0,h-item.h),dx:x-cx};
}
function prefs(dir){
 const file=path.join(dir,'logo-v1.json');
 let saved={};
 try{saved=JSON.parse(fs.readFileSync(file,'utf8'))||{};}catch(e){}
 const chosen=all.find(i=>i.id===saved.id);
 const state={id:(chosen||all[0]).id,enabled:!!chosen&&saved.enabled===true,places:{}};
 state.slot=['105','103'].includes(saved.slot)?saved.slot:'auto';
 for(const item of all){
  const p=saved.places&&saved.places[item.id];
  if(p&&Number.isSafeInteger(p.dx)&&Number.isSafeInteger(p.y))state.places[item.id]={dx:p.dx,y:p.y};
 }
 return {get:()=>JSON.parse(JSON.stringify(state)),save(s){
  const next=JSON.stringify(s);
  fs.writeFileSync(file+'.tmp',next);fs.renameSync(file+'.tmp',file);
  Object.assign(state,JSON.parse(next));
 }};
}
module.exports={all,groups,byGroup,position,prefs,decode,clamp};
