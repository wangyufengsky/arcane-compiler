// Pixel scenery drawn on a 448 × 207 grid. The live layer retains world coordinates.
globalThis.ArcaneScenery = (() => {
  'use strict';
  const {rect, glow, palette} = ArcaneArt;
  const ink = '#0b1229';
  const beacons = [[13,13],[11,98],[13,182]];
  const gems = [
    ['#1d467c','#237cb9','#37c6e5','#74f7fa','#e7ffff'],
    ['#802d45','#c34335','#ff8737','#ffca56','#fffaad']
  ];
  function randomInt(seed) {
    return n => {
      seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
      return Math.floor(seed / 4294967296 * n);
    };
  }
  // All strokes, including diagonals, are runs of whole pixels.
  function stroke(c, color, ...points) {
    for (let i=1; i<points.length; i++) {
      const [x,y] = points[i-1], dx = points[i][0]-x, dy = points[i][1]-y;
      const steps = Math.max(Math.abs(dx),Math.abs(dy),1);
      for (let j=0; j<=steps; j++) {
        rect(c,x+Math.round(dx*j/steps),y+Math.round(dy*j/steps),1,1,color);
      }
    }
  }
  function sparkle(c,x,y,color) {
    rect(c,x-1,y,3,1,color); rect(c,x,y-2,1,5,color); rect(c,x,y,1,1,'#fff9cc');
  }
  function sky(canvas) {
    const c=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
    const rand=randomInt(4261);
    const bands=['#070c21','#0e142e','#141e41','#1c2956','#253469','#32457c','#465991','#6371a3'];
    for (let x=0;x<w;x++) {
      rect(c,x,0,1,h,bands[0]);
      for (let j=1;j<bands.length;j++) {
        const y=Math.round(52+20*j+14*Math.sin(x/35+j*.2)+9*Math.cos(x/14));
        rect(c,x,y,1,h-y,bands[j]);
        if(rand(3)===0) rect(c,x,y-1-rand(4),1,1,bands[j]);
      }
    }
    for (let i=0;i<480;i++) {
      const x=rand(w),y=rand(194);
      if (i%28===0) sparkle(c,x,y,'#93c7fc');
      else rect(c,x,y,1,1,['#3d5690','#617db0','#e0dcb9'][rand(3)]);
    }
    // Successive banks of clouds descend into a valley.
    for (let layer=0;layer<4;layer++) {
      const edge=['#8496c9','#506997','#324978','#223457'][layer];
      const base=['#6175a7','#465a8b','#293a68','#152340'][layer];
      const y=186+layer*30;
      for (let x=-15;x<w+18;x+=2+rand(6)) {
        const r=5+rand(16), top=y+Math.round(10*Math.sin(x/30+layer*2)+3*Math.cos(x/5));
        for (let k=-r;k<=r;k++) {
          const height=Math.round(Math.sqrt(r*r-k*k)*.54);
          rect(c,x+k,top-height,1,h,edge);
          rect(c,x+k,top-height+1,1,h,base);
        }
      }
    }
    for (let i=0;i<28;i++) {
      const x=rand(w), y=176+rand(105);
      rect(c,x,y,14+rand(31),1,'#96c4ef38');
      rect(c,x-6,y+2,8+rand(12),1,'#96c4ef22');
    }
    // Floating ruins at the edges leave a quiet silhouette behind the scoreboard.
    function island(x,y,r,arch) {
      for(let j=-r;j<=r;j++) {
        const depth=1+Math.floor((r-Math.abs(j))*.91)+rand(5);
        rect(c,x+j,y,1,depth,'#121d3d');
        rect(c,x+j,y,1,Math.floor(depth*.63),j<0?'#273961':'#1f2c51');
        rect(c,x+j,y-rand(3),1,3,'#365782');
        if(rand(6)===0) rect(c,x+j,y-2,1,1,'#71a6b8');
      }
      if (arch) {
        for (const dx of [-7,3]) {
          rect(c,x+dx,y-17,4,16,'#1c284c'); rect(c,x+dx,y-17,1,15,'#3c5380');
          rect(c,x+dx-1,y-18,6,3,'#172442');
        }
        for(let k=0;k<4;k++) rect(c,x-7+k,y-18-k,14-2*k,2,'#213054');
        sparkle(c,x,y-9,'#97e4f1');
        for (let k=0;k<3;k++) rect(c,x-10+k,y+1,1,24+rand(17),['#487da8','#6cb6cd','#3b699b'][k]);
      }
    }
    for (let i=0;i<22;i++) island(rand(w),100+rand(140),1+rand(4),false);
    island(17,167,18,true); island(w-19,145,17,true);
    island(56,117,9,false); island(w-47,209,10,false);
  }

  // The eight points are inlaid into the floor, with no collision or effect radius.
  function compass(c) {
    c.save(); c.translate(224,103);
    const dark='#23344c', rim='#445674', brass='#655c5b', etch='#8a7462';
    for (let side=0;side<4;side++) {
      for(const [radius,color] of [[51,dark],[50,rim],[46,dark],[45,brass],[40,dark],[30,rim]]) {
        const k=Math.round(radius*.414);
        stroke(c,color,[-k,-radius],[k,-radius],[radius,-k]);
      }
      for (let j=-15;j<=15;j+=5) {
        rect(c,j,-49,1,j%10===0?3:2,'#576077');
      }
      for (let j=0;j<5;j++) rect(c,27+4*j,-41+4*j,2,2,rim);
      // Asymmetric facets give each point a raised edge.
      for (let y=0;y<44;y++) {
        const t=Math.floor(y*.28);
        rect(c,-t,y-57,t+1,1,'#45536a');
        rect(c,1,y-57,t,1,'#293952');
      }
      for(const sign of [-1,1]) {
        stroke(c,dark,[0,-59],[sign*13,-13],[0,0]);
        stroke(c,brass,[0,-57],[sign*12,-13],[0,0]);
        stroke(c,brass,[sign*7,-30],[sign*31,-31],[sign*18,-8]);
        stroke(c,dark,[sign*8,-29],[sign*29,-30],[sign*17,-8]);
        stroke(c,brass,[sign*6,-21],[sign*27,-27],[sign*11,-12]);
        stroke(c,etch,[0,-57],[sign*3,-48]);
      }
      stroke(c,rim,[0,-52],[0,-23]);
      c.rotate(Math.PI/2);
    }
    for(let y=-13;y<=13;y++) {
      const r=13-Math.abs(y);
      rect(c,-r,y,2*r+1,1,brass);
      if (r>1) rect(c,2-r,y,2*r-3,1,dark);
      if (r>5) rect(c,6-r,y,2*r-11,1,y<0?'#688096':'#475775');
    }
    c.restore();
  }
  function floor(c,rand) {
    const colors=['#30405e','#2e405c','#2d3c58','#31425f','#30405b'];
    rect(c,24,19,400,167,'#202d48');
    for(let j=0;j<10;j++) for(let i=0;i<24;i++) {
      const x=24+Math.round(i*400/24), y=19+Math.round(j*167/10);
      const w=24+Math.round((i+1)*400/24)-x-1, h=19+Math.round((j+1)*167/10)-y-1;
      const color=colors[rand(colors.length)];
      rect(c,x+1,y+1,w,h,color);
      rect(c,x+2,y+1,w-2,1,'#41516b');
      rect(c,x+1,y+2,1,h-3,'#384965');
      rect(c,x+1,y+h,w,1,'#283650');
      for(let k=0;k<5;k++) {
        rect(c,x+2+rand(w-4),y+2+rand(h-3),1+rand(3),1,rand(2)?'#4355757d':'#21314c80');
      }
      if(rand(6)===0) {
        const a=x+6+rand(6);
        stroke(c,'#202f49',[a,y],[a-3,y+3],[a-2,y+5],[a-4,y+7]);
        rect(c,a-4,y+3,1,2,'#435674');
      }
      if(rand(3)===0) rect(c,x+1,y+1,2,1,'#24344c');
    }
    // Shadow cast by the rim, darkest immediately below the northern wall.
    for(const m of [0,3,8,16]) {
      rect(c,24+m,19+m,400-m*2,167-m*2,'#101d3516');
    }
    for(const [depth,shade] of [[15,'#0a132411'],[9,'#0b142624'],[4,'#0711283d']]) {
      rect(c,24,19,400,depth,shade);
      rect(c,24,19,depth,167,shade);
      rect(c,424-depth,19,depth,167,shade);
      rect(c,24,186-depth,400,depth,shade);
    }
    compass(c);
    for(let i=0;i<4;i++) {
      c.save(); c.translate(i%2?423:24,i>1?185:19);c.scale(i%2?-1:1,i>1?-1:1);
      const metal='#857563';
      stroke(c,metal,[3,29],[3,12],[12,3],[186,3]);
      stroke(c,metal,[3,31],[3,67]);
      stroke(c,'#56667b',[6,24],[6,14],[14,6],[31,6]);
      stroke(c,metal,[1,21],[21,1]); rect(c,9,9,3,3,'#ccb082');
      for (let k=0;k<3;k++) rect(c,36+k*4,5,2,1,metal);
      c.restore();
    }
  }

  function masonry(c,rand) {
    // Columns of broken rock under a thick parapet.
    for(let x=16;x<431;) {
      const w=6+rand(12),h=6+rand(7);
      rect(c,x,194,w,h,ink);rect(c,x+1,194,w-2,h-2,'#1b2440');
      rect(c,x+1,195,2,h-4,'#313957');
      x+=w;
    }
    rect(c,10,8,428,189,ink);
    for (let i=0;i<2;i++) {
      c.save();
      if(i) { c.translate(448,205); c.scale(-1,-1); }
      // Stone steps across the upper and lower walls.
      for(let j=0;j<20;j++) {
        const x=24+20*j;
        rect(c,x,9,19,9,'#2d3758');
        rect(c,x,9,19,5,rand(2)?'#516389':'#4c5c7e');
        rect(c,x+1,9,17,1,'#98a3ae');
        rect(c,x+2,10,15,1,'#7587a0');
        rect(c,x+2+rand(6),12,4+rand(5),1,'#425476');
        rect(c,x+1,14,1,3,'#435477');
        rect(c,x+6,15,8,1,'#1e2a49');
        if(j%4===1) rect(c,x+8,14,3,2,'#b59865');
      }
      // Vertical wall blocks and the narrow brass inner rail.
      for(let j=0;j<12;j++) {
        const y=19+14*j;
        rect(c,12,y,11,13,'#243151');
        rect(c,12,y,7,12,'#4a5a7e');rect(c,12,y,7,1,'#8394ab');
        rect(c,13,y+2,4,8,'#374569');rect(c,11,y,1,12,'#627396');
        rect(c,14,y+5,2,2,j%2?'#8196a2':'#b38b59');
      }
      rect(c,22,17,404,1,'#aa8659');rect(c,22,17,1,171,'#a6875f');
      // A diamond clasp at the middle of each long rail.
      for (let j=0;j<3;j++) {
        const x=[124,224,324][j], r=j===1?8:5;
        for (let k=0;k<r;k++) {
          const span=r-k;
          for(const sign of [-1,1]) {
            rect(c,x-span-1,13+sign*k,span*2+3,1,ink);
            rect(c,x-span,13+sign*k,span*2+1,1,'#c0975a');
            if(span>1)rect(c,x-span+1,13+sign*k,span*2-1,1,'#26314f');
          }
        }
        sparkle(c,x,13,'#ffe5a2');
        for(const sign of [-1,1]) {
          rect(c,x+sign*(r+4)-2,13,5,1,'#c0975a');
          rect(c,x+sign*(r+9),13,1,1,'#ffda86');
        }
      }
      c.restore();
    }
  }
  function foliage(c,rand) {
    const leaves=['#0c2438','#14394b','#1e555a','#2d7470','#4c9580','#9ebb83'];
    function bush(x,y,r) {
      for(let j=0;j<r*3;j++) {
        const u=x+rand(2*r+1)-r, v=y+rand(r+1)-Math.floor(r/2);
        const h=2+rand(4),w=2+rand(4),shade=rand(3);
        rect(c,u,v,w,h,leaves[0]);rect(c,u,v-1,w-1,h-1,leaves[shade+1]);
        rect(c,u+1,v-2,2,1,leaves[shade+2]);
        if(rand(3)===0) rect(c,u,v-2,1,1,leaves[5]);
        if(rand(16)===0) rect(c,u,v-1,2,2,rand(2)?'#db8dcc':'#f9c976');
      }
    }
    function vine(x,y,length) {
      for(let i=0;i<length;i++) {
        rect(c,x,y+i,1,1,leaves[2]);
        if(i%2===0) {
          const side=i%4?1:-1;
          rect(c,x+side,y+i,2,2,leaves[1+rand(3)]);
          rect(c,x+side,y+i,1,1,leaves[4]);
        }
      }
    }
    for (let i=0;i<4;i++) {
      c.save(); c.translate(i%2?447:0,i>1?205:0); c.scale(i%2?-1:1,i>1?-1:1);
      for(const [x,y,r] of [[25,11,9],[12,25,8],[14,41,5],[14,79,6],[41,10,6],[90,10,4],[162,9,4]]) {
        bush(x+rand(4),y,r);
      }
      for(let j=0;j<4;j++) {
        const y=34+rand(48);
        vine(8+rand(3),y,7+rand(11));
      }
      for (let j=0;j<9;j++) {
        const x=35+rand(145);
        if(Math.abs(x-124)<11) continue;
        vine(x,9,5+rand(10));
        bush(x,10,2+rand(3));
      }
      c.restore();
    }
    for (const x of [27,40,62,146,189,253,286,370,401,420]) vine(x,192,6+rand(10));
  }

  function beacon(c,x,y,side) {
    const gem=gems[side];
    c.save(); c.translate(x,y);
    rect(c,-8,1,17,14,ink);rect(c,-10,8,21,5,ink);
    rect(c,-9,9,19,3,'#49516a');rect(c,-7,10,15,2,'#2e3853');
    rect(c,-6,3,13,7,'#5f627b');rect(c,-4,4,9,6,'#26304d');
    rect(c,-2,6,5,4,ink);rect(c,-1,6,3,3,gem[1]);rect(c,0,6,1,3,gem[3]);
    rect(c,-9,0,19,6,ink);rect(c,-8,1,17,3,'#936445');
    rect(c,-8,1,17,1,'#ffda85');rect(c,-6,2,13,1,gem[2]);
    for(const sign of [-1,1]) {
      rect(c,sign*7-1,-4,3,6,'#543d43');
      rect(c,sign*7-1,-4,2,4,'#d19450');
      rect(c,sign*7,-5,1,3,'#ffe69f');
    }
    // Keep the entire halo inside the canvas, including on the top row.
    glow(c,0,-4,Math.min(14,y-4,x,447-x),palette[side],.37);
    glow(c,0,-5,8,gem[2],.44);
    const widths=[0,1,1,2,3,3,4,4,3,3,2,1,0];
    for(let k=0;k<widths.length;k++) {
      const a=widths[k],v=k-12;
      rect(c,-a,v,2*a+1,1,gem[3]);
      if(a>0) {
        rect(c,-a,v,a,1,gem[k<7?4:2]);
        rect(c,1,v,a,1,gem[k<7?2:1]);
      }
      if(a>1) rect(c,-a+1,v,a-1,1,gem[k<7?3:1]);
    }
    c.restore();
  }
  function stage(canvas) {
    const c=canvas.getContext('2d'), rand=randomInt(91835);
    masonry(c,rand);
    floor(c,rand);
    foliage(c,rand);
    for (let side=0;side<2;side++) for (const [x,y] of beacons) {
      beacon(c,side?447-x:x,y,side);
    }
  }

  function lights(c,tick) {
    c.save(); c.scale(3,3);
    const frame=Math.floor(tick/5);
    for (let side=0;side<2;side++) for (const [x,y] of beacons) {
      const u=side?447-x:x, t=frame+y+side*3;
      if (t%18<4) sparkle(c,u-1,y-8,'#ffffff');
      for(let j=0;j<4;j++) {
        const age=(t+5*j)%21;
        const dx=Math.round(Math.sin(t/4+j)*2)+j*3-5;
        rect(c,u+dx,y-5-age,1,1,gems[side][4-Math.floor(age/6)]);
      }
    }
    c.restore();
  }
  return {sky,stage,lights};
})();
