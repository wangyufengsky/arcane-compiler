// 离线观众页和导出视频共用同一张画布。所有比赛文本只通过 fillText 输出。
const el = id => document.getElementById(id);
const film = globalThis.arcaneRecording;
const screenCanvas = film ? film.canvas : document.querySelector('main canvas');
const c = screenCanvas.getContext('2d',{alpha:false});
function projectMatch(stage,{meta,games}){
const {players,wins} = meta;
const voices=film?null:makeVoices();
const {portrait,letter,team:colors,serif}=stage.cinema;
const board=document.createElement('canvas');
board.width=1280;board.height=584;
const views=meta.games.map(({order})=>{
  // 未登记的选手用原始 A/B 编号兜底，换边不会交换模型。
  const cast=order.map(key=>Mages.pick(players[key],key==='a'?0:1));
  const sides=order.map((key,i)=>{
    const p=players[key],h=cast[i];
    return h.ai&&h.name!==p.name&&h.name!==p.label?{...p,label:p.label+' · '+h.name}:p;
  });
  const description=sides.map(p=>p.name+'（'+p.label+'）').join(' 对战 ');
  return {sides,description,books:sides.map(p=>p.effects||{}),cast:cast.map((h,i)=>({...h,name:sides[i].name}))};
});
const white='#f6fbff',pale='#b8cde1',gold='#ffda88',mint='#73edcd';
const fmt = n => Number(n.toFixed(1));
const clock = t => [Math.floor(t/3600),Math.floor(t/60)%60].map(n=>String(n).padStart(2,'0')).join(':');
const outcome = i => meta.games[i].victor ? players[meta.games[i].victor].name+' 获胜' : '平局';
function rect(x,y,w,h,color) {
  c.fillStyle=color;
  c.fillRect(x,y,w,h);
}
function text(str,x,y,size,color=white,max=500,align='left',weight=600) {
  c.fillStyle=color;
  c.font=weight+' '+size+'px "PingFang SC", "Microsoft Yahei", "Heiti SC", "Noto Sans CJK SC", sans-serif';
  c.textBaseline='middle';
  c.textAlign=align;
  str=String(str);
  if(c.measureText(str).width>max*1.15) {
    const letters=Array.from(str.slice(0,150));
    while(letters.length && c.measureText(letters.join('')+'…').width>max) letters.pop();
    str=letters.join('')+'…';
  }
  c.fillText(str,x,y,max);
}
// 按结算后的生命变化定位掉血，避免把施法误判为命中。
function highlights(g) {
  const list=[];
  for(const e of g.events) {
    if(e.type==='damage')list.push({tick:e.tick,side:e.side,msg:e.text,priority:5});
    if(['notice','collapse','heat','impact','hit','exchange','merge','cancel','stalemate','create','field'].includes(e.type))
      list.push({tick:e.tick,side:e.side,msg:e.text,priority:['collapse','stalemate'].includes(e.type)?3:
        ['hit','impact','exchange','heat','notice'].includes(e.type)?2:1});
  }
  for(let t=1;t<=g.tick;t++) {
    g.frames[t].actors.forEach((actor,i)=>{
      const loss=g.frames[t-1].actors[i].hp-actor.hp;
      if(loss>0) list.push({tick:t,side:i,msg:'生命 −'+fmt(loss),priority:4,loss});
    });
  }
  return list.sort((a,b)=>a.tick-b.tick);
}
const moments=games.map(highlights);
function tags(view){
  return (ctx,knots,f)=>{
    const points=knots.map(({x,y})=>({x:Math.max(53,Math.min(1227,x)),y:Math.max(31,y)}));
    const [a,b]=points;
    if(Math.abs(a.x-b.x)<112&&Math.abs(a.y-b.y)<39){
      const left=a.x<=b.x?a:b;
      left.x=Math.max(53,Math.min(1113,(a.x+b.x)/2-56));
      (left===a?b:a).x=left.x+112;
    }
    points.forEach(({x,y},i)=>{
      const actor=f.actors[i];
      ctx.save();ctx.fillStyle='#060914cc';ctx.fillRect(x-52,y-30,104,29);
      letter(ctx,String(view.sides[i].name).slice(0,14),x,y-20,15,white,96,'center');
      ctx.fillStyle=colors[i];ctx.fillRect(x-49,y-10,98*actor.hp/actor.maxHP,4);
      ctx.fillStyle='#af94ff';ctx.fillRect(x-49,y-5,98*actor.energy/actor.maxMP,2);
      ctx.restore();
    });
  };
}
for(const view of views)view.tags=tags(view);
function panel(view,actor,i){
  const p=view.sides[i],color=colors[i],x=i?1261:19,sign=i?-1:1;
  const put=(s,dx,y,size,col,max)=>text(s,x+sign*dx,y,size,col,max,i?'right':'left');
  const bar=(y,w,h,col)=>rect(x+sign*151-(i?w:0),y,w,h,col);
  portrait(c,view.cast[i],i?1141:19,0,120,92,!!i);
  rect(i?1138:139,0,3,92,color);
  put(p.name,136,22,24,white,211);
  put(p.label,367,22,16,color,149);
  const value=(s,y)=>put(s,451,y,14,white,94);
  const hp=actor.hp/actor.maxHP,mp=actor.energy/actor.maxMP;
  bar(42,283,12,'#33374b');bar(42,283*hp,12,hp<=.25?'#ff5263':color);
  value('HP '+Math.ceil(actor.hp)+'/'+actor.maxHP,49);
  bar(63,283,7,'#33374b');bar(63,283*mp,7,'#a38afa');
  value('MP '+Math.ceil(actor.energy)+'/'+actor.maxMP,67);
  const a=actor.staminaMove||0,b=actor.staminaSpell||0;
  bar(79,283,5,'#33374b');bar(79,283*(a+b)/100,5,gold);bar(79,283*a/100,5,mint);
  value('行 '+Math.round(a)+' 施 '+Math.round(b),82);
}
function broadcast(i,t,alpha){
  const g=games[i],f=g.frames[t],order=meta.games[i].order,view=views[i];
  const gradient=c.createLinearGradient(0,0,1280,0);
  gradient.addColorStop(0,'#152944');gradient.addColorStop(.5,'#090d19');gradient.addColorStop(1,'#391e21');
  rect(0,0,1280,720,gradient);
  const {plan}=stage.render(board,g,t,alpha,view);
  if(!film)voices.sync(view.cast,plan,t+alpha,playing);
  c.drawImage(board,0,92);
  view.sides.forEach((p,k)=>panel(view,f.actors[k],k));
  const score=order.map(id=>Number(i>0&&meta.games[0].victor===id)+Number(t===g.tick&&meta.games[i].victor===id));
  text(i?'换边局':'首局',640,16,15,gold,80,'center');
  text(clock(t),640,46,33,white,109,'center');
  text(score.join('  ∶  '),640,78,17,gold,112,'center');
  rect(0,92,1280,1,'#dfb58188');
  const {radius,notice}=f.stage;
  text('熔心圆庭',20,697,18,gold);
  text('安全半径 '+radius,125,697,16,pale);
  if(notice)text((notice.remaining/60).toFixed(1)+' 秒后塌陷',241,697,17,'#ff976a');
  const list=moments[i];
  let best,lo=0,hi=list.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(list[mid].tick<=t)lo=mid+1;else hi=mid}
  for(let j=lo-1;j>=0&&t-list[j].tick<=106;j--){
    if(!best||list[j].priority>best.priority)best=list[j];
  }
  if(t===g.tick)text('本局结束   ·   '+outcome(i),640,697,20,gold,540,'center');
  else if(best){
    const p=view.sides[best.side];
    text((p?String(p.name).slice(0,20)+'  ·  ':'')+best.msg,640,697,18,p?colors[best.side]:white,540,'center');
  }
  text('奥术编译器   /   '+meta.version+'    ·    '+t+' 帧',1258,697,15,pale,306,'right');
  rect(0,717,1280*t/Math.max(1,g.tick),3,gold);
}
function card(kind){
  const end=kind==='end',intro=kind==='intro',view=views[0];
  rect(0,0,1280,720,'#050810db');
  const center=(s,y,size,col,max=990)=>text(s,640,y,size,col,max,'center');
  center('奥 术 编 译 器     /     ARCANE  COMPILER    ·    '+meta.version,97,18,gold);
  letter(c,intro?'熔心圆庭':end?'全场赛果':'首局结束',640,159,48,white,870,'center',serif,900);
  for(const k of [0,1]){
    const x=k?925:355;
    portrait(c,view.cast[k],x-176,226,352,183,!!k);
    rect(x-176,226,352,3,colors[k]);rect(x-176,409,352,2,gold);
    text(view.sides[k].name,x,463,32,colors[k],330,'center');
    text(view.sides[k].label,x,509,19,pale,340,'center');
  }
  const order=meta.games[0].order;
  center(intro?'VS':order.map(id=>end?wins[id]:Number(meta.games[0].victor===id)).join(' ∶ '),323,48,white,176);
  if(end)center('角色美术    /    Meow AI Arena  ·  回旋镖大作战      美术和制作  喵了个猫了个咪了个猫      形象设计参考  小叶子XIYZ',673,15,pale);
  const result=wins.a===wins.b?'双方战平':players[wins.a>wins.b?'a':'b'].name+' 赢得比赛';
  center(intro?'首局   /   双局换边赛':end?result+'     ·     '+meta.draws+' 局平局':outcome(0)+'     ·     下一局双方换边',608,24,gold);
}
function show(i,t,kind){
  broadcast(i,Math.floor(t),t%1);
  if(kind)card(kind);
}
if(film){
  const peak=moments[0].reduce((a,e)=>(e.loss||0)>(a?.loss||0)?e:a,null);
  show(0,peak?.tick??Math.floor(games[0].tick/2));
  film.draw=show;
  return;
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
el('voice').hidden=false;
el('voice').setAttribute('aria-pressed','false');el('voice').textContent='音效与喊招';el('voice').disabled=false;
el('voice').onclick=async()=>{
  const on=el('voice').getAttribute('aria-pressed')!=='true';
  try{await voices.enable(on);el('voice').setAttribute('aria-pressed',on)}
  catch{el('voice').textContent='无法播放声音';el('voice').disabled=true}
};
for(const view of views){view.reduced=reduced;view.cutin=!reduced}
el('cuts').setAttribute('aria-pressed',!reduced);
el('cuts').onclick=()=>{
  for(const view of views)view.cutin=!view.cutin;
  el('cuts').setAttribute('aria-pressed',views[0].cutin);
  seek(index,cursor);
};
let index=-1, cursor=0, playing=false, lastTime=0, raf;
function seek(i,t,kind) {
  if(i!==index)screenCanvas.setAttribute('aria-label','第 '+(i+1)+' 局 · '+views[i].description);
  index=i;
  cursor=Math.max(0,Math.min(t,games[i].tick));
  const tick=Math.floor(cursor);
  show(i,cursor,kind);
  el('seek').max=games[i].tick;
  el('seek').value=tick;
  el('time').textContent=tick+' / '+games[i].tick+' 帧';
  el('first').setAttribute('aria-pressed',i===0);
  el('second').setAttribute('aria-pressed',i===1);
}
function pause() {
  playing=false;
  voices.stop();
  cancelAnimationFrame(raf);
  el('play').textContent='播放';
}
function advance(now) {
  const next=cursor+Math.max(0,now-lastTime)*.06*Number(el('rate').value);
  lastTime=now;
  if(cursor===games[index].tick) {
    if(index===1) {pause();seek(1,cursor,'end');return;}
    seek(1,0);
  } else seek(index,next);
  raf=requestAnimationFrame(advance);
}
el('play').onclick=()=>{
  if(playing) return pause();
  if(index===1 && cursor===games[1].tick) seek(0,0);
  playing=true;
  el('play').textContent='暂停';
  lastTime=performance.now();
  raf=requestAnimationFrame(advance);
};
el('first').onclick=()=>{pause();seek(0,0);};
el('second').onclick=()=>{pause();seek(1,0);};
el('seek').oninput=e=>{pause();seek(index,Number(e.target.value));};
el('back').onclick=()=>{pause();seek(index,Math.floor(cursor)-1);};
el('forward').onclick=()=>{pause();seek(index,Math.floor(cursor)+1);};
el('result').onclick=()=>{pause();seek(1,games[1].tick,'end');};
const args=new URLSearchParams(location.search);
const t=Number(args.get('tick'));
seek(args.get('round')==='2'?1:0,Number.isFinite(t)?t:0);
return {pause,seek,dispose(){pause();voices.dispose()}};
}
if(film)projectMatch(createStage(film.images),film.data);
else stageArt().then(images=>{
  document.querySelector('.credits pre').textContent=Mages.credits;
  const data=JSON.parse(el('data').textContent);
  const stage=createStage(images);
  if(el('season'))seasonView(images,stage,data);
  else projectMatch(stage,data);
});
