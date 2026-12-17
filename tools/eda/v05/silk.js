const pos={"DS1":[1230,185],"MIC1":[1840,2025],"C58":[2210,1950],"D7":[2180,1855],"R63":[2080,1720],"C57":[2295,1780],"R61":[1190,1910],"R62":[1190,1982],"U9":[910,520],"C59":[1030,833],"C60":[765,603],"R64":[1170,490],"R65":[1390,466]};
const moved=[];
for(const a of await eda.pcb_PrimitiveAttribute.getAll()){
 const label=a.getState_Value(),p=pos[label];
 if(a.getState_Key()!=='Designator'||!p)continue;
 if(!await eda.pcb_PrimitiveAttribute.modify(a.getState_PrimitiveId(),{x:p[0],y:p[1],rotation:0,alignMode:3,fontSize:30,lineWidth:5,valueVisible:true}))throw Error(label);
 moved.push(label);
}
if(!await eda.pcb_Document.save())throw Error('save');
return moved;
