'use strict';
const {decode,groups,byGroup,position}=require('./logos');
const {instrument}=require('./instrument');
const {Canvas}=require('./kit/canvas');
const ink='#f5f6f8',muted='#afb5bf',red='#ff3548',gold='#ffd07e';
// The BMW M dial artwork has a different origin from PANEL. Interpolate
// on each side of the reference point so both travel limits stay reachable.
function previewAxis(value,limit,anchor,target){
 if(anchor<=0||anchor>=limit||target<=0||target>=limit)return value;
 return value<=anchor?value*target/anchor:
  target+(value-anchor)*(limit-target)/(limit-anchor);
}
function previewPosition(item,w,h,p){
 const initial=position(item,w,h);
 return {
  x:previewAxis(p.x,w-item.w,initial.x,initial.x+20),
  y:previewAxis(p.y,h-item.h,initial.y,32)
 };
}

// The 1600 x 520 RHMI cell is a preview only. All controls are native components.
function screen(editor){
 let gauges=null;
 const memo={};
 function render(){
  const v=editor.view(),cv=new Canvas(1600,520).clear('#04070bc4');
  cv.gradientRect(0,0,1600,520,[[0,'#2c415638'],[.46,'#15253816'],[1,'#00020732']]);
  function label(str,x,y,px,c,max,align,bold){
   const opt={align:align||'left',literal:true,font:bold?'bold':'label'};
   str=String(str);
   const length=cv.textWidth(str,px,opt);
   if(max&&length>max)px=Math.floor(px*max/length);
   cv.text(str,x,y,px,c||ink,opt);
  }
  const mid=(s,x,y,px,c,max,bold)=>label(s,x,y,px,c,max,'center',bold);
  const end=(s,x,y,px,c,max,bold)=>label(s,x,y,px,c,max,'right',bold);
  const ramp=(x,y,w,h,colors)=>cv.rampRect(x,y,w,h,0,colors);
  const stroke=(x,y,a,b,color,width)=>cv.line(x,y,a,b,width||2,color||ink);
  const line=(x,y,w)=>ramp(x,y,w,1,['#575d65','#383f47','#23282f']);

  function heading(x,w,t,info){
   label(t,x+12,39,28,ink,w-(info?145:22),'left',true);
   if(info)end(info,x+w-14,38,24,muted,126);
   ramp(x,56,w,2,['#d8dbe0','#9fa6b0','#626973','#30363d']);
  }

  function picture(i,a,x,y,maxW,maxH){
   const scale=Math.min(1,maxW/a.w,maxH/a.h),w=Math.round(a.w*scale),h=Math.round(a.h*scale);
   const key=a.id+':'+w+':'+h;
   if(!memo[i]||memo[i].key!==key){
    const rgba=decode(a),data=Buffer.alloc(w*h*4);
    // Area filtering in premultiplied alpha keeps thin badge lettering intact.
    const sx=a.w/w,sy=a.h/h,unit=1/(255*sx*sy);
    for(let j=0;j<h;j++)for(let k=0;k<w;k++){
     const x0=k*sx,x1=Math.min(a.w,(k+1)*sx),y0=j*sy,y1=Math.min(a.h,(j+1)*sy);
     let r=0,g=0,b=0,alpha=0;
     for(let row=Math.floor(y0);row<y1;row++){
      const dy=Math.min(y1,row+1)-Math.max(y0,row);
      for(let col=Math.floor(x0);col<x1;col++){
       const src=4*(row*a.w+col);
       const weight=(Math.min(x1,col+1)-Math.max(x0,col))*dy*rgba[src+3]*unit;
       r+=rgba[src]*weight;g+=rgba[src+1]*weight;b+=rgba[src+2]*weight;
       alpha+=weight;
      }
     }
     const off=4*(j*w+k);
     if(alpha>0){
      data[off]=Math.round(r/alpha);data[off+1]=Math.round(g/alpha);
      data[off+2]=Math.round(b/alpha);data[off+3]=Math.round(255*alpha);
     }
    }

    memo[i]={key,data};
   }
   cv.blit({w,h,d:memo[i].data},Math.round(x-w/2),Math.round(y-h/2));
  }
  const movingBadge=v.positioning,p=v.pos,a=v.item,{w,h}=v.size;
  heading(18,1040,'Приборная панель',w+' × '+h);
  const slot=v.slot==='auto'?'Авто'+(v.info.sz?' / 0x'+v.info.sz.slot.toString(16):''):'0x'+v.slot;
  heading(1086,496,movingBadge?'Положение':'Логотип',slot);
  const scale=Math.min(1040/w,390/h),ww=Math.round(scale*w),hh=Math.round(scale*h);
  const ox=18+Math.round((1040-ww)/2),oy=70+Math.round((390-hh)/2);
  if(!gauges||gauges.w!==ww||gauges.h!==hh){
   gauges=new Canvas(ww,hh);instrument(gauges,ww,hh,true);
  }
  cv.blit(gauges,ox,oy);
  const preview=previewPosition(a,w,h,p);
  const left=ox+Math.round(preview.x*scale),top=oy+Math.round(preview.y*scale);
  const aw=Math.max(1,Math.round(a.w*scale)),ah=Math.max(1,Math.round(a.h*scale)),cx=Math.round(ox+ww/2);
  if(movingBadge){
   for(let dy=oy+4;dy<oy+hh-12;dy+=16)if(dy+7<top-4||dy>top+ah+4)cv.fillRect(cx,dy,1,7,'#667b90ab');
   for(const i of [-1,1])for(const j of [-1,1]){
    const x=i<0?left-4:left+aw+4,y=j<0?top-4:top+ah+4;
    stroke(x,y,x-10*i,y,red);stroke(x,y,x,y-7*j,red);
   }
  }
  picture(0,a,left+aw/2,top+ah/2,aw,ah);
  line(18,461,1040);
  label(a.name,30,500,29,ink,524,'left',true);
  end('X   '+p.x+'       Y   '+p.y,1040,500,29,muted,452);
  picture(1,a,1334,161,448,176);
  mid(a.name,1334,275,32,ink,462,true);
  line(1086,297,496);
  if(movingBadge){
   mid('Шаг перемещения',1334,347,26,muted,460);
   mid(v.step+' пикс.',1334,400,40,ink,460,true);
  }else{
   label('Серия',1098,343,26,muted,115);
   end(groups[v.group]+'  /  '+byGroup[v.group].length,1568,343,27,ink,336);
   label('Показ',1098,397,26,muted,115);
   end(v.enabled?v.info.mode:'Выключен',1568,397,27,ink,340);
  }
  line(1086,433,496);
  const status=v.moving?'Настройка на стоянке':v.warning||(v.dirty?'Изменения не сохранены':
   movingBadge?'Перемещение по X и Y':v.group!==a.group?'Выберите логотип из серии':
   !v.info.sz?v.info.mode:v.enabled?'Показ включён':'Для включения нажмите Показ');
  mid(status,1334,486,25,v.dirty||v.moving||v.warning||!v.info.sz?gold:muted,470);
  return cv;
 }
 return {render};
}
module.exports={screen,previewPosition};
