'use strict';
const fs=require('fs'),path=require('path');
const {groups,byGroup}=require('./logos');
const {screen}=require('./ui');

// BMW handles focus, hit testing, scrolling and knob input. No frame timer.
function graphics(ctx,edit){
 const ui=ctx.ui,page=screen(edit),history=[];
 const children=ctx.spec.screens.filter(s=>s.name!=='MAIN').map(s=>s.name);
 const stats={mode:'RHMI/PNG',uploads:0,failures:0,ms:0,error:'',actions:0};
 let current=null,pending=null,transition=null,scheduled=null,busy=false,closed=false;
 let lastKey='',retryCount=0,epoch=0;
 function visible(){
  return children.find(n=>ui.isVisible(n))||(ui.isVisible('MAIN')?'MAIN':null);
 }
 function focused(){
  return !closed&&current&&current===visible()&&ui.hasFocus(current)&&!pending;
 }
 function log(event){
  const entry=Object.assign({time:Date.now(),event,screen:current},stats);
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
   ui.text('PANEL_STATUS','PANEL    '+slot+'    /    RHMI actions    '+stats.actions),
   ui.text('LAST_ERROR',stats.error?'Error    '+stats.error.slice(0,90):'OK')
  ]);
 }
 function key(v){
  return JSON.stringify([current,v.item.id,v.group,v.enabled,v.dirty,v.step,v.warning,v.moving,
   v.info.sz,v.info.mode,v.pos.x,v.pos.y]);
 }
 async function draw(){
  scheduled=null;
  if(!focused()||busy)return;
  const name=current,stamp=epoch,v=edit.view(),id=key(v);
  if(lastKey===id)return;
  if(!['MAIN','POSITION','DIAG'].includes(name))return;
  busy=true;
  const start=Date.now();
  try{
   if(name==='DIAG')await diagnostic(v);
   else{
    const cv=page.render(name);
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
  else{
   if(!old)edit.visible(true);
   // Native Back and the explicit cancel buttons must behave identically.
   if(old==='POSITION'&&edit.view().positioning)edit.apply('back');
  }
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
    if(target==='POSITION'&&edit.view().positioning)edit.apply('back');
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
 const main=(id,fn)=>bind('MAIN',id,fn);
 main('SERIES_OPEN',()=>navigate('SERIES'));
 main('LOGO_OPEN',v=>navigate('LOGOS_'+v.group));
 main('DIAG_OPEN',()=>navigate('DIAG'));
 main('SAVE',()=>edit.apply('save'));
 main('UNDO',()=>edit.apply('undo'));
 main('TOGGLE',()=>edit.apply('toggle'));
 main('POSITION_OPEN',()=>{
  edit.apply('position');
  if(edit.view().positioning)return navigate('POSITION');
 });
 groups.forEach((_,g)=>{
  bind('SERIES','GROUP_'+g,()=>{edit.apply('series-'+g);return navigate('MAIN');});
  byGroup[g].forEach(a=>bind('LOGOS_'+g,'LOGO_'+a.id.toUpperCase(),v=>{
   if(v.group===g)edit.apply('logo'+a.id);
   return navigate('MAIN');
  }));
 });
 for(const key of ['left','right','up','down','step','center']){
  bind('POSITION',key.toUpperCase(),v=>{if(v.positioning)edit.apply(key);});
 }
 bind('POSITION','POS_CANCEL',()=>navigate('MAIN'));
 bind('POSITION','POS_SAVE',v=>{
  if(v.positioning)edit.apply('save');
  if(!edit.view().positioning)return navigate('MAIN');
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
module.exports={graphics};
