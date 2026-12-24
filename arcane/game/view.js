function staminaGradient(p){
  const walk=p.staminaMove/p.maxStamina*100;
  const total=Math.min(100,walk+p.staminaSpell/p.maxStamina*100);
  return 'linear-gradient(90deg,#29c59b '+walk+'%,#ffb438 '+walk+'% '+total+'%,transparent '+total+'%)';
}
// 比赛与邀请赛回放共用。只在相邻快照之间采样，位置之外的数值全部取正式结算帧。
function battleView(canvas,tags){
  const terrain=typeof lavaView==='function'?lavaView():null;
  const worldWidth=terrain?require('./map.cjs').width:72,worldHeight=terrain?worldWidth:35;
  const draw=terrain?magicView(terrain):courtyard(worldWidth*8,worldHeight*8);
  canvas.width=worldWidth*(terrain?20:16);canvas.height=worldHeight*(terrain?20:16);
  const meters=tags.map((tag,i)=>{
    tag.className='overhead team'+i;
    const make=(name,parent=tag)=>{
      const el=document.createElement('div');el.className=name;parent.append(el);return el;
    };
    const name=make('who'),bars=make('gaugesMini');
    const rails=['health','mana','pulse'].map(key=>make('amount',make(key,bars)));
    return {tag,name,rails,call:make('signal'),loss:make('lost')};
  });
  let width=0,height=0,zoom=1;
  const resize=()=>{
    width=canvas.parentElement.clientWidth;height=canvas.parentElement.clientHeight;
    zoom=canvas.clientWidth/width;
  };
  resize();new ResizeObserver(resize).observe(canvas);
  const lerp=(a,b,k)=>a+(b-a)*k;
  const sample=(a,b,k)=>!b?a:{...a,x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k)};
  const things=(items,next,k)=>items.map(a=>{
    // 旧战报缺少视觉 ID。新生、融合或消散时避免把两个不同物体连起来。
    const b=a.visualId?next.find(b=>b.visualId===a.visualId):
      next.find(b=>a.kind===b.kind && b.energy===a.energy && b.hp===a.hp &&
        Math.hypot(b.x-a.x-a.vx/60,b.y-a.y-a.vy/60)<.15);
    return sample(a,b,k);
  });
  function render(game,frame,alpha,names){
    const f=game.frames[frame],g=game.frames[frame+1],k=g?alpha:0;
    const actors=f.actors.map((p,i)=>sample(p,g?.actors[i],k));
    const state={...f,actors,tick:frame+k,
      orbs:k?things(f.orbs,g.orbs,k):f.orbs,rocks:k?things(f.rocks,g.rocks,k):f.rocks};
    const recent=[];
    for(let j=f.count-1;j>=0 && game.events[j].tick>frame-42;j--){
      const e=game.events[j];
      if(e.type!=='error')recent.push(e);
    }
    if(terrain){
      // 由模拟帧决定取景，回放拖动时不依赖上一次镜头位置。两人始终在视野内。
      const stage=f.stage,previous=require('./lava.cjs').rings[Math.max(0,stage.stage-1)];
      const u=Math.min(1,(state.tick-stage.at)/82),r=lerp(previous.radius,stage.radius,u*u*(3-2*u));
      const margin=Math.max(0,...actors.map(p=>Math.max(Math.abs(p.x-worldWidth/2),Math.abs(p.y-worldHeight/2))));
      zoom=render.follow?Math.max(1,worldWidth/2/Math.max(18,r+5,margin+7)):1;
      render.zoom=zoom;
      draw(canvas,game,state,recent,zoom);
    }else draw(canvas,game,frame,'match',state,recent);
    const compact=width<580;
    const w=terrain?(compact?58:78):(compact?66:96),h=compact?28:37;
    const points=actors.map(p=>({
      x:Math.max(w/2+2,Math.min(width-w/2-2,width*(.5+(p.x/worldWidth-.5)*zoom))),
      y:Math.max(h+2,height*(.5+((p.y-(terrain?3.05:2.65))/worldHeight-.5)*(terrain?zoom:1)))
    }));
    const [a,b]=points;
    if(Math.abs(a.x-b.x)<w+3 && Math.abs(a.y-b.y)<h+9){
      const left=a.x<=b.x?a:b,right=left===a?b:a;
      left.x=Math.max(w/2+2,Math.min(width-1.5*w-6,(left.x+right.x-w-4)/2));
      right.x=left.x+w+4;
    }
    const pulses=[];
    for(const [i,p] of actors.entries()){
      const ui=meters[i],point=points[i];
      ui.tag.style.transform='translate3d('+point.x.toFixed(2)+'px,'+point.y.toFixed(2)+'px,0) translate(-50%,-100%)';
      if(ui.name.textContent!==names[i])ui.name.textContent=names[i];
      const prior=game.frames[Math.max(0,frame-24)].stats[i];
      const cost=Math.max(0,(f.stats[i].mpSpent??f.stats[i].spent)-(prior.mpSpent??prior.spent));
      const spell=f.casting?.[i];
      const pulse=f.casting?(spell?.total?spell.elapsed/spell.total:0):Math.min(1,cost/p.maxMP);
      if(p.maxStamina)ui.rails[2].style.background=staminaGradient(p);
      pulses.push({cost,pulse});
      const hp=p.hp/p.maxHP;
      [hp,p.energy/p.maxMP,p.maxStamina?1:pulse].forEach((v,j)=>ui.rails[j].style.transform='scaleX('+v+')');
      ui.tag.classList.toggle('danger',hp<=.25);
      // 冰火直伤已有碰撞点飘字，头顶只累计同期的其他损血。
      const direct=(f.stats[i].direct??0)-(prior.direct??0);
      const loss=f.stats[i].received-prior.received-direct;
      const text=loss>.04?'−'+Number(loss.toFixed(1)):'';
      if(ui.loss.textContent!==text)ui.loss.textContent=text;
      const event=recent.find(e=>e.side===i&&['create','exchange','push'].includes(e.type));
      const sign=!p.hp?'击倒':p.heat?(p.heat===.4?'岩浆':'余热'):event?.text??(p.ice?'滑行':'');
      ui.call.hidden=!sign || point.y<h+20;
      if(ui.call.textContent!==sign)ui.call.textContent=sign;
    }
    return pulses;
  }
  render.follow=true;render.zoom=1;
  return render;
}
