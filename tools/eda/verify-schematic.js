const plannedSheets = __CLI__.args?.sheets;
const project = await eda.dmt_Project.getCurrentProjectInfo();
if (project?.friendlyName !== 'AudiometerLCEDA-Bench-V01' || !Array.isArray(plannedSheets) || !plannedSheets.length) {
  throw new Error('Open the bench project and supply the schematic manifests.');
}

const board = project.data.find(item => item.schematic && item.pcb);
const page = board?.schematic.page.find(candidate => candidate.name === plannedSheets[0].name);
const tab = page && await eda.dmt_EditorControl.openDocument(page.uuid);
if (!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)) || !(await eda.dmt_EditorControl.activateDocument(tab))) {
  throw new Error('Cannot open board schematic');
}

const sourceSync = await eda.sch_SourceDocument.waitForPersistReady({ projectId: project.uuid });
const canvasSync = await eda.sch_Document.waitForAllDocsConsistent({ timeoutMs: 30000 });
if (!sourceSync.ok || !canvasSync.ok || !(await eda.sch_Document.save())) throw new Error('Cannot persist board schematic');

const planned = plannedSheets.flatMap(sheet => sheet.parts);
const model = JSON.parse(await eda.sch_Netlist.getNetlist());
const actual = Object.values(model.components).filter(entry => entry.props.Designator);
const components = new Map(actual.map(entry => [entry.props.Designator, entry]));
if (planned.length !== actual.length || actual.length !== components.size) {
  throw new Error(`Expected ${planned.length} unique devices, found ${actual.length}`);
}

const terminals = [];
const catalog = [];
for (const part of planned) {
  const component = components.get(part.ref);
  if (!component || component.props['Supplier Part'] !== part.lcsc) throw new Error(`Part differs from plan at ${part.ref}`);
  for (const [pin, net] of Object.entries(part.pins)) {
    const actualNet = component.pinInfoMap[pin]?.net || null;
    if (actualNet !== net) throw new Error(`${part.ref}.${pin}: expected ${net}, got ${actualNet}`);
    terminals.push({ ref: part.ref, pin, net: actualNet });
  }
  catalog.push({ ref: part.ref, lcsc: part.lcsc, part: component.props['Manufacturer Part'], footprint: component.props.Footprint });
}

const outputs = ['HP_L_N', 'HP_L_P', 'HP_R_N', 'HP_R_P'];
const btl = outputs.map(net => {
  const pins = terminals.filter(terminal => terminal.net === net).map(({ ref, pin }) => `${ref}.${pin}`);
  if (pins.length !== 2 || pins.filter(pin => /^J[34]\.[34]$/.test(pin)).length !== 1) {
    throw new Error(`Unexpected BTL output terminal set: ${net} ${pins.join(' ')}`);
  }
  return { net, pins };
});

return {
  project: project.friendlyName,
  sheets: plannedSheets.map(sheet => ({ name: sheet.name, parts: sheet.parts.length })),
  componentCount: actual.length,
  terminalCount: terminals.length,
  nativeErc: await eda.sch_Drc.check(true, false, true),
  btl, terminals, catalog,
};
