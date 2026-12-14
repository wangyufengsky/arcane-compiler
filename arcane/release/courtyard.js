// 原创逐像素庭院。地表与树木一次绘制，波光、旗帜和花瓣按模拟步播放。
function courtyard(W=480,H=216,terrain=null){
  const {sprite,glow}=ArcaneArt;
  const S=8,dx=W-480,dy=H-216;
  const plate=document.createElement('canvas');
  plate.width=W; plate.height=H;
  let c=plate.getContext('2d'), seed=7305;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const int=n=>Math.floor(rnd()*n),pick=a=>a[int(a.length)];
  const box=(x,y,w,h,k)=>{c.fillStyle=k;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
  const dot=(x,y,k)=>box(x,y,1,1,k);
  function path(x,y,u,v,k,w=1){
    const n=Math.max(Math.abs(u-x),Math.abs(v-y),1);
    for(let i=0;i<=n;i++)box(x+(u-x)*i/n,y+(v-y)*i/n,w,w,k);
  }
  function oval(x,y,rx,ry,k){
    ry=Math.max(1,Math.round(ry));
    for(let i=-ry;i<=ry;i++){
      const w=Math.round(rx*Math.sqrt(1-(i/(ry+.24))**2));
      box(x-w,y+i,2*w+1,1,k);
    }
  }
  function ring(x,y,r,k,scale=1,phase=0,dash=0){
    const n=Math.ceil(7*r);
    for(let i=0;i<n;i++){
      if(dash && (i+phase)%(2*dash)>dash) continue;
      const a=i*2*Math.PI/n;
      dot(x+Math.cos(a)*r,y+Math.sin(a)*r*scale,k);
    }
  }
  function cross(x,y,k,s=2){
    box(x-s,y,2*s+1,1,k);box(x,y-s,1,2*s+1,k);
  }
  function gem(x,y,r,k){
    for(let i=-r;i<=r;i++)box(x-r+Math.abs(i),y+i,(r-Math.abs(i))*2+1,1,k);
  }
  const water=['#33aaaf','#3bb6b9','#51c7c0','#61d6ca','#7be2cf','#b0f4d7','#faffdc'];
  box(0,0,W,H,water[2]);
  for(let i=0;i<1200;i++){
    const x=int(W),y=int(H),w=2+int(16);
    box(x,y,w,1,pick(water.slice(0,5)));box(x+2,y+1,w/2,1,water[1+int(3)]);
    if(i%6===0)box(x-2,y-1,w/3,1,water[5]);
  }
  for(let i=0;i<32;i++){
    const x=int(W),y=int(H);
    oval(x,y,4,2,'#2da098');oval(x,y-1,4,2,'#88cf5e');
    box(x-2,y-2,3,1,'#d3f37b');box(x+1,y-1,4,1,water[1]);
    if(i%4===0){cross(x,y-3,'#fff0be',2);box(x-1,y-4,3,2,'#ff9baa')}
  }
  function brick(x,y,w,h,face,top,bottom){
    box(x,y,w,h,face);box(x+1,y,w-2,1,top);box(x,y+1,1,h-2,top);
    box(x+1,y+h-1,w-2,1,bottom);box(x+w-1,y+1,1,h-2,bottom);
  }
  function archway(y,count){
    c.save();c.translate(dx/2,0);
    box(201,y,78,count*9,'#427d79');box(204,y,72,count*9,'#b1a682');
    for(let j=0;j<count;j++){
      for(let i=0;i<3;i++)brick(209+i*21,y+j*9,21,9,'#d4c6a2','#f4e8bb','#aea28a');
      for(const x of [202,271])brick(x,y+j*9,7,9,'#bab997','#fbf3cb','#897f71');
    }
    c.restore();
  }
  archway(0,5);archway(185+dy,4);
  function platform(x,y,w,h,e,k){
    w+=dx;h+=dy;
    for(let i=0;i<h;i++){
      const d=Math.max(0,e-i,e-h+i+1);
      box(x+d,y+i,w-2*d,1,k);
    }
  }
  platform(21,33,438,165,28,'#269799');
  platform(24,30,432,165,26,'#336c69');
  platform(25,29,430,164,26,'#727d74');
  for(let i=0;i<25+Math.ceil(dx/15);i++)brick(52+15*i,180+dy,15,13,pick(['#a69377','#9d9076','#948971']),'#efcb96','#6f7269');
  for(let i=0;i<4;i++)for(const x of [52-7*i,413+dx+7*i]){
    brick(x,179+dy-i*6,9,11,'#a09381','#c2ba98','#62756d');
  }
  platform(24,24,432,161,25,'#797e68');
  platform(25,23,430,160,25,'#fff6ce');
  platform(27,25,426,156,24,'#72b555');
  for(let i=0;i<5800+dx*8+dy*23;i++){
    const x=27+int(426+dx),y=25+int(154+dy);
    if(Math.min(x-27,452+dx-x)+Math.min(y-25,180+dy-y)<25)continue;
    box(x,y,1+int(4),1,pick(['#4d9950','#80cc56','#c5e673','#95cf57','#64b147']));
  }
  function tile(x,y,w,h){
    const col=pick(['#eddcb6','#f3e1bf','#f4e3c1','#efdbb8','#f4e5c4','#efdebe']);
    brick(x,y,w,h,col,'#fff0ca','#d4c8aa');
    for(let k=0;k<5;k++){
      const xx=x+2+int(w-6),yy=y+2+int(h-4);
      box(xx,yy,1+int(4),1,pick(['#fff0d188','#cfae811f','#d7b78c34']));
    }
    if(rnd()<.14){
      const dx=3+int(w-6);path(x+dx,y,x+dx+2,y+3,'#d4c09d');path(x+dx+2,y+3,x+dx,y+4,'#e1cba9');
    }
  }
  platform(41,34,398,144,18,'#608754');
  platform(40,31,400,144,18,'#8f9671');
  platform(41,31,398,142,18,'#fff1cb');
  platform(43,33,394,138,18,'#cfae7d');
  c.save();
  const corners=m=>[[44+m,51+m],[62+m,34+m],[W-62-m,34+m],[W-44-m,51+m],
    [W-44-m,H-63-m],[W-62-m,H-46-m],[62+m,H-46-m],[44+m,H-63-m],[44+m,51+m]];
  c.beginPath();
  for(const [x,y] of corners(0))c.lineTo(x,y);
  c.closePath();c.clip();
  for(let j=0;j<9+dy/16;j++)for(let i=-1;i<18+dx/24;i++)tile(48+i*24-(j%2)*12,33+j*16,24,16);
  c.restore();
  const ochre='#c6a770',ivory='#fff0c5',fade='#7bb6a4';
  function border(m,k){
    const points=corners(m);
    for(let i=1;i<points.length;i++)path(...points[i-1],...points[i],k);
  }
  border(0,'#ab9273');border(2,ivory);border(4,ochre);border(5,ivory);
  const ornaments=Math.round((W-140)/34);
  for(const y of [38,H-50])for(let i=0;i<=ornaments;i++){
    const x=70+Math.round(i*(W-140)/ornaments);gem(x,y,3,ochre);gem(x,y,2,ivory);dot(x,y,'#5a9a8c');
  }
  for(const x of [48,W-48])for(let i=0;i<4+Math.floor(dy/28);i++){
    gem(x,60+i*28,3,ochre);gem(x,60+i*28,2,ivory);
  }
  function compass(x,y,r){
    ring(x,y,r,ochre);ring(x,y,r-1,ivory);
    ring(x,y,r-4,fade);ring(x,y,r-9,ochre);ring(x,y,r-11,ivory);
    for(let i=0;i<32;i++){
      const a=Math.PI*i/16,dx=Math.cos(a),dy=Math.sin(a);
      const mark=(d,s=0)=>[x+dx*d-dy*s,y+dy*d+dx*s];
      path(...mark(r-8),...mark(r-6),ochre);
      if(i%4)continue;
      gem(...mark(r-4),2,ochre);dot(...mark(r-4),ivory);
      const len=i%8?r*.48:r*.74;
      for(let j=-5;j<=5;j++)path(...mark(5,j),...mark(len),j<0?'#f8eabd':ochre);
      path(...mark(6,-5),...mark(len),ochre);
    }
    gem(x,y,11,ochre);gem(x,y,9,ivory);gem(x,y,6,fade);gem(x,y,3,ivory);
  }
  c.save();c.globalAlpha=.67;compass(W/2,dy?H/2:102,47);c.restore();
  c.save();c.translate(dx/2,dy/2);
  for(const x of [88,392]){
    ring(x,107,20,ochre);ring(x,107,18,ivory);ring(x,107,14,'#cbaa7844');
    for(let i=0;i<4;i++)gem(x+20*Math.cos(Math.PI*i/2),107+20*Math.sin(Math.PI*i/2),2,ochre);
  }
  c.restore();
  function pillar(x,y,r=1){
    c.save();c.translate(x,y);c.scale(r,r);
    oval(3,0,14,4,'#425e4770');
    for(const [a,b,w,h,k] of [[-10,-8,20,9,'#a09679'],[-9,-10,18,6,'#d3b987'],[-6,-26,12,17,'#c7b99b'],[-8,-26,16,5,'#b39975'],[-9,-31,18,7,'#ddd0a7']]){
      box(a-1,b-1,w+2,h+2,'#746c59');brick(a,b,w,h,k,'#fff4ce','#998869');
    }
    box(-4,-20,2,9,'#eee2b9');box(3,-20,2,9,'#a99976');
    box(-6,-30,12,2,'#fff6d4');gem(0,-16,3,'#ad855b');gem(0,-16,2,'#59b6a8');
    for(let i=0;i<12;i++)box(int(9)-9,int(6)-8,2,2,pick(['#62a049','#adcd50']));
    c.restore();
  }
  for(const x of [110,W-110])pillar(x,38);
  for(const x of [W/2-41,W/2+41]){pillar(x,36,.72);pillar(x,191+dy,.72)}
  for(const x of [45,W-45])pillar(x,157+dy,.85);
  function bushes(x,y,r){
    oval(x,y,r,r*.55,'#225d50');
    for(let i=0;i<18;i++){
      const a=rnd()*6.28,u=x+rnd()*r*Math.sin(a),v=y+rnd()*r*.53*Math.cos(a);
      oval(u,v,3,2,'#328553');box(u-2,v-2,4,2,pick(['#a6db56','#89ca51','#67ae46']));
    }
  }
  function tree(x,y,r){
    oval(x+6,y+r*.75,r+3,r*.42,'#2c725b52');
    brick(x-5,y,10,r,'#a36739','#f1b55a','#613c34');
    box(x-3,y,2,r,'#ce8e48');box(x-7,y+r-1,14,2,'#6d5732');
    function tuft(x,y,r,tone){
      const pal=['#224e44','#256e4e','#368e51','#59ac49','#7fc947','#a0df50','#c8ed71','#eef99a'];
      oval(x,y+1,r,r*.85,pal[tone]);
      oval(x-1,y-2,r-1,r*.72,pal[tone+1]);
      for(let i=0;i<r*2;i++){
        const dx=int(2*r)-r,dy=Math.floor(Math.sqrt(r*r-dx*dx)*-.6)+int(r*.8)-3;
        box(x+dx,y+dy,2+int(3),1+int(3),pal[tone+1+int(2)]);
      }
      for(let i=0;i<r;i++){
        const dx=int(2*r)-r,dy=Math.floor(Math.sqrt(r*r-dx*dx)*-.65)-int(3);
        box(x+dx,y+dy,2+int(2),2,pal[tone+3]);
      }
    }
    oval(x,y,r,r*.85,'#1c674e');
    for(let j=0;j<3;j++)for(let i=0;i<9;i++){
      const a=i*6.28/9+.31*j, d=r*(.88-.26*j);
      tuft(x+Math.sin(a)*d,y+Math.cos(a)*d*.76-5*j,Math.ceil(r*.39),j+int(2));
    }
    tuft(x-2,y-r*.53,r*.52,4);
  }
  function flowers(x,y,n){
    for(let i=0;i<n;i++){
      const u=x+int(30)-15,v=y+int(9)-4;
      box(u,v,1,3,'#437f40');dot(u+1,v+1,'#c1dc56');
      if(i%2===0){cross(u,v-1,pick(['#ffffe7','#ffd369','#fff7fa','#ff9070']),1);dot(u,v-1,'#fe9a48')}
    }
  }
  for(const dir of [1,-1]){
    c.save();if(dir<0){c.translate(W,0);c.scale(-1,1)}
    for(const p of [[14,62,14],[31,73,9],[42,42,19],[71,27,12],[126,25,10],[182,24,9],[48,171,14],[95,179,11],[162,179,9],[20,193,20]])bushes(p[0],p[1]+(p[1]>140?dy:0),p[2]);
    for(const p of [[7,36,32],[73,3,24],[31,11,35],[49,211,29],[9,179,30],[92,223,20]])tree(p[0],p[1]+(p[1]>140?dy:0),p[2]);
    for(const [x,y] of [[36,67],[77,29],[132,27],[174,28],[75,177],[136,176],[175,180],[44,163],[32,125]])flowers(x,y+(y>140?dy:0),18);
    c.restore();
  }
  for(const x of [W/2-41,W/2+41]){
    gem(x,163+dy,5,'#805f44');gem(x,162+dy,4,'#fdad44');gem(x,161+dy,2,'#fff785');cross(x-1,160+dy,'#ffffd4',1);
  }
  const spark=Array.from({length:95},()=>[int(W),int(H),rnd()*10]).filter(([x,y])=>y<20||y>H-22||x<20||x>W-20);
  const leaves=Array.from({length:15},()=>[int(W),int(H),rnd()*6]);
  function alive(t){
    for(const [x,y,z] of spark) if(Math.sin(t/13+z)>.74)cross(x,y,'#f1ffe2',Math.sin(t/13+z)>.95?2:1);
    for(const [i,x] of [110,W-110].entries()){
      const color=i?['#b44834','#e75c35','#ff9353']:['#126271','#15979b','#54d4be'];
      box(x-1,-1,3,16,'#785037');box(x,-1,1,16,'#ffde80');
      for(let j=0;j<26;j++){
        const u=x+(i?-1:1)*(j+1), v=3+Math.round(1.6*Math.sin(t/12-j*.32)+j*.09);
        box(u,v,1,16-Math.max(0,j-17),color[0]);box(u,v+1,1,13-Math.max(0,j-17),color[1]);dot(u,v+2,color[2]);
        dot(u,v+12-Math.max(0,j-17),'#ffe593');
      }
      gem(x+(i?-1:1)*9,10+Math.sin(t/12-2)*2,3,'#ffeb9d');
    }
    for(const [x,y,s] of leaves){
      const u=(x+t*.22+Math.sin(s+t*.04)*5)%W,v=(y+t*.12)%H;
      box(u+2,v+4,3,1,'#5c6b3733'); box(u,v,3,1,'#8fc837');dot(u+1,v-1,'#dbec74');
    }
  }
  function flame(x,y,h,t,s){
    const w=Math.max(2,Math.round(h*.32)),shift=Math.sin(t*.14+s);
    for(let i=0;i<h;i++){
      const f=i/h, r=Math.max(0,Math.floor(w*(1-f)**.68+Math.sin(f*7+t*.25+s)*.8));
      const dx=Math.round(shift*(f*f*4)+Math.sin(f*9+t*.16+s)*f*1.6);
      box(x+dx-r,y-i,2*r+1,1,'#cc3820');
      if(r>0)box(x+dx-r+1,y-i,2*r-1,1,f>.68?'#ff6b16':'#ff8812');
      if(f<.64)box(x+dx-r/2,y-i,r+1,1,'#ffda37');
      if(f<.35)box(x+dx-1,y-i,2,1,'#fff7aa');
    }
  }
  function ground(z,other,t){
    if(!z || t<z.start || t>=z.end)return;
    const age=t-z.start, fire=z.kind==='fire',x=Math.round(z.x*S),y=Math.round(z.y*S);
    const r=Math.max(2,Math.round(z.r*S)),k=Math.max(0,1-age/23);
    c.save();
    if(z.cuts?.length){
      // 交叠部分提前结束。归并同一地块的多次抵消，避免重复剪裁。
      const removed=new Set();
      c.beginPath();c.rect(0,0,W,H);
      for(const tile of z.cuts){
        const key=tile.y*512+tile.x;
        if(t>=tile.end && !removed.has(key)){
          removed.add(key);c.rect(tile.x*2,tile.y*2,2,2);
        }
      }
      if(removed.size===z.tiles){c.restore();return}
      c.clip('evenodd');
    }
    // 重叠区的有效时间直接来自裁判，冰火不同步落地也不会把过期的火画回来。
    if(other && t>=other.start && t>=z.overlapEnd){
      c.beginPath();c.rect(0,0,W,H);c.arc(other.x*S,other.y*S,S*other.r,0,Math.PI*2);
      c.clip('evenodd');
    }
    c.globalAlpha=Math.min(1,(z.end-t)/24);
    const wobble=Math.sin(t*.18+x);
    if(!fire){
      oval(x,y+1,r,r,'#3089ad');oval(x,y,r,r,'#8df2fe');oval(x,y,r-1,r-1,'#57cbed');
      for(let i=0;i<r*1.5;i++){
        const a=i*2.4,d=(i%8)/9*r;
        const u=x+Math.cos(a)*d,v=y+Math.sin(a)*d;
        path(u-2,v+1,u+1,v-1,i%3?'#9fefff':'#d9ffff');
      }
      const h=3+r*.47;
      for(let j=0;j<h;j++)box(x-j*.25,y-j,Math.max(1,Math.min(j+1,h-j)*.65),1,j<h*.45?'#489bc7':'#ddffff');
      cross(x+r*.4,y-r*.5,'#fff',wobble>0?2:1);
    } else {
      oval(x,y,r,r,'#d5572955');oval(x,y,r,r*.85,'#c54320');
      oval(x,y,r-1,r*.8,'#fa6e16');oval(x,y,r-2,r*.6,'#ffbf24');
      glow(c,x,y-3,r*2.3,'#ff8500',.42);
      const n=Math.max(2,Math.floor(r*.48));
      for(let i=0;i<n;i++){
        const u=(i/(n-1)-.5)*1.5;
        flame(x+r*u,y+Math.cos(i*5)*r*.21,(r*.66+3)*(1+Math.sin(t*.11+x+i*2)*.23),t,x+i);
      }
      flame(x,y+2,Math.min(29,r*1.2+4+k*r),t,x+4);
      if(r>6)flame(x+r*.16,y+r*.49,6+r*.5,t,x);
    }
    if(k>0){
      ring(x,y,r*(1.7-k*.65),fire?'#ff7830':'#40a9ce',1,0,4);
      ring(x,y,r*(1.7-k*.65)-1,'#fff8cd',1,0,4);
    }
    for(let i=0;i<Math.max(3,r*.6);i++){
      const n=(t+17*i+x)%31,u=x+Math.cos(x+i*12.7+n/15)*(r+2),v=y-2-n*(.42+r*.019);
      box(u,v,n<14?2:1,2,fire?(i%2?'#ff6519':'#ffe465'):'#ecffff');
    }
    c.restore();
  }
  function mage(actor,i,t,hit,sliding,ghost=false){
    const x=actor.x*S,y=actor.y*S;
    const moving=Math.hypot(actor.vx,actor.vy)>.15;
    c.save();
    if(ghost)c.globalAlpha=.29;
    oval(x,y+8,11,4,'#7b633d44');
    oval(x,y+8,9,3,'#644c3c55');
    if(hit)glow(c,x,y,23,'#ff681e',.76);
    if(sliding){
      for(let j=0;j<7;j++)box(x+6+(j*5+t)%17,y+7-j%4,3,1,'#eaffff');
      ring(x,y+7,13,'#52e2fb',.33);
    }
    c.translate(x,y-2+(moving?-1.4*Math.abs(Math.cos(t*.33)):.75*Math.sin(t*.12+i)));
    if(actor.flip)c.scale(-1,1);
    if(terrain)c.scale(1.23,1.23);
    sprite(c,i,t,moving);
    c.restore();
  }
  function projectile(o,t){
    const x=o.x*S,y=o.y*S,fire=o.kind==='fire';
    const r=Math.max(2,Math.round(o.radius*S)),d=Math.atan2(o.vy,o.vx);
    const colors=fire?['#9e321f','#ef4a16','#ff9023','#ffdf52','#ffffc5']:['#1763a3','#168bd5','#44ceff','#96f1ff','#f7ffff'];
    if(o.vx || o.vy)for(let i=0;i<14;i++){
      const s=(i*7+t*.6)%23,h=3*Math.sin(i*12.31+t*.06);
      const u=x-(s+r*.47)*Math.cos(d)+h*Math.sin(d),v=y-(s+r*.47)*Math.sin(d)-h*Math.cos(d);
      box(u,v,Math.max(1,4-s/6),Math.max(1,4-s/6),colors[1+i%3]);
    }
    if(fire){
      // 同源火球保留炽热的核心。轨道、倒钩、余烬与地面符号标明各自行为。
      if(o.visual==='焰环'||o.visual==='地雷'){
        const mine=o.visual==='地雷',radius=mine?Math.sqrt(o.energy/5)*S:r+6;
        ring(x,y,radius,'#943a48',mine?.7:1,t*.4,4);
        for(let j=0;j<(mine?4:3);j++){
          const a=j*Math.PI*2/(mine?4:3)+(mine?0:t*.13);
          const u=x+radius*Math.cos(a),v=y+radius*Math.sin(a)*(mine?.7:1);
          gem(u,v,3,'#96392d');gem(u,v,2,'#ffd447');
        }
      }else if(o.visual==='追焰'){
        for(const sign of [-1,1]){
          const a=d+sign*.73,u=x+(r+6)*Math.cos(a),v=y+(r+6)*Math.sin(a);
          path(u,v,u-6*Math.cos(d),v-6*Math.sin(d),'#b53128');
          path(u,v,u-5*Math.cos(a),v-5*Math.sin(a),'#fffac9');
        }
      }else if(o.visual==='火径'||o.visual==='连焰'){
        for(let j=1;j<=3;j++){
          const u=x-(r+j*6)*Math.cos(d),v=y-(r+j*6)*Math.sin(d);
          gem(u,v,5-j,'#c73c27');gem(u,v,4-j,'#ffff8d');
        }
      }else if(o.visual==='炎爆'){
        for(let j=0;j<8;j++){
          const a=j*Math.PI/4+t*.045;
          gem(x+(r+1)*Math.cos(a),y+(r+1)*Math.sin(a),3,'#ec3523');
        }
      }
    }
    glow(c,x,y,26,colors[2],.9);
    if(!fire){
      c.save();c.translate(x,y);c.rotate(d);
      const size=r+3;
      for(let j=0;j<3;j++){
        const w=size-j*2;
        ArcaneArt.poly(c,[[w*1.6,0],[-w*.5,-w*.85],[-w*1.15,0],[-w*.5,w*.85]],colors[j*2]);
      }
      path(-r,0,r+3,0,'#faffff');c.restore();
      if(o.merged)ring(x,y,r+6,'#2967c8',1,t,4);
      return;
    }
    oval(x,y,r+1,r+1,colors[0]);oval(x,y,r,r,colors[1]);
    oval(x,y-1,r-1,r-1,colors[2]);oval(x-1,y-1,r*.68,r*.68,colors[3]);
    if(fire)flame(x,y+1,r+5,t,1);
    gem(x-1,y-2,Math.max(1,Math.floor(r*.5)),colors[4]);
    cross(x-2,y-3,'#fff',2);
    if(o.merged){ring(x,y,r+4,'#be5024',1,t,5);ring(x,y,r+5,'#fff1a7',1,t,5)}
  }
  // 原生石障。八角岩台的底座对应碰撞范围，苔藓与断纹在重播时不随帧抖动。
  function outcrop(o){
    const r=Math.round(o.r*S);
    c.save();c.translate(Math.round(o.x*S),Math.round(o.y*S));
    const slab=(size,offset,fill)=>{
      const h=Math.round(size*.72);
      for(let j=-h;j<=h;j++){
        const w=size-Math.max(0,Math.abs(j)-Math.round(h*.4));
        box(-w,j+offset,w*2+1,1,fill);
      }
    };
    oval(3,7,r+3,r*.68,'#5b553c52');
    slab(r,4,'#404959');slab(r-1,3,'#727788');slab(r-2,1,'#a5aaae');
    slab(r-3,0,'#475462');slab(r-4,-1,'#788998');
    box(-r*.49,1,3,7,'#bcc4bc');box(-r*.22,2,2,6,'#5d6770');
    box(r*.34,2,3,6,'#525e6b');
    slab(r-1,-5,'#485463');slab(r-2,-6,'#98a6ab');slab(r-2,-8,'#f9f1ce');
    slab(r-3,-8,'#c5cebd');slab(r-5,-8,'#89999b');slab(r-6,-8,'#e2ddc4');
    gem(0,-8,6,'#ac895a');gem(0,-8,5,'#ffe8a0');gem(0,-8,4,'#337671');
    gem(0,-8,2,'#6ce1c4');box(-1,-10,2,2,'#f3ffdc');
    path(4,-4,8,-2,'#536c71');path(8,-2,9,1,'#536c71');
    for(const [a,b] of [[-r+3,-10],[-r+6,-13],[-r+6,-5],[-r+5,-2],[r-6,5],[r-2,3],[r-4,7]]){
      box(a-2,b,6,4,'#437152');box(a-2,b-1,5,3,'#75a947');box(a-1,b-2,3,2,'#bedc68');
    }
    if(o.hp<o.maxHP*.6){
      path(-3,-8,-6,-4,'#4b5762');path(-6,-4,-4,1,'#4b5762');path(-4,1,-6,6,'#4b5762');
    }
    box(-r,r+2,2*r,3,'#475054');box(1-r,r+2+1,(2*r-2)*o.hp/o.maxHP,1,'#ffce60');
    c.restore();
  }
  function boulder(o){
    if(o.natural)return outcrop(o);
    const x=Math.round(o.x*S),y=Math.round(o.y*S);
    const r=Math.round(o.r*S);
    oval(x+2,y+3,r+2,r*.74,'#51382755');
    oval(x,y,r,r,'#524956');
    oval(x,y-1,r-1,r-2,'#7f7580');
    oval(x-2,y-3,r-3,r-4,'#a7a4ae');
    box(x-r+3,y-5,r,3,'#dfdbca');box(x-r+4,y-6,r-2,1,'#eaf0dc');
    path(x,y-1,x+2,y+3,'#594957');path(x+2,y+3,x+r-2,y,'#594957');
    for(let j=0;j<r;j+=2)box(x-r+3+j,y-7+(j%3),3,2,j%4?'#96c450':'#4a944c');
    box(x-r,y+r+1,2*r,2,'#584c4b');box(x-r,y+r+1,2*r*o.hp/o.maxHP,1,'#ffc768');
  }
  function wake(o,t){
    const rock=o.kind==='rock',ice=o.kind==='ice',v=Math.hypot(o.vx,o.vy);
    if(v<3)return;
    const length=Math.min(42,4+v*1.1),w=rock?3:Math.min(7,o.radius*S*.7);
    c.save();c.translate(o.x*S,o.y*S+(rock?5:0));c.rotate(Math.atan2(o.vy,o.vx));
    for(let j=0;j<3;j++){
      const a=w*(1-j*.32),b=length*(1-j*.24);
      c.globalAlpha=.43+.15*j;
      const color=(rock?['#ae7846','#f0ba73','#ffe1a8']:ice?['#297bc9','#67eeff','#faffff']:['#d53819','#ff8f14','#fff284'])[j];
      ArcaneArt.poly(c,[[-b,0],[-b*.33,-a],[0,-a],[0,a],[-b*.33,a]],color);
    }
    if(rock)for(let i=0;i<6;i++)gem(-((t+i*7)%length),i%2?4:-4,1,'#865233');
    c.restore();
  }
  function burst(e,t){
    const p=e.at??e.point,age=t-e.tick;
    if(!p||age<0||age>16)return;
    const k=age/16,x=p.x*S,y=p.y*S,r=(p.r??1.3)*S;
    const ice=p.kind==='ice',fire=p.kind==='fire';
    const color=ice?'#28abdf':fire?'#f75b16':e.type==='merge'?'#8a48c5':'#ad7140';
    c.save();c.globalAlpha=1-k*k;
    const wave=5+(r+9)*(1-(1-k)**3);
    ring(x,y,wave,color,1,t,5);ring(x,y,wave-1,'#fffde3',1,t,5);
    for(let j=0;j<10;j++){
      const angle=j*Math.PI/5;
      const u=Math.cos(angle),v=Math.sin(angle),d=wave+(j%3)*4*k;
      const ax=x+u*d,ay=y+v*d;
      path(ax,ay,ax+u*6*(1-k),ay+v*6*(1-k),color);
      if(ice)cross(ax,ay,'#ecffff',2);else gem(ax,ay,k<.6?2:1,fire?'#fff792':'#ffefd4');
    }
    c.restore();
  }
  return function draw(canvas,data,frame,id,state,recent=[]){
    c=canvas.getContext('2d');
    const f=state??data.frames[frame],t=f.tick;
    c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    c.imageSmoothingEnabled=false;
    if(f.stage && terrain)terrain.paint(c,plate,f);
    else{c.drawImage(plate,0,0);alive(t)}
    // 仅画已经实际走过的轨迹。手动回放时按同一帧重绘。
    if(id==='ring' && f.energy>0){
      for(let i=12;i<t;i+=3){
        const o=data.frames[i].orbs[0];
        if(o){dot(o.x*S,o.y*S,'#e88f38');dot(o.x*S,o.y*S-1,'#fff2a5')}
      }
    }
    if(id==='mine' && f.energy>0 && t>=132)ring(31*S,f.actors[0].y*S,2.6*S,'#c04d26',1,t,4);
    for(const z of f.zones){ground(z.ice,z.fire,t);ground(z.fire,z.ice,t)}
    if(id==='match'){
      for(const o of f.rocks){
        if(o.bridge && terrain)terrain.stone(c,o);
        else{wake(o,t);boulder(o)}
      }
      for(const e of recent)burst(e,t);
      for(const o of f.orbs)wake(o,t);
      // 新球在角色中心凝聚，保持角色轮廓清晰。
      for(const o of f.orbs)projectile(o,t);
      const flip=f.actors[0].x>f.actors[1].x;
      f.actors.forEach((a,i)=>{
        const x=a.x*S,y=a.y*S;
        ring(x,y+8,12,i?'#cf5428':'#1b80bd',.38);
        const event=recent.find(e=>e.side===i&&['create','push','exchange'].includes(e.type));
        if(event && t-event.tick<15){
          const k=(t-event.tick)/15,direction=(i===0)!==flip?1:-1;
          const color=event.type==='exchange'?'#ae2b5f':event.type==='push'?'#078687':i?'#da4d18':'#234cbd';
          c.save();c.globalAlpha=1-k;
          ring(x,y+7,13+k*9,color,.58,t,5);
          for(let j=0;j<3;j++)cross(x+direction*(13+k*10),y-5+(j-1)*7,'#fffed6',2);
          c.restore();
        }
        mage({...a,flip},i,t,a.hit,a.ice);
        if(a.hit)cross(x+10,y-10-(t%15)*.54,'#e14f26',2);
      });
      // 明示施法进度，色环随物理帧推进。
      f.casting?.forEach((spell,i)=>{
        if(!spell?.total)return;
        const a=f.actors[i],x=a.x*S,y=a.y*S+7;
        const color=spell.type==='push'?'#fff9bc':spell.kind==='fire'?'#ff8b3c':spell.kind==='ice'?'#65faff':'#fff2c5';
        for(let k=0;k<spell.elapsed/spell.total*40;k++){
          const angle=k*Math.PI/20;
          box(x+16*Math.cos(angle),y+6*Math.sin(angle),2,2,'#305860');
          dot(x+16*Math.cos(angle),y+6*Math.sin(angle),color);
        }
      });
      return;
    }
    if(id==='slide'&&t>=240)mage({...f.actors[1],x:f.baseline},1,t,false,false,true);
    mage(f.actors[0],0,t,false,false);
    mage(f.actors[1],1,t,f.damage>0,f.ice);
    for(const o of f.orbs)projectile(o,t);
    if(f.damage>0 && t%30<24){
      const u=f.actors[1].x*S+10,v=f.actors[1].y*S-10-(t%30)*.4;
      cross(u,v,'#de4926');cross(u-4,v-6,'#ff952f',1);
    }
    if(id==='clash' && data.events[1]){
      const age=t-data.events[1].tick;
      if(age>=0&&age<55)for(let i=0;i<14;i++){
        const u=240+Math.cos(i*2.4)*17+age*.12,v=108+Math.sin(i*2.4)*13-age*.64;
        oval(u,v,2+Math.floor(age*.08),3,'rgba(255,255,247,'+(1-age/55)*.84+')');
      }
    }
  };
}
