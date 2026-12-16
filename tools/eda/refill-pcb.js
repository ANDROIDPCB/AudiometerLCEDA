const project = await eda.dmt_Project.getCurrentProjectInfo();
if (project?.friendlyName !== 'AudiometerLCEDA-Bench-V01') throw new Error('Open the bench project first');
const board = project.data.find(item => item.schematic?.page?.length && item.pcb);
const tab = board && await eda.dmt_EditorControl.openDocument(board.pcb.uuid);
if (!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)) || !(await eda.dmt_EditorControl.activateDocument(tab))) {
  throw new Error('Cannot activate bench PCB');
}

const base = [14,14,'L',2756,14,2756,2056,14,2056,14,14];
const areas = [
  ['TOP_GND',1,'GND',base],
  ['L2_REFERENCE_GND',15,'GND',base],
  ['L3_SYS_SW',16,'SYS_SW',[315,358,'L',1050,358,1050,859,315,859,315,358]],
  ['L3_3V3_D',16,'3V3_D',[310,880,'L',1066,880,1066,648,1414,648,1414,1018,1314,1018,1314,1290,1730,1290,1730,1450,1298,1450,1298,2056,310,2056,310,880]],
  ['L3_3V3_A',16,'3V3_A',[1315,234,'L',1535,234,1535,1270,1315,1270,1315,1030,1428,1030,1428,632,1315,632,1315,234]],
  ['L3_AUD_5V',16,'AUD_5V',[442,38,'L',2125,38,2125,1825,1750,1825,1750,1270,1550,1270,1550,215,1298,215,1298,535,1066,535,1066,340,442,340,442,38]],
  ['L3_GND',16,'GND',base],
  ['BOTTOM_GND',2,'GND',base],
];
const existing = await eda.pcb_PrimitivePour.getAll();
if (existing.length && existing.length!==areas.length) throw Error('Unrecognized existing polygons');
for (const [name,layer,net,bounds] of areas) {
  if (existing.some(p=>p.getState_Layer()===layer && p.getState_Net()===net)) continue;
  const priority = name==='L3_GND'?99:0;
  if (!(await eda.pcb_PrimitivePour.create(net,layer,eda.pcb_MathPolygon.createPolygon(bounds),'solid',false,name,priority,8,false))) throw Error('Cannot create '+name);
}

await eda.pcb_PrimitivePour.rebuildAllCopperRegions();
const boundaries = await eda.pcb_PrimitivePour.getAll();
const fills = await eda.pcb_PrimitivePoured.getAll();
const polygonCounts = new Map(fills.map(fill => [fill.getState_PourPrimitiveId(), fill.getState_PourFills().length]));
const copper = boundaries.map(pour => ({
  layer: pour.getState_Layer(), net: pour.getState_Net(),
  regions: polygonCounts.get(pour.getState_PrimitiveId()) || 0,
}));
if (!(await eda.pcb_Document.save())) throw new Error('Cannot save copper geometry');
await eda.pcb_Drc.check(true, false, true);
const drc = await eda.pcb_Drc.checkDetailed({ includeGroups: true });
return { copper, drc };
