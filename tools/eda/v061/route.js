// Read actual geometry after placement, keep every existing track as an obstacle.
require('../../../hardware/bench-layout').width=3090;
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
const branch=[];
for(const [type,d] of records.values()){
 if(type==='LINE'&&[1,2].includes(d.layerId))seed.push([d.netName,d.layerId,d.startX,d.startY,d.endX,d.endY,d.width]);
 if(type==='VIA')old.push([d.netName,d.centerX,d.centerY]);
}
if(old.length!==272||seed.length!==955)throw Error('Unexpected seed');
for(const [net,x,y] of [['GND',690,1134],['3V3_D',790,1134],['SYS_SW',583,536],['AUD_5V',1190,193],['3V3_A',1410,195]])
 pads.push({net,x,y,ref:'TP',num:net,rotation:0,layer:1,shape:['ELLIPSE',39.4,39.4]});
for(const y of [1283.83,1512.17])pads.push({net:'',x:237.465,y,ref:'J2',num:'locating',rotation:0,layer:12,shape:['ELLIPSE',23.622,23.622]});
for(const p of pads.filter(p=>p.ref==="DS1")){pads.push({...p,layer:1,ref:"DS1top"});p.layer=2;}
for(const x of [3013.795,2777.575])pads.push({net:"",ref:"J7",num:"NPTH",x,y:1040,layer:12,rotation:0,shape:["ELLIPSE",47.244,47.244]});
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
 const plane=n==='GND'?()=>true:(x,y)=>(x>341&&x<1264&&y>914&&y<2015)||(x>1100&&x<1360&&y>680&&y<980)||(x>1100&&x<1680&&y>1320&&y<1420);
 for(const w of [10,8,6]){
  grid.mask(n,w);
  const path=grid.find(p,null,{plane,top:true,limit:200000});
  if(path){grid.connect(n,path,w,true);return}
 }
 skipped.push(a);
}
link('C61.2','R66.1',[10,8]);
link('C62.2','R67.1',[10,8]);
link('R66.1','R68.1',[10,8]);
link('R67.1','R69.1',[10,8]);
land('R66.2');
land('R67.2');
link('U5.15','C61.1',[8,6]);
link('U5.14','C62.1',[8,6]);
const plan={branch,existing:seed.length+branch.length,viaCount:old.length,lines:grid.lines,vias:grid.vias.slice(old.length),skipped};
console.log('added',plan.lines.length,plan.vias.length,'skipped',JSON.stringify(skipped));
fs.writeFileSync(out,JSON.stringify(plan,null,2)+'\n');
if(skipped.length)process.exitCode=1;
