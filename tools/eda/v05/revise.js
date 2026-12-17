// One-time schematic ECO on the six-sheet V0.4 bench. Do not replay after acceptance.
const project=await eda.dmt_Project.getCurrentProjectInfo();
const board=project?.data.find(b=>b.pcb&&b.schematic?.page?.length===6);
if(project?.friendlyName!=='AudiometerLCEDA-Bench-V01'||!board)throw Error('Expected V0.4 source');
const refs=[[4,5,7,8,9],[20],[28,29,50,51],[33,43]];
const ports={31:['IO38','OLED_SDA'],32:['IO39','OLED_SCL'],38:['IO2','PDM_CLK_SRC'],39:['IO1','PDM_DATA']};
const lib=await eda.lib_LibrariesList.getSystemLibraryUuid();
const [dev]=(await eda.lib_Device.getByLcscIds(['C318691'],lib,true)).filter(d=>(d.supplierId||d.otherProperty?.['Supplier Part'])==='C318691');
if(!dev)throw Error('Capacitor unavailable');
function ok(r){if(!r?.ok)throw Error(JSON.stringify(r.error));return r.value}
const log=[];
for(const [index,group] of refs.entries()){
 const page=board.schematic.page[index];
 if(!page.name.startsWith('0'+(index+1)))throw Error('Sheet order');
 const tab=await eda.dmt_EditorControl.openDocument(page.uuid);
 if(!tab||!await eda.dmt_EditorControl.waitForDocumentReady(tab)||!await eda.dmt_EditorControl.activateDocument(tab))throw Error('Open');
 const scope={projectId:project.uuid,schematicName:board.schematic.name,pageName:page.name};
 const parts=Object.values(JSON.parse(await eda.sch_Netlist.getNetlist()).components);
 if(parts.length!==124)throw Error('Unexpected part count');
 const lookup=async designator=>ok(await eda.sch_SourcePrimitiveComponent.get({...scope,designator}));
 for(const n of group){
  const ref='C'+n, p=parts.find(c=>c.props.Designator===ref);
  if(p.props['Supplier Part']==='C318691')continue;
  if(p.props['Supplier Part']!=='C15850')throw Error(ref);
  const id=(await lookup(ref)).primitiveId;
  ok(await eda.sch_SourcePrimitiveComponent.replace({...scope,primitiveId:id,libraryUuid:dev.libraryUuid||lib,name:dev.name}));
  ok(await eda.sch_SourcePrimitiveComponent.update({...scope,primitiveId:id,properties:{Name:'={Value}'}}));
  log.push(ref);
 }
 if(index===1){
  const id=(await lookup('U4')).primitiveId;
  const mcu=parts.find(c=>c.props.Designator==='U4');
  for(const p of ok(await eda.sch_SourcePin.getGeometry({...scope,primitiveId:id}))){
   if(!ports[p.pinNumber])continue;
   const [name,net]=ports[p.pinNumber],pin=mcu.pinInfoMap[p.pinNumber];
   if(pin.name!==name||pin.net&&pin.net!==net)throw Error(name);
   if(pin.net===net)continue;
   const {x,y,side}=p;
   const [dx,dy]={right:[40,0],left:[-50,0],top:[0,35],bottom:[0,-35]}[side];
   ok(await eda.sch_SourcePin.setNoConnect({...scope,primitiveId:id,pinId:p.pinId,noConnect:false}));
   ok(await eda.sch_SourcePrimitiveWire.add({...scope,net,line:[x,y,x+dx,y+dy]}));
   ok(await eda.sch_SourcePrimitiveAttribute.addNetLabel({...scope,net,x:x+dx,y:y+dy}));
   log.push([name,net,x,y,side]);
  }
 }
 ok(await eda.sch_SourceDocument.waitForPersistReady({projectId:project.uuid,timeoutMs:60000}));
 ok(await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:60000}));
 if(!await eda.sch_Document.save())throw Error(page.name);
 const updated=Object.values(JSON.parse(await eda.sch_Netlist.getNetlist()).components);
 for(const n of group)if(updated.find(p=>p.props.Designator==='C'+n)?.props['Supplier Part']!=='C318691')throw Error('Verify C'+n);
}
const uuid=await eda.dmt_Schematic.createSchematicPage(board.schematic.uuid);
if(!uuid||!await eda.dmt_Project.waitForReady(project.uuid)||!await eda.dmt_Schematic.modifySchematicPageName(uuid,'07_麦克风与显示')||!await eda.dmt_Project.waitForReady(project.uuid))throw Error('New page');
return {log,uuid};
