const project = await eda.dmt_Project.getCurrentProjectInfo();
if (project?.friendlyName !== 'AudiometerLCEDA-Bench-V01') throw new Error('Open the bench project first');

const pageName = __CLI__.args?.pageName;
const board = project.data.find(item => item.schematic?.page?.some(page => page.name === pageName) && item.pcb);
const page = board?.schematic.page.find(item => item.name === pageName);
if (!page) throw new Error(`Unknown page ${pageName}`);

const tab = await eda.dmt_EditorControl.openDocument(page.uuid);
if (!tab || !(await eda.dmt_EditorControl.waitForDocumentReady(tab)) || !(await eda.dmt_EditorControl.activateDocument(tab))) {
  throw new Error(`Cannot activate ${pageName}`);
}

async function collect(file) {
  if (!file?.size) throw new Error('Empty native export');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => resolve({ filename: file.name, size: file.size, base64: String(reader.result).split(',')[1] });
    reader.readAsDataURL(file);
  });
}

const stem = __CLI__.args?.filename || 'AudiometerLCEDA-Schematic';
const wholeBoard = __CLI__.args?.wholeBoard === true;
const target = wholeBoard ? 'Current Schematic' : 'Current Schematic Page';
const settings = wholeBoard ? { range: 'All', outputMethod: 'Merged sheet' } : undefined;
const pdf = await eda.sch_ManufactureData.getExportDocumentFile(stem, 'PDF', undefined, target, settings);
const netlist = await eda.sch_ManufactureData.getNetlistFile(stem, 'JLCEDA');
const bom = await eda.sch_ManufactureData.getBomFile(stem, 'csv');
return { files: await Promise.all([collect(pdf), collect(netlist), collect(bom)]) };
