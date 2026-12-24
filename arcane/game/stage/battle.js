function staminaGradient(p){
  const a=p.staminaMove/p.maxStamina*100,b=Math.min(100,a+p.staminaSpell/p.maxStamina*100);
  return 'linear-gradient(90deg,#32dcab '+a+'%,#ffc24d '+a+'% '+b+'%,transparent '+b+'%)';
}
function battleView(canvas,tags,stage){
  const meters=tags.map((tag,i)=>{
    tag.className='overhead team'+i;
    const make=(cls,parent=tag)=>{
      const el=document.createElement('div');el.className=cls;parent.append(el);return el;
    };
    const name=make('who'),bars=make('gaugesMini');
    const rails=['health','mana','pulse'].map(key=>make('amount',make(key,bars)));
    return {tag,name,rails,call:make('signal'),loss:make('lost')};
  });
  const opts={cast:Mages.cast.slice(0,2),books:[{},{}],cutin:true,follow:true,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
  // 浏览器没有可靠的 GPU 速度指标。根据真实呈现间隔降低动态画布开销，
  // 暂停和逐帧使用原精度，DOM 仪表、录像、模拟帧率和时间线始终不变。
  const full=2450000;
  let budget=full,elapsed=0,samples=0,area=0;
  function pace(ms){
    if(ms<=0||ms>125)return;
    elapsed+=ms;samples++;
    if(elapsed<420||samples<8)return;
    const mean=elapsed/samples;
    if(mean>21){
      budget=Math.max(590000,Math.round(Math.min(budget,canvas.width*canvas.height)*Math.max(.4,16/mean)));
    }else if(mean<14)budget=Math.min(full,Math.round(budget*1.1));
    elapsed=samples=0;
  }
  function draw(game,frame,alpha,names,playing){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    if(width*height!==area){area=width*height;budget=full;elapsed=samples=0}
    const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt((playing?budget:full)/area));
    const W=Math.round(width*dpr),H=Math.round(height*dpr);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    const f=game.frames[frame];
    const {cam,knots,poses,visible,plan}=stage.render(canvas,game,frame,alpha,opts);
    opts.voices?.sync(opts.cast,plan,frame+alpha,playing);
    draw.cam=cam;
    const w=Math.max(width<585?42:width<881?55:69,...names.map(n=>Array.from(n).length*12)),h=width<585?23:30;
    const points=knots.map(p=>({x:Math.max(w/2+2,Math.min(width-w/2-2,p.x*width/W)),y:Math.max(h+2,p.y*height/H)}));
    const [a,b]=points;
    if(Math.abs(a.x-b.x)<w+4&&Math.abs(a.y-b.y)<h+12){
      const left=a.x<=b.x?a:b,right=left===a?b:a;
      left.x=Math.max(w/2+2,Math.min(width-1.5*w-7,(left.x+right.x-w-4)/2));
      right.x=left.x+w+4;
    }
    for(const [i,p] of f.actors.entries()){
      const ui=meters[i],pos=points[i];
      ui.tag.style.transform='translate3d('+pos.x.toFixed(1)+'px,'+pos.y.toFixed(1)+'px,0) translate(-50%,-100%)';
      if(ui.name.textContent!==names[i])ui.name.textContent=names[i];
      const prior=game.frames[Math.max(0,frame-24)].stats[i];
      const loss=f.stats[i].received-prior.received-(f.stats[i].direct-prior.direct);
      const label=loss>.04?'−'+Number(loss.toFixed(1)):'';
      if(ui.loss.textContent!==label)ui.loss.textContent=label;
      const cue=poses[i].cast;
      const sign=!p.hp?'击倒':p.heat?(p.heat===.4?'岩浆':'余热'):cue?.fx.title??(p.ice?'滑行':'');
      ui.call.hidden=!sign||pos.y<h+19||Boolean(opts.cutin&&cue&&cue===visible[i]);
      if(ui.call.textContent!==sign)ui.call.textContent=sign;
      ui.rails[2].style.background=staminaGradient(p);
      ui.rails[0].style.transform='scaleX('+(p.hp/p.maxHP)+')';
      ui.rails[1].style.transform='scaleX('+(p.energy/p.maxMP)+')';
    }
  }
  draw.options=opts;
  draw.pace=pace;
  return draw;
}
