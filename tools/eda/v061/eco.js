// Headless session, same project, no routing reset or board replacement.
const project=await eda.dmt_Project.getCurrentProjectInfo();
const b=project.data.find(b=>b.schematic?.page?.length===8&&b.pcb);
if(project.friendlyName!=='AudiometerLCEDA-Bench-V01'||!b)throw Error('Unexpected bench');
async function open(id){
 const t=await eda.dmt_EditorControl.openDocument(id);
 if(!t||!await eda.dmt_EditorControl.waitForDocumentReady(t)||!await eda.dmt_EditorControl.activateDocument(t))throw Error('activation');
}
await open(b.schematic.page[0].uuid);
const parts=Object.values(JSON.parse(await eda.sch_Netlist.getNetlist()).components);
const erc=await eda.sch_Drc.check(true,false,true);
if(parts.length!==146||erc.some(x=>x.type==='error'))throw Error('schematic');
await open(b.pcb.uuid);
const c=eda.pcb_PrimitiveComponent;
if((await c.getAllPrimitiveId()).length!==151)throw Error('ECO already applied?');
const remove=__CLI__.args?.branches;
const L=eda.pcb_PrimitiveLine,V=eda.pcb_PrimitiveVia;
const lines=await L.getAll(),vias=await V.getAll();
if(lines.filter(p=>[1,2].includes(p.getState_Layer())).length!==1065||vias.length!==297)throw Error('V0.6 required');
for(const [kind,objs,n] of [['LINE',lines,110],['VIA',vias,25]]){
 const selected=objs.filter(p=>Object.hasOwn(remove[kind],p.getState_PrimitiveId()));
 if(selected.length!==n)throw Error('Count '+kind+' '+selected.length);
 for(const p of selected){
  const expected=remove[kind][p.getState_PrimitiveId()];
  if(expected[0]!==p.getState_Net())throw Error('Review '+kind+' '+expected[0]);
 }
}
if(!await L.delete(Object.keys(remove.LINE))||!await V.delete(Object.keys(remove.VIA)))throw Error('remove obsolete branches');
if(!await eda.pcb_Document.importChanges(undefined,true))throw Error('ECO rejected');
const cs=await c.get(await c.getAllPrimitiveId());
const result=cs.map(a=>[a.getState_Designator(),a.getState_X(),a.getState_Y(),a.getState_Rotation(),a.getState_Layer()]);
if(cs.length!==146)throw Error(JSON.stringify(result.map(x=>x[0])));
if(!await eda.pcb_Document.save())throw Error('save');
return {result,lines:(await eda.pcb_PrimitiveLine.getAllPrimitiveId()).length,vias:(await eda.pcb_PrimitiveVia.getAllPrimitiveId()).length};
