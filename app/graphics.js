'use strict';
const fs=require('fs'),path=require('path');
const {groups,byGroup}=require('./logos');
const {screen}=require('./ui');

function buttonVisible(main,id,positioning){
 return main.sharedButtons.includes(id)||main.positionButtons.includes(id)===positioning;
}

// BMW handles focus, hit testing, scrolling and knob input. No frame timer.
function graphics(ctx,edit){
 const ui=ctx.ui,page=screen(edit),history=[];
 const mainScreen=ctx.spec.screens.find(s=>s.name==='MAIN');
 const switchable=mainScreen.buttons.map(b=>b[0]).filter(id=>!mainScreen.sharedButtons.includes(id));
 const children=ctx.spec.screens.filter(s=>s.name!=='MAIN').map(s=>s.name);
 const stats={mode:'RHMI/PNG',uploads:0,failures:0,ms:0,error:'',actions:0};
 let current=null,pending=null,transition=null,scheduled=null,busy=false,closed=false;
 let lastKey='',retryCount=0,epoch=0,barMode=false;
 async function setBar(positioning){
  // The XML already starts in normal mode. Only switch on entry and exit.
  // Keep Save and Undo reachable even if RHMI rejects a property change.
  barMode=null;
  const results=await Promise.all(switchable.map(id=>{
   const on=buttonVisible(mainScreen,id,positioning);
   const change=Promise.resolve().then(()=>ui.comp(id).setProperty('Visible',on?1:0,'UInt'));
   return ui._try('visible '+id,change.then(()=>true));
  }));
  const failed=results.findIndex(ok=>ok!==true);
  if(failed>=0)throw Error('RHMI visibility failed: '+switchable[failed]);
  barMode=positioning;
 }
 function visible(){
  return children.find(n=>ui.isVisible(n))||(ui.isVisible('MAIN')?'MAIN':null);
 }
 function focused(){
  return !closed&&current&&current===visible()&&ui.hasFocus(current)&&!pending;
 }
 function log(event){
  const v=edit.view();
  const entry=Object.assign({time:Date.now(),event,screen:current,slotMode:v.slot,
   slot:v.info.sz&&v.info.sz.slot,target:v.info.target,output:v.info.mode},stats);
  ctx.log.info('LOGOLAB_DISPLAY '+JSON.stringify(entry));
  history.push(entry);if(history.length>20)history.shift();
  try{
   const file=path.join(ctx.dataDir,'graphics-diagnostics.json');
   fs.writeFileSync(file+'.tmp',JSON.stringify(history));fs.renameSync(file+'.tmp',file);
  }catch(e){ctx.log.warn('LOGOLAB_DISPLAY '+e);}
 }
 function changed(delay){
  if(closed||busy||scheduled||!focused())return;
  scheduled=setTimeout(draw,delay||25);
 }
 function invalidate(){
  epoch++;lastKey='';retryCount=0;
  if(scheduled){clearTimeout(scheduled);scheduled=null;}
  changed();
 }
 function diagnostic(v){
  const slot=v.info.sz?'0x'+v.info.sz.slot.toString(16):'---';
  return Promise.all([
   ui.text('MODE','BMW RHMI / PNG    |    '+ctx.spec.version),
   ui.text('PNG_STATUS','PNG    '+stats.uploads+' OK    /    '+stats.failures+' ERR    /    '+stats.ms+' ms'),
   ui.text('PANEL_STATUS',(v.info.target||'—').toUpperCase()+'    '+slot+'    /    '+v.info.mode),
   ui.text('LAST_ERROR',stats.error?'Error    '+stats.error.slice(0,90):'OK')
  ]);
 }
 function key(v){
  return JSON.stringify([current,v.positioning,v.item.id,v.group,v.enabled,v.dirty,v.step,v.warning,v.moving,
   v.slot,v.info.target,v.info.sz,v.info.mode,v.pos.x,v.pos.y]);
 }
 async function draw(){
  scheduled=null;
  if(!focused()||busy)return;
  const name=current,stamp=epoch,v=edit.view(),id=key(v);
  if(lastKey===id&&(name!=='MAIN'||barMode===v.positioning))return;
  if(!['MAIN','DIAG','SLOTS'].includes(name))return;
  busy=true;
  const start=Date.now();
  try{
   if(name==='DIAG')await diagnostic(v);
   else if(name==='SLOTS')await ui.text('SLOT_STATUS','Выбрано — '+(v.slot==='auto'?'Авто':'0x'+v.slot)+
    (v.moving?'   /   Настройка на стоянке':v.enabled?'   /   '+v.info.mode:'   /   Показ выключен'));
   else{
    if(barMode!==v.positioning){
     await setBar(v.positioning);
     if(stamp!==epoch||!focused()||id!==key(edit.view()))return;
    }
    const cv=page.render();
    // Keep the bottom of the scalable cell clear of the BMW action bar.
    cv.d.fill(0,514*cv.w*4);
    if(await ui.image(name+'_GFX',cv)===false)throw Error('PNG rejected by RHMI');
    stats.uploads++;stats.ms=Date.now()-start;
   }
   if(stamp===epoch){lastKey=id;retryCount=0;}
   if(stats.uploads===1||name==='DIAG')log('shown');
  }catch(e){
   stats.failures++;stats.error=String(e).slice(0,160);
   if(stamp===epoch)retryCount++;
   log('failed');
  }finally{
   busy=false;
   // Collapse rapid adjustments into the latest state. Never poll a static page.
   if(stamp!==epoch||id!==key(edit.view()))changed();
   else if(retryCount>0&&retryCount<=2)changed(600*retryCount);
  }
 }
 function sync(){
  if(closed)return;
  const next=visible();
  if(pending&&next!==pending)return;
  clearTimeout(transition);pending=null;
  if(current===next)return;
  const old=current;current=next;
  if(!next)edit.visible(false);
  else if(!old)edit.visible(true);
  invalidate();
  if(!next)log('hidden');
 }
 function navigate(target){
  const from=current;
  pending=target;
  clearTimeout(transition);
  transition=setTimeout(()=>{
   pending=null;sync();
   if(current===from){
    stats.error='RHMI navigation timeout';log('timeout');invalidate();
   }
  },4000);
  return target==='MAIN'?ui.close(from):ui.open(target);
 }
 function bind(name,id,fn){
  ui.onClick(id,()=>{
   if(!focused()||current!==name)return;
   stats.actions++;
   return fn(edit.view());
  });
 }
 const main=(id,fn)=>bind('MAIN',id,v=>{
  // Ignore queued actions from the previous button layout.
  if(buttonVisible(mainScreen,id,v.positioning))return fn(v);
 });
 main('SERIES_OPEN',()=>navigate('SERIES'));
 main('LOGO_OPEN',v=>navigate('LOGOS_'+v.group));
 main('DIAG_OPEN',()=>navigate('DIAG'));
 main('SLOT_OPEN',()=>navigate('SLOTS'));
 for(const mode of ['auto','105','103']){
  bind('SLOTS','SLOT_'+mode.toUpperCase(),()=>{edit.apply('slot-'+mode);return navigate('MAIN');});
 }
 bind('SLOTS','SLOT_BACK',()=>navigate('MAIN'));
 main('SAVE',()=>edit.apply('save'));
 main('UNDO',v=>edit.apply(v.positioning?'back':'undo'));
 main('TOGGLE',()=>edit.apply('toggle'));
 main('POSITION_OPEN',()=>edit.apply('position'));
 mainScreen.positionButtons.forEach(id=>main(id,()=>edit.apply(id.toLowerCase())));
 groups.forEach((_,g)=>{
  bind('SERIES','GROUP_'+g,()=>{edit.apply('series-'+g);return navigate('MAIN');});
  byGroup[g].forEach(a=>bind('LOGOS_'+g,'LOGO_'+a.id.toUpperCase(),v=>{
   if(v.group===g)edit.apply('logo'+a.id);
   return navigate('MAIN');
  }));
 });
 bind('DIAG','DIAG_BACK',()=>navigate('MAIN'));
 bind('DIAG','RETRY',()=>{ui._invalidate();return navigate('MAIN');});
 ui.onVisible(sync);
 ui.onFocus((name,on)=>{
  if(on&&name===current){
   // A BMW popup can release the image handle even for an unchanged page.
   ui._invalidate();invalidate();
  }
 });
 sync();
 return {changed,stats,close(){closed=true;clearTimeout(transition);clearTimeout(scheduled);}};
}
module.exports={graphics,buttonVisible};
