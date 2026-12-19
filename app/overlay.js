'use strict';
const {ClusterRender}=require('./cluster_render_client');
const {autoSlot,inspect}=require('./auto-slot');
const {position,decode,clamp}=require('./logos');
// One permanent, transparent surface. Its ref survives logo changes and positioning.
// The alert, its plate and its blinking ring belong to SpeedCAM, never to this client.
const W=448,H=200;
function panel(text,hello){
 const info=inspect(text,hello,'auto');
 return info&&info.selected.sz||null;
}
function overlay(update,client,options={}){
 const cr=client||new ClusterRender('speedcam_logo_lab');
 let choice='auto',target=null,shown=false;
 let sz=null,ref=0,mode='Подключение',wanted=null,frameKey='',lastRead=0,box=null,closing=false;
 function report(str){if(str!==mode){mode=str;update();}}
 function remove(){
  if(ref)cr.drop(ref);
  ref=0;frameKey='';box=null;shown=false;
 }
 function apply(){
  if(!wanted||!sz||!cr.ready){remove();return;}
  const a=wanted.item,p=position(a,sz.w,sz.h,wanted.pos);
  const x=clamp(p.x-Math.floor((W-a.w)/2),0,sz.w-W),y=clamp(p.y-Math.floor((H-a.h)/2),0,sz.h-H);
  const ox=p.x-x,oy=p.y-y,key=[a.id,ox,oy].join('/');
  let frame;
  if(frameKey!==key){
   const raw=decode(a);
   frame=Buffer.alloc(W*H*4);
   for(let j=0;j<a.h;j++)raw.copy(frame,((j+oy)*W+ox)*4,j*a.w*4,(j+1)*a.w*4);
  }
  if(!ref){
   ref=cr.image({target,klass:'overlay',z:10,exclusive:false,contend:false,yield:true,
    guide_hold:false,visible:true,opacity:1,x,y,w:W,h:H,iw:W,ih:H,sampling:'bilinear'});
   if(!ref){report('Ошибка создания слоя');return;}
   report('Ожидание вывода');
  }else if(!box||box.x!==x||box.y!==y)cr.set(ref,{x,y});
  box={x,y};
  if(frame){
   if(!cr.pixels(ref,null,frame)){remove();report('Ошибка изображения');return;}
   frameKey=key;
  }
 }
 function invalidate(s){sz=null;target=null;remove();report(s);update();}
 const auto=autoSlot(cr,options,()=>({sz,ref,shown,enabled:!!wanted}),report);
 function check(){
  if(closing||!cr.ready)return;
  if(cr.backend!=='id7')return invalidate('Нужен iDrive 7');
  if(lastRead&&Date.now()-lastRead>10500)invalidate('Нет ответа PANEL');
  cr.status();
 }
 cr.on('ready',()=>{lastRead=Date.now();check();});
 cr.on('disconnected',()=>{auto.disconnected();invalidate('Нет связи с cluster-render');});
 cr.on('status',text=>{
  if(!cr.ready||closing||cr.backend!=='id7')return;
  lastRead=Date.now();
  const info=inspect(text,cr.targets,choice),next=info&&info.selected.sz||null;
  const route=next?info.selected.target:null;
  const fresh=route!==target||next&&(!sz||sz.w!==next.w||sz.h!==next.h||sz.slot!==next.slot);
  if(fresh&&sz)remove();
  sz=next;target=route;
  apply();auto.observe(info);if(fresh)update();
 });
 cr.on('layer',(id,state)=>{
  if(!ref||id!==ref)return;
  shown=state==='shown';
  if(state==='error')auto.interrupt();
  report(({shown:'Вывод подтверждён',waiting:'Ожидание',suspended:'Пауза BMW',hidden:'Скрыто',stalled:'Нет обновления',error:'Ошибка слоя'})[state]||'Ожидание');
 });
 cr.on('refused',(op,id)=>{if(!id||id===ref){auto.interrupt();report('Отказ рендерера');}});
 const timer=setInterval(check,3500);
 cr.connect();
 return {info:()=>({sz,mode,ref,target,choice}),interrupt:auto.interrupt,show(item,pos,slot='auto'){
  const wasEnabled=!!wanted;
  const changed=choice!==slot;
  if(changed){choice=slot;sz=null;target=null;remove();}
  wanted=item?{item,pos}:null;
  if(changed||wasEnabled!==!!wanted){
   auto.changed(wasEnabled);
   report(wanted?'Ожидание слота':'Показ выключен');
   if(changed)check();
  }
  apply();
 },close(){closing=true;auto.close();clearInterval(timer);remove();cr.close();}};
}
module.exports={overlay,panel};

