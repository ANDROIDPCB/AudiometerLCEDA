// Native incremental ECO on the previously verified five page board.
const project=await eda.dmt_Project.getCurrentProjectInfo();
const board=project.data.find(b=>b.schematic?.page?.length&&b.pcb);
if(project.friendlyName!=='AudiometerLCEDA-Bench-V01'||board.schematic.page.length!==5) throw Error('Require V0.4 starting revision');
const lib=await eda.lib_LibrariesList.getSystemLibraryUuid();
const results=[];
function ok(r){if(!r?.ok) throw Error(JSON.stringify(r));return r.value}
async function sync(){
 ok(await eda.sch_SourceDocument.waitForPersistReady({projectId:project.uuid,timeoutMs:60000}));
 ok(await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:60000}));
 if(!await eda.sch_Document.save())throw Error('Save failed');
}
for (const i of [0,1,3,4]) {
 const page=board.schematic.page[i],scope={projectId:project.uuid,schematicName:board.schematic.name,pageName:page.name};
 const t=await eda.dmt_EditorControl.openDocument(page.uuid);
 if(!t||!await eda.dmt_EditorControl.waitForDocumentReady(t)||!await eda.dmt_EditorControl.activateDocument(t))throw Error('Page activation');
 const source=eda.sch_SourcePrimitiveComponent;
 const lookup=async designator=>ok(await source.get({...scope,designator}));
 const wire=async(net,x,y,a,b)=>{
   ok(await eda.sch_SourcePrimitiveWire.add({...scope,line:[x,y,a,b],net}));
   ok(await eda.sch_SourcePrimitiveAttribute.addNetLabel({...scope,net,x:a,y:b}));
 };
 const change=async(designator,code,local=false)=>{
   const old=await lookup(designator),primitiveId=old.primitiveId;
   const dev=(await eda.lib_Device.getByLcscIds([code],lib,true)).find(d=>(d.supplierId||d.otherProperty?.['Supplier Part'])===code);
   if(!dev)throw Error(code);
   const args={...scope,libraryUuid:dev.libraryUuid||lib,name:dev.name};
   if(!local){
     const result=await source.replace({...args,primitiveId});
     if(result.error?.code==='REPLACE_REJECTED'){
       // Reinsert only this symbol when the editor rejects a body-size change.
       const orig=ok(await eda.sch_SourcePin.getGeometry({...scope,primitiveId}));
       ok(await source.remove({...scope,primitiveId,withWires:false}));
       const c=ok(await source.add({...args,designator,x:old.x,y:old.y,rotation:old.rotation,mirror:old.mirror}));
       const pins=ok(await eda.sch_SourcePin.getGeometry({...scope,primitiveId:c.primitiveId}));
       for(const p of pins){
         if(!orig.some(a=>a.pinNumber===p.pinNumber&&a.x===p.x&&a.y===p.y))throw Error(designator+' pin offset');
       }
     } else ok(result);
     if(designator.startsWith('J')){
       const id=(await lookup(designator)).primitiveId;
       for(const p of ok(await eda.sch_SourcePin.getGeometry({...scope,primitiveId:id})))if(['5','6','7'].includes(p.pinNumber))
         ok(await eda.sch_SourcePin.setNoConnect({...scope,primitiveId:id,pinId:p.pinId}));
     }
   } else {
     // Different symbol spacing. All affected connections are individual labelled stubs.
     const nets={F1:['VBUS_RAW','VBUS_PROTECTED'],J5:['RESP_EXT','GND'],SW2:['BOOT_N'],SW3:['EN'],SW4:['RESP_N']}[designator];
     if(!nets)throw Error('unexpected replacement');
     ok(await source.remove({...scope,primitiveId,withWires:true}));
     const fresh=ok(await source.add({...args,designator,x:old.x,y:old.y-(designator.startsWith('SW')?10:0),rotation:0}));
     const pins=ok(await eda.sch_SourcePin.getGeometry({...scope,primitiveId:fresh.primitiveId}));
     for(const p of pins) {
       const n=designator.startsWith('SW')?(+p.pinNumber<=2?nets[0]:'GND'):nets[p.pinNumber-1];
       if(!n||!['left','right'].includes(p.side)) throw Error(designator+' pin');
       await wire(n,p.x,p.y,p.x+(p.side==='left'?-50:40),p.y);
     }
   }
   results.push([designator,dev.name]);
 };
 if(i===0){await change('D1','C2925443');await change('R6','C2849083');await change('F1','C106264',true)}
 if(i===3)for(const r of ['J3','J4'])await change(r,'C48982471');
 if(i===4){
   for(const r of ['SW2','SW3','SW4'])await change(r,'C318889',true);
   await change('J5','C131337',true);
   ok(await eda.sch_SourcePrimitiveText.remove({...scope,primitiveId:'36782d347eec7466'}));
   ok(await eda.sch_SourcePrimitiveText.add({...scope,x:705,y:745,text:'RESP_LED  仅在有效应答后点亮'}));
 }
 if(i<=1){
   const ref=i?'U4':'U1';
   const add=i?{9:'RGB_R_N',10:'RGB_G_N',11:'RGB_B_N',18:'BAT_ADC',23:'CHG_N',24:'PGOOD_N'}:{7:'PGOOD_N',9:'CHG_OD'};
   const primitiveId=(await lookup(ref)).primitiveId;
   const pins=ok(await eda.sch_SourcePin.getGeometry({...scope,primitiveId}));
   for(const p of pins)if(add[p.pinNumber]){
     ok(await eda.sch_SourcePin.setNoConnect({...scope,primitiveId,pinId:p.pinId,noConnect:false}));
     await wire(add[p.pinNumber],p.x,p.y,p.x+({left:-50,right:40,bottom:0})[p.side],p.y-(p.side==='bottom'?35:0));
   }
 }
 await sync();
}
const uuid=await eda.dmt_Schematic.createSchematicPage(board.schematic.uuid);
if(!uuid||!await eda.dmt_Project.waitForReady(project.uuid)||!await eda.dmt_Schematic.modifySchematicPageName(uuid,'06_监测与指示')||!await eda.dmt_Project.waitForReady(project.uuid))throw Error('new page');
return {results,uuid};
