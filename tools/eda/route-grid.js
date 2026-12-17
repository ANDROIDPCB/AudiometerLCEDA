// Deterministic two-outer-layer search. All units mil. Inner layers reserved for pours.
const layout = require('../../hardware/bench-layout');
const step = 2, w = Math.ceil(layout.width/step), h = Math.ceil(layout.height/step), z = w*h;
const viablock = new Uint8Array(z), blocked = new Uint8Array(z*2);
const parent = new Int32Array(z*2), dist = new Int32Array(z*2);
const delta = [1,-1,w,-w,1+w,1-w,-1+w,-1-w];
const node = (x,y,l=1)=>Math.round(y/step)*w+Math.round(x/step)+(l-1)*z;
const pos = n=>[n%w*step,Math.floor(n%z/w)*step,n>=z?2:1];
function rect(mask,layer,x0,y0,x1,y1,r) {
  const l=Math.max(0,Math.ceil((x0-r)/step)), u=Math.min(w-1,Math.floor((x1+r)/step));
  const b=Math.max(0,Math.ceil((y0-r)/step)), t=Math.min(h-1,Math.floor((y1+r)/step));
  for (let j=b;j<=t;j++) {
    const dy=Math.max(0,y0-j*step,j*step-y1);
    const dx=Math.sqrt(Math.max(0,r*r-dy*dy));
    const a=Math.max(l,Math.ceil((x0-dx)/step)), e=Math.min(u,Math.floor((x1+dx)/step))+1;
    const off=j*w+layer*z;
    if (e>a) mask.fill(1,off+a,off+e);
  }
}
function stroke(mask,l,x,y,a,b,r) {
  if(x===a || y===b) return rect(mask,l,Math.min(x,a),Math.min(y,b),Math.max(x,a),Math.max(y,b),r);
  const n=Math.ceil(Math.hypot(x-a,y-b)/step);
  for(let i=0;i<=n;i++) {
    const X=x+(a-x)*i/n,Y=y+(b-y)*i/n;
    rect(mask,l,X,Y,X,Y,r+.1);
  }
}
function bounds(p) {
  if (p.shape[0]==='POLYGON') {
    const vs = p.shape[1].filter(t=>typeof t==='number');
    const xs=vs.filter((v,i)=>i%2===0),ys=vs.filter((v,i)=>i%2);
    return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  }
  let [,a,b] = p.shape;
  const r=p.rotation*Math.PI/180,c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));
  const dx=(a*c+b*s)/2,dy=(a*s+b*c)/2;
  return [p.x-dx,p.y-dy,p.x+dx,p.y+dy];
}
function perimeter(mask,l,r) {
  const d=Math.ceil((12+r)/step);
  for(let row=0;row<h;row++) {
    const offset=l*z+row*w;
    if(row<d||row>=h-d) mask.fill(1,offset,offset+w);
    else { mask.fill(1,offset,offset+d); mask.fill(1,offset+w-d,offset+w); }
  }
  rect(mask,l,...layout.antenna,r+8);
  for(const [x,y] of layout.holes) rect(mask,l,x-90,y-90,x+90,y+90,r+3);
}
class Board {
  constructor(pads,primary) {
    this.pads=pads; this.lines=[];this.vias=[];this.primary=primary;
    this.boxes=pads.map(bounds); viablock.fill(0); perimeter(viablock,0,13);
    for(const b of this.boxes) rect(viablock,0,...b,21.2);
    for(const [,l,x,y,a,b,t] of primary) stroke(viablock,0,x,y,a,b,t/2+21.2);
  }
  line(net,l,x,y,a,b,t) {
    if(x===a && y===b) return;
    this.lines.push([net,l,x,y,a,b,t]);
    stroke(viablock,0,x,y,a,b,t/2+21.2);
  }
  via(net,x,y) {
    this.vias.push([net,x,y]);rect(viablock,0,x,y,x,y,34.2);
  }
  mask(net,t) {
    blocked.fill(0);
    for(let l=0;l<2;l++) perimeter(blocked,l,t/2);
    this.pads.forEach((p,i)=>{
      if(p.net===net) return;
      const margin = /^(?:U[1235]|MIC1)$/.test(p.ref) ? 6.5 : 8.1;
      if(p.layer!==2) rect(blocked,0,...this.boxes[i],t/2+margin);
      if(p.layer===12||p.layer===2) rect(blocked,1,...this.boxes[i],t/2+margin);
    });
    for (const lines of [this.primary,this.lines]) for(const [n,l,x,y,a,b,d] of lines)
      if(n!==net) stroke(blocked,l-1,x,y,a,b,d/2+t/2+8.1);
    for(const [n,x,y] of this.vias) if(n!==net) for(let l=0;l<2;l++) rect(blocked,l,x,y,x,y,21.2+t/2);
  }
  find(start,end,options={}) {
    const {plane,top=false,viaCost=950,limit=260000}=options;
    const src=node(start.x,start.y,start.layer===2?2:1), dst=end?node(end.x,end.y,end.layer===2?2:1):-1;
    if(blocked[src]||blocked[dst])return;
    const tx=dst%w,ty=Math.floor(dst%z/w);
    dist.fill(2147483647); dist[src]=0;parent[src]=-1;
    const heap=[],cost=[];
    function push(id,g) {
      let f=g;
      if(dst>=0) {
        const dx=Math.abs(id%w-tx),dy=Math.abs(Math.floor(id%z/w)-ty);
        f+=10*Math.max(dx,dy)+4*Math.min(dx,dy)+((id>=z)!==(dst>=z)?viaCost:0);
      }
      let i=heap.length;
      while(i>0) {
        const u=(i-1)>>1;
        if(cost[u]<=f)break;
        heap[i]=heap[u];cost[i]=cost[u];i=u;
      }
      heap[i]=id;cost[i]=f;
    }
    function pop() {
      const out=heap[0],id=heap.pop(),v=cost.pop();
      if(heap.length) {
        let i=0;
        for (;;) {
          let u=i*2+1;
          if(u>=heap.length)break;
          if(u+1<heap.length&&cost[u+1]<cost[u])u++;
          if(v<=cost[u])break;
          heap[i]=heap[u];cost[i]=cost[u];i=u;
        }
        heap[i]=id;cost[i]=v;
      }
      return out;
    }
    push(src,0);
    let visits=0;
    while(heap.length && ++visits<limit) {
      let id=pop(),g=dist[id];
      if(g<0)continue;
      if(id===dst || (plane && !viablock[id%z] && plane(id%w*step,Math.floor(id%z/w)*step))) {
        const out=[id];let dir=0;
        while(parent[id]!==-1) {
          const q=parent[id];
          if(dir && id-q!==dir)out.push(id);
          dir=id-q;id=q;
        }
        if(out.at(-1)!==src)out.push(src);
        return out.reverse().map(pos);
      }
      dist[id]=-1;
      const last=id-parent[id];
      for(let k=0;k<8;k++) {
        const d=delta[k],j=id+d;
        if(blocked[j]||dist[j]<=g)continue;
        const ng=g+(k<4?10:14)+(last===d||id===src?0:35);
        if(ng<dist[j]) {dist[j]=ng;parent[j]=id;push(j,ng);}
      }
      if(!top && !plane && !viablock[id%z]) {
        const j=id<z?id+z:id-z;
        if(!blocked[j] && g+viaCost<dist[j]) {dist[j]=g+viaCost;parent[j]=id;push(j,g+viaCost);}
      }
    }
  }
  connect(net,route,width,plane=false) {
    for(let i=1;i<route.length;i++) {
      const [x,y,l]=route[i-1],[a,b,m]=route[i];
      if(l===m)this.line(net,l,x,y,a,b,width);
      else this.via(net,x,y);
    }
    if (plane) this.via(net,...route.at(-1));
  }
  canVia(x,y){return !viablock[node(x,y)];}
}
module.exports = Board;
