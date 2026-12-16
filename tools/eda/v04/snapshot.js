// Run after tools/eda/check-board.js with parts included in its return value.
// node snapshot.js <pcb> <native-check.json> <stack.json> <snapshot.json> [locks.json]
const fs = require('node:fs'), {createHash} = require('node:crypto');
const [pcb, check, stack, out, locks] = process.argv.slice(2);
const read = path => JSON.parse(fs.readFileSync(path,'utf8').trim());
const sha = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const write = (p,v) => fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const data = read(check).value;
if (!data.parts?.length || data.conflicts.length) throw Error('Require native schematic and board pin agreement');
const objects = new Map();
let target = false;
for (const row of fs.readFileSync(pcb,'utf8').split(/\r?\n/)) {
  if(!row.startsWith('{')) continue;
  const pos=row.indexOf('||'), h=JSON.parse(row.slice(0,pos)), raw=row.slice(pos+2).replace(/\|+$/,"");
  if (h.type==='DOCHEAD') target=JSON.parse(raw).docType==='PCB';
  if (!target || !['LINE','VIA','RULE','POLY','POUR'].includes(h.type)) continue;
  const key=h.type+'/'+h.id;
  if(!raw) objects.delete(key);
  else objects.set(key,{type:h.type,body:JSON.parse(raw)});
}
const select=t=>Array.from(objects.values()).filter(o=>o.type===t).map(o=>o.body);
const parts={}, nets={}, tracks={}, vias={};
for (const p of data.parts.sort((a,b)=>a.ref.localeCompare(b.ref))) {
  const points=p.pins.map(a=>[a.number,a.x,a.y,a.shape]).sort();
  parts[p.ref]=[p.lcsc,p.footprint,sha(points)];
  for (const a of p.pins) if(a.net) (nets[a.net]??=[]).push(p.ref+'.'+a.number);
}
for(const arr of Object.values(nets)) arr.sort();
for(const l of select('LINE')) if([1,2,15,16].includes(l.layerId))
  (tracks[l.netName]??=[]).push([l.layerId,l.startX,l.startY,l.endX,l.endY,l.width]);
for(const v of select('VIA')) (vias[v.netName]??=[]).push([v.centerX,v.centerY,v.holeDiameter,v.viaDiameter]);
for(const group of [tracks,vias]) for(const [n,a] of Object.entries(group)) group[n]=[a.length,sha(a.sort())];
if(Object.values(tracks).reduce((n,a)=>n+a[0],0)!==Object.values(data.lineCounts).reduce((x,y)=>x+y,0)
 ||select('VIA').length!==data.viaCount || select('POUR').length!==8 || !select('RULE').length) throw Error('Unexpected native geometry');
const outline=select('POLY').filter(p=>p.layerId===11).map(p=>p.path);
if(!outline.length) throw Error('Board outline absent');
const snapshot={board:{outline,restrictions:data.restrictions},stackup:read(stack).value.layers,
  rules:sha(select('RULE').map(x=>JSON.stringify(x)).sort()),
  pours:sha(select('POUR').map(x=>JSON.stringify(x)).sort()),parts,nets,tracks,vias};
write(out,snapshot);
if(locks) {
  const pointers=['/board','/stackup','/rules','/pours'];
  for(const r of ['U1','U2','U3','U4','U5','U6','U7','U8','Q1','Q2','Q3','Q4','J1','J2','D4','R52','SW1']) pointers.push('/parts/'+r);
  for(const n of Object.keys(nets)) {
    if(!['GND','3V3_D','BAT','PWR_GATE','SYS','VBUS_PROTECTED'].includes(n)) pointers.push('/nets/'+n);
    if(/^(I2S_|I2C_|PA_|HP_|CODEC_|DAC_|USB_|BAT_NTC|CHG_I|3V3_A)/.test(n)) {
      for(const k of ['tracks','vias']) if(snapshot[k][n]) pointers.push('/'+k+'/'+n);
    }
  }
  write(locks,pointers);
}
