'use strict';
const $=s=>document.getElementById(s);
const names={neon:'Neon',astra:'Astra'},titles={neon:'折跃星陨',astra:'晷羽'};
const num=n=>String(+n.toFixed(2)),sec=t=>(t/60).toFixed(2);
const chapters=[
  [
    [0,'开场','折跃星陨对阵晷羽','Neon 执蓝，Astra 执橙。双方相距 38 格。注意第 6 帧，晷羽在自己脚下释放了九成冰能。剩下的一成能做什么？'],
    [6,'一帧晷针','一帧飞过 36.7 格','Astra 创造 1 能量的冰球，先在原地释放 0.9，再对剩下的冰芯施加两次推力。第 7 帧，冰芯在 Neon 身旁施放「重阳」。两帧合计消耗 56.6 MP。'],
    [41,'雪履消火','10 点火能只换到 1 点伤害','Neon 的火球在第 40 帧放出 10 点地火。Astra 下一帧用「雪履」覆盖脚下，剩余生命停在 83。'],
    [86,'双蚀夹击','两块岩石同帧命中','晷针到位后，Astra 从冰芯处造出两块岩石，各造成 3 点碰撞伤害。Neon 的生命从 88 降到 82。'],
    [212,'分层点火','一颗「重阳」释放了 10 次','同一颗球先释放九份 1.1，再释放 9.1。Neon 用冰灭火，仍在这轮地火中失去约 21.56 HP。'],
    [534,'破防炎','第二次让晷羽掉血','Neon 放出 14 点地火，先造成 1.4 点伤害。第 535 帧，Astra 再次用「雪履」守住脚下。'],
    [824,'最后一击','七层地火覆盖落点','Neon 还剩 17.30 HP 时，Astra 用「重阳」分七次释放 18 点能量。下一帧的「瞬霜灭火」抵消了部分火焰。'],
    [838,'首局结束','Astra 先下一局','第 833 帧 Neon 还剩约 0.65 HP，五帧后被地火击倒。Astra 剩余 81.6 HP，双方都没有受到岩浆伤害。']
  ],[
    [0,'换边','晷羽执蓝，折跃星陨执橙','双方加点、代码与上一局完全相同，程序记忆清零。头顶名称随角色走，颜色表示本局站位。'],
    [86,'再次夹击','开局再次命中两块岩石','Astra 的「晷针」先到，下一帧「双蚀」两次撞击。两人此刻的生命与首局第 86 帧一样。'],
    [374,'重阳追击','外环塌陷后继续点火','第 360 帧，石台半径缩至 29 格。第 374 帧，Astra 再次用「重阳」分层点火。到第 403 帧 Neon 剩约 42.23 HP。'],
    [686,'折光拦截','最后一次「破霜陨石」','Neon 在第 685 帧造岩并推出。第 686 帧，Astra 施放「折光」，场上记录到岩石相撞。此后 Neon 仍在移动。'],
    [840,'满蓝停火','90 MP，却选不出落点','虚线圈是 Neon 检查后放弃的造岩位置，金圈标记阻挡物。这一帧挡住它的是第 556 帧制造、只剩 0.1 耐久的「折光」。'],
    [992,'回星绕行','冰芯在第二帧拐弯','第 991 帧「回星」飞到中间点，这一帧改变方向。第 993 帧，「双蚀」两次撞击，Neon 的生命从 11.77 降至 6.77。'],
    [1082,'剩余 1.27','还在走位，仍然满蓝','这次撞击后 Neon 只剩约 1.27 HP。最后 266 个决策帧中，它每次都判定自己的火球路线受阻。'],
    [1106,'换边结束','Astra 两局全胜','最后两次碰撞分别扣掉 1 和约 0.27 HP。Astra 以 83 HP 结束本局。双方尚未进入最后的永久内庭。']
  ]
];
const canvas=$('map'),c=canvas.getContext('2d'),N=canvas.width,scene=document.createElement('canvas');
scene.width=scene.height=1520;
const draw=magicView(lavaView()),clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const lerp=(a,b,k)=>a+(b-a)*k;
const sample=(a,b,k)=>b?{...a,x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k)}:a;
for(const g of rounds){
  for(const f of g.frames){
    f.rocks=f.rocks.map(k=>g.table[k]);f.zones=f.zones.map(k=>g.table[k]);f.stage=g.table[f.stage];
  }
  delete g.table;
  // 只对镜头做平滑，位置、资源和命中使用裁判原帧。拖动和播放取景一致。
  g.cameras=g.frames.map((f,i)=>{
    let x=0,y=0,span=0,w=0;
    for(let j=Math.max(0,i-55);j<=Math.min(g.tick,i+55);j++){
      const [a,b]=g.frames[j].actors,k=56-Math.abs(j-i);
      x+=(a.x+b.x)*.5*k;y+=(a.y+b.y)*.5*k;w+=k;
      span+=clamp(Math.hypot(a.x-b.x,a.y-b.y)*1.36+16,26,76)*k;
    }
    span/=w;
    const half=span/2;
    return {x:clamp(x/w,half,76-half),y:clamp(y/w,half,76-half),span};
  });
}
function node(kind,text,cls){
  const e=document.createElement(kind);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;
}
const gauges=[0,1].map(i=>{
  const p=$('p'+i),tag=$('tag'+i),who=node('div',null,'id'),title=node('div'),name=node('b'),role=node('small');
  const pic=node('canvas');pic.width=pic.height=144;ArcaneArt.portrait(pic,i);
  title.append(name,role);who.append(title,pic);p.append(who);
  const tagName=node('strong'),signal=node('em'),loss=node('span'),mini=node('div');tag.append(tagName,signal,mini,loss);
  const bars=['hp','mp','cost'].map((key,index)=>{
    const rail=node('i',null,key),inner=node('u');rail.append(inner);mini.append(rail);
    const box=node('div',key.toUpperCase(),'meter'),meter=node('i',null,key),fill=node('u'),label=node('b');
    meter.append(fill);box.append(meter,label);if(index<2)p.append(box);
    return {inner,fill,label};
  });
  return {name,role,tag,tagName,signal,loss,bars};
});
let game,round,tick=0,playing=false,handle,last,frac=0,focus=true,annotate=true,current=-1;
const titleFor=i=>names[game.order[i]]||'场地';
function drawBoard(k){
  const g=game,f=g.frames[tick],next=g.frames[tick+1]??f;
  const actors=f.actors.map((p,i)=>sample(p,next.actors[i],k));
  const blend=key=>k?f[key].map(p=>sample(p,next[key].find(b=>b.visualId===p.visualId),k)):f[key];
  const recent=[];
  for(let j=f.count-1;j>=0&&g.events[j].tick>tick-42;j--)recent.push(g.events[j]);
  const t=tick+k;
  draw(scene,g,{...f,tick:t,actors,rocks:blend('rocks'),orbs:blend('orbs')},recent,1);
  const a=g.cameras[tick],b=g.cameras[next.tick],span=focus?lerp(a.span,b.span,k):76;
  const x=focus?lerp(a.x,b.x,k)-span/2:0,y=focus?lerp(a.y,b.y,k)-span/2:0;
  c.setTransform(1,0,0,1,0,0);
  c.drawImage(scene,20*x,20*y,20*span,20*span,0,0,N,N);
  // 过去 21 帧内真正走过的晷针和回星路径，只画到当前帧。
  let note='';
  if(annotate){
    const s=N/span;c.save();c.setTransform(s,0,0,s,-s*x,-s*y);
    for(const e of g.echoes){
      const age=t-e.start;
      if(age<0||age>=21)continue;
      c.globalAlpha=1-age/21;
      c.beginPath();c.moveTo(...e.points[0]);
      for(const p of e.points.slice(1,2+Math.floor(age)))c.lineTo(...p);
      c.strokeStyle='#28d6ff6b';c.lineWidth=.32;c.stroke();
      c.strokeStyle='#edffff';c.lineWidth=.085;c.stroke();
      for(const p of e.points.slice(1,2+Math.floor(age))){
        c.beginPath();c.arc(...p,.55,0,Math.PI*2);c.stroke();
      }
      note='青线 · '+(e.points.length===3?'回星':'晷针')+'轨迹';
    }
    c.globalAlpha=1;
    const site=g.sites[tick];
    if(site){
      for(const o of f.rocks.filter(o=>site.ids.includes(o.visualId))){
        c.beginPath();c.arc(o.x,o.y,o.r+.12,0,2*Math.PI);c.strokeStyle='#ffdb64';c.lineWidth=.095;c.stroke();
      }
      c.setLineDash([.25,.12]);c.beginPath();c.arc(site.x,site.y,site.r,0,Math.PI*2);
      c.strokeStyle='#fff8ee';c.lineWidth=.075;c.stroke();
      note=(note?note+'　':'')+'虚线 · 放弃的落点　金圈 · 挡路岩石';
    }
    c.restore();
  }
  $('indicator').hidden=!note;$('indicator').textContent=note;
  const dim=canvas.clientWidth,small=dim<=700&&window.innerWidth<960,w=small?61:78;
  const spots=actors.map(p=>({x:clamp((p.x-x)/span*dim,w/2+4,dim-w/2-4),
    y:Math.max(51,(p.y-y-2.88)/span*dim)}));
  if(Math.abs(spots[0].y-spots[1].y)<57&&Math.abs(spots[0].x-spots[1].x)<w+5){
    const [l,r]=spots[0].x<spots[1].x?spots:spots.slice().reverse();
    l.x=clamp((l.x+r.x-w-6)/2,w/2+3,dim-1.5*w-9);r.x=l.x+w+6;
  }
  for(const [i,ui] of gauges.entries()){
    const p=spots[i];ui.tag.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y)+'px) translate(-50%,-100%)';
  }
}
function render(t){
  tick=clamp(t,0,game.tick);
  const f=game.frames[tick],prev=game.frames[Math.max(0,tick-24)],s=f.stage;
  const recent=game.events.slice(Math.max(0,f.count-50),f.count).reverse();
  for(const [i,ui] of gauges.entries()){
    const p=f.actors[i],loss=f.stats[i].received-prev.stats[i].received,spent=f.stats[i].mpSpent-prev.stats[i].mpSpent;
    const vals=[p.hp,p.energy,spent],max=[p.maxHP,p.maxMP,p.maxMP];
    ui.bars.forEach(({inner,fill,label},j)=>{
      inner.style.transform=fill.style.transform='scaleX('+Math.min(1,vals[j]/max[j])+')';
      if(!j)inner.style.background=fill.style.background=p.hp<p.maxHP*.25?'#ff5d4d':'';
      if(j<2)label.textContent=num(vals[j])+'/'+max[j];
    });
    const spell=recent.find(e=>e.side===i&&e.type==='create'&&e.tick>tick-30);
    ui.signal.textContent=!p.hp?'倒下':spell?.text||'';
    ui.loss.textContent=loss>.005?'−'+num(loss):'';
  }
  drawBoard(playing?frac:0);
  $('frame').textContent=tick+' / '+game.tick+' 帧';$('seek').value=tick;
  $('now').textContent=sec(tick)+' s';
  $('stage').className=s.notice?'inside warn':'inside';
  $('stage').textContent=s.notice?s.notice.remaining+' 帧后塌陷 · '+s.radius+' → '+s.notice.radius+' 格':'第 '+(s.stage+1)+' 圈 · 半径 '+s.radius+' 格';
  $('cursor').setAttribute('transform','translate('+400*tick/game.tick+' 0)');
  $('prev').disabled=!tick;$('next').disabled=tick===game.tick;
  const row=chapters[round].findLastIndex(a=>a[0]<=tick);
  if(current!==row){
    current=row;const [time,,title,desc]=chapters[round][row];
    $('stamp').textContent='第 '+time+' 帧　/　'+sec(time)+' s';
    $('chapter').textContent=title;$('desc').textContent=desc;
    [...$('marks').children].forEach((b,i)=>b.setAttribute('aria-current',i===row?'step':'false'));
  }
  const scores={neon:0,astra:0},count=round+Number(tick===game.tick);
  for(const prev of rounds.slice(0,count)){
    if(prev.winner>=0)scores[prev.order[prev.winner]]++;
  }
  $('score').textContent=count?scores.neon+' ∶ '+scores.astra:'VS';
  $('play').textContent=playing?'Ⅱ 暂停':tick===game.tick?'↻ 重播':'▶ 播放';
}
function seek(t){playing=false;cancelAnimationFrame(handle);frac=0;render(t)}
function select(i,t=0){
  round=i;game=rounds[i];current=-1;
  $('seek').max=game.tick;$('end').textContent=sec(game.tick)+' 秒';
  for(const [side,ui] of gauges.entries()){
    ui.name.textContent=ui.tagName.textContent=titleFor(side);
    ui.role.textContent=titles[game.order[side]];
    $('g'+(side+1)).setAttribute('aria-pressed',side===round);
    $('line'+side).setAttribute('d',game.frames.map(f=>(f.tick?'L':'M')+(400*f.tick/game.tick).toFixed(2)+' '+(77-72*f.actors[side].hp/f.actors[side].maxHP).toFixed(3)).join(''));
  }
  $('marks').replaceChildren(...chapters[i].map(([time,label])=>{
    const b=node('button');b.append(node('b','#'+time),node('span',label));
    b.onclick=()=>{seek(time);if(innerWidth<960)$('board').scrollIntoView({block:'center'})};return b;
  }));
  $('dots').replaceChildren(...chapters[i].map(([time])=>{
    const d=node('i');d.style.left=100*time/game.tick+'%';return d;
  }));
  $('other').textContent=i?'← 回到首局':'观看换边局 →';
  seek(t);
}
function advance(now){
  if(!playing)return;
  frac+=Math.max(0,now-last)*.06*Number($('speed').value);last=now;
  const step=Math.floor(frac);frac-=step;
  if(tick+step>=game.tick)return seek(game.tick);
  if(step)render(tick+step);else drawBoard(frac);
  handle=requestAnimationFrame(advance);
}
function toggle(){
  if(playing)return seek(tick);
  playing=true;frac=0;render(tick===game.tick?0:tick);
  last=performance.now();handle=requestAnimationFrame(advance);
}
$('g1').onclick=()=>select(0);$('g2').onclick=()=>select(1);
$('other').onclick=()=>{select(1-round);$('board').scrollIntoView({block:'center'});toggle()};
$('play').onclick=toggle;
$('seek').oninput=e=>seek(+e.target.value);
$('prev').onclick=()=>seek(tick-1);$('next').onclick=()=>seek(tick+1);
$('anno').onclick=()=>{annotate=!annotate;$('anno').setAttribute('aria-pressed',annotate);$('anno').textContent=annotate?'战术标注 ✓':'战术标注 关';drawBoard(frac)};
$('cam').onclick=()=>{focus=!focus;$('cam').textContent=focus?'全图':'特写';drawBoard(frac)};
$('chart').onclick=e=>{
  const b=$('chart').getBoundingClientRect();
  seek(Math.round((e.clientX-b.left)/b.width*game.tick));
};
$('events').onclick=()=>{
  seek(tick);$('logTitle').textContent='第 '+(round+1)+' 局 · '+game.events.length+' 条事件';
  $('items').replaceChildren(...game.events.map(e=>{
    const b=node('button');b.style.color=['#136da5','#ab490e'][e.side]||'#264b44';
    const amount=e.cost?' · '+num(e.cost)+(e.ballPaid?' 球能':' MP'):e.loss?' · −'+num(e.loss)+' HP':'';
    b.append(node('time','#'+e.tick),node('b',titleFor(e.side)),node('span',e.text+amount));
    b.onclick=()=>{$('log').close();seek(e.tick);$('board').scrollIntoView({block:'center'})};return b;
  }));
  $('log').showModal();$('items').scrollTop=0;
};
$('close').onclick=()=>$('log').close();
document.addEventListener('visibilitychange',()=>{if(document.hidden)seek(tick)});
document.addEventListener('keydown',e=>{
  if($('log').open||e.target.matches('select')||e.altKey||e.metaKey||e.ctrlKey)return;
  if(['ArrowRight','ArrowLeft'].includes(e.code)){
    e.preventDefault();seek(tick+(e.code==='ArrowRight'?1:-1)*(e.shiftKey?60:1));
  }
  if(e.code==='Space'&&!e.repeat){e.preventDefault();toggle()}
});
const openAt=()=>{
  const arg=/^#([12])-(\d+)$/.exec(location.hash);
  select(arg?Number(arg[1])-1:0,arg?+arg[2]:0);
};
window.addEventListener('hashchange',openAt);
new ResizeObserver(()=>{if(game)drawBoard(frac)}).observe(canvas);
openAt();
