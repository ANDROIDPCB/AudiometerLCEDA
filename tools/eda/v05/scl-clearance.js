// Move the rear SCL path away from the projection of the top-layer VREF trace.
const L=eda.pcb_PrimitiveLine;
const src=await L.getAll('OLED_SCL',2);
const expected=[[1154,420,1154,470],[1154,470,1404,720],[1404,720,1528,720]];
const ids=expected.map(coords=>src.find(t=>[t.getState_StartX(),t.getState_StartY(),t.getState_EndX(),t.getState_EndY()].every((v,i)=>v===coords[i]))?.getState_PrimitiveId());
if(ids.some(x=>!x))throw Error('Unexpected OLED clock path');
const path=[[1202,434],[1240,472],[1286,472],[1304,490],[1304,518],[1340,554],[1400,554],[1470,624],[1470,662],[1528,720]];
for(let i=1;i<path.length;i++)if(!await L.create('OLED_SCL',2,...path[i-1],...path[i],6))throw Error('SCL creation');
if(!await L.delete(ids))throw Error('Branch deletion');
return await eda.pcb_Document.save();
