const fs=require('node:fs');
const board=require('../../hardware/bench-layout');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')).value;
const footprint=new Map(read(process.argv[2]).map(a=>[a.code,a.full]));
const words=[[2280,1936,'LEFT',45],[2280,92,'RIGHT',45],[1140,61,'BTL  NO GND',36],[529,95,'PWR',38],
  [43,1621,'USB-C',34],[130,1966,'RST',32],[2110,1937,'BOOT',31],[2104,1050,'RESP',31],
  [45,572,'+   -  NTC',32],[1150,245,'5V',32],[1374,135,'3VA',32],[646,1181,'GND',30],
  [760,1181,'3VD',30],[560,464,'SW',30],[1730,50,'EXT',34],[702,90,'V0.1',34]];
const boxes={},keep=[],references={};
function occupy(x,y,label,size) {keep.push([x-6,y-7,x+label.length*size*.96+8,y+size+7]);}
for(const a of words)occupy(...a);
for (const {ref,lcsc} of read(process.argv[3]).parts) {
  let {minX:a,minY:b,maxX:c,maxY:d}=footprint.get(lcsc);
  const [x,y,r=0]=board.positions[ref];
  for(let i=0;i<r;i+=90) [a,b,c,d]=[-d,a,-b,c];
  keep.push(boxes[ref]=[x+a,y+b,x+c,y+d]);
}
for(const [x,y] of board.holes)keep.push([x-92,y-92,x+92,y+92]);
for(const [n,x,y] of JSON.parse(fs.readFileSync(process.argv[4])).testPoints)keep.push([x-23,y-23,x+23,y+23]);
const clear=(x,y,w,h)=>x>=17&&y>=17&&x+w<2753&&y+h<2053&&keep.every(([a,b,c,d])=>x>c+6||y>d+6||x+w<a-6||y+h<b-6);
const priority=s=>/^(U|Q|D|L|F)/.test(s)?1:/^(SW|J)/.test(s)?2:3;
for(const ref of Object.keys(boxes).sort((a,b)=>priority(a)-priority(b))) {
  const [a,b,c,d]=boxes[ref],width=ref.length*31+4,h=36;
  const x=(a+c-width)/2,y=(b+d-h)/2;
  const points=[];
  for(const offset of [0,12,-12,25,-25,36,-36])points.push([x+offset,d+11],[x+offset,b-h-11],[a-width-11,y+offset],[c+11,y+offset]);
  const match=points.find(([l,m])=>clear(l,m,width,h));
  if(match) { references[ref]=match;occupy(...match,ref,32);}
}
fs.writeFileSync(process.argv[5],fs.readFileSync('tools/eda/place-silk.js','utf8').replace('__CLI__.args?.settings',JSON.stringify({references,words})));
console.log(references);
