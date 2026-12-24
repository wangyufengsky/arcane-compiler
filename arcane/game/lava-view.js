// 所有路径用场地坐标绘制。地表只烘焙一次，按裁判给的半径揭开石环。
function lavaView(enhanced=false){
  const {rings,lead}=require('./lava.cjs');
  const {width:W,center}=require('./map.cjs');
  const C=center.x,T=Math.PI*2,scale=20;
  const seed=n=>{const v=Math.sin(n*571.47+48.219)*14273;return v-Math.floor(v)};
  function sheet(n){
    const cv=document.createElement('canvas');cv.width=cv.height=n;
    return cv.getContext('2d');
  }
  function disk(c,x,y,r,fill,line,w=.1,ry=r){
    c.beginPath();c.ellipse(x,y,r,ry,0,0,T);
    if(fill){c.fillStyle=fill;c.fill()}
    if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke()}
  }
  function path(c,pts,fill,line,w=.1){
    c.beginPath();c.moveTo(...pts[0]);for(let j=1;j<pts.length;j++)c.lineTo(...pts[j]);
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke()}
  }
  function glow(c,x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function gradient(c,x,y,u,v,colors){
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  const polar=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r];
  // 两种材质共用确定性噪声。弯曲坐标生成熔岩的冷壳，岩面保留细小矿粒。
  const table=Float32Array.from({length:65536},(_,i)=>seed(i));
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y),a=(i+j*256)&65535;
    x-=i;y-=j;x*=x*(3-2*x);y*=y*(3-2*y);
    return (table[a]*(1-x)+table[(a+1)&65535]*x)*(1-y)+
      (table[(a+256)&65535]*(1-x)+table[(a+257)&65535]*x)*y;
  }
  const fbm=(x,y)=>.54*noise(x,y)+.25*noise(2.09*x,2.09*y)+.13*noise(4.3*x,4.3*y)+.08*noise(x*9,y*9);
  function texture(hot){
    const n=hot?840:W*16,ctx=sheet(n),pixels=ctx.createImageData(n,n);
    const heat=[[32,20,36],[57,30,42],[84,36,40],[165,51,28],[238,75,20],[255,140,36],[255,207,81],[255,245,174]];
    for(let y=0,p=0;y<n;y++)for(let x=0;x<n;x++){
      let red,green,blue;
      const grain=table[(p/4)&65535]-.5;
      if(hot){
        const u=x*10/n,v=y*10/n;
        const a=u+1.72*fbm(u*.92,v*1.11),b=v+1.93*fbm(u+81,v+20);
        const clouds=fbm(a*1.7,b*1.65),fold=fbm(u*3+clouds,v*3+clouds);
        const k=Math.min(6.99,Math.max(0,3.6+(clouds-.5)*13+(fold-.5)*4+grain*.15));
        const i=Math.floor(k),t=k-i,l=heat[i],h=heat[i+1];
        red=l[0]+(h[0]-l[0])*t;green=l[1]+(h[1]-l[1])*t;blue=l[2]+(h[2]-l[2])*t;
      }else{
        const a=x/52,b=y/52;
        const depth=(fbm(a,b)-.5)*32+(fbm(a*3,b*3)-.5)*15+grain*9;
        const d=depth+(1-y/n)*8;
        red=(enhanced?39:50)+d;green=(enhanced?49:58)+d;blue=(enhanced?73:77)+d*1.07;
      }
      pixels.data[p++]=red;pixels.data[p++]=green;pixels.data[p++]=blue;pixels.data[p++]=255;
    }
    ctx.putImageData(pixels,0,0);return ctx.canvas;
  }
  const lava=enhanced?null:texture(true),basalt=texture(false);
  const base=sheet(W*scale);
  base.scale(scale,scale);base.translate(C,C);
  // 扇形石块彼此错缝。岩浆底光、下沿暗面、上沿反光分层绘制。
  const core=rings.at(-1).radius;
  function slab(lo,hi,a,b,cut){
    const p=new Path2D();
    p.moveTo(...polar(a,lo+cut));p.lineTo(...polar(a,hi-cut));
    p.arc(0,0,hi,a+cut/hi,b-cut/hi);
    p.lineTo(...polar(b,hi-cut));p.lineTo(...polar(b,lo+cut));
    p.arc(0,0,lo,b-cut/lo,a+cut/lo,true);p.closePath();return p;
  }
  function slabFace(c,r,R,a,b,s){
    const t=(a+b)/2,[x,y]=polar(t,(r+R)/2);
    const stone=slab(r+.094,R-.094,a+.095/r,b-.095/r,.16+seed(s)*.2);
    c.lineJoin='round';c.lineWidth=.12;c.strokeStyle=enhanced?'#0f1729':'#ffb65f';c.stroke(stone);
    c.fillStyle='#1c1923';c.fill(stone);
    c.save();c.clip(stone);
    c.drawImage(basalt,-C,-C,W,W);
    c.fillStyle=gradient(c,x-3,y-3,x+3,y+3,['#a8c6f324','#30344400','#110e233d']);
    c.fillRect(x-8,y-8,16,16);
    c.fillStyle=seed(s+1)>.5?'#11162918':'#a9c2e509';c.fillRect(x-8,y-8,16,16);
    c.strokeStyle='#101223bc';c.lineWidth=.58;c.stroke(stone);
    c.translate(.07,.1);c.strokeStyle='#a9a5aa6b';c.lineWidth=.22;c.stroke(stone);c.restore();
    if(seed(s+5)>.55){
      c.save();c.rotate(a);c.translate(r+1.1+seed(s+24)*2,0);
      path(c,[[0,.12],[.08,.62],[-.13,.85],[.23,1.37],[.12,1.72]],null,'#17192780',.055);
      path(c,[[.08,.22],[.08,.57],[-.13,.85]],null,'#ffae6860',.06);c.restore();
    }
  }
  function seal(c){
    disk(c,0,0,core-.12,'#162032');
    c.save();c.clip();c.drawImage(basalt,-C,-C,W,W);c.restore();
    const metal='#cfb487a8';
    for(const [r,line,w] of [[core-.16,'#11192e',.24],[core-.34,'#aabbb597',.085],[core-.64,metal,.045],[core-1.23,'#9cabb073',.045],[5.6,'#adcae135',.06],[3.85,metal,.07],[3.57,metal,.045],[1.1,'#ebd49499',.07]]){
      disk(c,0,0,r,null,line,w);
    }
    c.save();
    for(let i=0;i<64;i++){
      c.rotate(T/64);
      path(c,[[0,core-1.14],[0,core-(i%4?.97:.72)]],null,metal,.068);
      if(i%8)continue;
      const d=i%16?4.98:6.72;
      path(c,[[0,1.05],[-.72,2.75],[0,d],[.72,2.75],[0,1.05]],'#bbb0750e','#d6ba8166',.08);
      path(c,[[0,1.05],[0,d],[-.72,2.75]],'#ffecba18');
      path(c,[[.72,2.75],[1.93,4.66],[1.41,2.54]],null,'#e8d7a948',.06);
      disk(c,0,core-.92,.155,'#91efe4','#1d3445',.08);
    }
    c.restore();
    path(c,[[0,-.94],[.66,0],[0,.94],[-.66,0],[0,-.94]],'#539696','#c1fff4',.08);
    path(c,[[0,-.86],[0,.74],[-.6,0]],'#8ce8da');glow(c,0,0,1.8,'#89fff436');
  }
  disk(base,0,0,rings[0].radius,enhanced?'#172033':'#ed7932');
  for(let i=0;i<rings.length-1;i++){
    const r=rings[i+1].radius,R=rings[i].radius,count=[32,28,24,20,16][i];
    for(let j=0;j<count;j++){
      const a=(j+(i%2)*.5)*T/count;
      slabFace(base,r,R,a,a+T/count,i*134+j);
    }
  }
  seal(base);
  if(enhanced){
    base.save();
    const bronze='#d6a76685';
    // 星盘外圈和八方指针刻在地板上。边缘随每道塌陷重新露出。
    for(const {radius:r} of rings.slice(0,-1)){
      disk(base,0,0,r-.51,null,bronze,.066);
      disk(base,0,0,r-.77,null,'#fff6ba47',.045);
      const steps=Math.round(r/2)*8;
      for(let i=0;i<steps;i++){
        base.rotate(T/steps);
        path(base,[[0,r-.6],[0,r-(i%4?1:1.32)]],null,bronze,.071);
        if(i%8===0)path(base,[[0,r-1.7],[.35,r-1.29],[0,r-.97],[-.35,r-1.29]],'#dbc4835c');
      }
    }
    for(let i=0;i<8;i++){
      base.rotate(T/8);
      const r=i%2?16:24;
      path(base,[[0,8.7],[1.28,12.05],[0,r],[-1.28,12.05],[0,8.7]],'#e4c9810a','#ccb78460',.096);
      path(base,[[0,9.4],[.86,12.2],[0,r-1]],'#ffe4a821');
      for(let k=0;k<5;k++){
        const a=(k+1)*T/48;
        const A=polar(a,12.5),B=polar(a,21.4);
        path(base,[A,B],null,'#e2c8921a',.057);
      }
    }
    base.restore();
  }
  function edge(c,r,t){
    disk(c,0,0,r+.08,null,'#122639',.46);
    disk(c,0,0,r,null,'#38ded7a8',.38);
    disk(c,0,0,r,null,'#bffef4',.16);
    c.save();
    for(let i=0;i<16;i++){
      c.rotate(T/16);
      const s=i%4?.25:.52;
      path(c,[[-s,r],[0,r-s*1.3],[s,r],[0,r+s*1.3]],'#2c646b','#aefbf2',.087);
      disk(c,0,r,s*.36,'#effffe');
      if(i%4===0)glow(c,0,r,1.45+.3*Math.cos(t/26),'#67fff891');
    }
    c.restore();
  }
  function warning(c,stage,t){
    const n=stage.notice,r=stage.radius,R=n.radius;
    const a=1-n.remaining/lead,pulse=.5+.5*Math.sin(t*.117);
    c.save();
    c.beginPath();c.arc(0,0,r,0,T);c.arc(0,0,R,0,T,true);
    c.fillStyle='rgba(243,52,20,'+(.18+.15*pulse+.17*a)+')';c.fill('evenodd');
    c.clip('evenodd');
    for(let i=0;i<Math.floor(r*2.2);i++){
      c.save();c.rotate(T*seed(i*7));c.translate(0,R);
      const h=(.15+.82*a)*seed(i+34)*(r-R);
      const pts=[[0,0],[.18,h*.31],[-.04,h*.43],[.33,h*.65],[.15,h]];
      path(c,pts,null,'#fe5019ad',.23);path(c,pts,null,'#ffd586',.06);
      c.restore();
    }
    c.restore();
    disk(c,0,0,R,null,'#ff5721',.28);
    c.save();c.setLineDash([1.28,.64]);c.lineDashOffset=-t*.024;
    disk(c,0,0,R,null,'#fff4b1',.16);c.restore();
    for(let i=0;i<12;i++){
      c.save();c.rotate(T*i/12);c.translate(0,R+1.34+.26*pulse);
      path(c,[[-.46,.4],[0,0],[.46,.4]],null,'#fff2ad',.17);c.restore();
    }
  }
  function debris(c,s,t){
    const a=(t-s.at)/46,r=s.radius;
    c.save();c.globalAlpha=1-a;
    disk(c,0,0,r+.4+4*a,null,'#ffd16d',.29*(1-a));
    for(let i=0;i<Math.floor(5*r);i++){
      const d=r+.5+seed(i+18)*4,k=seed(i*5+9),lift=9*a*(1-a)*(k+.46);
      const [x,y]=polar(seed(i*3)*T,d+2*a*k);
      const size=(.24+.77*k)*(1-a);
      c.save();c.translate(x,y-lift);c.rotate(k*(4+a*9));c.scale(size,size);
      path(c,[[-1,0],[-.5,-.7],[.45,-.6],[.6,.25],[-.08,.6]],'#272332','#ffbb53',.08);
      path(c,[[-1,0],[-.5,-.7],[.45,-.6],[-.08,0]],'#525164');
      c.restore();glow(c,x,y,.9,'#ffdf55ce');
    }
    c.restore();
  }
  function paint(c,f){
    const {tick:t,stage:s}=f,r=s.radius;
    c.save();c.translate(C,C);
    if(!enhanced){
    const x=Math.sin(t/153)*2.3,y=Math.cos(t/185)*2.7;
    c.drawImage(lava,-C-3+x,-C-3+y,W+6,W+6);
    c.save();c.globalAlpha=.29;c.translate(-x*.83,-y*.91);c.rotate(.11*Math.sin(t/317));
    c.drawImage(lava,-C-8,-C-8,W+16,W+16);c.restore();
    }
    if(s.stage){
      const R=s.deepRadius,g=c.createRadialGradient(0,0,R-.75,0,0,R+1.3);
      g.addColorStop(0,'#40162a00');g.addColorStop(1,enhanced?'#44162b54':'#42142ba9');c.fillStyle=g;c.fillRect(-C-68,-C-68,W+136,W+136);
      disk(c,0,0,R,null,'#ffa44b54',.09);
    }
    for(let i=0;i<460;i++){
      const k=seed(i),x=(seed(i+3)-.5)*W,y=(seed(i+11)-.5)*W,d=(t/(52+k*65)+seed(i+16))%1;
      if(Math.hypot(x,y)<r-.25)continue;
      const a=Math.sin(d*Math.PI),u=x+Math.cos(i+d*5)*.5,v=y-2.7*d;
      disk(c,u,v,.04+.095*a,'#ffde8c',null,0,.19*a);
      if(k>.73)glow(c,u,v,a*.63+.05,'#ff982ea7');
    }
    const g=c.createRadialGradient(0,0,r-.2,0,0,r+3);
    g.addColorStop(0,'#ffeca0');g.addColorStop(.27,'#ff9c16ae');g.addColorStop(1,'#ff7b1000');
    disk(c,0,0,r+3,g);
    if(enhanced){
      disk(c,0,2.3,r,'#150e14','#de5624',.28);
      disk(c,0,1.85,r,'#261e30','#d99046',.16);
      for(let i=0;i<50;i++){
        const [x,y]=polar(i*T/100,r);
        path(c,[[x,y],[x,y+2.29]],null,i%2?'#100d20':'#c0783c',.14);
      }
      disk(c,0,1.1,r,'#1a1a25','#f5b05a',.11);
    }
    disk(c,0,.74,r,'#191521','#ffab38',.14);
    disk(c,0,.42,r,'#302835','#7f5247',.12);
    c.save();disk(c,0,0,r);c.clip();c.drawImage(base.canvas,-C,-C,W,W);c.restore();
    if(s.notice)warning(c,s,t);
    edge(c,r,t);
    if(s.stage && t-s.at<46)debris(c,s,t);
    c.restore();
  }
  function stone(c,o){
    const {bridge:b}=o,r=b?o.bridgeRadius:o.r,h=b?.1:r*(enhanced?1.24:.65);
    c.save();c.translate(o.x,o.y);
    if(!b){
      c.save();c.translate(-.64*r,.3*r);c.scale(1.5,1.02);glow(c,0,0,r*1.36,'#040611fe');c.restore();
      disk(c,0,.27*r,r*1.08,'#08091395',null,0,r*.87);
    }
    c.scale(1,enhanced?.97:.91);
    const body=gradient(c,-r,0,r,0,['#171625','#0e1522','#242c3a','#3d4856','#141c2c']);
    disk(c,0,0,r,body,'#100f1b',.1);
    c.fillStyle=body;c.fillRect(-r,-h,2*r,h);
    if(enhanced&&!b){
      for(const q of [-.82,-.56,-.18,.2,.53,.84]){
        const x=q*r,y=Math.sqrt(r*r-x*x);
        path(c,[[x,y-h],[x,y-.06]],null,q<0?'#5c596b':'#070c1c',.11);
      }
      disk(c,0,-h*.81,r+.04,body,'#cf9d63',.12);
      disk(c,0,-h*.67,r+.025,body,'#5f4536',.09);
    }
    c.translate(0,-h);
    disk(c,0,0,r+.04,'#232535',b?'#ffc15a':'#233448',.16);
    c.save();disk(c,0,0,r-.06);c.clip();
    c.drawImage(basalt,o.x*12,o.y*12,120,120,-r,-r,r*2,r*2);
    disk(c,0,0,r,gradient(c,0,-r,.2,r,['#b1c3df3c','#33446618','#17152872']));c.restore();
    disk(c,0,0,r,null,b?'#ffae42':'#8cd9e9',.12);
    disk(c,0,0,r-.09,null,b?'#ffe498':'#d2fcff',.044);
    if(enhanced&&!b)glow(c,0,0,r*.94,'#58ccff64');
    if(r>1.15){
      disk(c,0,0,r-.32,null,'#b9eaf02b',.05);
      path(c,[[0,-.38],[.31,0],[0,.38],[-.31,0],[0,-.38]],'#222a39',b?'#ffba5b':'#97d5dc99',.055);
    }
    if(o.hp<o.maxHP){
      const fraction=o.hp/o.maxHP;
      c.beginPath();c.arc(0,0,r-.18,-T/4,T*(fraction-.25));
      c.strokeStyle=fraction<.25?'#ff7051':'#ffe3a0';c.lineWidth=.14;c.stroke();
      for(let i=0;i<4*(1-fraction);i++){
        c.rotate(2.4);path(c,[[0,r],[.09*r,r*.53],[-.08*r,r*.45],[.04*r,r*.21]],null,'#17131f',.1);
      }
    }
    c.restore();
  }
  return {paint,stone,disk,path,glow,gradient,polar,seed,T};
}
