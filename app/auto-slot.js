'use strict';
const {binding}=require('./kombi-slot');
const {Service,BUSY,INSTALL}=require('./slot105-trial');
const {monotonicMs}=require('./ring-pulse');
const F1=0x010004f1,F8=0x010004f8;

// Never infer ownership from a slot number alone. Match the precise target,
// scene, dimensions and mapped content reported by this renderer.
function inspect(text,hello,choice){
 const lines=String(text).split(/\r?\n/).map(x=>x.trim());
 const routes={};
 for(const name of ['panel','hud','sail']){
  const rows=lines.filter(x=>x.startsWith('target '+name+':'));
  if(!rows.length&&name==='sail')continue;
  const m=rows.length===1&&/^target \w+: slot (0x[\da-f]+) scene (0x[\da-f]+) (\d+)x(\d+): (.+)$/i.exec(rows[0]);
  if(!m)return null;
  const w=+m[3],h=+m[4];
  if(name!=='hud'&&(w<448||w>4096||h<200||h>2160||
     String(hello).split(',').filter(s=>s===name+':'+w+'x'+h).length!==1))return null;
  routes[name]={slot:+m[1],scene:+m[2],w,h,state:m[5]};
 }
 const {panel,hud,sail}=routes,stock=panel.slot===0x203;
 if(hud.scene===F1||hud.scene===F8||(!stock&&(![0x103,0x105].includes(panel.slot)||panel.scene!==F1)))return null;
 if(stock&&panel.scene===F1)return null;
 if(sail&&(![0x103,0x105].includes(sail.slot)||sail.slot===panel.slot||sail.scene!==(stock?F1:F8)))return null;
 function slot(id){
  const b=binding(text,'slot'+id.toString(16));
  const target=sail&&sail.slot===id?'sail':panel.slot===id?'panel':null;
  const t=routes[target];
  if(t&&b.reported){
   const entries=lines.filter(x=>/^slot 0x/i.test(x)&&Number(x.split(/\s+/)[1])===id);
   const mapped=entries[0].split(':').slice(1).join(':').trim().split(',');
   const own=mapped.every(entry=>{
    const row=/^(0x[\da-f]+) class (\d+) map (\d+)$/i.exec(entry.trim());
    return row&&(+row[3]===0||(+row[1]===t.scene&&+row[2]===0));
   });
   if(b.free||own)return {id,target,sz:{w:t.w,h:t.h,slot:id}};
  }
  return {id,free:b.free,unavailable:b.unavailable};
 }
 const a=slot(0x105),b=slot(0x103);
 const selected=choice==='103'?b:choice==='105'||a.target||!a.unavailable?a:b;
 const idle=t=>!t||/^idle\b/.test(t.state);
 return {selected,sail,quiet:idle(panel)&&idle(hud)&&idle(sail)&&
  lines.filter(x=>x.startsWith('target map:')).every(x=>/:\s*idle\b/.test(x))};
}
function autoSlot(cr,options,view,report){
 const now=options.now||monotonicMs,parked=options.parked||(()=>false);
 const sleep=options.sleep||(ms=>new Promise(r=>setTimeout(r,ms)));
 let job=null,closed=false,key='',since=0,latest=null,confirmed=0,failed='',serial=0,release=false;
 function reset(){key='';since=0;}
 function interrupt(){
  reset();
  if(job){failed=job.signature;job.cancelled=true;job.service.close();}
 }
 function changed(wasEnabled){
  if(wasEnabled&&!view().enabled)release=true;
  if(view().enabled)release=false;
  interrupt();confirmed=0;failed='';
 }
 function disconnected(){reset();latest=null;confirmed=0;}
 async function start(id,signature){
  const service=options.service?options.service():new Service();
  const task=job={service,signature};let trial=false;
  const active=()=>!closed&&!task.cancelled&&parked()&&view().enabled===!!id;
  const expected=id===0x105?'kept':'kept103';
  try{
   const state=await service.send('logostatus');
   if(state==='trial'||!active()||!latest||!cr.ready)return;
   if(!id){
    if(!latest.quiet)return;
    if(state!=='stock')await service.send('logooff');
    release=false;
    return;
   }
   const sel=latest.selected;
   if(sel.id!==id||(!sel.target&&(!sel.free||!latest.quiet)))return;
   if(sel.target==='panel'&&latest.sail&&!latest.quiet)return;
   if(state===expected&&sel.target){confirmed=id;return;}
   if(!sel.target)report('Настройка 0x'+id.toString(16));
   const reply=await service.send('logo'+id.toString(16));
   trial=reply==='trial';
   if(!trial&&reply!==expected)throw Error('Сервис не подтвердил слот');
   let verified=0;
   for(let i=0;i<42&&active();i++){
    if(cr.ready)cr.status();
    await sleep(300);
    if(!active())return;
    if(!cr.ready||!latest||!view().sz||view().sz.slot!==id||!view().ref||!view().shown){
     verified=0;
     if(latest&&latest.selected.id!==id)break;
     continue;
    }
    if(verified&&serial!==verified){
     if(trial&&await service.send('keep')!==expected)throw Error('Слот не сохранён');
     trial=false;confirmed=id;return;
    }
    verified=serial;
   }
   if(active())throw Error('Слот не подтверждён');
  }catch(e){
   if(!task.cancelled&&!closed){
    if(e.message!==BUSY)failed=signature;
    report(e.message===BUSY?'Сервис занят':e.message===INSTALL?'Нужен Cluster Service 0.1.2':'Слот не подтверждён');
    if(options.log)options.log(e.message);
   }
  }finally{
   if(trial&&!task.cancelled){
    failed=signature;
    try{await service.send('revert');}catch(e){if(options.log)options.log(e.message);}
   }
   service.close();job=null;reset();
  }
 }
 function observe(info){
  latest=info;serial++;
  if(closed||job)return;
  if(!info){reset();report('Нет подтверждения слота');return;}
  const on=view().enabled,sel=info.selected,id=on?sel.id:0;
  if(!on){
   report('Показ выключен');
   if(!info.sail&&!release){reset();return;}
  }else if(sel.target){
   if(sel.target==='sail'||confirmed===id){reset();confirmed=id;return;}
  }else if(!sel.free){
   reset();report('0x'+id.toString(16)+' недоступен');return;
  }
  const signature=String(id)+'/'+(sel.target||'new');
  if(failed===signature){reset();return;}
  if(!parked()||(!on||!sel.target||info.sail)&&!info.quiet){
   reset();if(on&&!sel.target)report(!parked()?'Ожидание остановки':'Ожидание свободного слоя');return;
  }
  if(key!==signature){key=signature;since=now();if(on&&!sel.target)report('Проверка 0x'+id.toString(16));return;}
  if(now()-since>=6000)return start(id,signature);
 }
 return {observe,changed,interrupt,disconnected,close(){closed=true;interrupt();}};
}
module.exports={autoSlot,inspect};
