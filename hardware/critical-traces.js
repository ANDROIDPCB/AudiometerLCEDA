// Hand-defined local fanouts for the bench layout. Mil, top layer.
module.exports = function critical(pads) {
  const lines = [];
  function path(net, width, ...points) {
    for (let i = 1; i < points.length; i++) lines.push([net, 1, ...points[i-1], ...points[i], width]);
  }
  function pad(ref, num, net) {
    const p = pads.find(a=>a.ref === ref && a.num === String(num));
    if (p?.net !== net) throw Error('Unexpected endpoint '+ref+'.'+num);
    return [p.x,p.y];
  }
  // Buck/boost and boost switching nodes. Widen immediately after escaping the IC.
  path('DIG_L1',10,[786,850.3],[750,850.3]);
  path('DIG_L1',24,[750,850.3],[719,819.3],[693.7,794],[635,794]);
  path('DIG_L2',10,[786,889.7],[750,889.7]);
  path('DIG_L2',24,[750,889.7],[693.7,946],[635,946]);
  path('BOOST_SW',10,[761.5,376],[728,376]);
  path('BOOST_SW',24,[728,376],[728,432],[730.2,434.2],[730.2,521]);
  // Reversible receptacle. The duplicate contacts join on opposite sides of the row.
  path('USB_DP_CONN',10,[287.4,1407.8],[247.8,1407.8],[247.8,1368.5],[287.4,1368.5]);
  path('USB_DN_CONN',10,[287.4,1388.2],[327,1388.2],[327,1427.5]);
  for (const [s,dy,r,j,u] of [['P',-1,'R14','B6','14'],['N',1,'R15','B7','13']]) {
    const c = 'USB_D'+s+'_CONN', m = 'USB_D'+s+'_MCU';
    const y=1398+dy*37.4, [x0,y0]=pad('J2',j,c);
    if (s==='N') {
      path(c,10,[x0,y0],[327,y0],[327,1459.5],[338.7,1459.5],[362.8,y]);
    } else {
      path(c,10,[x0,y0],[327,y0],[334.9,y]);
      path(c,14,[334.9,y],[362.8,y]);
    }
    path(c,14,[362.8,y],[453.2,y],[526.3,y]);
    const a = pad(r,1,m), b = pad('U4',u,m);
    path(m,14,a,[619,a[1]],[619+Math.abs(a[1]-b[1]),b[1]],b);
  }
  for (const [i,ch,y] of [[0,'L',1524],[1,'R',586]]) {
    const j = 'J'+(3+i), u = 'U'+(6+i);
    const n='HP_'+ch+'_N', p='HP_'+ch+'_P';
    const a=pad(j,3,n), b=pad(j,4,p);
    const tn=pad('R'+(38+10*i),2,n), tp=pad('R'+(39+10*i),2,p);
    // Both vertical sockets have the same rotation. Fan out on either side of the unused ring pad.
    path(n,20,tn,[2088,y+58.3],[2088,y+258.3],[2101.6,a[1]],a);
    path(p,20,tp,[tp[0]+tp[1]-b[1],b[1]],b);
    for (const [sign, pin, index, delta] of [['P',5,39,-1],['N',8,38,1]]) {
      const v = 'VO_'+ch+'_'+sign;
      const out=pad(u,pin,v), z=pad('R'+(index+10*i),1,v);
      path(v,20,out,[z[0],out[1]]);
      const fb=pad('R'+((sign==='P'?36:37)+10*i),2,v);
      path(v,10,out,[1909,out[1]],[fb[0],out[1]+delta*(1909-fb[0])],fb);
    }
  }
  return lines;
};
