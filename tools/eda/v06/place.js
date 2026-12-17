const positions=__CLI__.args?.positions;
const cs=await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
if(cs.length!==151)throw Error('Check active PCB revision');
const moved=[];
for (const c of cs){
 const r=c.getState_Designator();
 if(!Object.hasOwn(positions,r))continue;
 const [x,y,rotation=0,layer=2]=positions[r];
 if(!await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(),{x,y,rotation,layer}))throw Error(r);
 moved.push(r);
}
if(moved.length!==Object.keys(positions).length)throw Error('Placement incomplete');
for(const s of await eda.pcb_PrimitiveString.getAll())if(s.getState_Text()==='V0.5.1'){
 if(!await eda.pcb_PrimitiveString.modify(s.getState_PrimitiveId(),{text:'V0.6'}))throw Error('revision mark');
}
const outline=await eda.pcb_PrimitivePolyline.getAll(undefined,11);
const box=(gap)=>eda.pcb_MathPolygon.createPolygon([gap,gap,'L',3090-gap,gap,3090-gap,2070-gap,gap,2070-gap,gap,gap]);
if(outline.length!==1||!await eda.pcb_PrimitivePolyline.modify(outline[0].getState_PrimitiveId(),{polygon:box(0)}))throw Error('board outline');
const ground=(await eda.pcb_PrimitivePour.getAll()).filter(p=>p.getState_Net()==='GND');
if(ground.length!==4)throw Error('ground pours');
for(const p of ground)if(!await eda.pcb_PrimitivePour.modify(p.getState_PrimitiveId(),{complexPolygon:box(14)}))throw Error('extend plane');
if(!await eda.pcb_Document.save())throw Error('save');
return moved;
