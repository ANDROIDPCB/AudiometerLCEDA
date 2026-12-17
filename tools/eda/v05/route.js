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
const branch=[];for(const [type,d] of records.values()){
 if(type==='LINE'&&[1,2].includes(d.layerId))seed.push([d.netName,d.layerId,d.startX,d.startY,d.endX,d.endY,d.width]);
 if(type==='VIA')old.push([d.netName,d.centerX,d.centerY]);
}
if(old.length!==235||seed.length!==806)throw Error('Unexpected seed');
for(const [net,x,y] of [['GND',690,1134],['3V3_D',790,1134],['SYS_SW',583,536],['AUD_5V',1190,193],['3V3_A',1410,195]])
 pads.push({net,x,y,ref:'TP',num:net,rotation:0,layer:1,shape:['ELLIPSE',39.4,39.4]});
for(const y of [1283.83,1512.17])pads.push({net:'',x:237.465,y,ref:'J2',num:'locating',rotation:0,layer:12,shape:['ELLIPSE',23.622,23.622]});
for(const p of pads.filter(p=>p.ref==="DS1")){pads.push({...p,layer:1,ref:"DS1top"});p.layer=2;}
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
land('MIC1.8');
link('U4.38','R61.1');
link('R61.1','R62.1');
link('R61.2','MIC1.3',[6]);
link('U4.39','MIC1.4',[6]);
link('MIC1.1','C58.1');
link('C58.1','D7.1');
link('D7.1','R63.2');
link('R63.1','C57.1');
link('U9.5','C60.1',[10,8]);
link('U9.1','C59.1',[10,8]);
link('U9.1','U9.3');
link('U9.5','DS1.2',[10,8]);
link('R64.1','DS1.2');
link('R65.1','R64.1');
link('DS1.4','R65.2');
link('DS1.3','R64.2');
link('R64.2','U4.32',[6]);
link('R65.2','U4.31',[6]);
land('C59.1');link('C57.1',{net:'3V3_D',x:1712,y:1318,layer:2},[10,8]);
for(const a of ['MIC1.5','MIC1.6','MIC1.7','C58.2','C57.2','R62.2','U9.2','C59.2','C60.2'])land(a);
link('MIC1.2','MIC1.7');link('D7.2','C58.2');
// MIC1 pin 5 must exit between the mask opening and BOOT_N on the opposite side.
// Keep clear of the original library orientation marker before the local legend ECO.
const oldReturn = grid.vias.find(v=>v[0]==='GND'&&v[1]===1970&&v[2]===1988);
if(!oldReturn||!grid.canVia(1926,2042))throw Error('Review MIC1 ground escape');
const previous=grid.lines.length;
grid.lines=grid.lines.filter(a=>!(a[0]==='GND'&&a[1]===2&&a[3]===1970&&[1926,1952].includes(a[2])));
if(grid.lines.length!==previous-2)throw Error('Review MIC1 branch');
oldReturn.splice(1,2,1926,2042);
grid.line('GND',2,1926,1970,1926,2042,10);
const plan={branch,existing:seed.length+branch.length,viaCount:old.length,lines:grid.lines,vias:grid.vias.slice(old.length),skipped};
console.log('added',plan.lines.length,plan.vias.length,'skipped',JSON.stringify(skipped));
fs.writeFileSync(out,JSON.stringify(plan,null,2)+'\n');
if(skipped.length)process.exitCode=1;
