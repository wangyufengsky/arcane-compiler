'use strict';

// 晷羽 · 熔心圆庭 v0.1.7 · 84 HP / 98 MP
// 晷针将九成冰能留在足下，余下一线冰芯飞越圆庭。直路被封时，回星在途中改向。
// 冰芯抵达才向本体借取魔力。重阳分层点火，双蚀在对手行进的方向造石夹击。
// 雪履随步凝冰，折光拦下飞石。若对手也能远程造石，在内庭布下留缝的星垣。
module.exports = {
  name: '晷羽',
  hp: 42,
  create(side) {
    const me = side ? 'amber' : 'blue', them = side ? 'blue' : 'amber';
    const {hypot, sqrt, abs, ceil, floor, min, max, round, cos, sin, atan2} = Math;
    const dist = (a,b) => hypot(a.x-b.x,a.y-b.y);
    const speed = a => hypot(a.vx,a.vy);
    const ahead = (a,t) => ({x:a.x+t*a.vx,y:a.y+t*a.vy});
    const clamp = (a,b,c) => max(b,min(a,c));
    const radius = e => 1.25*sqrt(e/20);
    const push = (target,x,y,impulse) => ({type:'push',source:me,target,direction:[x,y],impulse});
    const drop = (target,amount) => ({type:'release',target,amount});
    const orb = (kind,energy,as,label) => ({type:'create',source:me,kind,energy,as,label});
    // n 用十分位表示基础费用，d 是传输距离，返回实际消耗的 MP。
    const charge = (n,d) => (n+ceil(n*d/20))/5;
    const r2 = x => x*x;
    function blocks(a,b,p,r) {
      const x=b.x-a.x,y=b.y-a.y;
      const t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1);
      return r2(a.x+t*x-p.x)+r2(a.y+t*y-p.y)<r*r;
    }
    function clear(p,r,a,b,rocks) {
      return p.x>=r && p.x<=76-r && p.y>=r && p.y<=76-r &&
        dist(p,a)>=a.r+r-1e-7 && dist(p,b)>=b.r+r-1e-7 &&
        !rocks.some(o=>dist(p,o)<o.r+r+.001);
    }

    // 在施法圆与接触圆的交点造石。留出极小的正间隙，以形成一次新接触。
    // a 为晷羽，b 为对手，c 为施法宿主。推力交给新岩石自己的创建回调。
    function eclipse(c,a,b,rocks,mp,map) {
      const d=dist(c,b);
      if(d<.16 || d>5.5 || mp<2.4)return null;
      const ux=(b.x-c.x)/d, uy=(b.y-c.y)/d;
      const options=[];
      for(let e=1;e<=min(11,max(6,ceil(b.hp)+1));e++){
        const r=radius(e), L=(c.r??c.radius)+r+.2, R=b.r+r+.003;
        const mid=(L*L+d*d-R*R)/(2*d);
        if(abs(mid)>L)continue;
        const h=sqrt(max(0,L*L-mid*mid));
        for(const k of [1,-1]){
          const x=c.x+ux*mid-uy*h*k, y=c.y+uy*mid+ux*h*k;
          const p={x,y,r};
          if(dist(p,map.center)>map.radius-.002 || !clear(p,r,a,b,rocks))continue;
          const nx=(b.x-x)/R, ny=(b.y-y)/R;
          const away=nx*b.vx+ny*b.vy;
          // 按碰撞法向补足接近速度，尽量在第一次接触时兑现整块岩石的耐久。
          const impulse=max(1,ceil(e*(7+e+away+(speed(b)<.004 ? -.005 : .08))));
          const cost=charge(e*10,dist(a,c))+charge(impulse,dist(a,p));
          if(cost>mp+.0001)continue;
          const shot={type:'create',source:me,kind:'rock',energy:e,dx:x-c.x,dy:y-c.y,
            label:'双蚀',onCreate({host}){return push(host,nx,ny,impulse)}};
          options.push({p,cost,shot,e});
        }
      }
      let best=null, score=-1;
      function rate(u,v) {
        const cost=u.cost+(v?v.cost:0), power=u.e+(v?v.e:0);
        if(cost>mp+.0001)return;
        const dmg=min(power,b.hp);
        const value=dmg/(cost+(a === c ? .27 : 5.0))+(power>=b.hp?1:0);
        if(value>score){
          score=value;
          best={actions:v?[u.shot,v.shot]:[u.shot],cost};
        }
      }
      for(let i=0;i<options.length;i++){
        const u=options[i];
        rate(u);
        for(let j=i+1;j<options.length;j++){
          const v=options[j];
          if(dist(u.p,v.p)>u.p.r+v.p.r+.024) rate(u,v);
        }
      }
      return best;
    }

    // 远端点火在一轮回调中完成。若足下有冰，先用外层剥离。
    function sun(c,a,b,mp) {
      const d=dist(a,c), off=dist(c,b);
      let e=min(39,floor((mp+.00001)/(2+d*.1)));
      while(e>0 && charge(e*10,d)>mp+.0001)e--;
      const cap=floor(5*max(0,min(d,dist(c,ahead(a,.12)))-.29)**2);
      if(e<2 || off>1.65 || cap<1)return null;
      const actions=[orb('fire',e,'$sun','重阳')];
      let left=10*e;
      const unit=ceil(50*min(1.15,max(.23,off+.175))**2);
      const n=min(10,floor(left*.53/unit));
      for(let i=0;i<n;i++){
        actions.push(drop('$sun',unit/10));
        left-=unit;
      }
      while(left>0&&actions.length<19){
        const q=floor(left/ceil(left/(cap*10)));
        actions.push(drop('$sun',q/10));
        left-=q;
      }
      return actions.length<=18?actions:null;
    }
    // 结算时只认仍有份额的宿主。在融合、偏转或拦截后取消落空的远程施法。
    function atDawn(stone,probe) {
      return ({self:c,world,map,myShares,host,shared,tick})=>{
        const a=world[me],b=world[them];
        if(!a || !b || (myShares[host]??c.energy)<=0)return null;
        const mp=a.mp-6;
        if(stone){
          const strike=eclipse(c,a,b,Object.values(world).filter(o=>o.kind==='rock'),mp,map);
          if(!strike)return null;
          shared.set('arrival',{tick,n:3*strike.actions.length});
          return strike.actions;
        }
        const acts=sun(c,a,b,probe?min(48,mp):mp);
        if(!acts)return null;
        shared.set('arrival',{tick,n:acts.length,energy:acts[0].energy,hp:b.hp});
        return acts;
      };
    }

    // 两个整数冲量分居航向两侧。合力长度连续可调，冰针恰好飞行一帧。
    function needle(a,b,obstacles,map,stone,probe,turn,fly=null) {
      const p=ahead(b,1/60);
      const angle=speed(b)>.6 ? atan2(b.vy,b.vx) : atan2(a.y-b.y,a.x-b.x);
      let best=null, score=Infinity;
      function test(x,y,penalty) {
        if(x<0||x>76||y<0||y>76)return;
        const c={x,y}, d=dist(a,c);
        const value=penalty+.09*d;
        if(value>=score || d<.1)return;
        for(const o of obstacles){
          const end={x:x-o.vx/60,y:y-o.vy/60};
          if(o!==fly && blocks(fly||a,end,o,(o.r??o.radius)+.072))return;
        }
        best=c;
        score=value;
      }
      if(stone){
        for(let j=0;j<32;j++){
          const offset=turn*(j%2?j+1:-j)*Math.PI/32;
          const x=p.x+1.32*cos(angle+offset), y=p.y+1.32*sin(angle+offset);
          if(hypot(x-map.center.x,y-map.center.y)>map.radius-.54 || hypot(x-a.x,y-a.y)<1.4)continue;
          test(x,y,abs(offset)+.4*(1-cos(offset))*speed(b));
        }
      }else{
        const f=ahead(b,.077);
        test(f.x,f.y,0);
        for(const radius of [.24,.49,.8,1.12]){
          for(let j=0;j<12;j++){
            const t=angle+j*Math.PI/6;
            test(f.x+radius*cos(t),f.y+radius*sin(t),radius);
          }
          if(best)break;
        }
      }
      if(!best)return null;
      if(fly)return steerNeedle(a,fly,best);
      const o=orb('ice',1,'$ray','晷针');
      o.after=1;
      o.onTimer=atDawn(stone,probe);
      return [o,drop('$ray',.9),...steerNeedle(a,null,best)];
    }

    function steerNeedle(a,fly,to){
      const base=fly?ahead(fly,1/60):a;
      const len=dist(base,to), theta=atan2(to.y-base.y,to.x-base.x);
      // 0.1 能量的冰芯质量为 0.02，每点冲量在一帧内移动 5/6 格。
      const n=max(1,ceil(len*.6)), drift=Math.acos(min(1,len*.6/n));
      return [push('$ray',cos(theta+drift),sin(theta+drift),n),
        push('$ray',cos(theta-drift),sin(theta-drift),n)];
    }

    // 回星先折出阵外，再由角色按新视野改向。原 ID 消失就放弃第二次推力。
    function curve(a,b,obstacles,stone) {
      const d=dist(a,b), ang=atan2(b.y-a.y,b.x-a.x);
      for(const L of [clamp(.45*d,2.12,7),2.16,4,7]){
        for(let j=0;j<=40;j++){
          const t=ang+(j%2 ? j+1 : -j)*.034;
          const mid={x:a.x+L*cos(t),y:a.y+L*sin(t)};
          if(obstacles.some(o=>blocks(a,mid,o,(o.r??o.radius)+.08)||
              blocks(mid,b,o,(o.r??o.radius)+.08)))continue;
          const o=orb('ice',1,'$ray','回星');
          o.onCreate=({shared,host,tick})=>{shared.set('arc',{tick,host,stone})};
          o.after=2;o.onTimer=atDawn(stone,false);
          return [o,drop('$ray',.9),...steerNeedle(a,null,mid)];
        }
      }
      return null;
    }

    let spin=1, siegeUntil=0, wards=false;

    // 斗转。优先利用已经靠近对方的小石，并在阵线受阻时挪开自己的挡石。
    function turnStone(a,b,world,mp,open) {
      let best=null, score=0;
      for(const [id,o] of Object.entries(world)){
        if(o.kind!=='rock'||o.bridge||o.mass>8||o.hp<.45)continue;
        const d=dist(b,o),gap=d-o.r-b.r,range=dist(a,o);
        let x,y,value;
        if(gap>.00001 && gap<1.02 && !(wards&&range<1.82&&dist(a,b)>4)){
          const v=7+o.hp+.74+gap*1.7;
          x=v*(b.x-o.x)/d+b.vx-o.vx;
          y=v*(b.y-o.y)/d+b.vy-o.vy;
          value=o.hp;
        }else if(open && speed(o)<.5 && blocks(a,b,o,o.r+.15)){
          x=spin*(b.y-a.y)/dist(a,b)*3.5;
          y=spin*(a.x-b.x)/dist(a,b)*3.5;
          value=.15;
        }else continue;
        const n=ceil(o.mass*hypot(x,y));
        const cost=ceil(n*(20+range)/20)/5;
        if(n<1 || cost>mp+.0001 || (value>=.45?cost>5.8*value:cost>8))continue;
        if(value/cost>score){
          best={action:push(id,x,y,n),cost};
          score=value/cost;
        }
      }
      return best;
    }

    // 星垣的相邻两石间只留细针能穿过的空隙。仅在永久内庭布阵。
    function rampart(a,b,rocks,mp,limit) {
      const actions=[];
      const L=1.25+radius(1), r=radius(1);
      const angle=atan2(b.y-a.y,b.x-a.x);
      const placed=[];
      for(const k of [1,-1,3,-3,5,-5,7,-7,9]){
        if(actions.length>=limit || mp<2)break;
        const dx=cos(angle+k*Math.PI/9), dy=sin(angle+k*Math.PI/9);
        const p={x:a.x+L*dx,y:a.y+L*dy,r};
        if(!clear(p,r,a,b,rocks) || placed.some(o=>dist(o,p)<2*r+.01))continue;
        actions.push({type:'create',kind:'rock',source:me,energy:1,dx,dy,label:'星垣'});
        placed.push(p);mp-=2;
      }
      return actions;
    }

    // 行进方向保持到下一次改变。压低切向摆动，在环带沉没之前收回内线。
    function steer(a,b,rocks,map,t) {
      const center=map.center, f=map.notice;
      const limit=min(map.radius-2,f?f.radius-2+max(0,f.remaining-28)*.095:Infinity);
      const line=dist(b,center);
      const k=line>limit ? limit/line : 1;
      let goal={x:center.x+(b.x-center.x)*k,y:center.y+(b.y-center.y)*k};
      const d0=dist(a,b), ang=atan2(a.y-b.y,a.x-b.x);
      const v=(b.vx*(a.x-b.x)+b.vy*(a.y-b.y))/d0;
      const ra=dist(a,center);
      const towards=((center.x-a.x)*cos(ang)+(center.y-a.y)*sin(ang))/(ra||1);
      const gap=2.62;
      if(t<siegeUntil && ra<6.3 && (wards || d0>4.15&&v<2.6))return [0,0];
      if(ra>limit+.7 || map.at(a.x,a.y).damage)goal=center;
      else if(t<sidestepUntil && ra<limit-1){
        goal={x:a.x+spin*4*sin(ang),y:a.y-spin*4*cos(ang)};
      }else if(d0<8 && v>2.3){
        const ice=map.at(a.x,a.y).kind==='ice';
        const horizon=ice ? .41 : .16;
        const pred=dist(ahead(a,horizon),ahead(b,horizon));
        const factor=clamp(v/7+(gap-pred)*1.1,-1,1);
        if(ra>limit-5)spin=cos(ang)*(center.y-a.y)-sin(ang)*(center.x-a.x)>0?1:-1;
        let ca=ang+Math.acos(factor)*spin;
        if(ra>limit-4&&towards<.3){
          const tang=atan2(center.y-a.y,center.x-a.x)-spin*min(1.55,max(.55,1.6-(ra-limit+4)*.4));
          ca=tang;
        }
        goal={x:a.x+cos(ca)*4,y:a.y+sin(ca)*4};
      }else if(ra<limit && d0<16){
        const feel=iceUser&&speed(b)>3?10:5;
        const L=clamp((feel-d0)*1.15,-3,3);
        goal={x:a.x+cos(ang)*L,y:a.y+sin(ang)*L};
        if(ra>limit-1&&dist(goal,center)>limit)goal=center;
        if(abs(L)<.9||iceUser&&speed(b)>3&&d0>=5)return [0,0];
      }
      const d=dist(a,goal);
      if(d<.34)return [0,0];
      const dx=(goal.x-a.x)/d,dy=(goal.y-a.y)/d;
      let best=d, angle=atan2(dy,dx);
      for(const o of rocks){
        if(o.bridge || speed(o)>4)continue;
        const x=o.x-a.x, y=o.y-a.y, along=x*dx+y*dy, cross=y*dx-x*dy;
        const R=o.r+1.12;
        if(along<=0||abs(cross)>=R)continue;
        const gap=along-sqrt(max(0,R*R-cross*cross));
        if(gap>best)continue;
        best=gap;
        const turn=cross>0?-1:1;
        angle=atan2(y,x)+turn*Math.asin(min(1,R/hypot(x,y)));
      }
      return [cos(angle),sin(angle)];
    }

    // 归潮。小石已越过拦截线时，只需将法向接近速度降到伤害阈值以下。
    function slow(a,world,mp){
      let best=null, value=0;
      for(const [id,o] of Object.entries(world)){
        if(o.kind!=='rock' || o.bridge || o.mass>12)continue;
        const d=dist(a,o), gap=d-a.r-o.r;
        if(gap<.000001 || gap>.55)continue;
        const x=(o.x-a.x)/d, y=(o.y-a.y)/d;
        const closing=x*(a.vx-o.vx)+y*(a.vy-o.vy);
        if(closing<7.15 || gap>closing/60+.014)continue;
        const n=ceil((closing-6.48)*o.mass), cost=ceil(n*(20+d)/20)/5;
        const save=min(o.hp,closing-7);
        if(cost>mp+.0001 || (cost>3.5*save && a.hp>save))continue;
        if(save>value){
          best={action:push(id,x,y,n),cost};
          value=save;
        }
      }
      return best;
    }

    function parry(a,b,rocks,mp) {
      if(mp<2)return null;
      let soon=.18, guard=null;
      const r=radius(1),L=1.25+r;
      for(const o of rocks){
        const v=speed(o);
        if(v<1 || o.bridge)continue;
        const ux=o.vx-a.vx,uy=o.vy-a.vy,x=o.x-a.x,y=o.y-a.y;
        const R=a.r+o.r, D=hypot(x,y), V=hypot(ux,uy);
        const side=abs(ux*y-uy*x)/(V||1);
        if(side>=R||V*sqrt(1-(side/R)**2)<6.8)continue;
        const t=(-(ux*x+uy*y)/V-sqrt(R*R-side*side))/V;
        if(t<=0 || t>=soon || D>L+r+o.r+.45+v/60)continue;
        const ang=atan2(y,x);
        for(const z of [0,.15,-.15,.32,-.32,.48,-.48,.7,-.7]){
          const dx=cos(ang+z),dy=sin(ang+z);
          const p={x:a.x+dx*L,y:a.y+dy*L};
          if(!clear(p,r,a,b,rocks))continue;
          const forward=((p.x-o.x)*o.vx+(p.y-o.y)*o.vy)/v;
          const side=abs((p.x-o.x)*o.vy-(p.y-o.y)*o.vx)/v;
          if(forward<=0 || side>=(r+o.r)*.92 || forward-sqrt((r+o.r)**2-side**2)>=v*t)continue;
          soon=t;
          guard={type:'create',source:me,kind:'rock',energy:1,dx,dy,label:'折光'};
          break;
        }
      }
      return guard;
    }

    // 四分之一格是地面的一次结算单位。记住本局已经覆盖的路径。
    const tile = v => (floor(v*4)+.5)/4;
    const covers=(z,x,y)=>r2(z.x-x)+r2(z.y-y)<=z.r*z.r ||
      (tile(z.x)===x&&tile(z.y)===y);
    let patches=[];
    function shelter(tick,a,world,map,mp,limit) {
      if(mp<2||limit<2)return null;
      patches=patches.filter(z=>z.tick>tick-120);
      const xx=tile(a.x+a.vx/60), yy=tile(a.y+a.vy/60);
      const tx=tile(a.x), ty=tile(a.y);
      let count=0;
      const next=map.at(a.x+a.vx/60,a.y+a.vy/60);
      for(const [x,y] of [[xx,yy],[tx,ty]]){
        let n=0;
        if(map.at(x,y).kind==='ice')continue;
        for(const z of world){
          if(z.kind==='flame' && covers(z,x,y) &&
            !patches.some(p=>p.tick>z.start && covers(p,x,y)))n++;
        }
        if(next.kind==='lava')n++;
        count=max(count,n);
      }
      if(map.at(xx,yy).kind!=='ice' && !patches.some(z=>z.tick>=tick-2&&covers(z,xx,yy))){
        for(const o of world){
          if(o.kind!=='fire'&&o.kind!=='ice')continue;
          if(o.mass<=.23 && speed(o)>35 && dist(o,a)<.83)count+=3;
          if(o.kind==='fire' && o.energy>=1.3 &&
            min(dist(o,a),dist(ahead(o,1/60),a))<sqrt(o.energy/5)+.35)count++;
        }
      }
      if(!count)return null;
      count=min(count,limit-1,16,floor(mp/2)*10);
      const need=(xx===tx&&yy===ty)?1:ceil(50*(r2(a.x-xx)+r2(a.y-yy))+.00001);
      const compact=speed(a)<1.2?1:4;
      const e=min(floor(mp/2),ceil(count*max(compact,need)/10));
      const acts=[orb('ice',e,'$snow','雪履')];
      let left=e*10;
      for(let n=count;n>0;n--){
        const q=floor(left/n);
        acts.push(drop('$snow',q/10));
        patches.push({tick,x:a.x,y:a.y,r:sqrt(q/50)});
        left-=q;
      }
      return {cost:e*2,acts};
    }

    const usage=Array(60).fill(0);
    let used=0, lastMove=-10, mx=0, my=0, seed=-10, lastStrike=-10, retry=0;
    let iceUser=false, expected=0, report=null, favorStoneUntil=0, sidestepUntil=0, blocked=0;
    let lastDamage=0, previousHP=Infinity;
    return {
      hz:60,
      onTick({tick,self:a,world,map,shared}) {
        const b=world[them];
        if(!a||!b)return null;
        const list=Object.values(world);
        const rocks=list.filter(o=>o.kind==='rock');
        const obstacles=list.filter(o=>o.kind==='rock'||o.kind==='fire'||o.kind==='ice');
        const d=dist(a,b);
        const out=[];
        const slot=tick%60;
        // 每秒保留 60 次角色回调。按实际发生的帧给定时器和子回调计数。
        used-=usage[slot];
        usage[slot]=0;
        const landing=tick===seed+1, turning=tick===seed;
        if(tick===seed+2){
          const rec=shared.get('arrival');
          const ok=rec?.tick===tick-1;
          const old=(tick-1)%60;
          const refund=expected-(ok?rec.n+1:1);
          used-=refund;usage[old]-=refund;
          if(!ok){spin=-spin;blocked+=2;retry=tick+4+side*2}
          if(ok&&rec.energy)report=rec;
        }
        // 观察高热期实际伤害。对方能迅速灭火时，接下来一段时间改用岩石。
        if(report && tick>=report.tick+11){
          if(report.hp-b.hp<report.energy*.39)favorStoneUntil=tick+780;
          report=null;
        }
        if(d>4 && obstacles.some(o=>o.radius && o.energy<=1 && speed(o)>42 &&
            dist(o,a)<1.95 && dist(o,a)>.84)){
          siegeUntil=tick+420;
        }
        if(b.hp<previousHP){previousHP=b.hp;lastDamage=tick}
        if((tick-lastDamage>190 || blocked>=3)&&tick>=sidestepUntil){
          sidestepUntil=tick+29;blocked=0;lastDamage=tick;
        }
        // 额外留三次余量。回星转弯时还要保留两次推力和下一帧的定时施法。
        let free=57-used, mp=a.mp;
        function add(arr,n=arr.length){out.push(...arr);free-=n}
        if(landing)free-=expected;
        if(turning)free-=expected+2;
        if(!iceUser) {
          iceUser=list.some(z=>z.kind==='frost' && dist(z,b)<1.2 &&
            tick-z.start<4 && !patches.some(p=>p.tick===z.start&&dist(p,z)<.01));
        }
        if(free>0 && tick-lastMove>=4){
          const [x,y]=steer(a,b,rocks,map,tick);
          if(hypot(x-mx,y-my)>.092){
            add([{type:'move',x,y}]);lastMove=tick;mx=x;my=y;
          }
        }
        const affordable=landing||turning?min(mp,6):mp;
        const frost=shelter(tick,a,list,map,affordable,free);
        if(frost){add(frost.acts);mp-=frost.cost}
        if(free>=1 && (!landing||a.mp-mp<=4)){
          const guard=parry(a,b,rocks,mp);
          if(guard){add([guard]);mp-=2}
        }
        let deflected=false;
        if(free>=1){
          const guard=slow(a,world,landing?min(mp,6-a.mp+mp):mp);
          if(guard){add([guard.action]);mp-=guard.cost;deflected=true}
        }
        if(turning){
          free+=expected+2;
          const arc=shared.get('arc');
          const fly=arc&&world[arc.host];
          if(fly && fly.kind==='ice' && fly.energy===.1 && arc.tick===tick-1){
            const route=needle(a,b,obstacles,map,arc.stone,false,spin,fly);
            if(route && route.reduce((p,q)=>p+ceil(q.impulse*(20+dist(a,fly))/20)/5,0)<=mp+.0001){
              add(route.map(q=>({...q,target:arc.host})));
            }
          }
        }
        if(!deflected && !landing && !turning && free>0 && mp>=1.2){
          const move=turnStone(a,b,world,mp,tick<sidestepUntil);
          if(move){add([move.action]);mp-=move.cost}
        }
        if(!landing && !turning && tick<siegeUntil && !wards && d>4 && speed(a)<.21 &&
          dist(a,map.center)<6.3 && free>=9 && mp>=22 && !out.some(req=>req.kind==='rock')){
          const acts=rampart(a,b,rocks,mp,9);
          if(acts.length){add(acts);mp-=acts.length*2;wards=true}
        }
        if(!landing && !turning && !out.some(req=>req.kind==='rock')){
          const safety=b.mp<5?0:3;
          const approach=(b.vx*(a.x-b.x)+b.vy*(a.y-b.y))/d;
          const melee=approach>3 && d<6;
          const probe=tick>=5&&tick<=8 && seed<0;
          const fire=probe || dist(b,map.center)>map.radius+.3 ||
            (!melee && favorStoneUntil<=tick && (!iceUser || (speed(b)<3 && tick>=siegeUntil)) && (d<14 || tick>202));
          // 近身同帧造石容易抢占同一落点。体力允许时等到己方先结算。
          const contest=d<4 && floor(tick/6)%2!==side && b.mp>=3 && a.hp>6;
          if(!contest && free>=6 && d<5.5 && mp>=3 && (!fire||b.hp<4||blocked>0)){
            const strike=eclipse(a,a,b,rocks,mp-(b.hp<5?0:safety),map);
            if(strike){
              add(strike.actions,3*strike.actions.length);mp-=strike.cost;lastStrike=tick;
            }
          }
          const reserve=fire?19:7;
          if(free>=4+reserve && (fire||d>3.3||mp>50) && tick-lastStrike>1 && (tick-seed>10 || retry>seed && tick>=retry) &&
             (probe || d<16 || tick>165 || d<27 && !iceUser)){
            const price=2+.24*d;
            const threshold=price+(1+d/20)*(fire?38:18)+6;
            const finish=price+6+ceil(b.hp)*(4.4+d*.24);
            if(mp>=min(96,threshold,b.hp<=6 ? finish:Infinity)){
              let spell=needle(a,b,obstacles,map,!fire,probe,spin);
              if(!spell && !probe && mp>22 && free>=7+reserve)
                spell=curve(a,b,obstacles,!fire);
              if(spell){
                add(spell,spell.length+(spell[0].after===2?1:0));
                patches.push({tick,x:a.x,y:a.y,r:sqrt(.18)});
                seed=tick+spell[0].after-1;expected=reserve;blocked=0;
              }else blocked++;
            }
          }
        }
        usage[slot]=57-used-free;used+=usage[slot];
        return out;
      }
    };
  }
};
