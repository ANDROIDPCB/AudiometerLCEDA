const pos={"C61": [2166, 1040], "C62": [2166, 1011], "R66": [2432, 1054], "R67": [2432, 994], "C55": [1989, 934]};
const moved=[];
for(const a of await eda.pcb_PrimitiveAttribute.getAll()){
 const label=a.getState_Value(),p=pos[label];
 if(a.getState_Key()!=='Designator'||!p)continue;
 if(!await eda.pcb_PrimitiveAttribute.modify(a.getState_PrimitiveId(),{x:p[0],y:p[1],rotation:0,alignMode:3,fontSize:30,lineWidth:5,valueVisible:true}))throw Error(label);
 moved.push(label);
}
if(moved.length!==Object.keys(pos).length)throw Error('Incomplete designators');
const S=eda.pcb_PrimitiveString;
const labels=await S.getAll();
for(const y of [1114,930]){
 if(labels.some(p=>p.getState_Text()==='+'&&p.getState_X()===2058&&p.getState_Y()===y))continue;
 if(!await S.create(3,2058,y,'+','default',38,6,3,0,false,0,false,false))throw Error('Polarity');
}
if(!await eda.pcb_Document.save())throw Error('save');
return moved;
