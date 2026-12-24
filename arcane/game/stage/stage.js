// 浏览器、工坊、赛事录像都是这一条绘制路径。
function createStage(images){
  const {direction,cleanBook}=require('./effects.cjs');
  const {camera,stateAt}=require('./camera.cjs');
  const terrain=lavaView(true),cinema=makeCinema(images,terrain),spells=spellPainter(terrain);
  const {glow,disk,path,seed}=terrain;
  const players=Mages.cast.slice(0,2);
  // WebKit 可能延后读取 drawImage 的源画布。每个场景的两名角色分别持有像素与深度缓冲，
  // 防止后画的角色在同一帧覆盖对方，也让工坊的试放独立于后台对局。
  const sprites=new WeakMap();
  function sprite(c,hero,side,t,p,other,pose,size){
    if(!sprites.has(c.canvas))sprites.set(c.canvas,[Mages.sprite(),Mages.sprite()]);
    return sprites.get(c.canvas)[side](c,hero,side,t,p,other,pose,size);
  }
  const empty=[{},{}];
  let lastGame,lastBooks,script;
  const cache=new WeakMap();
  function frameScript(game,books){
    if(game!==lastGame||books!==lastBooks){
      lastGame=game;lastBooks=books;
      script=direction(game,books.map(cleanBook));
    }
    return script;
  }
  function render(canvas,game,index,alpha=0,opts={}){
    const f=stateAt(game,index,alpha),t=f.tick;
    const plan=frameScript(game,opts.books||empty);
    const {recent,poses,visible}=plan.at(f,t);
    const cast=opts.cast||players;
    const c=canvas.getContext('2d',{alpha:false});
    const cam=camera(game,f,canvas.width,canvas.height,opts.follow!==false,opts.sampleShot);
    const {W,H,dx,dy,tilt,scale:s,project}=cam;
    const size=opts.sampleShot ? .427 : Math.max(.343,Math.min(.478,Math.min(W,H)/s/134));
    const knots=[];
    const at=(p,z=0)=>{
      const {x,y}=project(p,z);
      c.setTransform(s,0,0,s,x,y);
    };
    const reset=()=>c.setTransform(1,0,0,1,0,0);
    reset();cinema.backdrop(c,cam,t);
    c.setTransform(s,0,0,s*tilt,dx,dy);
    terrain.paint(c,f);
    for(const z of f.zones)spells.zone(c,z.ice||z.fire,t);
    function ageOf(o,key){
      // 飞行粒子的相位按生成帧计算，首次定位后按物体 ID 缓存。
      let births=cache.get(game);
      if(!births){births=new Map();cache.set(game,births)}
      if(!births.has(o.visualId)){
        let birth=index;
        while(birth>0&&game.frames[birth-1][key].some(p=>p.visualId===o.visualId))birth--;
        births.set(o.visualId,birth);
      }
      return t-births.get(o.visualId);
    }
    for(const o of f.rocks){
      if(!o.natural){
        at(o,.36);const fx=plan.object(o);
        if(Math.hypot(o.vx,o.vy)>.5)spells.trail(c,o,fx,game,t,tilt,true);
        glow(c,0,0,o.r*2.5,fx.color+'77');
        c.setTransform(s,0,0,s*tilt,dx,dy);
      }
      terrain.stone(c,o);
      if(!o.natural){
        at(o,.8);spells.layers(c,plan.object(o),'flight',ageOf(o,'rocks'));
        c.setTransform(s,0,0,s*tilt,dx,dy);
      }
    }
    for(const o of f.orbs){
      const fx=plan.object(o);
      at(o);glow(c,0,0,Math.max(2,o.radius*3.23),fx.color+'6a');
      at(o,1.34);spells.trail(c,o,fx,game,t,tilt);
    }
    for(const e of recent)if(e.cast){
      at(e.point);spells.seal(c,e.fx,t-e.tick,tilt);
    }
    function orb(o){
      at(o,1.34);
      const fx=plan.object(o);
      spells.projectile(c,o,fx,t,ageOf(o,'orbs'));
    }
    // 弹体经过头部时按纵深放到背后，避免特效遮住眼睛和挥杖动作。
    const foreground=[];
    for(const o of f.orbs){
      const behind=f.actors.some(p=>Math.abs(o.x-p.x)<size*5.6&&o.y<p.y-.2&&o.y>p.y-size*19/tilt);
      if(behind)orb(o);else foreground.push(o);
    }
    for(const i of (f.actors[0].y>f.actors[1].y?[1,0]:[0,1])){
      const p=f.actors[i],other=f.actors[1-i],pose=poses[i],color=cinema.team[i];
      at(p);
      const speed=Math.hypot(p.vx,p.vy);
      if(speed>4&&p.hp>0){
        for(let j=1;j<6;j++){
          const k=(t/17+j/5)%1,u=-p.vx*.19*k+seed(j)-.5,v=-p.vy*.19*k*tilt+seed(j+41)-.46;
          disk(c,u,v,.27*(1-k),p.ice?'#9bfafa9a':'#dfd3c185');
        }
      }
      disk(c,0,.08,2.06,'#03061787',null,0,2*tilt*.64);
      disk(c,0,0,1.1,'#0a1129ac',color,.133,1.1*tilt);
      disk(c,0,0,1.51,null,color+'9f',.06,1.51*tilt);
      if(p.heat)glow(c,0,0,2.65,'#ff4706c4');
      if(p.ice)glow(c,0,0,2.65,'#95edffdd');
      const tip=sprite(c,cast[i],i,t,p,other,pose,size);
      if(pose.cast){
        spells.casting(c,pose.cast.fx,t-pose.cast.tick,pose.cast.facing,tip);
      }
      knots[i]=project(p,size*(p.hp>0?Mages.height(cast[i])+1.9:9.4)+.4);
    }
    for(const o of foreground)orb(o);
    for(const q of recent){
      if(q.type==='create'||!q.point||q.type==='hit')continue;
      at(q.point,q.type==='field'?0:1.28);
      spells.burst(c,q,t-q.tick);
    }
    reset();
    if(!opts.reduced){
      for(const pose of poses)if(pose.hit!==undefined&&t-pose.hit<6){
        const k=1-(t-pose.hit)/6;
        c.fillStyle='rgba(255,164,96,'+(.067*k)+')';c.fillRect(0,0,W,H);
      }
    }
    if(opts.tags)opts.tags(c,knots,f,cam);
    for(const q of recent)if(q.type==='damage')cinema.popup(c,q,t,cam);
    if(opts.cutin!==false){
      const w=Math.min(W*(W>H*1.32 ? .34 : .46),H*.61);
      for(let i=0;i<2;i++){
        const q=visible[i];if(!q)continue;
        const covered=knots.some(p=>(i?W-p.x:p.x)<w&&p.y<w*.34+H*.032);
        cinema.cutin(c,cast[i],q,t,i?W:0,H*.033,w,opts.reduced,covered ? .49 : 1);
      }
    }
    return {cam,knots,visible,poses,plan};
  }
  return {render,cinema,spells,terrain,sprite};
}
