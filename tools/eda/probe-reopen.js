const expectedId = __CLI__.args?.projectId;
if (!expectedId) throw new Error('probe project ID is required');
let project = await eda.dmt_Project.getCurrentProjectInfo();
if (!project) {
  if (!(await eda.dmt_Project.openProject(expectedId))) throw new Error('reopen registered folder project');
  if (!(await eda.dmt_Project.waitForReady(expectedId))) throw new Error('reopened project tree not ready');
  project = await eda.dmt_Project.getCurrentProjectInfo();
}
if (project?.uuid !== expectedId) throw new Error('unexpected project after reopening');
const board = project.data.find(item => item.schematic?.page?.length && item.pcb);
if (!project.friendlyName.startsWith('Audiometer-CLI-Probe-') || !board) throw new Error('not the capability probe');
const tab = await eda.dmt_EditorControl.openDocument(board.pcb.uuid);
if (!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)) || !(await eda.dmt_EditorControl.activateDocument(tab))) {
  throw new Error('PCB tab unavailable');
}
const componentIds = await eda.pcb_PrimitiveComponent.getAllPrimitiveId();
const traceIds = await eda.pcb_PrimitiveLine.getAllPrimitiveId(undefined, 1);
const viaIds = await eda.pcb_PrimitiveVia.getAllPrimitiveId();
const fills = await eda.pcb_PrimitivePoured.getAll();
const boundaries = await eda.pcb_PrimitivePour.getAll();
const fillByBoundary = new Map(fills.map(f => [f.getState_PourPrimitiveId(), f.getState_PourFills().length]));
const copper = boundaries.map(f => ({ layer: f.getState_Layer(), net: f.getState_Net(), filledRegions: fillByBoundary.get(f.getState_PrimitiveId()) || 0 }));
if (componentIds.length !== 2 || traceIds.length !== 2 || viaIds.length !== 2 || copper.length !== 4 || copper.some(p => !p.filledRegions)) {
  throw new Error('saved objects did not survive reopening: ' + JSON.stringify({ componentIds, traceIds, viaIds, copper }));
}
await eda.pcb_Drc.check(true, false, true);
const pcbCheck = await eda.pcb_Drc.checkDetailed({ includeGroups: true });
return { projectName: project.friendlyName, componentCount: componentIds.length, traceCount: traceIds.length,
  viaCount: viaIds.length, copper, pcbCheck };
