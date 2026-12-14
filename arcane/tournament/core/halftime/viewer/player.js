'use strict';
const $=s=>document.getElementById(s);
const names={neon:'Neon',astra:'Astra'},titles={neon:'折跃星陨',astra:'晷羽'};
const num=n=>String(+n.toFixed(2)),sec=t=>(t/60).toFixed(2);
let rounds,chapters,base;
const identity=id=>id.replace(/Old$/,'');
const variant=id=>id.endsWith('Old')?'原稿':'新稿';
const canvas=$('map'),c=canvas.getContext('2d'),N=canvas.width,scene=document.createElement('canvas');
scene.width=scene.height=1520;
const draw=magicView(lavaView()),clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const lerp=(a,b,k)=>a+(b-a)*k;
const sample=(a,b,k)=>b?{...a,x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k)}:a;
for(const g of allGames){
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
const titleFor=i=>names[identity(game.order[i]||"")]||'场地';
// 线段取自实际飞行起点和终点，仅短暂保留已发生的轨迹。圆环是接触瞬间的石块位置。
function tactics(g,t) {
  const ink=['#74e8ff','#ffae63'],notes=new Set();
  const ring=(x,y,r,color,w=.065)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle=color;c.lineWidth=w;c.stroke();
  };
  const line=(points,color,width)=>{
    c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
    c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke();
  };
  for(const e of g.echoes){
    const age=t-e.start;
    if(age<0||age>=17)continue;
    const points=e.points.slice(0,2+Math.floor(age)),color=ink[e.side];
    c.globalAlpha=1-age/17;line(points,'#071823aa',.22);line(points,color,.116);
    for(const p of points.slice(1))ring(...p,.38,color,.055);
    if(age<12)notes.add(e.label);
  }
  for(const h of g.touch){
    const age=t-h.tick;
    if(age<0||age>=14)continue;
    c.globalAlpha=1-age/14;
    ring(h.x,h.y,h.r+.02*age,ink[1-h.side]);
    line([[h.x,h.y],h.actor],'#fff5da',.04);
    if(age<12)notes.add(h.label+'命中');
  }
  for(const h of g.collisions){
    const age=t-h.tick;
    if(age<0||age>=13)continue;
    c.globalAlpha=1-age/13;
    ring(h.point.x,h.point.y,.38+age*.04,'#fff8ca');notes.add('合璧相撞');
  }
  c.globalAlpha=1;
  const r=g.tracked;
  if(r&&t>=r.start&&t<r.end+21){
    const i=Math.min(r.end-r.start,Math.floor(t-r.start));
    const [x,y]=r.trail[i],next=r.trail[i+1]||[x,y];
    const center=[lerp(x,next[0],t%1),lerp(y,next[1],t%1)];
    const path=r.trail.slice(Math.max(0,i-15),i+1).concat([center]);
    line(path,'#ffdf6577',.14);
    ring(...center,r.r+.16,'#412309',.16);
    ring(...center,r.r+.16,'#ffdf61',.091);
    const count=r.pushes.filter(k=>k<=t).length;
    const tag=t>=r.end?'回撞 Neon　−'+num(r.loss)+' HP':count?'Astra 已推动 '+count+' 次':'Neon 造岩';
    return '金圈 · 第 '+r.start+' 帧的瞬陨　/　'+tag;
  }
  return [...notes].slice(-2).join('　·　');
}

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
  let note='';
  if(annotate){
    const s=N/span;c.save();c.setTransform(s,0,0,s,-s*x,-s*y);
    note=tactics(g,t);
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
    let loss=0;
    for(let j=tick;j>Math.max(0,tick-16)&&loss<.005;j--){
      loss=game.frames[j].stats[i].received-game.frames[j-1].stats[i].received;
    }
    const p=f.actors[i],spent=f.stats[i].mpSpent-prev.stats[i].mpSpent;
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
    if(prev.winner>=0)scores[identity(prev.order[prev.winner])]++;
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
    const id=game.order[side];
    ui.role.textContent=titles[identity(id)]+(base===4?'':' · '+variant(id));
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
function pickGroup(offset,i=0,t=0){
  base=offset;
  $('series').value=String(base);
  rounds=allGames.slice(base,base+2);
  chapters=rounds.map(g=>g.chapters);
  select(i,t);
}
$('series').onchange=e=>pickGroup(+e.target.value);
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
  seek(tick);$('logTitle').textContent=['对照 A','对照 B','正式复赛'][base/2]+' · 第 '+(round+1)+' 局 · '+game.events.length+' 条事件';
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
  const arg=/^#([1-6])-(\d+)$/.exec(location.hash);
  const index=arg?Number(arg[1])-1:4;
  pickGroup(index-index%2,index%2,arg?+arg[2]:0);
};
window.addEventListener('hashchange',openAt);
new ResizeObserver(()=>{if(game)drawBoard(frac)}).observe(canvas);
openAt();
