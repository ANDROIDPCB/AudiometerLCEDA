const timestamp = new Date().toISOString().replace(/\D/g, '').slice(0, 17);

function requireValue(value, operation) {
  if (!value) throw new Error(operation);
  return value;
}

function sourceValue(response, operation) {
  if (!response?.ok) throw new Error(`${operation}: ${JSON.stringify(response?.error)}`);
  return response.value;
}

async function activate(uuid) {
  const tab = requireValue(await eda.dmt_EditorControl.openDocument(uuid), 'open document');
  requireValue(await eda.dmt_EditorControl.waitForDocumentReady(tab), 'wait for document');
  requireValue(await eda.dmt_EditorControl.activateDocument(tab), 'activate document');
}

async function bytes(file, filename) {
  requireValue(file?.size, `empty export ${filename}`);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => resolve({ filename, size: file.size, base64: String(reader.result).split(',')[1] });
    reader.readAsDataURL(file);
  });
}

let project = await eda.dmt_Project.getCurrentProjectInfo();
const reuse = __CLI__.args?.reuseEmptyProbe === true;
if (reuse && !project?.friendlyName?.startsWith('Audiometer-CLI-Probe-')) {
  throw new Error('reuse is limited to an open capability probe');
}
if (!reuse) {
  const name = `Audiometer-CLI-Probe-${timestamp}`;
  const id = requireValue(await eda.dmt_Project.createProject(
    name, name.toLowerCase(), undefined, undefined,
    'Independent four-layer CLI capability probe', undefined, 'eprj3',
  ), 'create .eprj3 project');
  requireValue(await eda.dmt_Project.openProject(id), 'open new project');
  requireValue(await eda.dmt_Project.waitForReady(id), 'wait for new project tree');
  project = await eda.dmt_Project.getCurrentProjectInfo();
}
const { uuid: projectId, friendlyName: projectName } = project;
requireValue(await eda.dmt_Project.waitForReady(projectId), 'wait for project tree');
let board = project.data.find(item => item.schematic?.page?.length && item.pcb);
if (!board) {
  const schematicId = requireValue(await eda.dmt_Schematic.createSchematic(), 'create schematic');
  requireValue(await eda.dmt_Project.waitForReady(projectId), 'wait for schematic');
  project = await eda.dmt_Project.getCurrentProjectInfo();
  board = project.data.find(item => item.schematic?.page?.length && item.pcb);
  if (!board) {
    const info = await eda.dmt_Schematic.getSchematicInfo(schematicId);
    if (!info?.page?.length) requireValue(await eda.dmt_Schematic.createSchematicPage(schematicId), 'create sheet');
    const pcbId = requireValue(await eda.dmt_Pcb.createPcb(), 'create PCB');
    requireValue(await eda.dmt_Board.createBoard(schematicId, pcbId), 'associate schematic and PCB');
    requireValue(await eda.dmt_Project.waitForReady(projectId), 'wait for board');
    project = await eda.dmt_Project.getCurrentProjectInfo();
    board = requireValue(project.data.find(item => item.pcb?.uuid === pcbId && item.schematic?.page?.length), 'missing probe board');
  }
}
const page = board.schematic.page[0];
const identity = { projectId, schematicName: board.schematic.name, pageName: page.name };
if (reuse) {
  await activate(page.uuid);
  const current = JSON.parse(await eda.sch_Netlist.getNetlist());
  if (Object.keys(current.components).length) throw new Error('cannot reuse a probe with existing components');
}

const [resistor] = await eda.lib_Device.getByLcscIds(['C21190']);
if (resistor?.otherProperty?.['Supplier Part'] !== 'C21190') throw new Error('C21190 exact library query failed');
for (const [i, ref] of ['R1', 'R2'].entries()) {
  const placed = sourceValue(await eda.sch_SourcePrimitiveComponent.add({
    ...identity, libraryUuid: resistor.libraryUuid, name: resistor.name,
    x: 360 + i * 220, y: 500, designator: ref,
  }), `place ${ref}`);
  const pins = sourceValue(await eda.sch_SourcePin.getGeometry({ ...identity, primitiveId: placed.primitiveId }), `read ${ref} pins`);
  if (pins.length !== 2) throw new Error('unexpected resistor pin count');
  for (const pin of pins) {
    const offset = { left: -55, right: 30 }[pin.side];
    const net = { '1': 'V_TEST', '2': 'GND' }[pin.pinNumber];
    if (!offset || !net) throw new Error('unexpected resistor pin geometry');
    const x = pin.x + offset;
    sourceValue(await eda.sch_SourcePrimitiveWire.add({ ...identity, line: [pin.x, pin.y, x, pin.y], net }), `connect ${ref}.${pin.pinNumber}`);
    sourceValue(await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...identity, net, x, y: pin.y }), `label ${net}`);
  }
}
sourceValue(await eda.sch_SourceDocument.waitForPersistReady({ projectId }), 'persist schematic source');
await activate(page.uuid);
sourceValue(await eda.sch_Document.waitForAllDocsConsistent({ timeoutMs: 30000 }), 'refresh schematic canvas');
requireValue(await eda.sch_Document.save(), 'save schematic');
const netlist = JSON.parse(await eda.sch_Netlist.getNetlist());
for (const component of Object.values(netlist.components)) {
  if (!['R1', 'R2'].includes(component.props.Designator)) continue;
  if (component.pinInfoMap['1'].net !== 'V_TEST' || component.pinInfoMap['2'].net !== 'GND') {
    throw new Error('incorrect schematic netlist');
  }
}
const schematicCheck = await eda.sch_Drc.check(true, false, true);
if (schematicCheck.some(entry => entry.type === 'error')) throw new Error(JSON.stringify(schematicCheck));
const schematicFile = await eda.sch_ManufactureData.getNetlistFile('Probe-Netlist', 'JLCEDA');

await activate(board.pcb.uuid);
requireValue(await eda.pcb_Layer.setTheNumberOfCopperLayers(4), 'enable four copper layers');
const layers = (await eda.pcb_Layer.getAllLayers()).filter(l => l.type === 'SIGNAL' && l.layerStatus === 1);
if ([1, 2, 15, 16].some(id => !layers.some(layer => layer.id === id))) throw new Error('unexpected layer IDs');
requireValue(await eda.pcb_Document.importChanges(undefined, true), 'import schematic connectivity');
const shapes = await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
if (shapes.length !== 2) throw new Error('unexpected PCB component count');
for (const shape of shapes) {
  const y = { R1: 330, R2: 670 }[shape.getState_Designator()];
  requireValue(y && await eda.pcb_PrimitiveComponent.modify(shape.getState_PrimitiveId(), { x: 500, y, rotation: 0 }), 'place PCB resistor');
}

function rectangle(left, bottom, right, top) {
  return eda.pcb_MathPolygon.createPolygon([left, bottom, 'L', right, bottom, right, top, left, top, left, bottom]);
}

requireValue(await eda.pcb_PrimitivePolyline.create('', 11, rectangle(0, 0, 950, 1000), 5), 'create board outline');
const pads = await eda.pcb_PrimitivePad.getAll();
for (const net of ['V_TEST', 'GND']) {
  const endpoints = pads.filter(pad => pad.getState_Net() === net);
  if (endpoints.length !== 2) throw new Error(`${net} expected two genuine pads`);
  const [a, b] = endpoints;
  requireValue(await eda.pcb_PrimitiveLine.create(net, 1, a.getState_X(), a.getState_Y(), b.getState_X(), b.getState_Y(), 10), `route ${net}`);
  const x = a.getState_X();
  const y = (a.getState_Y() + b.getState_Y()) / 2;
  requireValue(await eda.pcb_PrimitiveVia.create(net, x, y, 12, 26), `connect ${net} to its pour`);
}
const pours = [[1, 'GND'], [15, 'GND'], [16, 'V_TEST'], [2, 'GND']];
for (const [layer, net] of pours) {
  requireValue(await eda.pcb_PrimitivePour.create(net, layer, rectangle(30, 30, 920, 970), 'solid', false,
    `probe-${layer}`, 1, 8, false), `create copper boundary on ${layer}`);
}
const rebuilt = await eda.pcb_PrimitivePour.rebuildAllCopperRegions();
const filled = await eda.pcb_PrimitivePoured.getAll();
if (rebuilt.length !== 4 || filled.length !== 4 || filled.some(item => !item.getState_PourFills().length)) {
  throw new Error('four nonempty copper fills were not produced');
}
requireValue(await eda.pcb_Document.save(), 'save PCB');
await eda.pcb_Drc.check(true, false, true);
const pcbCheck = await eda.pcb_Drc.checkDetailed({ includeGroups: true });
const gerberFile = await eda.pcb_ManufactureData.getGerberFile('Probe-Gerber', false, 'mm');
const files = await Promise.all([bytes(schematicFile, 'Probe-Netlist.enet'), bytes(gerberFile, 'Probe-Gerber.zip')]);
return {
  projectName, projectId, pageUuid: page.uuid, pcbUuid: board.pcb.uuid, projectRoots: await eda.sys_FileSystem.getProjectsPaths(),
  schematicCheck, pcbCheck, layers: layers.map(({ id, name }) => ({ id, name })),
  fillCount: filled.length, fillRegions: filled.map(item => item.getState_PourFills().length),
  runtimeVersion: eda.sys_Environment.getEditorCurrentVersion(), files,
};
