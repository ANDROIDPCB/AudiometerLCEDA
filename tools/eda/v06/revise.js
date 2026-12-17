// V0.5.1 -> V0.6. Replace only J3/J4 (different pin sets), retaining wire endpoints.
const project=await eda.dmt_Project.getCurrentProjectInfo();
const b=project.data.find(b=>b.pcb&&b.schematic?.page?.length>=7);
if(project.friendlyName!=='AudiometerLCEDA-Bench-V01'||!b)throw Error('Check source');
const ok=r=>{if(!r?.ok)throw Error(JSON.stringify(r?.error));return r.value};
const log=[];
for(const [index,refs] of [[1,['U4']],[2,['U5']],[3,['J3','J4']]]){
 const page=b.schematic.page[index], tab=await eda.dmt_EditorControl.openDocument(page.uuid);
 if(!page.name.startsWith('0'+(index+1))||!tab||!await eda.dmt_EditorControl.waitForDocumentReady(tab)||!await eda.dmt_EditorControl.activateDocument(tab))throw Error('page');
 const scope={projectId:project.uuid,schematicName:b.schematic.name,pageName:page.name};
 const parts=Object.values(JSON.parse(await eda.sch_Netlist.getNetlist()).components);
 for(const designator of refs){
  const obj=ok(await eda.sch_SourcePrimitiveComponent.get({...scope,designator}));
  const opt={...scope,primitiveId:obj.primitiveId};
  const geo=async()=>ok(await eda.sch_SourcePin.getGeometry(opt));
  const part=parts.find(p=>p.props.Designator===designator);
  if(parts.length!==137)throw Error('Unexpected part count');
  if(index<3){
   const ports=index===1?{25:['IO48','HP2_REQ',0,-35]}:{14:['ROUT2','DAC2_R',-50,0],15:['LOUT2','DAC2_L',40,0]};
   for(const p of await geo()){
    if(!ports[p.pinNumber])continue;
    const [name,net,dx,dy]=ports[p.pinNumber],pin=part.pinInfoMap[p.pinNumber];
    if(pin.name!==name||pin.net&&pin.net!==net)throw Error(name);
    if(pin.net===net)continue;
    const {x,y}=p;
    ok(await eda.sch_SourcePin.setNoConnect({...opt,pinId:p.pinId,noConnect:false}));
    ok(await eda.sch_SourcePrimitiveWire.add({...scope,net,line:[x,y,x+dx,y+dy]}));
    ok(await eda.sch_SourcePrimitiveAttribute.addNetLabel({...scope,net,x:x+dx,y:y+dy}));
    log.push([designator,p.pinNumber,net]);
   }
  }else{
   const lib=await eda.lib_LibrariesList.getSystemLibraryUuid();
   const [dev]=(await eda.lib_Device.getByLcscIds(['C309282'],lib,true)).filter(d=>d.name==='PJ-611E');
   if(!dev)throw Error('Check 611E');
   const left=designator==='J3',y=left?860:480;
   const code=part.props['Supplier Part'];
   if(code==='C48982471'){
    for(const p of await geo())if(!['3','4'].includes(p.pinNumber))ok(await eda.sch_SourcePin.setNoConnect({...opt,pinId:p.pinId,noConnect:false}));
    ok(await eda.sch_SourcePrimitiveComponent.remove(opt));
    opt.primitiveId=ok(await eda.sch_SourcePrimitiveComponent.add({...scope,designator,x:1120,y,rotation:180,libraryUuid:dev.libraryUuid||lib,name:dev.name})).primitiveId;
   }else if(code!=='C309282')throw Error(code);
   ok(await eda.sch_SourcePrimitiveComponent.update({...opt,x:1120,y,rotation:180,mirror:false}));
   const pins=await geo();
   for(const p of pins){
    const nc=!['2','6'].includes(p.pinNumber);
    if(!nc&&(p.x!==1090||p.y!==y+(p.pinNumber==='6'?10:-30)))throw Error(JSON.stringify(p));
    ok(await eda.sch_SourcePin.setNoConnect({...opt,pinId:p.pinId,noConnect:nc}));
   }
   if(code==='C48982471'){
    ok(await eda.sch_SourcePrimitiveText.remove({...scope,primitiveId:left?'8ca17afa8fdb3f84':'4f056866cafd9eba'}));
    ok(await eda.sch_SourcePrimitiveText.add({...scope,text:'PJ-611E   6 = T (VO−)    2 = S (VO+)    3/4/5/7 NC',x:995,y:y+64}));
   }
   log.push([designator,pins.map(p=>[p.pinNumber,p.x,p.y])]);
  }
 }
 ok(await eda.sch_SourceDocument.waitForPersistReady({projectId:project.uuid,timeoutMs:60000}));
 ok(await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:60000}));
 if(!await eda.sch_Document.save())throw Error(page.name);
 if(index===3)for(const [ref,ch] of [['J3','L'],['J4','R']]){
  const jack=Object.values(JSON.parse(await eda.sch_Netlist.getNetlist()).components).find(c=>c.props.Designator===ref);
  if(jack.props['Supplier Part']!=='C309282'||jack.pinInfoMap[6]?.net!=='HP_'+ch+'_N'||jack.pinInfoMap[2]?.net!=='HP_'+ch+'_P')throw Error(JSON.stringify(jack.pinInfoMap));
 }
}
if(b.schematic.page.length===7){
 const uuid=await eda.dmt_Schematic.createSchematicPage(b.schematic.uuid);
 if(!uuid||!await eda.dmt_Project.waitForReady(project.uuid)||!await eda.dmt_Schematic.modifySchematicPageName(uuid,'08_立体声耳机')||!await eda.dmt_Project.waitForReady(project.uuid))throw Error('New page');
}
return {log};
