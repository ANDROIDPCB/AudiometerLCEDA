// Native CLI. Functional legends get priority over passive reference labels.
const project=await eda.dmt_Project.getCurrentProjectInfo();
if(project?.friendlyName!=='AudiometerLCEDA-Bench-V01')throw Error('Unexpected project');
const comps=await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
if(comps.length!==111)throw Error('Wrong active PCB');
const settings=__CLI__.args?.settings;
const attrs=await eda.pcb_PrimitiveAttribute.getAll();
const designators=attrs.filter(a=>a.getState_Key()==='Designator');
if(designators.length!==111)throw Error('Unexpected designator count '+designators.length);
if((await eda.pcb_PrimitiveString.getAll()).some(s=>s.getState_Text()==='BTL  NO GND'))throw Error('Already labelled');
let count=0;
for(const a of designators){
  const location=settings.references[a.getState_Value()];
  const property=location?{x:location[0],y:location[1],rotation:0,alignMode:3,fontSize:32,lineWidth:5,valueVisible:true}:{valueVisible:false};
  if(!await eda.pcb_PrimitiveAttribute.modify(a.getState_PrimitiveId(),property))throw Error('Reference update failed');
  if(location)count++;
}
for(const [x,y,label,size] of settings.words){
  if(!await eda.pcb_PrimitiveString.create(3,x,y,label,'default',size,5,3,0,false,0,false,false))throw Error('Silk text failed');
}
if(!await eda.pcb_Document.save())throw Error('Silk save failed');
return {references:count,legends:settings.words.length};
