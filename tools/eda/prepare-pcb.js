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
const initialIds = await eda.pcb_PrimitiveComponent.getAllPrimitiveId();
if (initialIds.length) throw new Error('PCB already contains parts. Use the separate layout step.');
if (!(await eda.pcb_Layer.setTheNumberOfCopperLayers(4))) throw new Error('Four-layer setup failed');
if (!(await eda.pcb_Document.importChanges(undefined, true))) throw new Error('Native PCB import failed');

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

if (!(await eda.pcb_Document.save())) throw new Error('Cannot persist PCB import');
const layers = (await eda.pcb_Layer.getAllLayers()).filter(layer => layer.type === 'SIGNAL' && layer.layerStatus === 1);
return {
  project: project.friendlyName, pcb: board.pcb.uuid, shapeCount: shapes.length, parts,
  layers: layers.map(({ id, name }) => ({ id, name })), conflicts, stackup: await eda.pcb_Layer.getStackup(),
};
