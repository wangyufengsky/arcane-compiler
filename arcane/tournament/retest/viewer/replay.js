'use strict';
const $=id=>document.getElementById(id);
const draw=battleView($('map'),[$('tag0'),$('tag1')]);
const names={neon:'Neon',astra:'Astra'},titles={neon:'折跃星陨',astra:'晷羽'};
const keys=['blue','amber'],colors=['#13578b','#a64718'];
const pct=p=>p.hp/p.maxHP*100;
const num=n=>String(+n.toFixed(1)), secs=t=>(t/60).toFixed(2);
for(const g of rounds){
  for(const f of g.frames){
    f.rocks=g.table[f.rocks];f.zones=g.table[f.zones];f.casting=f.casting.map(id=>g.table[id]);
  }
  delete g.table;
}
function chapters(i){
  return [
    [0,'起手','快攻与蓄力','折跃星陨连续凝聚两颗 15 能量的火球。晷羽把开局的两秒全用来凝聚一颗 80 能量的「逐日」。金色进度条记录各自的施法时间。'],
    [122,'双球融合','15 加 80，融合后谁先出手？','第 122 帧，两颗球融合成一颗 95 能量的火球。下一帧 Neon 释放了自己的 15 点份额。地火持续命中 12 帧，晷羽损失 6 HP。'],
    [327,'回到满血','晷羽用六次小额治疗补回 6 HP','第一次交锋留下的伤势已经消失。双方都还满血，场上的岩石却已经开始承受火球的消耗。'],
    [595,'贴地引燃','折跃星陨再度抢先点火','这次地火在场地下方命中晷羽，累计扣去 6.69 HP。另一边，晷羽的第二颗「逐日」只差 3 帧就将凝聚完成。'],
    [655,'冰火交锋','地火落脚，四帧后铺冰','晷羽释放 50 能量的地火。折跃星陨从下一帧开始凝冰，第 659 帧在脚下铺出冰面，前四帧共承受 6.67 点伤害。'],
    [1042,'再度领先','折跃星陨靠小火球夺回领先','晷羽剩余 91.65% 生命，折跃星陨还有 92.75%。两人的下一次交锋，围绕又一颗融合火球展开。'],
    [1121,'三球合一','一颗火球，双方共有 77 点能量','晷羽的 51 点与折跃星陨的两份 13 点先后融合。试试用 0.25× 观察接下来两人如何争夺这颗球。'],
    i?[1137,'两次铺冰','同一招，第一颗冰球这次落地了','晷羽释放了 51 点能量。折跃星陨先在第 1141 帧铺冰，短暂停止掉血，随后再次进入火区，第 1150 帧第二次铺冰。这次共损失 15.3 HP。']:
      [1135,'冰球被截','第一颗冰球在落地前就被抵消','晷羽释放了 51 点能量。折跃星陨的冰球在第 1138 帧撞上剩余火球，第二颗直到第 1147 帧才铺成冰面。连续 12 帧地火扣去 20.4 HP。'],
    i?[1383,'最后一秒','两人只差 0.85 个百分点','此时折跃星陨的血量已经追到 92.43%，晷羽为 93.28%。下一帧「子夜钟」引燃地面。随后晷羽用两次治疗补回 5 HP。']:
      [1387,'最后一秒','差距缩到 1.93 个百分点','折跃星陨已换回 21 HP，生命比例追到 93.41%。晷羽还剩 95.34%，下一帧「子夜钟」会在对手身旁引燃 45 能量的地火。'],
    [1438,'飞白落地','只剩三帧地火伤害','晷羽抢在计时结束前释放「飞白」。离终场只剩本帧和之后两帧，地上尚未耗尽的能量不会计入比分。'],
    [1440,'终场判定','', '']
  ];
}
let round=0,g,points,tick=0,playing=false,raf=0,last=0,acc=0,index=-1;
const node=(tag,text,css)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(css)el.className=css;return el};
function makeGauges(side){
  const box=$(keys[side]),id=g.order[side],pic=node('canvas'),info=node('div',undefined,'gauges');
  pic.width=pic.height=144;pic.setAttribute('aria-hidden','true');
  box.replaceChildren(pic,info);ArcaneArt.portrait(pic,side);
  const title=node('div',names[id]);title.append(node('em',titles[id]));info.append(title);
  for(const key of ['hp','mp','cast']){
    const el=node('div',undefined,'bar '+key),label=node('b',key.toUpperCase()),track=node('i'),level=node('u'),value=node('span');
    label.id=key+'label'+side;level.id=key+'bar'+side;value.id=key+side;
    track.append(level);el.append(label,track,value);info.append(el);
  }
}
function gauge(side,a,c){
  for(const [key,value,max] of [['hp',a.hp,a.maxHP],['mp',a.energy,a.maxMP]]){
    $(key+side).textContent=num(value)+'/'+max;$(key+'bar'+side).style.width=100*value/max+'%';
  }
  const what=c?.type==='create'?(c.kind==='fire'?'凝火':'凝冰'):({push:'推力',exchange:'治疗',release:'释放'})[c?.type];
  $('castlabel'+side).textContent=what||'就绪';
  $('castbar'+side).style.width=(c?.total?100*c.elapsed/c.total:0)+'%';
  $('cast'+side).textContent=c?.total?secs(c.total-c.elapsed)+'s':'—';
}
function buildTimeline(){
  points=chapters(round);
  const order=g.order,actors=g.frames.at(-1).actors;
  const final=points.at(-1),win=g.winner;
  final[2]=names[order[win]]+' 赢下第 '+(round+1)+' 局';
  const line=side=>names[order[side]]+' '+actors[side].hp.toFixed(2)+' / '+actors[side].maxHP+' HP（'+pct(actors[side]).toFixed(2)+'%）';
  final[3]=line(0)+'，'+line(1)+'。超时按剩余生命比例判胜，相差 '+Math.abs(pct(actors[0])-pct(actors[1])).toFixed(2)+' 个百分点。';
  $('list').replaceChildren(...points.map(([t,label],k)=>{
    const b=node('button',undefined,'step');
    b.append(node('span',secs(t)),node('strong',label));b.onclick=()=>{
      seek(t);
      if(innerWidth<=820)$('map').scrollIntoView({block:'center'});
    };
    return b;
  }));
  for(const side of [0,1]){
    const d=g.frames.map(f=>(f.tick?'L':'M')+(840*f.tick/g.tick).toFixed(2)+' '+(8+(100-pct(f.actors[side]))*2.5).toFixed(2)).join('');
    $('line'+side).setAttribute('d',d);
  }
  $('count').textContent=g.events.length+' 条 · 点击跳转';
  $('actions').replaceChildren(...g.events.map(e=>{
    const name=e.side<0?'场地':names[order[e.side]];
    const b=node('button',undefined,'op '+(keys[e.side]||''));
    b.append(node('time',secs(e.tick)+'s'),node('b',name),node('span',e.text+(e.cost?' · '+num(e.cost)+' MP':'')));
    b.onclick=()=>{seek(e.tick);$('map').scrollIntoView({block:'center'})};
    return b;
  }));
}
function render(t){
  tick=Math.max(0,Math.min(g.tick,t));
  const f=g.frames[tick];
  draw(g,tick,playing?acc:0,g.order.map(id=>names[id]));
  $('seek').value=tick;$('progress').textContent=tick+' / '+g.tick;
  $('tick').textContent=secs(tick)+'s';$('time').textContent='第 '+tick+' 帧';
  $('prev').disabled=!tick;$('next').disabled=tick===g.tick;
  $('cursor').setAttribute('transform','translate('+(840*tick/g.tick)+' 0)');
  const sums=f.actors.map((a,i)=>{
    gauge(i,a,f.casting[i]);
    const dmg=f.stats[i].received,heal=Math.round(a.hp+dmg-a.maxHP);
    return names[g.order[i]]+'　受伤 '+num(dmg)+'　回血 '+heal;
  });
  $('ratio').innerHTML=f.actors.map((a,i)=>'<b>'+names[g.order[i]]+' '+pct(a).toFixed(2)+'%</b>').join('');
  $('why').textContent=sums.join('\n');
  const delta=pct(f.actors[0])-pct(f.actors[1]);
  $('fact').textContent=Math.abs(delta)<.00001?'双方生命比例相同':names[g.order[delta>0?0:1]]+' 领先 '+Math.abs(delta).toFixed(2)+' 个百分点';
  const k=points.findLastIndex(row=>row[0]<=tick);
  if(k!==index){
    index=k;
    Array.from($('list').children).forEach((b,j)=>b.setAttribute('aria-current',k===j?'step':'false'));
    $('title').textContent=points[k][2];$('desc').textContent=points[k][3];
  }
  const finished=round+(tick===g.tick?1:0);
  const scores={neon:0,astra:0};
  for(let i=0;i<finished;i++){
    const match=rounds[i];
    if(match.winner>=0)scores[match.order[match.winner]]++;
  }
  $('score').textContent=finished?scores.neon+' ∶ '+scores.astra:'VS';
  $('play').textContent=playing?'暂停':tick===g.tick?'重播':'播放';
  $('play').classList.toggle('playing',playing);
}
function seek(t){cancelAnimationFrame(raf);playing=false;render(t)}
function select(i){
  round=i;g=rounds[i];index=-1;
  for(const side of [0,1]){
    makeGauges(side);$('g'+(side+1)).setAttribute('aria-pressed',side===i);
  }
  $('other').textContent=i?'← 返回首局':'观看换边局 →';
  $('seek').max=g.tick;buildTimeline();seek(0);
}
function advance(now){
  if(!playing)return;
  acc+=(now-last)*.06*Number($('speed').value);
  last=now;
  const n=Math.floor(acc);acc-=n;
  if(tick+n>=g.tick)return seek(g.tick);
  if(n)render(tick+n);
  else draw(g,tick,acc,g.order.map(id=>names[id]));
  raf=requestAnimationFrame(advance);
}
function toggle(){
  if(playing)return seek(tick);
  playing=true;render(tick===g.tick?0:tick);
  last=performance.now();acc=0;raf=requestAnimationFrame(advance);
}
$('g1').onclick=()=>select(0);$('g2').onclick=()=>select(1);
$('other').onclick=()=>{select(1-round);$('map').scrollIntoView({block:'center'});toggle()};
$('seek').oninput=e=>seek(Number(e.target.value));
$('prev').onclick=()=>seek(tick-1);$('next').onclick=()=>seek(tick+1);
$('play').onclick=toggle;
$('plot').onclick=e=>{const box=$('plot').getBoundingClientRect();seek(Math.round(g.tick*(e.clientX-box.left)/box.width))};
document.addEventListener('visibilitychange',()=>{if(document.hidden)seek(tick)});
document.addEventListener('keydown',e=>{
  if(e.target.matches('select')||e.altKey||e.metaKey||e.ctrlKey)return;
  if(['ArrowRight','ArrowLeft'].includes(e.code)){e.preventDefault();seek(tick+(e.code==='ArrowRight'?1:-1)*(e.shiftKey?60:1))}
  if(e.code==='Space'&&!e.repeat){e.preventDefault();toggle()}
});
select(0);
