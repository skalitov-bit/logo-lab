'use strict';
const {binding}=require('./kombi-slot');
const {ensureDefault,Service,INSTALL}=require('./slot105-trial');
const {monotonicMs}=require('./ring-pulse');

// Follow any working SpeedCAM assignment first. Only the shared service
// changes PANEL and owns the saved slot. Never replace a live 103 with 105.
function candidate(text,hello){
 const rows=String(text).split(/\r?\n/).map(x=>x.trim());
 const panels=rows.filter(s=>/^target panel:/i.test(s));
 if(panels.length!==1||rows.filter(s=>/^target hud:/i.test(s)).length!==1)return '';
 const size=/(?:^|,)panel:(\d+)x(\d+)(?:,|$)/i.exec(String(hello));
 if(!size||+size[1]<448||+size[2]<200||+size[1]>4096||+size[2]>2160||
    panels[0].indexOf(' '+size[1]+'x'+size[2]+':')<0)return '';
 const primary=binding(text),alt=binding(text,'slot103'),{panel,hud}=primary;
 if(!panel||!hud||hud.scene===0x010004f1||!/^idle\b/i.test(panel.state))return '';
 if(primary.verified||alt.verified)return '';
 const stock=panel.slot===0x203;
 if(!stock&&(panel.slot!==0x105||panel.scene!==0x010004f1||primary.conflict))return '';
 if(stock&&primary.free)return 'try';
 if(!primary.unavailable||!alt.free)return '';
 return stock?'try103':'swap103';
}
function autoSlot(cr,options,view,report){
 const now=options.now||monotonicMs;
 const parked=options.parked||(()=>false);
 let current=null,closed=false,seen=false,attempted=false,since=0,choice='',last='',failure='';
 function reset(){choice='';since=0;}
 function interrupt(){
  reset();
  if(current){current.cancelled=true;current.service.close();}
 }
 function enabled(on){
  interrupt();attempted=false;failure='';seen=on&&!!view().sz;
  if(!view().sz)report(on?'Ожидание слота':'Показ выключен');
 }
 function bound(){
  reset();failure='';
  if(!current&&view().enabled){seen=true;attempted=false;}
 }
 async function start(){
  const service=options.service?options.service():new Service();
  const job=current={service,cancelled:false};
  const active=()=>!closed&&!job.cancelled&&view().enabled&&parked();
  const adapter={
   cr,kombiTarget:'slot105',setKombiTarget(target){this.kombiTarget=target;},
   get slotVerified(){
    const sz=view().sz;
    return !!(cr.ready&&cr.backend==='id7'&&sz&&sz.slot===(this.kombiTarget==='slot103'?0x103:0x105));
   },
   // ensureDefault uses "map" for the actual visible KOMBI image reference.
   get layers(){return {map:view().ref};}
  };
  const guarded={
   async send(cmd){
    if(cmd==='try'||cmd==='try103'||cmd==='swap103'||cmd==='swap105'){
     if(!active()||!cr.ready||cr.backend!=='id7'||cmd!==candidate(last,cr.targets)||
        (seen&&cmd!=='swap103'))throw Error('Слот изменился');
     attempted=true;
    }
    if(cmd==='keep'&&(!active()||!adapter.slotVerified||!view().ref))throw Error('Нет подтверждения');
    return service.send(cmd);
   },
   close(){service.close();}
  };
  try{
   report('Проверка слота');
   // The service persists 'kept103' after verification. Logo Lab deliberately
   // has no second preference that could disagree with SpeedCAM on reboot.
   await ensureDefault(adapter,active,guarded,options.sleep,()=>undefined);
   if(view().sz){seen=true;attempted=false;}
  }catch(e){
   if(!closed&&!job.cancelled){
    failure=e.message===INSTALL?'Нужен Cluster Service 0.1.1':
     attempted?'Слот не подтверждён':'Ожидание свободного слота';
    if(options.log)options.log(e.message);
   }
  }finally{
   current=null;reset();
   if(!closed&&!view().sz)report(!view().enabled?'Показ выключен':failure||'Ожидание слота');
  }
 }
 function observe(text){
  last=text;
  if(closed||current)return;
  if(!view().enabled){reset();report('Показ выключен');return;}
  if(attempted){report(failure||'Ожидание слота');return;}
  const next=candidate(text,cr.targets);
  // A return to stock after a confirmed slot can be a manual MAP/PANEL
  // selection. Do not take it back during the same session.
  if(!next||(seen&&next!=='swap103')){
   reset();report(seen?'Ожидание SpeedCAM':'Нет свободного слота');return;
  }
  if(!parked()){reset();report('Ожидание остановки и данных скорости');return;}
  if(choice!==next){choice=next;since=now();report(failure||'Ожидание SpeedCAM');return;}
  // Give SpeedCAM first access during simultaneous startup. Require stable
  // status across independent polls and a fresh zero-speed reading.
  if(now()-since>=6000)return start();
 }
 return {observe,enabled,bound,interrupt,disconnected(){last='';reset();},close(){closed=true;interrupt();}};
}
module.exports={autoSlot,candidate};
