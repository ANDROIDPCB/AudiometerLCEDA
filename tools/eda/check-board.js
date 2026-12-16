const project = await eda.dmt_Project.getCurrentProjectInfo();
if (project?.friendlyName !== 'AudiometerLCEDA-Bench-V01') throw new Error('Open the bench project first');
const board = project.data.find(item => item.schematic?.page?.length && item.pcb);
if (!board) throw new Error('Board pair unavailable');

async function activate(uuid) {
  const tab = await eda.dmt_EditorControl.openDocument(uuid);
  if (!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)) || !(await eda.dmt_EditorControl.activateDocument(tab))) {
    throw new Error(`Cannot open document ${uuid}`);
  }
}

await activate(board.schematic.page[0].uuid);
const schematic = JSON.parse(await eda.sch_Netlist.getNetlist());
const expected = Object.values(schematic.components).filter(component => component.props.Designator);
const sourceByRef = new Map(expected.map(component => [component.props.Designator, component]));
if (sourceByRef.size !== expected.length || expected.length < 100) throw new Error('Unexpected schematic component inventory');
const schematicCheck = await eda.sch_Drc.check(true, false, true);
if (schematicCheck.some(item => item.type === 'error')) throw new Error('Native schematic check has errors');

await activate(board.pcb.uuid);
const shapes = await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
if (shapes.length !== expected.length) throw new Error(`Schematic has ${expected.length} parts; PCB has ${shapes.length}`);
const conflicts = [];
const parts = [];
for (const component of shapes) {
  const ref = component.getState_Designator();
  const source = sourceByRef.get(ref);
  if (!source) throw new Error(`Unexpected footprint ${ref}`);
  const pads = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(component.getState_PrimitiveId());
  const pinReports = pads.map(pad => ({
    number: pad.getState_PadNumber(), net: pad.getState_Net() || null,
    x: pad.getState_X(), y: pad.getState_Y(), shape: pad.getState_Pad(),
  }));
  for (const [pin, info] of Object.entries(source.pinInfoMap)) {
    if (!info.net) continue;
    if (!pinReports.some(report => report.number === pin && report.net === info.net)) {
      conflicts.push({ ref, pin, expected: info.net });
    }
  }
  for (const pad of pinReports) {
    const pin = source.pinInfoMap[pad.number];
    if (pad.net && pin?.net !== pad.net) conflicts.push({ ref, pin: pad.number, actual: pad.net, expected: pin?.net });
  }
  parts.push({ ref, lcsc: source.props['Supplier Part'], footprint: source.props.FootprintName, pins: pinReports });
}

const lineCounts = {};
for (const layer of [1,15,16,2]) lineCounts[layer]=(await eda.pcb_PrimitiveLine.getAllPrimitiveId(undefined,layer)).length;
const viaCount=(await eda.pcb_PrimitiveVia.getAllPrimitiveId()).length;
const pours=await eda.pcb_PrimitivePour.getAll();
const filled=await eda.pcb_PrimitivePoured.getAll();
const copper=pours.map(p=>({layer:p.getState_Layer(),net:p.getState_Net(),regions:filled.find(a=>a.getState_PourPrimitiveId()===p.getState_PrimitiveId())?.getState_PourFills()?.length||0}));
const restrictions=(await eda.pcb_PrimitiveRegion.getAll(12)).map(r=>({geometry:r.getState_ComplexPolygon().getSource(),rules:r.getState_RuleType()}));
await eda.pcb_Drc.check(true,false,true);
const drc=await eda.pcb_Drc.checkDetailed({includeGroups:true});
const ratlines=await eda.pcb_Document.getRatlines({limit:10});
const btl=parts.flatMap(p=>p.pins.filter(a=>a.net?.startsWith('HP_')).map(a=>[p.ref,a.number,a.net]));
return {version:eda.sys_Environment.getEditorCurrentVersion(),pages:board.schematic.page.length,partCount:parts.length,padCount:parts.reduce((n,p)=>n+p.pins.length,0),conflicts,schematicCheck,btl,lineCounts,viaCount,copper,restrictions,drc,ratlines};
