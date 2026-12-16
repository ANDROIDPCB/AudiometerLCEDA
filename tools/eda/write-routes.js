// Invoked through the official CLI on an isolated, saved project copy.
const plan = __CLI__.args?.plan;
const project = await eda.dmt_Project.getCurrentProjectInfo();
if (project?.friendlyName !== 'AudiometerLCEDA-Bench-V01' || !plan) throw Error('Bench project and route plan required');
const board = project.data.find(b=>b.schematic?.page?.length && b.pcb);
const tab = board && await eda.dmt_EditorControl.openDocument(board.pcb.uuid);
if (!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)) || !(await eda.dmt_EditorControl.activateDocument(tab))) throw Error('Cannot activate PCB');
const cs = await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
const signature = [];
for (const c of cs) {
  for (const p of await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c.getState_PrimitiveId())) {
    signature.push([c.getState_Designator(),p.getState_PadNumber(),p.getState_Net(),p.getState_X(),p.getState_Y()].join('/'));
  }
}
if (signature.sort().join('|') !== plan.signature) throw Error('Placement or netlist changed, regenerate routes');
const countLines = async () => (await Promise.all([1,2].map(l=>eda.pcb_PrimitiveLine.getAllPrimitiveId(undefined,l)))).flat().length;
const before = await countLines();
if (before !== plan.existing || (await eda.pcb_PrimitiveVia.getAllPrimitiveId()).length) throw Error('Unexpected existing routing');
const check = (p,tag)=>{if(!p) throw Error('Creation failed: '+tag);};
for (const [x,y] of plan.holes || []) {
  check(await eda.pcb_PrimitivePad.create(12,'',x,y,0,['ELLIPSE',87,87],'',['ROUND',87],0,0,0,false,0),'M2 clearance');
  const r=90;
  const shape = eda.pcb_MathPolygon.createPolygon([x-r,y-r,'L',x+r,y-r,x+r,y+r,x-r,y+r,x-r,y-r]);
  check(await eda.pcb_PrimitiveRegion.create(12,shape,[5,6,7,8],'M2 copper keepout',6,true),'Mounting keepout');
}
for (const [net,x,y] of plan.testPoints || []) {
  check(await eda.pcb_PrimitivePad.create(1,'',x,y,0,['ELLIPSE',39.4,39.4],net,null,0,0,0,false,1),'TP '+net);
}
for (const [x,y,label] of plan.labels || []) {
  check(await eda.pcb_PrimitiveString.create(3,x,y,label,'default',32,5,3,0,false,0,false,false),label);
}
for (const args of plan.lines) check(await eda.pcb_PrimitiveLine.create(...args),args);
for (const [net,x,y] of plan.vias) check(await eda.pcb_PrimitiveVia.create(net,x,y,12,26),net);
if (!(await eda.pcb_Document.save())) throw Error('Save failed');
await eda.pcb_Drc.check(true,false,true);
const drc = await eda.pcb_Drc.checkDetailed({includeGroups:true});
return {before,after:await countLines(),vias:(await eda.pcb_PrimitiveVia.getAllPrimitiveId()).length,drc};
