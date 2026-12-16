const layout = __CLI__.args?.layout;
const project = await eda.dmt_Project.getCurrentProjectInfo();
if (project?.friendlyName !== 'AudiometerLCEDA-Bench-V01' || !layout?.positions) throw new Error('Open the bench PCB and supply placement');
const board = project.data.find(item => item.schematic?.page?.length && item.pcb);
const tab = board && await eda.dmt_EditorControl.openDocument(board.pcb.uuid);
if (!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)) || !(await eda.dmt_EditorControl.activateDocument(tab))) {
  throw new Error('Cannot activate bench PCB');
}

function ensure(value, message) {
  if (!value) throw new Error(message);
  return value;
}

function rectangle(x0, y0, x1, y1) {
  return eda.pcb_MathPolygon.createPolygon([x0, y0, 'L', x1, y0, x1, y1, x0, y1, x0, y0]);
}

const components = await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
const actualRefs = components.map(item => item.getState_Designator()).sort();
if (actualRefs.join() !== Object.keys(layout.positions).sort().join()) {
  const missing = actualRefs.filter(ref => !layout.positions[ref]);
  const extra = Object.keys(layout.positions).filter(ref => !actualRefs.includes(ref));
  throw new Error(`Placement inventory mismatch, missing ${missing.join(' ')}, extra ${extra.join(' ')}`);
}
if ((await eda.pcb_PrimitiveLine.getAllPrimitiveId()).length || (await eda.pcb_PrimitiveVia.getAllPrimitiveId()).length) {
  throw new Error('Presence of routing prevents re-placement');
}

for (const component of components) {
  const ref = component.getState_Designator();
  const [x, y, rotation = 0] = layout.positions[ref];
  ensure(await eda.pcb_PrimitiveComponent.modify(component.getState_PrimitiveId(), { x, y, rotation }), `Cannot place ${ref}`);
}

const outline = rectangle(0, 0, layout.width, layout.height);
const outlines = await eda.pcb_PrimitivePolyline.getAll(undefined, 11);
if (outlines.length > 1) throw new Error('Unexpected additional board outline');
if (outlines.length) {
  ensure(await eda.pcb_PrimitivePolyline.modify(outlines[0].getState_PrimitiveId(), { polygon: outline }), 'Cannot update board outline');
} else {
  ensure(await eda.pcb_PrimitivePolyline.create('', 11, outline, 5), 'Cannot create board outline');
}
const regions = await eda.pcb_PrimitiveRegion.getAll();
const complexPolygon = rectangle(...layout.antenna);
const prefix = JSON.stringify(complexPolygon.getSource());
const antenna = regions.find(region => region.getState_Layer() === 12
  && JSON.stringify(region.getState_ComplexPolygon().getSource()) === prefix
  && [5, 6, 7, 8].every(rule => region.getState_RuleType().includes(rule)));
const previous = regions.find(r => r.getState_Layer() === 12 && r.getState_PrimitiveId() === 'e2ca2c6e90d038b6');
if (!antenna && previous) {
  ensure(await eda.pcb_PrimitiveRegion.modify(previous.getState_PrimitiveId(), { complexPolygon }), 'Cannot relocate bench antenna keepout');
} else if (!antenna) {
  ensure(await eda.pcb_PrimitiveRegion.create(12, complexPolygon, [5, 6, 7, 8], 'ESP32_S3_ANTENNA_NO_COPPER', 6, true), 'Cannot set all-layer antenna copper keepout');
}

const existingPairs = await eda.pcb_Drc.getAllDifferentialPairs();
const pairs = [
  ['USB_DEVICE', 'USB_DP_MCU', 'USB_DN_MCU'], ['USB_CONNECTOR', 'USB_DP_CONN', 'USB_DN_CONN'],
  ['HEADPHONE_L', 'HP_L_P', 'HP_L_N'], ['HEADPHONE_R', 'HP_R_P', 'HP_R_N'],
];
if (!existingPairs?.length) {
  for (const [name, positive, negative] of pairs) ensure(await eda.pcb_Drc.createDifferentialPair(name, positive, negative), `Cannot define ${name}`);
}

ensure(await eda.pcb_Document.save(), 'Cannot save placement');
await eda.pcb_Drc.check(true, false, true);
const drc = await eda.pcb_Drc.checkDetailed({ includeGroups: true });
return { componentCount: components.length, boardSizeMil: [layout.width, layout.height], drc };
