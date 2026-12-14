// 晷羽 · 晴空庭院 0.1.3 · 84 HP / 98 MP
// 「逐日」追踪变向，「蚀环」贴身分层点燃。遇到持续偏转火球的对手，改放「石燕」。
// 「回澜」横推来球，「霜穴」冷却脚下。收官时按飞行时间选择「子夜钟」或「飞白」。
// 推力对抗和同类球融合都会改变预期落点，每帧只用当前快照校正。
'use strict';

const norm = Math.hypot;
const dist = (a,b) => norm(a.x-b.x,a.y-b.y);
const speed = p => norm(p.vx,p.vy);
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const circle = Math.PI*2;
const roleX = x => clamp(x,7.05,64.95);
const roleY = y => clamp(y,6.55,28.45);
const forward = (a,frames) => ({x:a.x+a.vx*frames/60,y:a.y+a.vy*frames/60});
const predict = (a,f) => {
  const p=forward(a,f);
  return {x:roleX(p.x),y:roleY(p.y)};
};
function gap(p,a,b) {
  const x=b.x-a.x, y=b.y-a.y;
  const t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1);
  return norm(p.x-a.x-x*t,p.y-a.y-y*t);
}
const edge = p => Math.min(p.x-6,66-p.x,p.y-5.5,29.5-p.y);

module.exports = {
  name:'晷羽', hp:42,
  create(side) {
    const me = side ? 'amber' : 'blue', enemy = side ? 'blue' : 'amber';
    const sign=side?-1:1;
    // 角色独占每秒 60 次观察，给所有请求保留 58 次，含中断及移动。
    const spent=[];
    let lastSelf, lastFoe, pending, born, thrust;
    let dx=0, dy=0, moveTick=-50;
    let fusionAt=-500, offense=0, swing=0, deflections=0, prevBall, lastBurn=-100;
    const owned=new Map();
    let pebble, ready=-100, launched=-100;
    let shelter, iced=-100;
    function decide({tick,self,world,myShares,casting}) {
      const foe=world[enemy], time=1440-tick;
      const rocks=[], fields=[], balls=[];
      for (const [id,o] of Object.entries(world)) {
        if(o.kind==='rock') rocks.push(o);
        if(o.kind==='flame'&&o.end>tick) fields.push(o);
        if(o.kind==='fire'||o.kind==='ice') balls.push({...o,id});
      }
      // 新球在创造完成那一帧移动前生成。只认来源位置、种类、生成帧均匹配的新球。
      // 融合产生的新 ID 以公开份额为准，永远不沿用旧 ID 的能量。
      if(pending && pending.end===tick) {
        if(pending.kind==='rock'){
          const hit=Object.entries(world).find(([id,b])=>b.kind==='rock' && b.mass===pending.e &&
            dist(b,lastSelf)<2.6 && !pending.ids.includes(id));
          if(hit){pebble=hit[0];ready=tick;}
        }
        const orb=balls.find(b=>b.kind===pending.kind && b.x===lastSelf.x && b.y===lastSelf.y &&
          b.energy<=pending.e && myShares[b.id]===undefined && !pending.ids.includes(b.id));
        if(orb)owned.set(orb.id,tick);
        pending=null;
      }
      for(const id of owned.keys())if(!world[id]) owned.delete(id);
      for(const b of balls)if(myShares[b.id]>0 && !owned.has(b.id))owned.set(b.id,tick);
      const shares=b=>myShares[b.id]??(owned.has(b.id)?b.energy:0);
      const our=balls.filter(b=>shares(b)>0).sort((a,b)=>owned.get(b.id)-owned.get(a.id));
      const fire=our.find(b=>b.kind==='fire'), ice=our.find(b=>b.kind==='ice');
      const threat=balls.filter(b=>b.kind==='fire' && b.energy>shares(b)+0.01);
      if(fire){
        born=owned.get(fire.id);
        if (prevBall && prevBall.id===fire.id && prevBall.mass===fire.mass){
          const dv=norm(prevBall.vx-fire.vx,prevBall.vy-fire.vy);
          if(dv*fire.mass>5.05 || (dv>.1 && !prevBall.pushed) || (prevBall.pushed && dv*fire.mass<1.1 && thrust?.k>12))deflections++;
        }
      }
      prevBall=fire;
      if(threat.length)offense=tick;
      if(fire && shares(fire)<fire.energy) fusionAt=tick;
      if(lastFoe){
        const acceleration=norm(foe.vx-lastFoe.vx,foe.vy-lastFoe.vy);
        swing=.96*swing+.04*Math.min(1.5,acceleration);
      }
      lastSelf=self;
      lastFoe=foe;
      while(spent.length && spent[0]<=tick-60) spent.shift();
      const out=[];
      const room=()=>58-spent.length-out.length;
      const close=dist(self,foe);
      const hurt=Math.floor(self.maxHP-self.hp);
      const forecast=f=>predict(foe, f<=16?f:16+(f-16)*clamp(1.08-swing*1.35,.22,1));
      const price=(b,k)=>Math.ceil(k*(20+dist(self,b))/20)/10;
      const avail=b=>Math.floor(Math.floor(self.mp*10)*20/(20+dist(self,b)));
      const push=(b,x,y,k)=>{
        if(k<1 || !norm(x,y))return;
        thrust={x,y,k};
        return {type:'push',target:b.id,source:me,direction:[x,y],impulse:k};
      };
      function create(kind,e,label) {
        pending={kind,e,end:tick+Math.ceil(1.5*e),ids:balls.map(b=>b.id)};
        return {type:'create',source:me,kind,energy:e,label};
      }
      function heal(n) {
        n=Math.min(Math.floor(n),hurt,Math.floor(self.mp/2),Math.floor(time/3));
        if(n>0)return {type:'exchange',from:'mp',amount:2*n};
      }
      function release(b, amount=shares(b)) {
        if(b.kind==='fire')lastBurn=tick;
        return {type:'release',target:b.id,amount};
      }

      const stone=world[pebble];
      // 长时间争夺融合球时，尽早结束这次追踪。只有观察到纯防守时才切换岩石战术。
      const locked=tick-fusionAt<240 && tick-lastBurn>220;
      const siege=tick>330 && lastBurn<0 && !offense && (deflections>=2 || tick>700);
      // 冰火在重叠区域按剩余时间相消。用小片新冰保护立足点，先减速再停在冰心。
      const hot=fields.find(f=>dist(self,f)<f.r-.62 && f.energy>=21 && tick-f.start<=8);
      const staying=shelter && tick<shelter.end && dist(self,shelter)<shelter.r-.15 &&
         !threat.some(b=>dist(b,self)<6) && fields.some(f=>dist(f,self)<f.r-.28);
      const frost=hot && !staying && time>6 && tick-iced>9 && self.mp>=2 && room()>=6 &&
        !balls.some(b=>b.kind==='fire' && dist(b,self)<b.radius+.64) &&
        !(casting?.type==='create' && casting.elapsed>18 && self.hp>hot.energy*.7 && time>95);
      // 在候选跑向上按惯性预测自身轨迹。
      function steer() {
        const ends=casting?.type==='create' ? casting.total-casting.elapsed : 1e4;
        const rad=ends<65 && pending ? Math.sqrt(pending.e/20) : 0;
        const near=fire && dist(fire,self)<Math.sqrt(shares(fire)/5)+4;
        const aggressive=tick-offense<190 && offense>0;
        let targetRange=9;
        if(siege) targetRange=6.6;
        else if(time<36 && !fire) targetRange=22;
        else if(near) targetRange=12.5;
        else if(aggressive) targetRange=12;
        else if(offense) targetRange=10;
        else if(deflections>=5) targetRange=4.9;
        const turns=24, count=10, h=5;
        const decay=Math.exp(-7*h/60), frac=0.890*(1-decay)/(1-0.890)/60;
        const points=[];
        for(let j=1;j<=count;j++) {
          const t=j*h;
          points.push({t,enemy:forecast(t), missiles:threat.map(b=>({
            ...forward(b,t),r:Math.sqrt(b.energy/5)+.5+widen(t,b),loss:b.energy
          })),ball:fire?forward(fire,t):null});
        }
        function widen(t,b){return speed(b)<3 ? 0.03*t : 0.015*t;}
        let best=-1e8,way;
        for(let i=0;i<=turns;i++) {
          const ux=i===turns?dx:sign*Math.cos(circle*i/turns);
          const uy=i===turns?dy:sign*Math.sin(circle*i/turns);
          if(!ux&&!uy)continue;
          const wx=ux*7, wy=uy*7;
          let x=self.x,y=self.y,vx=self.vx,vy=self.vy;
          let score=(ux*dx+uy*dy)*.52;
          for(const {t,enemy:e,missiles,ball} of points) {
            x+=wx*h/60+(vx-wx)*frac; y+=wy*h/60+(vy-wy)*frac;
            vx=wx+(vx-wx)*decay; vy=wy+(vy-wy)*decay;
            if(x!==roleX(x)){x=roleX(x);vx=0;score-=.5;}
            if(y!==roleY(y)){y=roleY(y);vy=0;score-=.5;}
            for (const r of rocks) {
              const rx=r.x+r.vx*t/60, ry=r.y+r.vy*t/60;
              const d=norm(x-rx,y-ry), s=d-r.r;
              if(s<1.4 && speed(r)>8 && t<=35)score-=12*Math.min(6,r.hp);
              if(s<1.05){
                const nx=(x-rx)/(d||1),ny=(y-ry)/(d||1);
                x+=nx*(1.05-s);y+=ny*(1.05-s);
                const v=Math.min(0,vx*nx+vy*ny);
                vx-=nx*v;vy-=ny*v;
                score-=1.2+(1.05-s)*3;
              }
              if(rad && Math.abs(t-ends)<=8 && s<rad+.15)score-=14*(rad+.25-s);
            }
            const d=norm(x-e.x,y-e.y);
            score-=(d>targetRange?d-targetRange:1.5*(targetRange-d))*(.05+t/165);
            if(d<6)score-=(6-d)*(aggressive?1.8:.25);
            for(const f of fields) if(t+tick<=f.end){
              const z=f.r+.28-norm(x-f.x,y-f.y);
              if(z>0)score-=(1+z)*f.energy*(tick+t-f.start<15 ? .68 : .14);
            }
            for(const b of missiles) {
              const z=b.r+1.25-norm(x-b.x,y-b.y);
              if(z>0 && edge(b)>-.4)score-=Math.min(7,z*z)*(.5+b.loss*.13)*(1.3-t/70);
            }
            if(near && ball) {
              const z=Math.sqrt(shares(fire)/5)+1.4-norm(x-ball.x,y-ball.y);
              if(z>0 && dist(ball,e)<8)score-=4*z;
            }
            if(t===50 || (rad && Math.abs(t-ends)<2.6)){
              for (const r of rocks) {
                const m=gap(r,{x,y},e)-r.r-(rad||1.65);
                if(m<.25)score-=Math.min(2.6,.25-m)*(rad?4:1.4);
              }
              score+=sign*((foe.x-self.x)*uy-(foe.y-self.y)*ux)/(close||1)*1.3;
            }
          }
          if(score>best){best=score;way={x:ux,y:uy};}
        }
        if(way && (Math.abs(way.x-dx)+Math.abs(way.y-dy)>.01)){
          dx=way.x;dy=way.y;
          out.push({type:'move',x:dx,y:dy});
        }
        moveTick=tick;
      }
      if(room()>4 && (frost || staying || pending?.kind==='ice' || ice || tick-iced<3)) {
        const v=speed(self);
        const brake=v>.52 && tick-iced<5 && !staying;
        const x=brake?-self.vx/v:0,y=brake?-self.vy/v:0;
        if(Math.abs(dx-x)+Math.abs(dy-y)>.04) {
          dx=x;dy=y;moveTick=tick;
          out.push({type:'move',x,y});
        }
      } else if(room()>13 && tick-moveTick>=4) steer();

      // 计算从本帧开始匀加速一段时间、再自由飞行的拦截轨迹。
      function guide(b) {
        const d=dist(b,foe), v=speed(b), m=b.mass;
        const max=avail(b), a=Math.min(5, 6.63/(1+dist(self,b)/20));
        const cruise=time<68 && m<=3 ? 30 : d>21?20:17.5;
        let best=null;
        for(let t=3;t<=180;t+=3){
          const p=forecast(t+3);
          const x=(p.x-b.x)*60-b.vx*t, y=(p.y-b.y)*60-b.vy*t;
          const diff=norm(x,y);
          // n 帧等量推力对 t 帧总位移的贡献正比于 n·(t-(n-1)/2)。
          const disc=(t+.5)**2-2*m*diff/a;
          if(disc<0)continue;
          const n=Math.max(1,Math.ceil(t+.5-Math.sqrt(disc)));
          const k=1/(t-(n-1)/2);
          const vx=b.vx+x*k,vy=b.vy+y*k, s=norm(vx,vy);
          const effort=m*diff*k;
          const score=t+Math.max(0,s-cruise)*7+effort*.060;
          if(!best || score<best.score)best={vx,vy,p,t,n,score};
          if(t>best.t+21)break;
        }
        if(!best || !max)return;
        let {vx,vy,p,t,n}=best;
        const q=forward(b,Math.min(n*.44,14));
        let stone, min=Infinity;
        for(const r of rocks){
          const z=dist(q,r);
          if(z>=min || z>dist(q,p)+.25 || dist(r,p)<r.r+1.25)continue;
          if((r.x-q.x)*(p.x-q.x)+(r.y-q.y)*(p.y-q.y)<0)continue;
          if(gap(r,q,p)<r.r+b.radius+.06) {stone=r;min=z;}
        }
        if(stone && d>Math.sqrt(shares(b)/5)+1) {
          const phi=Math.atan2(stone.y-q.y,stone.x-q.x);
          const turn=Math.asin(Math.min(1,(stone.r+b.radius+.24)/min));
          const cross=(stone.x-q.x)*(p.y-q.y)-(stone.y-q.y)*(p.x-q.x);
          const route=phi+(cross>0?turn:-turn);
          const s=Math.min(15,Math.max(9,norm(vx,vy)));
          vx=s*Math.cos(route);vy=s*Math.sin(route);
        }
        const ax=vx-b.vx, ay=vy-b.vy, delta=norm(ax,ay);
        if(delta<.68 && v>6 || (t<12 && delta*t/60<.8 && v>6))return;
        const imp=Math.min(max,Math.max(1,Math.round(m*delta)),Math.floor(a*11));
        return {x:ax,y:ay,imp};
      }

      // 比较未来 16 帧的点火位置，给前 15 帧高伤阶段的中点留提前量。
      function detonate(b) {
        const r=Math.sqrt(shares(b)/5);
        const now=dist(b,foe);
        if(now>r+1)return false;
        const over=forward(b,1);
        const last=edge(over)<0 || rocks.some(s=>gap(s,b,over)<s.r+b.radius);
        let top=-Infinity, when=-1;
        for(let k=0;k<Math.min(17,time);k++){
          const p=forward(b,k);
          if(edge(p)<0 || (k>0 && (last || rocks.some(s=>dist(s,p)<s.r+b.radius))))break;
          const f=forecast(k+Math.min(8,time-1-k));
          const own=predict(self,k+1), meDist=dist(own,p);
          const near=dist(p,f);
          let score=-near-.025*k - Math.max(0,r+.32-meDist)*6;
          if(dist(p,forecast(k+1))>r-.10)score-=2;
          if(score>top){top=score;when=k;}
        }
        const ok=dist(b,predict(self,1))>r+.18 || dist(b,self)>r-.35 && foe.hp<self.hp*.5;
        return ok && (when===0 || last || time<=2) && (now<r-.1 || dist(b,predict(foe,2))<r-.15);
      }

      // 蚀环。近身分层引燃，按自身距离限制每次释放的半径。
      function burst(b) {
        const d=dist(b,self), q=dist(b,foe);
        const limit=Math.min(shares(b),Math.floor(50*Math.max(0,d-.32)**2)/10);
        if(limit<=0 || q>Math.sqrt(limit/5)-.25)return;
        if(limit===shares(b) && time>3)return;
        if(limit!==shares(b) && time>3){
          if(q>Math.sqrt(limit/5)*.65 || (dist(forward(b,2),predict(foe,2))+.1<q && d<dist(forward(b,2),predict(self,2))))return;
        }
        return release(b,limit);
      }

      // 回澜。预判来球与自己未来的交点，将它推向远离移动路线的一侧。
      function turnAside(){
        for(const b of threat){
          if(shares(b)>0 || b.energy<6 || dist(b,self)>22)continue;
          const speed2=b.vx*b.vx+b.vy*b.vy;
          if(speed2<36)continue;
          const x=self.x-b.x, y=self.y-b.y;
          const eta=60*(x*b.vx+y*b.vy)/speed2;
          if(eta<=3 || eta>42)continue;
          const r=Math.sqrt(b.energy/5);
          const pos=forward(b,eta), p=predict(self,eta);
          const miss=dist(pos,p);
          if(miss>r+1.9 || dist(self,b)<r+.4)continue;
          if(rocks.some(s=>gap(s,b,pos)<s.r+b.radius-.2 && dist(s,self)>r+s.r+1))continue;
          if(casting && casting.type==='create') {
            const urgent=time<160 && b.energy>31 && miss<r+1 && eta<=35 &&
              casting.total-casting.elapsed>eta*.64;
            if((casting.elapsed>15 || b.energy<24) && !urgent)continue;
          }
          if(casting && casting.type==='exchange' && casting.total-casting.elapsed<=6)continue;
          if(casting && casting.target===b.id && casting.elapsed<6) return true;
          const side=(p.x-b.x)*b.vy-(p.y-b.y)*b.vx>0?1:-1;
          const imp=Math.min(45,avail(b));
          if(imp>=6)return push(b,-side*b.vy,side*b.vx,imp);
        }
      }
      // 石燕。火球被持续偏转时改用轻岩，留出加速距离，再按目标运动修正。
      function freeStone(p,r) {
        return edge(p)>r+.004 && dist(p,foe)>foe.r+r+.004 &&
          rocks.every(b=>dist(p,b)>b.r+r+.004);
      }
      function stoneCast(){
        const e=5, r=1.25*Math.sqrt(e/20);
        const p=forecast(32);
        const t=Math.atan2(p.y-self.y,p.x-self.x);
        for(const d of [0,.24,-.24,.52,-.52]){
          const x=Math.cos(t+d),y=Math.sin(t+d);
          const q={x:self.x+x*(r+1.25),y:self.y+y*(r+1.25)};
          if(!freeStone(q,r))continue;
          pending={kind:'rock',e,r,x,y,end:tick+8,ids:Object.keys(world)};
          launched=tick;
          return {type:'create',source:me,kind:'rock',dx:x,dy:y,energy:e,label:'石燕'};
        }
      }
      function stoneGuide(b) {
        const v=speed(b), d=dist(b,foe);
        const max=avail(b);
        if(!max || d>18 || tick-ready>62 || tick-ready>5 && (b.x-foe.x)*b.vx+(b.y-foe.y)*b.vy>0)return;
        let first;
        for(let t=1;t<=75;t++){
          const p=forecast(t);
          const x=p.x-b.x, y=p.y-b.y;
          const factor=60*Math.max(.005,1-(b.r+1.02)/norm(x,y));
          const vx=x*factor-b.vx*t,vy=y*factor-b.vy*t;
          const dv=norm(vx,vy), n2=(t+.5)**2-2*dv/.91;
          if(n2<0)continue;
          const n=Math.ceil(t+.5-Math.sqrt(n2));
          const k=1/(t-.5*(n-1));
          const ax=vx*k,ay=vy*k, sp=norm(b.vx+ax,b.vy+ay);
          const cost=Math.max(0,sp-19)*3+t;
          if(!first || cost<first.cost)first={cost,t,ax,ay};
          if(t>first.t+7)break;
        }
        if(!first)return;
        let {t,ax,ay}=first;
        ax+=.042*t*b.vx/(v||1);
        ay+=.042*t*b.vy/(v||1);
        if(norm(ax,ay)<1 && v>12 || t<=3 && v>12)return;
        const imp=Math.min(40,max,Math.round(b.mass*norm(ax,ay)));
        if(imp>0)return push({...b,id:pebble},ax,ay,imp);
      }
      // 所有魔法共用一条施法序列。空返回保留当前施法，换招时先中断旧动作。
      function magic(){
        if(pending?.kind==='rock' && casting?.type==='create' && pending.end===tick+1){
          const {x,y,r}=pending;
          if(!freeStone({x:self.x+x*(r+1.25),y:self.y+y*(r+1.25)},r))return {type:'cancel'};
        }
        if(ice){
          shelter={x:ice.x,y:ice.y,r:Math.sqrt(shares(ice)/5),end:tick+26};
          return release(ice);
        }
        if(pending?.kind==='ice' && casting)return;
        if(frost){
          iced=tick;
          return create('ice',2,'霜穴');
        }
        for (const b of our) {
          if(detonate(b))return release(b);
          const action=burst(b);
          if(action)return action;
        }
        const defense=turnAside();
        if(defense)return defense===true?null:defense;
        if(casting && casting.type!=='push')return;
        if(stone && tick-ready<65){
          if(casting && casting.target===pebble && casting.elapsed<4)return;
          const a=stoneGuide(stone);
          if(a)return a;
        }
        if(casting && casting.target!==fire?.id) return {type:'cancel'};
        if(hurt>=8 && self.mp>=4 && time<=340 && (!fire || tick-born>78 || (dist(fire,foe)>6 && time<105)))return heal(5);
        if(time<=68 && hurt>0) {
          const burning=fields.some(f=>dist(self,f)<f.r+.5);
          const range=fire ? dist(fire,foe) : Infinity;
          if(!fire || range>time*.35+2 || (speed(fire)<5 && range>time*.18+2) ||
             (burning && range>Math.sqrt(shares(fire)/5)+2))return heal(3);
        }
        if(siege && !casting && tick-launched>40 && self.mp>=20 && close<16 && time>=20){
          const a=stoneCast();
          if(a)return a;
        }
        const exhausted = fire && time<350 && tick-born>78 && dist(fire,foe)>8 && (speed(fire)<6 || dist(forward(fire,8),foe)>dist(fire,foe));
        if(fire && !exhausted && tick-born<(locked?95:170) && dist(fire,foe)<48 && !siege){
          const g=guide(fire);
          if(g){
            if(casting && fire.id===casting.target && thrust &&
              (casting.elapsed<3 || (g.x*thrust.x+g.y*thrust.y)>.95*norm(g.x,g.y)*norm(thrust.x,thrust.y)))return;
            return push(fire,g.x,g.y,g.imp);
          }
          if(casting && casting.target===fire.id)return {type:'cancel'};
          if(price(fire,5)<=self.mp && speed(fire)>3){
             if(hurt>0 && dist(fire,foe)>10 && self.mp>12)return heal(2);
             return;
          }
        }
        if(casting)return;
        if(hurt>0 && self.mp>=2) return heal(Math.min(8,hurt));
        if(siege && close<16)return;
        // 子夜钟。留下施法、加速和前 15 帧地火所需的时间。距离太远就放弃大球。
        const eta=clamp(close*3.3,16,105);
        const cushion=locked?105:76;
        if(time<386 && time>Math.ceil(Math.min(80,self.mp)*1.5+eta+cushion))return;
        if(time<125 && self.hp/self.maxHP-foe.hp/foe.maxHP>.1 && threat.some(b=>dist(b,self)<18))return;
        const e=Math.min(80,Math.floor(self.mp),Math.floor((time-eta-16)/1.5));
        if(time<=74 && time>close*2.25+13 && self.mp>=5){
          const ember=Math.floor(Math.min(14,self.mp,(time-close*2.25-5)/2));
          if(ember>=4)return create('fire',ember,'飞白');
        }
        if(e>=50 || (time<235 && e>=10) || (locked && time<270 && e>=30))return create('fire',e,time<245?'子夜钟':'逐日');
      }
      // 同一回调最多追加一次中断和一个魔法，施法过程中仍可单独移动。
      if(room()>=2){
        const action=magic();
        if(action) {
          if(casting && action.type!=='cancel') out.push({type:'cancel'});
          out.push(action);
        }
      }
      if(prevBall) prevBall.pushed=out.some(x=>x.type==='push' && x.target===prevBall.id) ||
         (casting?.target===prevBall.id && !out.some(x=>x.type==='cancel'));
      if(out.some(x=>x.type==='cancel') && !out.some(x=>x.type==='create'))pending=null;
      for(const a of out)spent.push(tick);
      return out;
    }
    return {hz:60,decide};
  }
};
