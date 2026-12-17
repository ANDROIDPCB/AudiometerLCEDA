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
const branch=[];for(const [id,[kind,v]] of records){if(kind==="LINE" && /^HP_[LR]_[PN]$/.test(v.netName)){branch.push(id);records.delete(id)}}
for(const [type,d] of records.values()){
 if(type==='LINE'&&[1,2].includes(d.layerId))seed.push([d.netName,d.layerId,d.startX,d.startY,d.endX,d.endY,d.width]);
 if(type==='VIA')old.push([d.netName,d.centerX,d.centerY]);
}
if(old.length!==259||seed.length!==920||branch.length!==12)throw Error('Unexpected seed');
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
// Match the unchanged 0.5 mm BTL launch widths and keep the four runs on Top.
for(const [i,y] of [[0,0],[1,-938]]){
 const plus=i?'HP_R_P':'HP_L_P', minus=i?'HP_R_N':'HP_L_N';
 const rise=i?144:186;
 const h=y+1564+rise;
 for(const [n,seq] of [[minus,[[2070,y+1564],[2110,y+1564],[2050+rise,h-60],[2570,h-60],[2600,h-30],[2600,h+77],[2570,h+107],[2474,h+107],[2424,h+57],[2424,h]]],
                      [plus,[[2070,y+1484],[2106,y+1484],[2096+rise,h-90],[2838,h-90],[2928,h]]]]){
  for(let j=1;j<seq.length;j++)grid.line(n,1,...seq[j-1],...seq[j],20);
 }
}
const onBack=a=>({...get(a),layer:2});
const hp=[10,8,6];
link('U10.1','C63.1',[12,10,8]);
link('U10.5','U10.7', [8,6]);
link('U10.3','R66.1',hp);
link('U10.9','R67.1',hp);
link('U10.2','R68.1',hp);
link('U10.10','R69.1',hp);
link('R68.2','J7.4',hp);
link('R69.2','J7.2',hp);
link('D8.1',onBack('J7.4'),hp);
link('D9.1',onBack('J7.2'),hp);
for(const a of ['D8.2','D9.2','C63.2','U10.6','R66.2','R67.2','Q7.2','R71.2'])land(a);
link('U5.15','C61.1',[8,6]);
link('U5.14','C62.1',[8,6]);
link('C61.2','R66.1',hp);
link('C62.2','R67.1',hp);
link('Q7.3','R70.2');
link({net:'HP2_EN',x:1624,y:450,layer:2},'R71.1');
link('Q7.1',{net:'VBUS_PROTECTED',x:1746,y:816,layer:2});
link('C63.1',{net:'3V3_A',x:1458,y:1036,layer:2},[12,10]);
link('Q7.3',{net:'HP2_EN',x:2320,y:988,layer:1});
link('U4.25','R70.1',[6]);
for(const [x,y] of [[3050,1650],[3050,1400],[3050,889],[3050,487],[2994,100],[3000,1990],[2720,1500],[2700,500],[2210,280],[2726,884],[2520,1510]]){
 if(grid.canVia(x,y))grid.via('GND',x,y);
}

const plan={branch,existing:seed.length+branch.length,viaCount:old.length,lines:grid.lines,vias:grid.vias.slice(old.length),skipped};
console.log('added',plan.lines.length,plan.vias.length,'skipped',JSON.stringify(skipped));
fs.writeFileSync(out,JSON.stringify(plan,null,2)+'\n');
if(skipped.length)process.exitCode=1;
