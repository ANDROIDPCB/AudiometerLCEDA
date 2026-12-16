const cs=await eda.pcb_PrimitiveComponent.get(await eda.pcb_PrimitiveComponent.getAllPrimitiveId());
if(cs.length!==124)throw Error('Select Hardware V0.4 PCB');
const r=cs.find(c=>c.getState_Designator()==='R1');
if(!await eda.pcb_PrimitiveComponent.modify(r.getState_PrimitiveId(),{x:314}))throw Error('D1 legend clearance');
for(const [ref,x,y] of [['R55',1261,1501],['R56',1149,1553]]){
 const c=cs.find(c=>c.getState_Designator()===ref);
 if(!await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(),{x,y}))throw Error(ref);
}
const pos={
 D1:[20,1048],D5:[235,1645],D6:[108,803],F1:[16,1125],SW2:[1740,1940],SW3:[255,1974],SW4:[2250,1176],
 C56:[828,1164],R21:[883,1081],Q4:[407,1565],R23:[317,1702],R6:[797,185],J5:[1916,154],
 R53:[706,1230],R54:[845,1240],R55:[1320,1434],R56:[1210,1602],R57:[700,1864],R58:[786,1804],R59:[920,1648],
 R60:[423,870],Q5:[410,405],Q6:[514,982],
};
const moved=[];
for(const a of await eda.pcb_PrimitiveAttribute.getAll()){
 const label=a.getState_Value(),p=pos[label];
 if(a.getState_Key()!=='Designator'||!p)continue;
 if(!await eda.pcb_PrimitiveAttribute.modify(a.getState_PrimitiveId(),{x:p[0],y:p[1],rotation:0,alignMode:3,fontSize:30,lineWidth:5,valueVisible:true}))throw Error(label);
 moved.push(label);
}
if(!await eda.pcb_Document.save())throw Error('save');
return moved;
