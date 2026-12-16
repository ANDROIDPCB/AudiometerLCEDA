const cs=await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
const pads=[];
for(const c of cs){
 const id=c.getState_PrimitiveId();
 for(const p of await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(id)){
  pads.push({ref:c.getState_Designator(),num:p.getState_PadNumber(),net:p.getState_Net(),x:p.getState_X(),y:p.getState_Y(),rotation:p.getState_Rotation(),layer:p.getState_Layer(),shape:p.getState_Pad()});
 }
}
return pads;
