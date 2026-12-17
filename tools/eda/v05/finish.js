// Final trim for the V0.5 layout after placement, routing and CAM review.
const C=eda.pcb_PrimitiveComponent, L=eda.pcb_PrimitiveLine;
const cs=await C.get(await C.getAllPrimitiveId()), ds=cs.find(c=>c.getState_Designator()==='DS1');
if(cs.length!==137||ds.getState_X()!==1182||ds.getState_Y()!==300)throw Error('Unexpected display position');
const traces=await L.getAll('OLED_3V0',2);
const remove=traces.filter(t=>t.getState_StartY()<=342 && t.getState_EndY()<=336).map(t=>t.getState_PrimitiveId());
if(remove.length!==4)throw Error('Check OLED header branch '+remove.length);
if(!await L.delete(remove)||!await L.create('OLED_3V0',2,1096,342,1138,300,10))throw Error('Branch');
if(!await C.modify(ds.getState_PrimitiveId(),{x:1188}))throw Error('DS1');
for(const a of await eda.pcb_PrimitiveAttribute.getAll()){
 if(a.getState_Key()==='Designator'&&a.getState_Value()==='C20'&&!await eda.pcb_PrimitiveAttribute.modify(a.getState_PrimitiveId(),{x:328,y:1992,rotation:0,alignMode:3,fontSize:30,lineWidth:5}))throw Error('C20');
}
for(const s of await eda.pcb_PrimitiveString.getAll())if(s.getState_Text()==='5V'&&!await eda.pcb_PrimitiveString.modify(s.getState_PrimitiveId(),{x:1122,y:226}))throw Error('5V');
return await eda.pcb_Document.save();
