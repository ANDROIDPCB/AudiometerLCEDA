const name = 'AudiometerLCEDA-Bench-V01';
const sheetNames = ['01_电池与供电', '02_主控与USB', '03_音频编解码', '04_双路BTL输出', '05_应答与状态'];

function requireValue(value, step) {
  if (!value) throw new Error(step);
  return value;
}

const existing = await eda.dmt_Project.getCurrentProjectInfo();
if (existing && existing.friendlyName !== name) {
  throw new Error('Run in a dedicated, empty CLI session.');
}

let projectId = existing?.uuid;
if (!projectId) {
  projectId = requireValue(await eda.dmt_Project.createProject(
    name, 'audiometerlceda-bench-v01', undefined, undefined,
    'Portable audiometer V0.1 bench prototype', undefined, 'eprj3',
  ), 'create native project');
  requireValue(await eda.dmt_Project.openProject(projectId), 'open native project');
}

async function projectAfterRefresh() {
  requireValue(await eda.dmt_Project.waitForReady(projectId), 'wait for the project tree');
  const project = await eda.dmt_Project.getCurrentProjectInfo();
  if (project?.uuid !== projectId) throw new Error('focused project changed');
  return project;
}

let project = await projectAfterRefresh();
let board = project.data.find(item => item.schematic?.page?.length && item.pcb);
if (!board) {
  const schematicId = requireValue(await eda.dmt_Schematic.createSchematic(), 'create board schematic');
  project = await projectAfterRefresh();
  board = project.data.find(item => item.schematic?.page?.length && item.pcb);
  if (!board) {
    const info = await eda.dmt_Schematic.getSchematicInfo(schematicId);
    if (!info?.page?.length) requireValue(await eda.dmt_Schematic.createSchematicPage(schematicId), 'create initial sheet');
    const pcbId = requireValue(await eda.dmt_Pcb.createPcb(), 'create board PCB');
    requireValue(await eda.dmt_Board.createBoard(schematicId, pcbId), 'associate schematic and PCB');
    project = await projectAfterRefresh();
    board = requireValue(project.data.find(item => item.pcb?.uuid === pcbId && item.schematic?.page?.length), 'read associated board');
  }
}

const sheets = board.schematic.page.map(page => ({ uuid: page.uuid, name: page.name }));
if (sheets.length > sheetNames.length) throw new Error('unexpected sheets in target project');
for (const [index, sheetName] of sheetNames.entries()) {
  const sheetId = sheets[index]?.uuid || requireValue(await eda.dmt_Schematic.createSchematicPage(board.schematic.uuid), `create ${sheetName}`);
  if (sheets[index]?.name !== sheetName) {
    requireValue(await eda.dmt_Schematic.modifySchematicPageName(sheetId, sheetName), `rename ${sheetName}`);
    await projectAfterRefresh();
  }
}

project = await projectAfterRefresh();
board = project.data.find(item => item.pcb?.uuid === board.pcb.uuid);
if (sheetNames.some(name => !board.schematic.page.some(page => page.name === name))) throw new Error('sheet readback mismatch');
return {
  projectId,
  projectName: project.friendlyName,
  schematicName: board.schematic.name,
  pcbUuid: board.pcb.uuid,
  sheets: board.schematic.page.map(({ uuid, name }) => ({ uuid, name })),
};
