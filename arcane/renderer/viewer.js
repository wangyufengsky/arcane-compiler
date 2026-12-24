// 离线观众页和导出视频共用同一张画布。所有比赛文本只通过 fillText 输出。
const el = id => document.getElementById(id);
const film = globalThis.arcaneRecording;
const {meta,games} = film ? film.data : JSON.parse(el('data').textContent);
const {players,wins} = meta;
const screenCanvas = film ? film.canvas : document.querySelector('canvas');
const c = screenCanvas.getContext('2d',{alpha:false});
const board = document.createElement('canvas');
board.width = board.height = 960;
const paint = magicView(lavaView());
const world = require('./map.cjs').width;
const colors = ['#72dcff','#ffb16e'];
const white = '#f6fbff', pale = '#b8cde1', gold = '#ffda88', mint = '#73edcd';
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
function portrait(i,x,y,s) {
  c.save();
  c.translate(x,y);
  c.scale(s,s);
  ArcaneArt.sprite(c,i,0,false,true);
  c.restore();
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
function arenaFrame(g,f,names) {
  const {stage,actors,tick}=f;
  const previous=require('./lava.cjs').rings[Math.max(0,stage.stage-1)];
  const u=Math.min(1,(tick-stage.at)/82);
  const radius=previous.radius+(stage.radius-previous.radius)*u*u*(3-2*u);
  const edge=Math.max(...actors.map(p=>Math.max(Math.abs(p.x-world/2),Math.abs(p.y-world/2))));
  const zoom=Math.max(1,world/2/Math.max(18,radius+5,edge+7));
  const recent=[];
  for(let j=f.count-1;j>=0 && g.events[j].tick>tick-42;j--)
    if(g.events[j].type!=='error') recent.push(g.events[j]);
  paint(board,g,f,recent,zoom);
  c.drawImage(board,0,0,720,720);
  const points=actors.map(p=>({
    x:Math.min(658,Math.max(62,360+(p.x-world/2)*720/world*zoom)),
    y:Math.max(4,360+(p.y-world/2-3)*720/world*zoom-36)
  }));
  const [a,b]=points;
  if(Math.abs(a.x-b.x)<122 && Math.abs(a.y-b.y)<40) {
    const left=a.x<=b.x?a:b;
    left.x=Math.max(62,Math.min(536,(a.x+b.x)/2-61));
    (left===a?b:a).x=left.x+122;
  }
  points.forEach(({x,y},i)=>{
    rect(x-58,y,116,34,'#081324ef');
    text(names[i],x,y+14,17,colors[i],108,'center');
    rect(x-54,y+26,108,5,'#485669');
    rect(x-54,y+26,108*actors[i].hp/actors[i].maxHP,5,mint);
  });
}
function panel(p,actor,i,y) {
  const color=colors[i];
  rect(746,y,508,150,i?'#342a2c':'#142f48');
  rect(746,y,5,150,color);
  portrait(i,795,y+36,2);
  text(p.name,841,y+32,28,color,222);
  text(p.label,1236,y+32,18,white,160,'right');
  const bars=[['生命',actor.hp,actor.maxHP,mint],['魔力',actor.energy,actor.maxMP,'#6ecaff'],
    ['体力',actor.staminaMove+actor.staminaSpell,actor.maxStamina,gold]];
  bars.forEach(([label,n,max,tint],j)=>{
    const top=y+72+j*29;
    text(label,775,top,17,pale);
    rect(841,top-5,258,10,'#485467');
    rect(841,top-5,258*Math.min(1,Math.max(0,n/max)),10,tint);
    if(j===2) rect(841,top-5,258*actor.staminaMove/max,10,mint);
    text(fmt(n)+' / '+max,1236,top,19,white,126,'right');
  });
}
function broadcast(i,t) {
  const g=games[i], f=g.frames[t], order=meta.games[i].order;
  const sides=order.map(id=>players[id]);
  arenaFrame(g,f,sides.map(p=>p.name));
  rect(720,0,560,720,'#0b192b');
  text('奥术编译器',746,36,26,gold);
  text('ARCANE  COMPILER    /    V'+meta.version,1254,36,16,pale,292,'right');
  rect(746,65,508,1,'#365067');
  text(i?'02   换边局':'01   首局',746,103,26);
  text(clock(t),1254,103,36,white,180,'right');
  sides.forEach((p,k)=>panel(p,f.actors[k],k,137+k*162));
  const {radius,notice}=f.stage;
  text('安全半径  '+radius,746,485,20,pale);
  text(notice?'距塌陷  '+(notice.remaining/60).toFixed(1)+' 秒':'熔心圆庭',1254,485,20,gold,290,'right');
  rect(746,515,508,1,'#365067');
  text('关键战况',746,550,18,mint);
  text('T '+t,1254,550,17,pale,160,'right');
  const events=moments[i];
  let best;
  let lo=0, hi=events.length;
  while(lo<hi) {
    const mid=Math.floor((lo+hi)/2);
    if(events[mid].tick<=t) lo=mid+1;
    else hi=mid;
  }
  for(let j=lo-1;j>=0;j--) {
    const e=events[j];
    if(t-e.tick>150) break;
    if(!best || e.priority>best.priority) best=e;
  }
  if(t===g.tick) text('本局结束   ·   '+outcome(i),746,604,30,gold);
  else if(best) {
    const p=sides[best.side];
    if(p) text(p.name,746,604,25,colors[best.side],164);
    text(best.msg,p?926:746,604,26,white,p?320:500);
  } else text('双方对峙',746,604,27);
  const last=i?meta.games[0].victor:null;
  const score=order.map(id=>Number(last===id)+Number(t===g.tick && meta.games[i].victor===id));
  text('局分',746,674,19,pale);
  text(sides[0].name,961,674,19,colors[0],145,'right');
  text(score.join('  ∶  '),1029,674,23,white,112,'center');
  text(sides[1].name,1097,674,19,colors[1],157);
  rect(720,715,560*t/Math.max(1,g.tick),5,mint);
}
function card(kind) {
  const end=kind==='end',intro=kind==='intro';
  rect(0,0,1280,720,'#030a19bc');
  rect(156,137,968,446,'#0a182cf7');
  rect(156,137,968,4,gold);
  const center=(s,y,size,color,max=878)=>text(s,640,y,size,color,max,'center');
  center('奥 术 编 译 器     /     ARCANE  COMPILER     •     V'+meta.version,193,21,gold);
  center(intro?'双局换边赛':end?'全场赛果':'首局结束',256,42,white);
  const order=meta.games[0].order;
  order.forEach((id,k)=>{
    const x=k?894:386;
    portrait(k,x,340,3.5);
    text(players[id].name,x,416,34,colors[k],330,'center');
    text(players[id].label,x,462,21,pale,325,'center');
  });
  center(intro?'VS':order.map(id=>end?wins[id]:Number(meta.games[0].victor===id)).join(' ∶ '),379,60,white,190);
  const result=wins.a===wins.b?'双方战平':players[wins.a>wins.b?'a':'b'].name+' 赢得比赛';
  center(intro?'首局   /   熔心圆庭':end?result+'     ·     '+meta.draws+' 局平局':outcome(0)+'     ·     下一局双方换边',533,26,mint);
}
function show(i,t,kind) {
  broadcast(i,t);
  if(kind) card(kind);
}
if(film){
  const peak=moments[0].reduce((a,e)=>(e.loss||0)>(a?.loss||0)?e:a,null);
  show(0,peak?.tick??Math.floor(games[0].tick/2));
  film.draw=show;
  return;
}

let index=0, cursor=0, playing=false, lastTime=0, raf;
function seek(i,t,kind) {
  index=i;
  cursor=Math.max(0,Math.min(t,games[i].tick));
  const tick=Math.floor(cursor);
  show(i,tick,kind);
  el('seek').max=games[i].tick;
  el('seek').value=tick;
  el('time').textContent=tick+' / '+games[i].tick+' 帧';
  el('first').setAttribute('aria-pressed',i===0);
  el('second').setAttribute('aria-pressed',i===1);
}
function pause() {
  playing=false;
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
seek(0,0);
