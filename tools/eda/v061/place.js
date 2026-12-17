const positions=__CLI__.args?.positions;
const cs=await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
if(cs.length!==146)throw Error('Check active PCB revision');
const moved=[];
for (const c of cs){
 const r=c.getState_Designator();
 if(!Object.hasOwn(positions,r))continue;
 const [x,y,rotation=0,layer=2]=positions[r];
 if(!await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(),{x,y,rotation,layer}))throw Error(r);
 moved.push(r);
}
if(moved.length!==Object.keys(positions).length)throw Error('Placement incomplete');
for(const s of await eda.pcb_PrimitiveString.getAll())if(s.getState_Text()==='V0.6'){
 if(!await eda.pcb_PrimitiveString.modify(s.getState_PrimitiveId(),{text:'V0.6.1'}))throw Error('revision mark');
}
if(!await eda.pcb_Document.save())throw Error('save');
return moved;
