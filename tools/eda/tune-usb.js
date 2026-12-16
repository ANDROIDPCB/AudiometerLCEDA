// Incremental update on a separately opened copy of the first routed PCB.
const project=await eda.dmt_Project.getCurrentProjectInfo();
if(project?.friendlyName!=='AudiometerLCEDA-Bench-V01')throw Error('Unexpected project');
const stack=await eda.pcb_Layer.getStackup();
if (Math.abs(stack.totalThickness-63.235)>.01)throw Error('Recalculate for the active stack');
const traces=(await eda.pcb_PrimitiveLine.getAll(undefined,1)).filter(t=>/^USB_D[PN]_(MCU|CONN)$/.test(t.getState_Net()));
if(traces.length!==22||traces.some(t=>![10,14].includes(t.getState_LineWidth())))throw Error('USB baseline mismatch');
for(const line of traces) {
  const lineWidth=line.getState_LineWidth()===10?11.6:16;
  if(!await eda.pcb_PrimitiveLine.modify(line.getState_PrimitiveId(),{lineWidth}))throw Error('Cannot tune segment');
}
const fills=await eda.pcb_PrimitivePour.rebuildAllCopperRegions();
if(!await eda.pcb_Document.save())throw Error('Cannot save USB geometry');
await eda.pcb_Drc.check(true,false,true);
const drc=await eda.pcb_Drc.checkDetailed({includeGroups:true});
return {updated:traces.length,fills:fills.length,drc};
