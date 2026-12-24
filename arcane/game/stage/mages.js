// 关节的局部坐标为 X 横、Y 上、Z 朝前。正交相机略俯视，三角形在独立深度缓冲中光栅化。
// 浏览器与离屏录像共用这套几何体，无 WebGL 依赖，也不需要逐帧图片。
const Mages=(()=>{
  const cast=[
    ['星弦','星弦','#d6e3ff','#8596dc','#f4fbff','#23ccff','#264bb8','star'],
    ['烬羽','烬羽','#e33923','#7a1025','#ff8250','#ff9c24','#ae2029','horn'],
    ['晷羽','Astra','#323b8b','#171745','#536dd4','#5beaff','#3240bd','clock'],
    ['折跃星陨','Neon','#ec77ca','#883b9c','#ffa6df','#c0ff56','#a03296','twin'],
    ['日珥','Sol','#ffbd39','#c56d13','#fff1a4','#ffed68','#b75420','sun'],
    ['潮汐折跃师','DSF','#132f52','#071335','#29788f','#42ffe8','#127990','fin'],
    ['氢曜','氢','#7ed9bd','#328782','#d8ffeb','#74ffe2','#127358','wing'],
    ['星棘','Opus','#c3a6ef','#6e4f9e','#ffe2ff','#f783ff','#54268c','briar']
  ].map(([name,label,hair,shade,light,gem,coat,crest],id)=>({name,label,hair,shade,light,gem,coat,crest,id}));
  const pick=(player,side)=>cast.find(h=>h.label===player?.label)||
    cast.find(h=>h.name===player?.name)||cast[player?.skin]||cast[side];
  const {sin,cos,PI,max,min,abs}=Math;
  // 3×4 刚体变换。方块在关节空间构造，先弯屈，再偏航，最后倾斜。
  function joint(p,x,y,z,rx=0,ry=0,rz=0){
    const a=cos(rx),b=sin(rx),d=cos(ry),e=sin(ry),f=cos(rz),g=sin(rz);
    const m=[d*f,b*e*f-a*g,a*e*f+b*g,x, d*g,b*e*g+a*f,a*e*g-b*f,y,-e,b*d,a*d,z];
    if(!p)return m;
    const out=[];
    for(let j=0;j<12;j+=4)for(let i=0;i<4;i++)
      out.push(p[j]*m[i]+p[j+1]*m[i+4]+p[j+2]*m[i+8]+(i===3?p[j+3]:0));
    return out;
  }
  const faces=[[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]];
  const colors=new Map();
  function rgb(hex){
    if(!colors.has(hex))colors.set(hex,parseInt(hex.slice(1),16));
    return colors.get(hex);
  }
  function sprite(){
    const n=168,u=n/25,ox=n/2,oy=n*.83;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(n,n);
    const data=new Uint32Array(pixels.data.buffer),depth=new Float32Array(n*n);
    const pitch=.36,cp=cos(pitch),sp=sin(pitch);
    let flash=0;
    function vertex(m,x,y,z){
      const Y=m[4]*x+m[5]*y+m[6]*z+m[7],Z=m[8]*x+m[9]*y+m[10]*z+m[11];
      return [ox+(m[0]*x+m[1]*y+m[2]*z+m[3])*u,oy-(Y*cp-Z*sp)*u,Y*sp+Z*cp];
    }
    function triangle([x,y,z],[x1,y1,z1],[x2,y2,z2],color){
      const a=x1-x,b=y1-y,c=x2-x,d=y2-y,D=a*d-b*c;
      if(abs(D)<.001)return;
      const left=max(1,Math.floor(min(x,x1,x2))),right=min(n-2,Math.ceil(max(x,x1,x2)));
      const top=max(1,Math.floor(min(y,y1,y2))),bottom=min(n-2,Math.ceil(max(y,y1,y2)));
      const dx=(d*(z1-z)-b*(z2-z))/D,dy=(a*(z2-z)-c*(z1-z))/D;
      const sign=D>0?1:-1;
      for(let v=top;v<=bottom;v++){
        let k=v*n+left,A=(d*(left-x)-c*(v-y))*sign,B=(a*(v-y)-b*(left-x))*sign;
        let Z=z+dx*(left-x)+dy*(v-y);
        for(let j=left;j<=right;j++,k++,A+=d*sign,B-=b*sign,Z+=dx){
          if(A<-.005||B<-.005||A+B>abs(D)+.005||depth[k]>Z)continue;
          data[k]=color;depth[k]=Z;
        }
      }
    }
    function box(m,x,y,z,w,h,l,hex,taper=1){
      const pts=[];
      for(let i=0;i<8;i++){
        const r=i&2?taper:1;
        pts.push(vertex(m,x+((i&1)?.5:-.5)*w*r,y+((i&2)?.5:-.5)*h,z+((i&4)?.5:-.5)*l*r));
      }
      const col=rgb(hex),R=col>>16,G=col>>8&255,B=col&255;
      for(let i=0;i<6;i++){
        const [ia,ib,ic,id]=faces[i],a=pts[ia],b=pts[ib],d=pts[id];
        const x1=b[0]-a[0],y1=b[1]-a[1],x2=d[0]-a[0],y2=d[1]-a[1];
        if(x1*y2-x2*y1>=0)continue;
        const j=2-(i>>1),s=(i&1)?1:-1;
        const nx=s*m[j],ny=s*m[4+j],nz=s*m[8+j];
        const light=.76+.4*max(-.45,-.46*nx+.79*ny+.43*nz);
        const edge=max(0,.3-ny*sp-nz*cp);
        const lift=flash*168+edge*55;
        const rgba=0xff000000 | (min(255,B*light+lift+9)<<16) | (min(255,G*light+lift)<<8) | min(255,R*light+lift+edge*42);
        triangle(a,b,pts[ic],rgba);triangle(a,pts[ic],d,rgba);
      }
    }
    function paint(c,h,side,t,p,other,pose,scale){
      data.fill(0);depth.fill(-100);
      const hit=pose.hit===undefined?100:t-pose.hit;
      flash=max(0,1-hit/7);
      const impact=sin(min(1,hit/20)*PI)*Math.exp(-hit/15);
      const age=pose.cast?t-pose.cast.tick:100;
      const lift=sin(min(1,age/23)*PI),swing=sin(min(1,age/14)*PI);
      // 双翼向前突刺，日冕举杖，地裂先抬杖再砸下，星阵横扫。
      const form=pose.cast?.fx?.cast;
      const rise=form==='halo'?lift:0;
      const sweep=form==='seal'?sin(min(1,age/24)*PI):0;
      const windup=form==='fracture'?sin(min(1,age/8)*PI):0;
      const slam=form==='fracture'?sin(min(1,max(0,(age-5)/15))*PI):0;
      const thrust=form==='wings'?swing:0;
      const step=pose.cast?.kind==='push'?lift:0;
      const speed=min(1,Math.hypot(p.vx,p.vy)/13),phase=t*.32+side*PI;
      const stride=sin(phase)*speed,breath=sin(t*.093+side*PI);
      const dx=other.x-p.x,dy=other.y-p.y;
      const yaw=Math.atan2(dx+.12*p.vx,abs(dy)*.38+6)*.66;
      const hand=pose.cast?.facing||(yaw>0?1:yaw<0?-1:side?-1:1);
      const down=p.hp<=0;
      const bounce=abs(cos(phase))*speed*.58+breath*.13-.55*impact+.36*thrust+1.2*rise+.6*windup-.91*slam;
      const lean=.06+speed*.13+impact*.5-lift*.18+.48*slam+.21*step;
      const root=joint(null,down?hand*4:hand*(thrust*.47-impact*.64),down?3.5:3.7+bounce,0,lean,yaw+stride*.1,
        down?hand*1.32:-.014*p.vx+stride*.04+hand*(impact*.32-.17*thrust+.12*rise-.19*slam));
      const chest=joint(root,0,1.4,0,0,hand*(-thrust*.48+.61*sweep-.47*slam));
      let tip;
      const ink='#151632',navy='#24234c',gold='#ffc464',skin=h.crest==='sun'?'#c67e59':'#ffd2aa';
      // 披风、分襟和靴子分别响应奔跑周期。
      for(const s of [-1,1]){
        const cape=joint(chest,s*.87,2.3,-1.36,.29+speed*.8+breath*.09+swing*.43,s*-.18,s*.19);
        box(cape,0,-2.65,0,2.85,5.3,.68,h.coat,.63);
        box(cape,0,-5.1,0,2.81,.45,.77,gold);
        box(cape,0,-3.1,.36,.57,3.7,.14,h.gem);
        const leg=joint(root,s*1.04,-.08,0,-s*stride*.91+.14+.18*lift,0,.14*s);
        box(leg,0,-.92,0,1.68,1.96,1.86,navy);
        const shin=joint(leg,0,-1.75,0,.06+max(0,s*stride)*.8+.3*speed);
        box(shin,0,-1.01,.2,1.78,1.96,2.22,ink);
        box(shin,0,-.45,.13,1.86,.46,2.26,gold);
        box(shin,0,-1.6,.6,1.9,.72,2.68,h.coat);
      }
      box(chest,0,-.53,0,4,4.15,2.8,h.coat,.9);
      box(chest,0,-2.1,0,4.5,1.75,3.23,navy,.79);
      box(chest,0,-1.03,0,4.2,.54,3.01,gold);
      box(chest,0,1.62,0,4.69,1.12,3.32,ink);
      box(chest,0,1.75,0,4.8,.33,3.48,gold);
      box(joint(chest,0,.84,1.72,0,0,.785),0,0,0,1.16,1.16,.4,h.gem);
      for(const s of [-1,1]){
        const active=s===hand,reach=active?1:.3;
        const stretch=reach*(1.13*thrust+.35*lift+.67*sweep+.73*windup+.26*slam);
        const spread=.24+.04*lift+rise*(active?1.95:1.12)+.86*sweep+.77*windup;
        const arm=joint(chest,s*2.35,1,0,-.32+s*stride*.49-stretch,.13*s,s*spread);
        box(arm,0,-.68,0,1.68,2.05,1.85,h.coat);
        box(arm,0,.02,0,1.88,.58,2,gold);
        const wrist=joint(arm,0,-1.62,0,-.54+.38*swing,0,-s*.16);
        box(wrist,0,-.73,0,1.39,1.58,1.55,navy);
        box(wrist,0,-1.31,0,1.52,.45,1.65,gold);
        box(wrist,0,-1.99,0,1.32,1.19,1.43,skin);
        if(active){
          const grip=joint(wrist,s*.43,-1.94,.46);
          const tilt=.54+.77*thrust+.14*lift-.61*rise-.7*windup+1.43*slam+sweep*(age*.066-.18);
          const wand=joint(null,grip[3],grip[7],grip[11]+.64,.19+.34*lift,0,-hand*tilt+.11*stride);
          box(wand,0,1.43,0,.53,8.22,.52,ink);
          box(wand,0,1.58,.25,.29,8,.2,gold);
          for(const k of [-1,1]){
            box(joint(wand,k*.65,5.16,0,0,0,-k*.52),0,0,0,.38,2.63,.55,gold);
          }
          box(joint(wand,0,6.04,0,0,t*.096,.78),0,0,0,1.43,1.43,1.17,h.gem);
          const [tx,ty]=vertex(wand,0,6.04,0);
          tip={x:(tx-ox)*scale/u,y:(ty-oy)*scale/u};
        }
      }
      const head=joint(root,0,6.89+.09*breath,0,-.36-.13*speed+impact*.2,-.29*yaw,-.054*stride+lift*.14*hand);
      box(head,0,.28,-.68,8,7.4,6.4,h.shade);
      box(head,0,-.64,.55,7.27,5.83,5.95,skin);
      box(head,0,2.91,0,8.32,2.64,7.66,h.hair,.86);
      box(head,0,4.17,-.35,6.82,.77,5.73,h.light,.86);
      const blink=down||hit<9||(Math.floor(t)+side*73+41)%159<5;
      for(const s of [-1,1]){
        box(head,2.91*s,-1.89,3.57,.88,.46,.16,'#fc907b');
        box(head,s*1.86,blink?-.8:-.68,3.58,1.34,blink?.29:2.04,.21,ink);
        if(!blink){
          box(head,s*1.86,-1.09,3.72,.93,.95,.14,h.gem);
          box(head,s*1.86+.25,-.21,3.75,.51,.49,.12,'#ffffff');
        }
        box(joint(head,s*1.88,.36,3.77,0,0,s*(lift*.33+.1)),0,0,0,1.76,.39,.18,ink);
        box(head,s*3.72,-.29,1.69,1.15,5.48,3.16,h.hair,1.16);
        box(head,s*3.46,-.15,3.33,.91,4.41,1.22,h.hair);
        box(head,s*3.97,-2.89,2.65,.49,1.03,.71,gold);
        if(['twin','clock','briar'].includes(h.crest)||h.crest==='star'&&s===-1){
          const tail=joint(head,s*3.12,1.54,-2.68,.38+speed*.62+sin(t*.15)*.19,0,s*(.31+.18*lift));
          box(tail,0,-2.87,0,2.45,6.49,2.93,h.hair);
          box(tail,0,-6.07,-.56,1.82,2.5,2.4,h.shade,1.36);
          box(tail,0,.17,0,2.8,.93,3.16,gold);
        }
        if(['horn','sun','fin','briar'].includes(h.crest)){
          const horn=joint(head,s*2.96,3.2,.36,-.45,0,-s*.58);
          box(horn,0,1.48,0,1.94,3.37,1.78,h.crest==='sun'?gold:ink,.22);
          box(horn,0,.26,0,2,.64,1.91,h.crest==='fin'?h.gem:gold);
        }
        if(h.crest==='wing'||h.crest==='fin')for(let k=0;k<3;k++)
          box(joint(head,s*3.8,1.8-k*.72,0,-.4,0,-s*(.81+k*.31)),0,1,0,1.39,2.86-k*.26,.91,h.crest==='fin'?h.gem:'#fff5ea',.27);
      }
      for(let k=-2;k<3;k++){
        const tuft=joint(head,k*1.42,2.83,3.21,0,0,.31*hand+.13*k);
        box(tuft,0,-.75,.52,1.21,2.82+(k===0?1.18:0),1.19,k===1?h.light:h.hair,1.55);
        if(h.crest==='horn'||h.crest==='sun')box(joint(head,k*1.41,3.81,-.8,-.56,0,-k*.31),0,1,0,2,2.27+(k%2)*.56,2,h.hair,.19);
      }
      if(['star','clock','twin','briar'].includes(h.crest)){
        const gem=joint(head,-hand*3.1,2.53,4.14,0,0,.17);
        for(let k=0;k<(h.crest==='clock'?4:2);k++)box(joint(gem,0,0,0,0,0,k*(h.crest==='clock'?.785:1.571)),0,0,0,.74,3.75,.52,gold);
        box(joint(gem,0,0,.36,0,0,.78),0,0,0,1.38,1.38,.7,h.gem);
      }
      box(head,0,-2.28,3.58,.94,swing>.6?.82:.27,.25,'#842f3f');
      for(let j=n*2+2;j<data.length-n*2-2;j++){
        if(depth[j]===-100){
          if(depth[j-2]>-100||depth[j+2]>-100||depth[j-n*2]>-100||depth[j+n*2]>-100)data[j]=0xff23110b;
        }else if(depth[j-n]===-100)data[j]=0xffffeddf;
      }
      ctx.putImageData(pixels,0,0);
      c.drawImage(canvas,-ox/u*scale,-oy/u*scale,n/u*scale,n/u*scale);
      return tip;
    }
    return paint;
  }
  return {sprite,cast,pick};
})();
