const positions=__CLI__.args?.positions;
const cs=await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
if(cs.length!==124)throw Error('Check active PCB revision');
for(const v of await eda.pcb_PrimitiveVia.getAll('GND')){
 const x=v.getState_X(),y=v.getState_Y();
 if(x===2446&&(y===346||y===1246)){
   if(!await eda.pcb_PrimitiveVia.modify(v.getState_PrimitiveId(),{x:2484,y:y===346?294:1246}))throw Error('socket ground clearance');
 }
}
const moved=[];
for (const c of cs){
 const r=c.getState_Designator();
 if(!Object.hasOwn(positions,r))continue;
 const [x,y,rotation=0,layer=1]=positions[r];
 if(!await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(),{x,y,rotation,layer}))throw Error(r);
 moved.push(r);
}
if(moved.length!==Object.keys(positions).length)throw Error('Placement incomplete');
for(const s of await eda.pcb_PrimitiveString.getAll())if(s.getState_Text()==='V0.1'){
 if(!await eda.pcb_PrimitiveString.modify(s.getState_PrimitiveId(),{text:'V0.4'}))throw Error('revision mark');
}
if(!await eda.pcb_Document.save())throw Error('save');
return moved;
