const page8=__CLI__.args?.page;
const project=await eda.dmt_Project.getCurrentProjectInfo();
const b=project?.data.find(b=>b.pcb&&b.schematic?.page?.length===8);
if(project?.friendlyName!=='AudiometerLCEDA-Bench-V01'||!b||page8.wires.length!==31)throw Error('Expected V0.6 source');
const ok=a=>{if(!a?.ok)throw Error(JSON.stringify(a?.error));return a.value};
const C=eda.sch_SourcePrimitiveComponent,W=eda.sch_SourcePrimitiveWire,T=eda.sch_SourcePrimitiveText;
const lib=await eda.lib_LibrariesList.getSystemLibraryUuid();
const [cap]=(await eda.lib_Device.getByLcscIds(['C30242'],lib,true)).filter(d=>d.name==='TLJB227M006R0500');
if(!cap)throw Error('Verify C30242');
const log={};
for(const index of [1,7]){
 const page=b.schematic.page[index],tab=await eda.dmt_EditorControl.openDocument(page.uuid);
 if(!page.name.startsWith('0'+(index+1))||!tab||!await eda.dmt_EditorControl.waitForDocumentReady(tab)||!await eda.dmt_EditorControl.activateDocument(tab))throw Error('page');
 const scope={projectId:project.uuid,schematicName:b.schematic.name,pageName:page.name};
 const opt=async designator=>({...scope,primitiveId:ok(await C.get({...scope,designator})).primitiveId});
 const parts=Object.values(JSON.parse(await eda.sch_Netlist.getNetlist()).components);
 if(![151,146].includes(parts.length))throw Error('Starting count');
 if(index===1){
  const o=await opt('U4'),pin=ok(await eda.sch_SourcePin.getGeometry(o)).find(p=>p.pinNumber==='25');
  if(pin.pinName!=='IO48')throw Error('GPIO48');
  if(parts.find(p=>p.props.Designator==='U4').pinInfoMap[25].net==='HP2_REQ'){
   ok(await W.remove({...scope,primitiveId:'d1b3f27c70c911d0'}));
   ok(await eda.sch_SourcePin.setNoConnect({...o,pinId:pin.pinId,noConnect:true}));
  }
 }else{
  const wire=async(net,...line)=>ok(await W.add({...scope,net,line}));
  const label=async(net,x,y)=>ok(await eda.sch_SourcePrimitiveAttribute.addNetLabel({...scope,net,x,y}));
  if(parts.length===151){
  for(const primitiveId of page8.wires)ok(await W.remove({...scope,primitiveId}));
  for(const primitiveId of page8.notes)ok(await T.remove({...scope,primitiveId}));
  for(const ref of ['U10','C63','Q7','R70','R71'])ok(await C.remove(await opt(ref)));
  }
  async function move(ref,x,y,mirror=false){
   const o=await opt(ref);
   if(['C61','C62'].includes(ref)){
    // Different symbol envelopes preclude native replace on the capacitor pair.
    ok(await C.remove(o));
    o.primitiveId=ok(await C.add({...scope,x,y,mirror,designator:ref,libraryUuid:cap.libraryUuid||lib,name:cap.name})).primitiveId;
   }
   ok(await C.update({...o,x,y,mirror,rotation:0}));
   const pins=ok(await eda.sch_SourcePin.getGeometry(o));
   log[ref]=Object.fromEntries(pins.map(p=>[p.pinNumber,[p.x,p.y]]));
  }
  for(const [i,y,ch] of [[0,845,'L'],[1,565,'R']]){
   const ac='AC2_'+ch,trs='TRS_'+ch,dac='DAC2_'+ch;
   await move('C'+(61+i),325,y,true);
   await move('R'+(66+i),505,y-90);
   await move('R'+(68+i),645,y);
   await move('D'+(8+i),855,y-90);
   const pins=log['C'+(61+i)];
   if(pins[1][0]!==310||pins[2][0]!==340)throw Error(JSON.stringify(pins));
   await wire(dac,225,y,310,y);await label(dac,225,y);
   await wire(ac,340,y,625,y);await label(ac,490,y);
   await wire(ac,410,y,410,y-90,485,y-90);
   await wire('GND',525,y-90,580,y-90);await label('GND',580,y-90);
   await wire(trs,665,y,930,y);await label(trs,930,y);
   await wire(trs,745,y,745,y-90,825,y-90);
   await wire('GND',885,y-90,940,y-90);await label('GND',940,y-90);
  }
  await move('J7',1255,710,true);
  for(const [n,net] of [[2,'TRS_R'],[3,'GND'],[4,'TRS_L']]){
   const [x,y]=log.J7[n];
   await wire(net,x-75,y,x,y);await label(net,x-75,y);
  }
  for(const [x,y,text] of [[135,1050,'OUT2    |    3.5 mm 立体声耳机输出    /    TRS 共地'],[135,948,'01    左声道   ·   U5.15 LOUT2'],[135,668,'02    右声道   ·   U5.14 ROUT2'],[1080,948,'03    J7    ·    4 左 / 2 右 / 3 地'],[1080,605,'J7 与 J3、J4 的 BTL 端子严禁互连。'],[135,340,'C61、C62 采用 220 µF / 6.3 V 钽电容，正极朝 ES8388。断电与热插拔需查反压。'],[135,285,'USB 接入时由固件静音并关闭 OUT2。J7 无独立硬件关断，仅限假负载台架验证。']])ok(await T.add({...scope,text,x,y}));
 }
 ok(await eda.sch_SourceDocument.waitForPersistReady({projectId:project.uuid,timeoutMs:60000}));
 ok(await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:60000}));
 if(!await eda.sch_Document.save())throw Error('save');
}
const erc=await eda.sch_Drc.check(true,false,true);
return {log,erc,count:Object.keys(JSON.parse(await eda.sch_Netlist.getNetlist()).components).length};
