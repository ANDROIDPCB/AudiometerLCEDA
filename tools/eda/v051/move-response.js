// One-shot V0.5 -> V0.5.1. Run against the open original PCB after snapshot checks.
const project=await eda.dmt_Project.getCurrentProjectInfo();
const board=project?.data.find(b=>b.pcb && b.schematic?.page?.length===7);
if(!board||project.friendlyName!=='AudiometerLCEDA-Bench-V01')throw Error('Wrong project');
const ctl=eda.dmt_EditorControl,tab=await ctl.openDocument(board.pcb.uuid);
if(!tab||!await ctl.waitForDocumentReady(tab)||!await ctl.activateDocument(tab))throw Error('PCB');
const C=eda.pcb_PrimitiveComponent,L=eda.pcb_PrimitiveLine,V=eda.pcb_PrimitiveVia;
const cs=await C.get(await C.getAllPrimitiveId()),sw=cs.find(x=>x.getState_Designator()==='SW4');
const sid=sw.getState_PrimitiveId();
const traces=await L.getAll();
const via=await V.getAll();
if(cs.length!==137||via.length!==258||sw.getState_Layer()!==1||sw.getState_X()!==2390||sw.getState_Y()!==1070)throw Error('Unexpected assembly');
const changes=[
 ['032f059e4d3ba774','RESP_N',1,2012,1080,2060,1080],
 ['8322cd92e5bd0721','RESP_N',2,2060,1080,2122,1142],
 ['c89028f3ed71d031','RESP_N',2,2122,1142,2358,1142],
 ['7348b14fff6816bc','GND',2,2122,998,2236,998],
 ['56a3253e92450655','GND',2,2358,998,2472,998],
];
for(const [id,net] of changes)if(!traces.some(a=>a.getState_PrimitiveId()===id&&a.getState_Net()===net&&a.getState_Layer()===1))throw Error(id);
for(const x of [2272,2508])if(!via.some(a=>a.getState_Net()==='GND'&&a.getState_X()===x&&a.getState_Y()===1034))throw Error('Ground anchor');
const attrs=await eda.pcb_PrimitiveAttribute.getAll();
const attr=attrs.find(a=>a.getState_Key()==='Designator'&&a.getState_Value()==='SW4');
const texts=await eda.pcb_PrimitiveString.getAll();
const label=texts.find(s=>s.getState_Text()==='RESP'),mark=texts.find(s=>s.getState_Text()==='V0.5');
if(!attr||!label||!mark)throw Error('Check legend');
if(!await C.modify(sid,{x:2240,y:1070,layer:2,rotation:180}))throw Error('Move');
const pins=(await C.getAllPinsByPrimitiveId(sid)).map(p=>[p.getState_PadNumber(),p.getState_Net(),p.getState_Layer(),p.getState_X(),p.getState_Y()]);
for(const [n,net,layer,x,y] of pins){
 if(layer!==2||net!==(Number(n)<3?'RESP_N':'GND')||Math.abs(Math.abs(x-2240)-118.1)>.2||Math.abs(y-(net==='RESP_N'?1142.8:997.2))>.2)throw Error(JSON.stringify(pins));
}
for(const [id,net,layer,startX,startY,endX,endY] of changes){
 if(!await L.modify(id,{layer,startX,startY,endX,endY}))throw Error('Track '+id);
}
for(const x of [2272,2508])if(!await L.create('GND',2,x-36,998,x,1034,12))throw Error('Ground link');
if(!await V.create('RESP_N',2060,1080,12,26))throw Error('Response via');
if(!await eda.pcb_PrimitiveAttribute.modify(attr.getState_PrimitiveId(),{x:2278,y:1202,rotation:0,alignMode:3,fontSize:30,lineWidth:5,valueVisible:true}))throw Error('Designator');
if(!await eda.pcb_PrimitiveString.modify(label.getState_PrimitiveId(),{layer:4,mirror:false,x:2525,y:1054}))throw Error('Label');
if(!await eda.pcb_PrimitiveString.modify(mark.getState_PrimitiveId(),{text:'V0.5.1'}))throw Error('Version');
await eda.pcb_PrimitivePour.rebuildAllCopperRegions();
if(!await eda.pcb_Document.save())throw Error('PCB save');
return {pins,tab};
