// Validate every locked old copper object by ID and geometry, then compute the
// retained-only hashes for compare_locked.py. after.json always includes additions.
const fs=require('node:fs'),cp=require('node:child_process'),crypto=require('node:crypto');
const dir='reports/hardware/v05/',path='hardware/eda/AudiometerLCEDA-Bench-V01/pcb/PCB1.epcb2';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').trim());
const after=read(dir+'after.json'),before=read(dir+'before.json');
const sha=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
function decode(text){
 const map=new Map();let pcb=false;
 for(const r of text.split(/\r?\n/)){
  if(!r.startsWith('{'))continue;
  const i=r.indexOf('||'),h=JSON.parse(r.slice(0,i)),b=r.slice(i+2).replace(/\|+$/,'');
  if(h.type==='DOCHEAD')pcb=JSON.parse(b).docType==='PCB';
  if(!pcb||!['LINE','VIA'].includes(h.type))continue;
  const id=h.type+'/'+h.id;
  if(!b){map.delete(id);continue}
  const x=JSON.parse(b);
  if(h.type==='VIA')map.set(id,['vias',x.netName,[x.centerX,x.centerY,x.holeDiameter,x.viaDiameter]]);
  else if([1,2,15,16].includes(x.layerId))map.set(id,['tracks',x.netName,[x.layerId,x.startX,x.startY,x.endX,x.endY,x.width]]);
 }
 return map;
}
const old=decode(cp.execFileSync('git',['-c','safe.directory='+process.cwd().replaceAll('\\','/'),'show','28ba5b1:'+path],{encoding:'utf8',maxBuffer:32e6}));
const current=decode(fs.readFileSync(path,'utf8'));
const subset={...after,tracks:{},vias:{}};
for(const [id,v] of old){
 if(sha(current.get(id)||null)!==sha(v))throw Error('Changed '+id);
 const [k,n,a]=current.get(id);(subset[k][n]??=[]).push(a);
}
for(const k of ['tracks','vias'])for(const [n,list] of Object.entries(subset[k]))subset[k][n]=[list.length,sha(list.sort())];
for(const [r,[code,fp,pads]] of Object.entries(before.parts)){
 const z=after.parts[r];
 if(z[0]!== (code==='C15850'?'C318691':code)||fp!==z[1]||pads!==z[2])throw Error('Footprint or part '+r);
}
for(const [n,v] of Object.entries(before.nets))if(!v.every(p=>after.nets[n].includes(p)))throw Error('Disconnected '+n);
if(old.size!==1041)throw Error('Baseline');
fs.writeFileSync(dir+'retained.json',JSON.stringify(subset,null,2)+'\n');
console.log('Verified',old.size,'original objects;',current.size-old.size,'additions');
