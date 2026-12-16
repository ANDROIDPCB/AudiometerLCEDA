// Read actual geometry after placement, keep every existing track as an obstacle.
const fs=require('node:fs'), Grid=require('../route-grid');
const [pcb,padFile,out]=process.argv.slice(2);
const pads=JSON.parse(fs.readFileSync(padFile,'utf8').trim()).value;
const seed=[],old=[];
let active=false;
const records=new Map();
for(const row of fs.readFileSync(pcb,'utf8').split(/\r?\n/)){
 if(!row.startsWith('{'))continue;
 const i=row.indexOf('||'),{type,id}=JSON.parse(row.slice(0,i)),raw=row.slice(i+2).replace(/\|+$/,'');
 if(type==='DOCHEAD')active=JSON.parse(raw).docType==='PCB';
 else if(active&&['LINE','VIA'].includes(type)){
   if(raw)records.set(id,[type,JSON.parse(raw)]);
   else records.delete(id);
 }
}
const branch=['c7a7142d430f01fd','70c8391e6bbfbf9a','dbb98382d9ded572','7a066e84ab93dfa9','5802cfad8cf05681'];
for(const id of branch){
 if(records.get(id)?.[1].netName!=='GND')throw Error('Unexpected U1 ground route');
 records.delete(id);
}
for(const [type,d] of records.values()){
 if(type==='LINE'&&[1,2].includes(d.layerId))seed.push([d.netName,d.layerId,d.startX,d.startY,d.endX,d.endY,d.width]);
 if(type==='VIA')old.push([d.netName,d.centerX,d.centerY]);
}
if(old.length!==195||seed.length<630)throw Error('Unexpected seed');
for(const [net,x,y] of [['GND',690,1134],['3V3_D',790,1134],['SYS_SW',583,536],['AUD_5V',1190,193],['3V3_A',1410,195]])
 pads.push({net,x,y,ref:'TP',num:net,rotation:0,layer:1,shape:['ELLIPSE',39.4,39.4]});
for(const y of [1283.83,1512.17])pads.push({net:'',x:237.465,y,ref:'J2',num:'locating',rotation:0,layer:12,shape:['ELLIPSE',23.622,23.622]});
const grid=new Grid(pads,seed);
for(const v of old)grid.via(...v);
let skipped=[];
const get=s=>typeof s==='string'?pads.find(a=>a.ref+'.'+a.num===s):s;
function link(a,b,widths=[8,6]){
 const p=get(a),q=get(b),n=p.net;
 if(!n||n!==q.net)throw Error('bad endpoints '+a+' '+b);
 for(const w of widths){
  grid.mask(n,w);
  const path=grid.find(p,q,{limit:900000,viaCost:390});
  if(path){
   grid.connect(n,path,w);
   console.log(n,a,b,w,path.map(x=>x.join(',')).join(' '));
   return;
  }
 }
 skipped.push([a,b]);
}
function land(a){
 const p=get(a),n=p.net;
 if(!['3V3_D','GND'].includes(n))throw Error(a);
 const plane=n==='GND'?()=>true:(x,y)=>x>341&&x<1264&&y>914&&y<2015;
 for(const w of [10,8,6]){
  grid.mask(n,w);
  const path=grid.find(p,null,{plane,top:true,limit:200000});
  if(path){grid.connect(n,path,w,true);return}
 }
 skipped.push(a);
}
link('U4.18','C56.1');
link('C56.1','R54.1');
link('R54.1','R53.2');
land('C56.2');land('R54.2');
link('U1.8',{x:412,y:774,net:'GND'},[10,8]);
link('U1.9','Q6.3');
link('U4.23','R56.2');
link('U4.24','R55.2');
land('R55.1');land('R56.1');
link('Q6.2','U4.23');
link('U1.7','R55.2');
link('U4.9','R57.1');link('U4.11','R59.2');
link('U4.10','R58.2');


link('Q5.3','R53.1');
link('D5.1','R57.2');link('D5.3','R58.1');link('D5.4','R59.1');
link('R60.1','D6.1');
link('D6.2','Q6.3');
link('Q5.2',{net:'BAT',x:202,y:570,layer:2},[12,10,8]);
link('Q5.1','Q3.1');
link('R60.2','C3.1',[10,8]);
for(const a of ['Q6.1','D5.2'])land(a);
const plan={branch,existing:seed.length+branch.length,viaCount:old.length,lines:grid.lines,vias:grid.vias.slice(old.length),skipped};
console.log('added',plan.lines.length,plan.vias.length,'skipped',JSON.stringify(skipped));
fs.writeFileSync(out,JSON.stringify(plan,null,2)+'\n');
if(skipped.length)process.exitCode=1;
