const project = await eda.dmt_Project.getCurrentProjectInfo();
if (project?.friendlyName !== 'AudiometerLCEDA-Bench-V01') throw new Error('Open the bench project first');

async function collect(file) {
  if (!file?.size) throw new Error('Empty native export');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => resolve({ filename: file.name, size: file.size, base64: String(reader.result).split(',')[1] });
    reader.readAsDataURL(file);
  });
}

const board=project.data.find(b=>b.schematic?.page?.length&&b.pcb);
const tab=board&&await eda.dmt_EditorControl.openDocument(board.pcb.uuid);
if (!tab||!(await eda.dmt_EditorControl.waitForDocumentReady(tab))||!(await eda.dmt_EditorControl.activateDocument(tab)))throw Error('Cannot activate PCB');
await eda.pcb_Drc.check(true,false,true);
const drc=await eda.pcb_Drc.checkDetailed({includeGroups:true});
if (drc.totalCount!==0||drc.state!=='passed') throw Error('PCB check failed');
const stem='AudiometerLCEDA-Bench-DRAFT';
const gerber=await eda.pcb_ManufactureData.getGerberFile(stem,false,'mm');
const positions=await eda.pcb_ManufactureData.getPickAndPlaceFile(stem+'-PickPlace','csv','mm');
return {files:await Promise.all([collect(gerber),collect(positions)])};
