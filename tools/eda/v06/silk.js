const pos={"J3":[2520,1912],"J4":[2516,105],"J7":[2820,1034],"U10":[2330,1050],"C61":[1934,1384],"C62":[1934,1006],"R66":[2184,1064],"R67":[2184,905],"C63":[2490,1028],"R68":[2530,1242],"R69":[2520,870],"D8":[2620,1050],"D9":[2820,856],"Q7":[1630,628],"R70":[1500,326],"R71":[1680,306]};
const moved=[];
for(const a of await eda.pcb_PrimitiveAttribute.getAll()){
 const label=a.getState_Value(),p=pos[label];
 if(a.getState_Key()!=='Designator'||!p)continue;
 if(!await eda.pcb_PrimitiveAttribute.modify(a.getState_PrimitiveId(),{x:p[0],y:p[1],rotation:0,alignMode:3,fontSize:30,lineWidth:5,valueVisible:true}))throw Error(label);
 moved.push(label);
}
if(!await eda.pcb_Document.save())throw Error('save');
return moved;
