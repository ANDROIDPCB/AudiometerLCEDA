const sheet = __CLI__.args?.sheet;
const project = await eda.dmt_Project.getCurrentProjectInfo();
if (project?.friendlyName !== 'AudiometerLCEDA-Bench-V01' || !sheet?.parts?.length) {
  throw new Error('Open the bench project and supply a nonempty sheet design.');
}

const board = project.data.find(item => item.schematic?.page?.some(page => page.name === sheet.name) && item.pcb);
const page = board?.schematic.page.find(page => page.name === sheet.name);
if (!page) throw new Error(`Unknown sheet ${sheet.name}`);

const scope = { projectId: project.uuid, schematicName: board.schematic.name, pageName: page.name };
const tab = await eda.dmt_EditorControl.openDocument(page.uuid);
if (!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)) || !(await eda.dmt_EditorControl.activateDocument(tab))) {
  throw new Error(`Cannot open ${sheet.name}`);
}
const initialNetlist = JSON.parse(await eda.sch_Netlist.getNetlist());
const existingRefs = new Set(Object.values(initialNetlist.components).map(part => part.props.Designator));
if (sheet.parts.some(part => existingRefs.has(part.ref))) throw new Error('A planned designator is already in the project');
if (sheet.paperSize) {
  const titleBlock = { Size: { showTitle: false, showValue: false, value: sheet.paperSize } };
  if (!(await eda.dmt_Schematic.modifySchematicPageTitleBlock(true, titleBlock))) throw new Error('Unable to set requested drawing size');
}

function checked(response, operation) {
  if (!response?.ok) throw new Error(`${operation}: ${JSON.stringify(response?.error)}`);
  return response.value;
}

const system = await eda.lib_LibrariesList.getSystemLibraryUuid();
const devices = new Map();
const ids = [...new Set(sheet.parts.map(part => part.lcsc))];
for (let index = 0; index < ids.length; index += 5) {
  await Promise.all(ids.slice(index, index + 5).map(async code => {
    const matches = await eda.lib_Device.getByLcscIds([code], system, true);
    const exact = matches.filter(device => (device.supplierId || device.otherProperty?.['Supplier Part']) === code);
    if (exact.length !== 1) throw new Error(`Expected one exact library item for ${code}; found ${exact.length}`);
    const device = exact[0];
    const libraryUuid = device.libraryUuid || system;
    const symbolUuid = device.symbolUuid || device.symbol?.uuid;
    const geometry = await eda.lib_Symbol.getGeometry(symbolUuid, libraryUuid);
    if (!geometry?.pins?.length) throw new Error(`No symbol geometry for ${code}`);
    devices.set(code, { ...device, libraryUuid, geometry });
  }));
}

const plannedPins = new Map();
for (const part of sheet.parts) {
  const device = devices.get(part.lcsc);
  const pinNumbers = [...new Set(device.geometry.pins.map(pin => String(pin.pinNumber)))].sort();
  const configured = Object.keys(part.pins).sort();
  if (pinNumbers.join() !== configured.join()) {
    throw new Error(`${part.ref} ${device.name} pins ${pinNumbers.join(' ')} differ from plan ${configured.join(' ')}`);
  }
  if (part.device && part.device !== device.name) throw new Error(`${part.ref}: unexpected part name ${device.name}`);
  for (const [pin, net] of Object.entries(part.pins)) {
    const key = `${part.ref}.${pin}`;
    if (plannedPins.has(key)) throw new Error(`Duplicate ${key}`);
    plannedPins.set(key, net);
  }
}
for (const [net, route] of sheet.routes || []) {
  for (const key of route.filter(point => typeof point === 'string')) {
    if (plannedPins.get(key) !== net) throw new Error(`Route ${net} conflicts with the pin plan at ${key}`);
  }
}

const measuredPins = new Map();
for (const part of sheet.parts) {
  const device = devices.get(part.lcsc);
  const { primitiveId } = checked(await eda.sch_SourcePrimitiveComponent.add({
    ...scope, libraryUuid: device.libraryUuid, name: device.name, designator: part.ref,
    x: part.x, y: part.y, rotation: part.rotation || 0, mirror: part.mirror || false,
  }), `place ${part.ref}`);
  const pins = checked(await eda.sch_SourcePin.getGeometry({ ...scope, primitiveId }), `read ${part.ref}`);
  for (const pin of pins) {
    const key = `${part.ref}.${pin.pinNumber}`;
    if (measuredPins.has(key)) throw new Error(`Duplicate placed pin ${key}`);
    if (!plannedPins.has(key)) throw new Error(`Unexpected placed pin ${key}`);
    measuredPins.set(key, { ...pin, primitiveId });
    if (plannedPins.get(key) === null) {
      checked(await eda.sch_SourcePin.setNoConnect({ ...scope, primitiveId, pinId: pin.pinId }), `mark ${key} NC`);
    }
  }
}

const drawnPins = new Set();
async function addWire(net, points) {
  const line = points.flat();
  for (let i = 2; i < line.length; i += 2) {
    if (line[i] !== line[i - 2] && line[i + 1] !== line[i - 1]) throw new Error(`Nonorthogonal segment of ${net}: ${line}`);
  }
  checked(await eda.sch_SourcePrimitiveWire.add({ ...scope, line, net }), `wire ${net}`);
}

for (const [net, route] of sheet.routes || []) {
  const points = route.map(point => {
    if (Array.isArray(point)) return point;
    const pin = measuredPins.get(point);
    drawnPins.add(point);
    return [pin.x, pin.y];
  });
  await addWire(net, points);
}

const displacements = { left: [-50, 0], right: [40, 0], top: [0, 35], bottom: [0, -35] };
for (const [key, net] of plannedPins) {
  if (net === null || drawnPins.has(key)) continue;
  const pin = measuredPins.get(key);
  const [offsetX, offsetY] = displacements[pin.side];
  const [x, y] = sheet.labels?.[key] || [pin.x + offsetX, pin.y + offsetY];
  await addWire(net, [[pin.x, pin.y], [x, y]]);
  checked(await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...scope, net, x, y }), `label ${key}`);
}
for (const [net, x, y] of sheet.wireLabels || []) {
  checked(await eda.sch_SourcePrimitiveAttribute.addNetLabel({ ...scope, net, x, y }), `label ${net}`);
}
for (const [text, x, y] of sheet.notes || []) {
  checked(await eda.sch_SourcePrimitiveText.add({ ...scope, text, x, y }), 'write module annotation');
}

checked(await eda.sch_SourceDocument.waitForPersistReady({ projectId: project.uuid }), 'persist schematic source');
checked(await eda.sch_Document.waitForAllDocsConsistent({ timeoutMs: 30000 }), 'refresh schematic model');
if (!(await eda.sch_Document.save())) throw new Error(`Cannot save ${sheet.name}`);

const netlist = JSON.parse(await eda.sch_Netlist.getNetlist());
const components = new Map(Object.values(netlist.components).map(component => [component.props.Designator, component]));
const pinChecks = [];
for (const [key, expected] of plannedPins) {
  const [ref, pin] = key.split('.');
  const component = components.get(ref);
  if (!component || (expected !== null && !Object.hasOwn(component.pinInfoMap, pin))) {
    throw new Error(`Missing ${key} from netlist`);
  }
  const actual = component.pinInfoMap[pin]?.net || null;
  if (actual !== expected) throw new Error(`${key}: expected ${expected}, got ${actual}`);
  pinChecks.push({ ref, pin, net: actual });
}

const erc = await eda.sch_Drc.check(true, false, true);
return { projectName: project.friendlyName, sheet: sheet.name, uuid: page.uuid, partCount: sheet.parts.length, pinChecks, erc };
