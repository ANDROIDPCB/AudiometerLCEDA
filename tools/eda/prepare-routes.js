const fs = require('node:fs');
const path = require('node:path');
const layout = require('../../hardware/bench-layout');
const pads = JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,'')).value;
const signature = pads.map(p=>[p.ref,p.num,p.net,p.x,p.y].join('/')).sort().join('|');
const primary = require('../../hardware/critical-traces')(pads);
const plan = {signature,existing:0,lines:primary,vias:[],holes:layout.holes};
if (process.argv[4]) {
  const routes = JSON.parse(fs.readFileSync(process.argv[4],'utf8'));
  Object.assign(plan,{existing:60,holes:[],...routes});
}
const body = fs.readFileSync(path.join(__dirname,'write-routes.js'),'utf8');
fs.writeFileSync(process.argv[3],body.replace('__CLI__.args?.plan',JSON.stringify(plan)));
