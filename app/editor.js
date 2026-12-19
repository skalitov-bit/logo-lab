'use strict';
const {all,byGroup,groups,position}=require('./logos');
function editor(store,output,refresh){
 let beforePosition=null,draft=store.get(),group,step=5,warning='',visible=false,moving=false,dirty=false;
 const item=()=>all.find(a=>a.id===draft.id);
 const size=()=>output.info().sz||{w:1920,h:720};
 function pos(){return position(item(),size().w,size().h,draft.places[draft.id]);}
 function update(){output.show(draft.enabled?item():null,pos(),draft.slot);refresh();}
 function reset(){
  beforePosition=null;draft=store.get();group=item().group;
  dirty=false;warning='';update();
 }
 function edit(){dirty=true;warning='';update();}
 function save(on){
  const next=Object.assign({},draft,{enabled:on});
  try{store.save(next);}catch(e){warning='Ошибка записи';refresh();return;}
  draft=next;beforePosition=null;dirty=false;warning='Сохранено';update();
 }
 function apply(key){
  if(!visible)return;
  // Keep the option to hide the logo while motion locks all other edits.
  if(moving&&!(key==='toggle'&&draft.enabled)){warning='Настройка на стоянке';refresh();return;}
  if(['slot-auto','slot-105','slot-103'].includes(key)){
   if(beforePosition)return;
   const slot=key.slice(5);
   // A route change must not commit an unrelated preview or position draft.
   try{store.save(Object.assign(store.get(),{slot}));}
   catch(e){warning='Ошибка записи';refresh();return;}
   draft.slot=slot;warning='Слот сохранён';update();return;
  }
  if(key==='toggle'){save(!draft.enabled);return;}
  if(key==='position'){
   if(beforePosition)return;
   beforePosition={draft:JSON.parse(JSON.stringify(draft)),dirty};warning='';refresh();return;
  }
  if(key==='back'&&beforePosition){
   draft=beforePosition.draft;dirty=beforePosition.dirty;beforePosition=null;warning='';update();return;
  }
  if(key.indexOf('series-')===0){
   const g=Number(key.slice(7));if(!Number.isInteger(g)||!groups[g])return;
   group=g;warning='';refresh();return;
  }
  if(key==='save'){save(draft.enabled);return;}
  if(key==='undo'){reset();return;}
  if(key==='step'){step=({1:5,5:20,20:80,80:1})[step];refresh();return;}
  const a=byGroup[group].find(i=>key==='logo'+i.id);
  if(a){draft.id=a.id;edit();return;}
  if(key==='center'){delete draft.places[draft.id];edit();return;}
  const p=pos();
  if(key==='left')p.dx-=step;
  else if(key==='right')p.dx+=step;
  else if(key==='up')p.y-=step;
  else if(key==='down')p.y+=step;
  else return;
  const t=position(item(),size().w,size().h,p);
  draft.places[draft.id]={dx:t.dx,y:t.y};edit();
 }
 reset();
 return {apply,view:()=>({positioning:!!beforePosition,item:item(),group,slot:draft.slot||'auto',
  step,warning,enabled:draft.enabled,pos:pos(),size:size(),info:output.info(),dirty,moving}),
  visible(v){visible=v;if(!v)reset();else refresh();},
  motion(v){if(moving===v)return;moving=v;if(v)reset();refresh();}};
}
module.exports={editor};
