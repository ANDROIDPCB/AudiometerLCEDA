// Orthographic CPU z-buffer for EasyEDA's actual triangulated OBJ. No added part geometry.
// Pass extracted obj, mtl, output RGB file, optional 'back'. Supersample then downscale by 2.
const fs=require('node:fs');
const [obj,mtl,file,side]=process.argv.slice(2);
const materials={},verts=[null],faces=[];
let m;
for(const row of fs.readFileSync(mtl,'utf8').split(/\r?\n/)){
 if(row.startsWith('newmtl '))m=row.slice(7).trim();
 if(row.startsWith('Kd '))materials[m]=row.slice(3).trim().split(/\s+/).map(Number);
}
const w=3200,h=2400,rgb=Buffer.alloc(w*h*3),depth=new Float32Array(w*h).fill(-1000);
const back=side==='back'?-1:1;
const a=back*.37,c=Math.cos(a),s=Math.sin(a),slope=.68,u=Math.cos(slope),v=Math.sin(slope);
const dot=(a,b)=>a.reduce((x,t,i)=>x+t*b[i],0);
for(const row of fs.readFileSync(obj,'utf8').split(/\r?\n/)){
 if(row.startsWith('usemtl ')) m=row.slice(7).trim();
 else if(row.startsWith('v ')){
   let [x,y,z]=row.slice(2).trim().split(/\s+/).map(Number);
   x=(x-35.18)*back;y-=26.29;z=(z+.8)*back;
   const X=c*x+s*y,Y=c*y-s*x;
   verts.push([X,u*Y+v*z,u*z-v*Y,x,y,z]);
 }else if(row.startsWith('f ')){
   const i=row.slice(2).trim().split(/\s+/).map(t=>parseInt(t,10));
   if(i.length!==3)throw Error('Triangulated OBJ required');
   faces.push([...i,m]);
 }
}
if(side==='envelope'){
 // Optional nominal panel envelopes from HOOYA's PJ-612G drawing, in mm.
 materials.shell=[.155,.235,.315];materials.inside=[.023,.032,.044];materials.nose=[.69,.72,.75];
 const put=(X,Y,Z)=>{X-=35.18;Y-=26.29;Z+=.8;return verts.push([c*X+s*Y,u*(c*Y-s*X)+v*Z,u*Z-v*(c*Y-s*X),X,Y,Z])-1};
 const quad=(a,b,c,d,m)=>faces.push([a,b,c,m],[a,c,d,m]);
 const join=(a,b,m)=>a.forEach((x,i)=>{const j=(i+1)%a.length;quad(x,a[j],b[j],b[i],m)});
 for(const y of [1540*.0254,602*.0254]){
   const x=2435*.0254;
   const box=z=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>put(x+7.9*i,y+7.9*j,z));
   const a=box(0),b=box(23);
   join(a,b,'shell');quad(...b,'shell');
   const ring=(r,z)=>Array.from({length:80},(_,i)=>put(x+r*Math.cos(i*Math.PI/40),y+r*Math.sin(i*Math.PI/40),z));
   join(ring(4.7625,23),ring(4.7625,31.3),'nose');
   join(ring(4.7625,31.3),ring(3.215,31.3),'nose');
   join(ring(3.215,31.3),ring(3.215,23),'inside');
   for(let i=0;i<10;i++)join(ring(4.83,23.2+i*.79),ring(4.83,23.41+i*.79),'shell');
 }
}

const limits=[Infinity,Infinity,-Infinity,-Infinity];
for(const p of verts.slice(1))for(let i=0;i<2;i++){
 limits[i]=Math.min(limits[i],p[i]);limits[i+2]=Math.max(limits[i+2],p[i]);
}
const scale=Math.min(w*.91/(limits[2]-limits[0]),h*.91/(limits[3]-limits[1]));
for(const p of verts.slice(1)){
 p[0]=w/2+scale*(p[0]-(limits[0]+limits[2])/2);p[1]=h/2-scale*(p[1]-(limits[1]+limits[3])/2);
}
const vec=(p,q)=>[p[3]-q[3],p[4]-q[4],p[5]-q[5]];
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const norm=n=>{let k=Math.hypot(...n)||1;return n.map(x=>x/k)};
const view=[s*v,-c*v,u],light=norm([-.4,-.52,.79]),half=norm(view.map((x,i)=>x+light[i]));
for(const [i,j,k,mat] of faces){
 const A=verts[i],B=verts[j],C=verts[k];
 const [x,y,z]=A,dx=B[0]-x,dy=B[1]-y,ex=C[0]-x,ey=C[1]-y,det=dx*ey-dy*ex;
 if(Math.abs(det)<1e-6)continue;
 let n=norm(cross(vec(B,A),vec(C,A)));
 if(dot(n,view)<0)n=n.map(x=>-x);
 const energy=.43+.67*Math.max(dot(n,light),0)+.09*n[2];
 // The exported substrate is rendered as green solder mask for inspection.
 const kd=mat==='mtl37'?[.045,.34,.235]:materials[mat];
 const spec=Math.pow(Math.max(0,dot(n,half)),22)*(kd[0]>.5?.32:.10);
 const color=kd.map(t=>Math.min(255,Math.max(0,Math.round(255*((.055+t*.91)*energy+spec)))));
 const minX=Math.floor(Math.min(x,B[0],C[0])),maxX=Math.ceil(Math.max(x,B[0],C[0]));
 const minY=Math.floor(Math.min(y,B[1],C[1])),maxY=Math.ceil(Math.max(y,B[1],C[1]));
 for(let Y=minY;Y<=maxY;Y++){
  let lo=maxX,hi=minX;
  for(const [p,q] of [[A,B],[B,C],[C,A]]){
   if(Y<Math.min(p[1],q[1])||Y>Math.max(p[1],q[1]))continue;
   if(p[1]===q[1]){lo=minX;hi=maxX;break}
   const x0=p[0]+(q[0]-p[0])*(Y-p[1])/(q[1]-p[1]);
   lo=Math.min(lo,x0);hi=Math.max(hi,x0);
  }
  for(let X=Math.floor(lo);X<=Math.ceil(hi);X++){
  const b=((X-x)*ey-(Y-y)*ex)/det,d=(dx*(Y-y)-dy*(X-x))/det;
  if(b<0||d<0||b+d>1)continue;
  const t=z+b*(B[2]-z)+d*(C[2]-z),idx=Y*w+X;
  if(t<depth[idx])continue;
  depth[idx]=t;
  for(let ch=0;ch<3;ch++)rgb[3*idx+ch]=color[ch];
 }
}
}
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const j=y*w+x;
 if(depth[j]<-900){
  const l=(depth[j-35*w-13]>-900?24:0);
  rgb[j*3]=239-l;rgb[j*3+1]=243-l;rgb[j*3+2]=246-l;
 }else{
  let shade=0;
  for(const step of [4,11,23,45,80])for(const offset of [1,-1,w,-w]){
    if(depth[j+step*offset]>depth[j]+step/scale*1.5)shade+=.021;
  }
  for(let k=0;k<3;k++)rgb[j*3+k]*=1-shade;
 }
}
fs.writeFileSync(file,rgb);
console.log('Native OBJ',verts.length-1,'vertices,',faces.length,'triangles');
