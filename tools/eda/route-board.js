const fs=require('node:fs');
const Grid=require('./route-grid');
const zones=require('../../hardware/copper-zones');
const pads=JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,'')).value;
const primary=require('../../hardware/critical-traces')(pads);
const done=new Set(primary.map(l=>l[0]));
const testPoints=[['GND',690,1134],['3V3_D',790,1134],['SYS_SW',583,536],['AUD_5V',1190,193],['3V3_A',1410,195]];
for(const [net,x,y] of testPoints) pads.push({net,x,y,ref:'TP',num:net,rotation:0,layer:1,shape:['ELLIPSE',39.4,39.4]});
// J2 has two locating bores implemented as multilayer circular fill primitives.
// getAllPinsByPrimitiveId does not include these mechanical obstacles.
for (const y of [1283.83,1512.17]) pads.push({net:'',x:237.465,y,ref:'J2',num:'locating',rotation:0,layer:12,shape:['ELLIPSE',23.622,23.622]});
const pcb=new Grid(pads,primary);
const byNet=net=>pads.filter(a=>a.net===net);
const all=[...new Set(pads.map(p=>p.net).filter(Boolean))];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const key=p=>p.ref+'.'+p.num;
const skipped=[];
const connections=[];
function tryEdge(net,p,q,t,top=false) {
  pcb.mask(net,t);
  const route=pcb.find(p,q,{top,limit:900000,viaCost:top?1200:500});
  if(!route) return false;
  pcb.connect(net,route,t);
  connections.push([net,key(p),key(q),t,route.filter((a,i)=>i&&route[i-1][2]!==a[2]).length]);
  return true;
}
function tree(net,widths=[8],top=false) {
  if(done.has(net))return;
  const remaining=byNet(net);
  const tree=[remaining.shift()];
  while(remaining.length) {
    const options=[];
    for(const a of tree) for(const b of remaining) options.push([dist(a,b),a,b]);
    options.sort((a,b)=>a[0]-b[0]);
    let success;
    for(const [d,a,b] of options.slice(0,4)) {
      for(const t of widths) {
        if(tryEdge(net,a,b,t,top)) {success=b;break;}
      }
      if(success)break;
    }
    if(!success) {skipped.push([net,...remaining.map(key)]);break;}
    tree.push(success);remaining.splice(remaining.indexOf(success),1);
  }
  done.add(net);
}
const landed=new Map();
function land(p,widths) {
  const n=p.net;
  const near=landed.get(n)||[];
  let available=near.map(q=>[dist(p,q),q]).sort((a,b)=>a[0]-b[0]);
  if (available.length && available[0][0]<57) {
    for(const t of widths) if(tryEdge(n,p,available[0][1],t,true)) {
      near.push(p);return;
    }
  }
  const plane=n==='GND'?()=>true:(x,y)=>zones[n].some(([l,b,r,t])=>x>=l+18&&x<=r-18&&y>=b+18&&y<=t-18);
  for(const t of widths) {
    pcb.mask(n,t);
    const route=pcb.find(p,null,{plane,top:true,limit:75000});
    if(route) {
      pcb.connect(n,route,t,true);
      near.push(p);
      landed.set(n,near);
      return;
    }
  }
  for(const [d,q] of available.slice(0,3)) {
    if(d<550 && tryEdge(n,p,q,8)) {near.push(p);return;}
  }
  skipped.push([n,key(p),p.x,p.y]);
}
const group=rx=>all.filter(n=>rx.test(n));
const lookup=(ref,num)=>pads.find(p=>p.ref===ref&&p.num===String(num));
function lead(ref,num,x,y,t=8) {
  const p=lookup(ref,num);
  pcb.line(p.net,1,p.x,p.y,x,y,t);
  p.x=x;p.y=y;
}
for(const [pin,x,y] of [[26,1325,921.2],[4,1325,921.2],[18,1325,974.4],[13,1325,974.4]]) {
  const p=lookup('U5',pin);
  pcb.line('GND',1,pin===4||pin===18?1325:p.x,p.y,x,y,8);
}
pcb.line('GND',1,1325,921.2,1325,939,10);
pcb.line('GND',1,1325,939,1325,974.4,10);
pcb.line('GND',1,1249,921.2,1209,921.2,8);pcb.line('GND',1,1209,921.2,1209,952,8);pcb.via('GND',1209,952);
for(const pin of [1,5,6,7])lead('U5',pin,lookup('U5',pin).x,818);
for(const pin of [11,12])lead('U5',pin,1442,lookup('U5',pin).y);
for(const pin of [27,28])lead('U5',pin,1208,lookup('U5',pin).y);
for(const pin of [19,20])lead('U5',pin,lookup('U5',pin).x,1038);
for(const pin of [1,4])lead('U1',pin,253,lookup('U1',pin).y);
lead('U1',1,253,892);
lead('U1',12,450,870.5);
lead('J2','A5',199,1447.2);
lead('J2','B5',198,1329.1);
for(const n of ['DIG_VINA','BOOST_FB'])tree(n,[10,8],true);
for(const n of ['SYS','BAT'])tree(n,[24,16,10,8]);
lead('U5',12,1444,958);lead('U5',11,1444,938);
for(const n of ['CODEC_VMID','CODEC_ADCVREF','CODEC_VREF']) tree(n,[8],true);
for(const r of ['C30','C40'])land(lookup(r,1),[10]);
for(const n of group(/^(AIN_|ACOUT_|BP_|AC_)/))tree(n,[8],true);
for(const n of ['DAC_R','DAC_L'])tree(n,[8],true);
for(const n of ['I2S_MCLK_MCU','I2S_BCLK_MCU','I2S_LRCK_MCU','I2S_DOUT_MCU'])tree(n);
for(const n of ['I2C_SDA','I2C_SCL'])tree(n);
for(const n of ['SYS_SW','AUD_5V','3V3_D','3V3_A']) {
  const items=byNet(n).sort((a,b)=>+b.ref.startsWith('U')- +a.ref.startsWith('U'));
  for(const p of items)land(p,/^U[1235]$/.test(p.ref)?[10,8]:n==='3V3_A'||n==='AUD_5V'?[16,12,8]:[24,16,10,8]);
  done.add(n);
}
for(const n of ['I2S_BCLK','I2S_MCLK','I2S_DOUT','I2S_LRCK'])tree(n);
tree('VBUS_RAW',[24,16,10,8]);
tree('VBUS_PROTECTED',[24,16,10,8]);
// Direct neck to the plated shell pad, clear of the 0.6 mm plastic alignment pin.
pcb.line('GND',1,287.4,1272,287.4,1248,14);
pcb.line('GND',1,287.4,1248,267.1,1227.7,14);
const grounds=byNet('GND').filter(p=>p.layer!==12&&p.ref!=='U5'&&key(p)!=='J2.B1A12');
for(const p of grounds.filter(a=>a.ref.startsWith('U')))land(p,[10,8]);
for(const n of ['I2C_SCL','I2C_SDA','RESP_N'])tree(n);
for(const n of group(/^(USB_CC|I2C|SD_|CHG_|BAT_NTC)/)) tree(n);
for(const n of all.filter(n=>n!=='GND')) tree(n);
for(const p of grounds.filter(a=>!a.ref.startsWith('U')&&!['C30','C40'].includes(a.ref)))land(p,[12,8]);
for(let y=46;y<2030;y+=300)for(let x=46;x<2750;x+=300) {
  if(pcb.canVia(x,y)&&!pcb.vias.some(([n,a,b])=>n==='GND'&&Math.hypot(a-x,b-y)<115))pcb.via('GND',x,y);
}
if(skipped.length) console.error('Unresolved connections',skipped);
const output={lines:pcb.lines,vias:pcb.vias,testPoints};
fs.writeFileSync(process.argv[3],JSON.stringify(output));
fs.writeFileSync(process.argv[3]+'.diagnostics',JSON.stringify({skipped,connections},null,2));
console.log(JSON.stringify({skipped,lines:pcb.lines.length,vias:pcb.vias.length,connections:connections.length}));
