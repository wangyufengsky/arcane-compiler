'use strict';
const $=id=>document.getElementById(id);
const draw=courtyard(576,280);
const names={neon:'Neon',astra:'Astra'},titles={neon:'折跃星陨',astra:'晷羽'};
const keys=['blue','amber'],colors=['#13578b','#a64718'];
const labels=['开局','蓝方','橙方','结算','蓝方','橙方','终局'];
const intro=['两位选手读到同一份帧初快照。每帧先执行蓝方请求，再执行橙方请求，最后统一结算物理。','本场前 6 帧蓝方先结算，双方都看不到对手本帧的决定。两局都在首次轮换之前结束。'];
const chapters=[
 [
  ['相距 38 格','折跃星陨对阵晷羽','Neon 从左侧出发，Astra 从右侧出发。两人都能传送任意角色和岩石。点击播放，看他们如何在两帧内交手。','时间为什么这么短？',intro[0]],
  ['造出第一颗微岩','Neon 用 1 MP 创造微岩','岩石 e7 出现在 Neon 右侧。此时它静止不动，耐久和质量都是 1。Neon 同时开始向右下方移动。','岩石要等到下一帧？','新岩石的编号会出现在下一帧的快照中。双方都可以对它施加推力或传送它。'],
  ['微移后布下五岩','Astra 在身边布下五颗轻岩','Astra 略微移动自己的位置，再花 5 MP 创造 e8 到 e12。这五颗岩石此时也没有速度。','第一帧的开销','Neon 用了 1 MP，Astra 用了 5.1 MP。所有请求都成功，两人都没有受伤。'],
  ['六颗轻岩就位','第一帧结束，双方仍是满血','场上新增六颗轻岩。下一帧双方会按此刻的位置做决定。','双方看到相同的快照',intro[1]],
  ['闪避后移岩近身','Neon 把微岩送到 Astra 右侧','Neon 先把自己传到右下方，随后推动 e7，以每秒 112 格的速度向左飞。传送让它直接出现在 Astra 身边，速度不变。','此刻还没有碰撞','蓝方请求已经执行，橙方还有本帧的行动机会。虚线只连接传送起点与终点，沿途不会碰撞。'],
  ['移走双方再夹击','Astra 躲开微岩，重设交手位置','Astra 先向左上方远移，再把 Neon 传送到左侧。两颗高速轻岩被送到 Neon 两面，原本威胁 Astra 的 e7 留在远处。','谁能看到谁的操作？','Astra 的决定也来自帧初快照。橙方后结算，因此 Astra 这次传送覆盖了 Neon 先前的位移。'],
  ['满血击倒','Astra 以 84 HP 拿下第一局','轻岩 e8 先触发碰撞，Neon 的生命从 92 降至 0。e12 没有产生第二笔伤害。Astra 还剩 21 MP。','1 耐久为何能扣 92 HP？','碰撞法线上的接近速度约为 110.6，减去安全速度 7 后仍有 103.6。岩石和角色分别扣到零。']
 ],[
  ['双方换边','晷羽执蓝，折跃星陨执橙','双方满血满蓝重新入场，角色加点和程序保持不变。这一次，Astra 的动作先执行。','本局看右上角',intro[0]],
  ['移敌入角，布九岩','Astra 把 Neon 送进右上角','Astra 花 14.8 MP 移动对手，在自己周围创造九颗轻岩。Neon 的中心恰好落在右上角允许站立的边界。','边界压缩了落点','场地要求角色的整个圆都在边界内。这个位置向右或向上已经没有空间。'],
  ['在角落造岩','Neon 的轻岩跟着施法者换位','Neon 根据帧初位置做出决定。执行时，Neon 已经到了右上角，e16 也在这个新位置附近生成。','行动按实际位置执行','双方都看不到对方刚做的决定，创造物的位置却取决于请求执行时施法者在哪里。'],
  ['十颗轻岩就位','第二帧开始前，Neon 已靠近边界','十颗新岩石都已经有了公开编号，双方都能操作它们。此时 Astra 还剩 74.2 MP，Neon 还有 89 MP。','观察右上角的空位','下一步中的岩石会同时改变可用的传送落点与碰撞风险。'],
  ['封住短闪落点','Astra 用轻岩占住右上角的空位','Astra 移动并推动 e16，再把高速岩 e13 送到 Neon 身边。多颗静止轻岩散落在附近，Astra 自己也离开了原位。','只剩 1.2 MP','本步共执行 14 条请求，消耗 73 MP。e12 占住了 Neon 本帧想去的地方，e13 负责碰撞。'],
  ['闪避落点被挡','Neon 的传送落点被 e12 占住','红叉是 Neon 想去的位置，离 e12 仅 0.248 格。传送至少需要约 1.330 格的间隔，因此失败。随后两条请求都成功了。','失败没有扣魔力','这次传送消耗了一次调用预算。Neon 将 e16 送到 Astra 原位置附近，但 Astra 已经离开。'],
  ['换边再胜','Astra 满血赢下第二局','轻岩 e13 命中，Neon 损失全部 92 HP。Astra 剩余 84 HP 和 1.2 MP，最终以 2 比 0 获胜。','封路和命中来自不同的岩石','e12 挡住传送，e13 触发伤害。接近速度约为 113.2，减去安全速度 7 后为 106.2。']
 ]
];
let game=0,step=0,timer=0;
const val=n=>+n.toFixed(1),coord=r=>'('+r.x.toFixed(2)+', '+r.y.toFixed(2)+')';
function hud(i,a){
  const id=rounds[game].order[i],box=$(keys[i]);
  const bar=(key,v,max)=>'<div class="bar '+key.toLowerCase()+'">'+key+'<i><u style="width:'+v/max*100+'%"></u></i><span>'+val(v)+'/'+max+'</span></div>';
  box.innerHTML='<canvas aria-hidden="true" width="144" height="144"></canvas><div class="gauges"><div>'+names[id]+'<em>'+titles[id]+'</em></div>'+bar('HP',a.hp,a.maxHP)+bar('MP',a.energy,a.maxMP)+'</div>';
  ArcaneArt.portrait(box.firstChild,i);
}
function overlay(g,f,turn){
  const lines=[],marks=[],tags=[];
  const ring=(p,r,color)=>marks.push('<circle cx="'+p.x*16+'" cy="'+p.y*16+'" r="'+r+'" stroke="'+color+'" stroke-width="3.5" fill="none"/>');
  function tag(p,txt,color,dy=-62,dx=0){
    const w=Array.from(txt).reduce((n,c)=>n+(c.charCodeAt(0)>255?21:14),24);
    const x=Math.min(1142-w/2,Math.max(w/2+10,p.x*16+dx)),y=Math.max(25,Math.min(531,p.y*16+dy));
    tags.push('<g transform="translate('+x+' '+y+')" font-size="21" font-weight="700" text-anchor="middle"><rect x="'+(-w/2)+'" y="-17" rx="8" width="'+w+'" height="34" fill="'+color+'" stroke="#fffde9" stroke-width="2.5"/><text y="7" fill="#fffef5">'+txt+'</text></g>');
  }
  function link(a,b,color){
    if(Math.hypot(a.x-b.x,a.y-b.y)<.9)return;
    const path='M'+a.x*16+' '+a.y*16+'L'+b.x*16+' '+b.y*16;
    lines.push('<path d="'+path+'" stroke="#fffff2" stroke-width="6" stroke-dasharray="10 8"/><path d="'+path+'" stroke="'+color+'" stroke-width="3.5" stroke-dasharray="10 8"/>');
    const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
    const x=(a.x+b.x)*8,y=(a.y+b.y)*8;
    lines.push('<path d="M-6 -7L5 0L-6 7" transform="translate('+x+' '+y+') rotate('+angle+')" fill="none" stroke="'+color+'" stroke-width="4"/>');
    ring(a,8,color);
  }
  const hit=g.trace[1].hits[0],neon=g.order.indexOf('neon'),side=step===1||step===4?0:1;
  if(turn){
    for(const e of turn.log)if(e.type==='teleport'&&(keys.includes(e.target)||(game?['e13']:['e7','e8','e12']).includes(e.target)))link(e.start,e.to,colors[side]);
    const rocks=turn.after.filter(p=>p.kind==='rock'&&!p.natural);
    if(step<3)for(const r of rocks)ring(r,7.4,colors[game?r.id==='e16'?1:0:r.id==='e7'?0:1]);
    if(step>=4){
      const focus=game?['e13']:step===4?['e7']:['e8','e12'];
      for(const r of rocks)if(focus.includes(r.id))ring(r,9,'#c13826');
      if(game){
        const p=rocks.find(r=>r.id==='e12');
        ring(p,10,'#18679b');
        if(step===5){
          const target=turn.requests[0],x=target.x*16,y=target.y*16;
          ring(target,16.8,'#c52828');
          marks.push('<path d="M-10 -10L10 10M-10 10L10 -10" transform="translate('+x+' '+y+')" stroke="#b41d20" stroke-width="5"/>');
          tag(target,'落点被挡','#a32828',53,-25);
        }else tag(p,'e12 封路',colors[0],54,-15);
      }
    }
  }
  f.actors.forEach((a,i)=>{
    if(step===6&&i===neon){
      ring(hit.stone,9,'#b71a21');ring(hit.actor,33,'#c74827');
      tag(a,'−92 HP','#b62726');tag(a,hit.rock+' 命中','#813727',62);
    }else tag(a,names[g.order[i]]+(step===6?' 胜':''),colors[i]);
  });
  $('overlay').innerHTML=lines.concat(marks,tags).join('');
}
function render(){
  const g=rounds[game],t=Math.floor(step/3),phase=step%3;
  const turn=phase?g.trace[t].turns[phase-1]:null;
  const f=turn?{...g.frames[t],rocks:turn.after.filter(p=>p.kind==='rock'),actors:keys.map(id=>turn.after.find(p=>p.id===id))}:g.frames[t];
  draw($('map'),{frames:[{...f,count:0}],events:[]},0,'match');
  overlay(g,f,turn);
  f.actors.forEach((a,i)=>hud(i,a));
  $('tick').textContent=step?'第 '+Math.ceil(step/3)+' 帧':'开局';
  $('time').textContent=(1000*t/60).toFixed(1)+' ms';
  $('progress').textContent=(step+1)+' / 7';
  $('seek').value=step;
  $('prev').disabled=step===0;
  $('next').disabled=step===6;
  $('play').textContent=timer?'暂停':step===6?'重播':'播放';
  $('play').classList.toggle('playing',!!timer);
  document.querySelectorAll('.step').forEach((b,i)=>b.setAttribute('aria-current',i===step?'step':'false'));
  ['title','desc','fact','why'].forEach((id,i)=>$(id).textContent=chapters[game][step][i+1]);
}
function logs(g){
  const div=$('actions');
  div.replaceChildren();
  let n=0,failed=0,rock=6;
  for(const {tick,turns} of g.trace)for(const {side,requests,log} of turns){
    const el=document.createElement('div');
    el.className='log';
    const cost=val(log.reduce((s,e)=>s+e.cost,0)),person=names[g.order[keys.indexOf(side)]];
    el.innerHTML='<h3>第 '+(tick+1)+' 帧　'+person+'　·　'+cost+' MP</h3>';
    requests.forEach((r,i)=>{
      const e=log[i],item=document.createElement('div'),info=document.createElement('span'),sum=document.createElement('b');
      const target=keys.includes(r.target)?names[g.order[keys.indexOf(r.target)]]:r.target;
      let line='';
      if(r.type==='create')line='创造轻岩 e'+(++rock)+' · '+e.label;
      if(r.type==='teleport')line='传送 '+target+' 到 '+coord(r);
      if(r.type==='move')line='移动方向 '+coord(r);
      if(r.type==='push')line='推动 '+target+' · 冲量 '+r.impulse;
      item.className=e.error?'op fail':'op';
      info.textContent=(i+1)+'. '+line;
      sum.textContent=e.error||e.cost+' MP';
      item.append(info,sum);el.append(item);n++;if(e.error)failed++;
    });
    div.append(el);
  }
  $('count').textContent=n+' 条请求 · '+failed+' 次失败';
}
function stop(){clearInterval(timer);timer=0}
function seek(index){stop();step=Math.max(0,Math.min(6,index));render()}
function toggle(){
  if(timer){stop();render();return}
  if(step===6)step=0;
  timer=setInterval(()=>{step++;if(step===6)stop();render()},Number($('speed').value));
  render();
}
function selectGame(i){
  game=i;
  const g=rounds[game];
  $('g1').setAttribute('aria-pressed',i===0);
  $('g2').setAttribute('aria-pressed',i===1);
  $('seat').textContent='蓝方先结算';
  const list=$('list');
  list.replaceChildren();
  chapters[game].forEach(([name],j)=>{
    if(j===1||j===4){
      const h=document.createElement('div');
      h.className='group';h.textContent=j===1?'第 1 帧　0 → 16.7 ms':'第 2 帧　16.7 → 33.3 ms';list.append(h);
    }
    const b=document.createElement('button');
    b.className='step '+['','blue','amber','','blue','amber','final'][j];
    b.innerHTML='<span>'+labels[j]+'</span><strong>'+name+'</strong>';
    b.onclick=()=>seek(j);list.append(b);
  });
  logs(g);seek(0);
}
$('g1').onclick=()=>selectGame(0);
$('g2').onclick=()=>selectGame(1);
$('play').onclick=toggle;
$('prev').onclick=()=>seek(step-1);
$('next').onclick=()=>seek(step+1);
$('seek').oninput=e=>seek(Number(e.target.value));
$('speed').onchange=()=>{if(timer){stop();toggle()}};
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||['SELECT','INPUT','SUMMARY'].includes(e.target.tagName))return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();seek(step+(e.key==='ArrowRight'?1:-1))}
  if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}
});
selectGame(0);
