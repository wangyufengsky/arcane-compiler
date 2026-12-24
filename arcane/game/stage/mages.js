// 美术与体素数据来自 Meow AI Arena 第 11 集。完整声明见 characters/boomerang/LICENSE 和 CREDITS.txt。
// 角色使用原始方块、面涂色和薄片。关节姿态由本游戏的裁判帧、移动和技能事件决定。
const Mages=(()=>{
  const {cast,pick,saved}=require('./identities.cjs');
  const {models,credits}=/* cast data */null;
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
  // 原文件 Z 向上、-Y 朝前。模型和关节都转成 X 横、Y 上、Z 朝前。
  const axes=[0,2,1],convert=([x,y,z])=>[x,z,-y];
  const compiled=new Map();
  function mesh({pivot,voxels,paint,slabs}){
    const skin=Array.from({length:6},()=>[]);
    const cells=new Set(voxels.map(([x,y,z])=>[x,y,z].join()));
    const decor=new Map(paint.map(([x,y,z,k,col])=>[[x,y,z,k].join(),col]));
    function quad(k,h,a,b,u,v,col){
      const axis=k>>1,m=(axis+1)%3,l=(axis+2)%3;
      function point(x,y){
        const xyz=[];xyz[axis]=h;xyz[m]=x;xyz[l]=y;
        return convert(xyz.map((z,j)=>z-pivot[j]));
      }
      skin[k].push([point(a,b),point(u,b),point(u,v),point(a,v),rgb(col)]);
    }
    // 按关节、平面、颜色合并相邻的可见方格，关节弯曲时保留活动部件之间的接触面。
    for(let k=0;k<6;k++){
      const axis=k>>1,m=(axis+1)%3,l=(axis+2)%3,sign=k%2?-1:1;
      const planes=new Map();
      for(const voxel of voxels){
        const q=voxel.slice(0,3);q[axis]+=sign;
        if(cells.has(q.join()))continue;
        const h=voxel[axis]+(sign>0?1:0);
        if(!planes.has(h))planes.set(h,new Map());
        const col=decor.get([...voxel.slice(0,3),k].join())||voxel[3];
        planes.get(h).set(voxel[m]*256+voxel[l],col);
      }
      for(const [h,plane] of planes)for(const key of [...plane.keys()].sort((a,b)=>a-b)){
        const col=plane.get(key);if(!col)continue;
        const a=Math.round(key/256),b=key-a*256;
        let u=a+1,v=b+1;
        while(plane.get(u*256+b)===col)u++;
        rows:for(;;v++)for(let i=a;i<u;i++)if(plane.get(i*256+v)!==col)break rows;
        for(let i=a;i<u;i++)for(let j=b;j<v;j++)plane.delete(i*256+j);
        quad(k,h,a,b,u,v,col);
      }
      for(const slab of slabs){
        quad(k,slab[axis*2+(sign>0?1:0)],slab[m*2],slab[l*2],slab[m*2+1],slab[l*2+1],slab[6]);
      }
    }
    return {pivot:convert(pivot),skin};
  }
  function rig(hero){
    if(!compiled.has(hero.id)){
      const model=models[hero.tile],parts={};
      for(const [name,part] of Object.entries(model.parts))parts[name]=mesh(part);
      compiled.set(hero.id,{parts,scale:model.scale,arm:model.arm_len,hair:model.hair_swing,height:Math.max(...model.parts.head.voxels.map(v=>v[2]+1))*model.scale});
    }
    return compiled.get(hero.id);
  }
  function sprite(){
    const n=196,u=n/27,ox=n/2,oy=n*.816;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(n,n);
    const data=new Uint32Array(pixels.data.buffer),depth=new Float32Array(n*n);
    const pitch=.316,cp=cos(pitch),sp=sin(pitch);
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
    function surface(m,{skin}){
      for(let k=0;k<6;k++){
        const j=axes[k>>1],sign=(k%2?-1:1)*(j===2?-1:1);
        const nx=sign*m[j],ny=sign*m[j+4],nz=sign*m[j+8],depthAxis=ny*sp+nz*cp;
        if(depthAxis<=0)continue;
        const light=.795+.36*max(-.6,-.47*nx+.85*ny+.46*nz);
        const rim=max(0,.32-depthAxis),lift=flash*164+rim*49;
        for(const [p,q,r,s,col] of skin[k]){
          const color=0xff000000|(min(255,(col&255)*light+lift+5)<<16)|
            (min(255,(col>>8&255)*light+lift)<<8)|min(255,(col>>16)*light+lift+rim*28);
          const a=vertex(m,p[0],p[1],p[2]),b=vertex(m,q[0],q[1],q[2]);
          const d=vertex(m,r[0],r[1],r[2]),e=vertex(m,s[0],s[1],s[2]);
          triangle(a,b,d,color);triangle(a,d,e,color);
        }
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
      const yaw=Math.atan2(dx+.12*p.vx,abs(dy)*.38+12)*.54;
      const hand=pose.cast?.facing||Math.sign(yaw)||(side?-1:1);
      const down=p.hp<=0,model=rig(h),{parts}=model;
      scale*=model.scale;
      const bounce=abs(cos(phase))*speed*.54+breath*.13-.55*impact+.36*thrust+1.2*rise+.6*windup-.91*slam;
      const lean=.025+speed*.08+impact*.34-lift*.13+.37*slam+.21*step;
      const sway=-.011*p.vx+stride*.04+hand*(impact*.34-.15*thrust+.095*rise-.18*slam);
      const base=joint(null,hand*(down?3.9:thrust*.58-impact*.64),down?3.3:3.4+bounce,0,
        down?.21:lean,yaw+stride*.12,down?hand*1.37:sway);
      const root=joint(base,0,-3.4,0),chest=joint(root,0,0,0,0,hand*(-.27*thrust+.5*sweep-.22*slam));
      // 原作各部件的支点都是绝对坐标。挂在头发或躯干上时只继承一次位移。
      function add(name,parent,rx,ry,rz,origin){
        const part=parts[name];
        if(!part)return;
        const [x,y,z]=part.pivot.map((v,i)=>v-(origin?.[i]||0));
        const m=joint(parent,x,y,z,rx,ry,rz);
        surface(m,part);
        return m;
      }
      add('body',chest);
      let tip;
      for(const s of [-1,1]){
        const active=s===hand,letter=s>0?'A':'B';
        add('foot'+letter,root,-s*stride*1.01+.14*lift,0,s*(.052+.21*windup+.17*rise));
        const reach=(active?1:.33)*(1.02*thrust+.26*lift+.51*sweep+.35*windup+.26*slam);
        const spread=.21+.13*lift+rise*(active?1.54:1.05)+.83*sweep+.94*windup+.55*thrust;
        const arm=add('arm'+letter,chest,-.24+s*stride*.59-reach,.09*s,s*spread);
        if(!active)continue;
        const grip=joint(arm,0,-model.arm+.4,.27);
        const tilt=.57+.78*thrust+.14*lift-.53*rise-.57*windup+1.39*slam+sweep*(age*.066-.18);
        const wand=joint(null,grip[3],grip[7],grip[11]+.23,.11+.22*lift,0,-hand*tilt+.105*stride);
        const gold='#ffcb6b';
        box(wand,0,1.38,0,.52,7.46,.54,'#251c39');
        box(wand,0,1.52,.25,.26,7.43,.21,gold);
        for(const k of [-1,1])box(joint(wand,k*.62,4.83,0,0,0,-k*.58),0,0,0,.37,2.37,.55,gold);
        box(joint(wand,0,5.63,0,0,t*.096,.78),0,0,0,1.43,1.43,1.17,h.gem);
        const [tx,ty]=vertex(wand,0,5.63,0);
        tip={x:(tx-ox)*scale/u,y:(ty-oy)*scale/u};
      }
      const head=add('head',chest,-.14-.058*speed+.19*impact-.035*breath,
        -.31*yaw-.17*hand*sweep,-.051*stride+lift*.095*hand+.021*breath);
      const blink=down||hit<9||(Math.floor(t)+side*73+41)%159<5;
      surface(head,blink?parts.face_tight:other.hp<=0||rise>.87?parts.face_happy:parts.face_open);
      const swingBack=(.11+.055*breath+.31*speed+.34*lift+.135*stride)*model.hair;
      add('hairback',head,swingBack,0,-sway*.46,parts.head.pivot);
      for(const s of [-1,1])add(s===1?'tailL':'tailR',head,swingBack+.08*stride*s,0,
        s*(swingBack*.45+.071*cos(t*.14)),parts.head.pivot);
      add('tail',chest,.11*sin(t*.12)+.13*lift,.46*sin(t*.098)+.2*stride,0);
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
  return {sprite,cast,pick,saved,credits,height:h=>rig(h).height};
})();
