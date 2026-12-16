// Shift the F1 branch onto the existing 24 mil VBUS trunk at (374,1036).
const api=eda.pcb_PrimitiveLine;
const ids=['fc15cdcb778d83d5','5b40a779a6d0ae8b','e44f596c544e14dc'];
const old=await api.getAllPrimitiveId('VBUS_PROTECTED',1);
if(!ids.every(id=>old.includes(id)))throw Error('Not the original branch');
for(const [x,y,a,b] of [[374,1036,290,1120],[290,1120,278,1120]])
 if(!await api.create('VBUS_PROTECTED',1,x,y,a,b,24))throw Error('Replacement branch');
if(!await api.delete(ids))throw Error('Branch change failed');
if(!await eda.pcb_Document.save())throw Error('Save');
return {rerouted:'VBUS_PROTECTED'};
