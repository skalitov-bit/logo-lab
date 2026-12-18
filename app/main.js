'use strict';
const kit=require('./kit/mgu');
const {prefs}=require('./logos'),{overlay}=require('./overlay'),{editor}=require('./editor');
kit.run({async start(ctx){
 let menu;
 const refresh=()=>{if(menu)menu.changed();};
 const speed=new (require('./vehicle-speed').VehicleSpeed)(ctx);
 const output=overlay(refresh,null,{parked:()=>{
  const s=speed.snapshot();return s.valid&&s.speedKmh===0;
 }}),edit=editor(prefs(ctx.dataDir),output,refresh);
 menu=require('./graphics').graphics(ctx,edit);
 speed.on('change',s=>{
  if(!s.valid||s.speedKmh!==0)output.interrupt();
  if(s.valid)edit.motion(s.speedKmh!==0);
 });
 speed.start();
 ctx.app.on('shutdown',()=>{menu.close();output.close();speed.close();});
}});
