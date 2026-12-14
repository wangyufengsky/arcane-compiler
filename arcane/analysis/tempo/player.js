'use strict';
const $=s=>document.getElementById(s), draw=courtyard(576,280),ink=$('ink').getContext('2d');
const names={neon:'Neon',astra:'Astra'},colors=['#0a5586','#994115'];
const notes={
  original:['原比赛 · v0.1.2','1 点耐久的轻岩也能一次撞掉 92 HP。第二帧内，推力、传送与碰撞已经全部结算。'],
  cap:['只让岩石按剩余耐久造成伤害','一颗 1 耐久轻岩最多造成 1 点伤害。施法依旧可以连续发动，双方迅速耗尽魔力，又用生命补充魔力。'],
  mass:['只改变角色受到的撞击伤害','将超过安全速度的部分乘以岩石质量占双方总质量的比例。1 质量轻岩撞上 10 质量角色，角色承受原计算值的 1/11，岩石耐久仍按原规则损耗。'],
  recovery:['质量分摊，加上按消耗计算的施法间隔','同帧复合魔法可以一起生效。每花 40 点资源，施法者休息 1 秒。血蓝兑换计入付出量，恢复期间能走位，其他请求跳过。注意两名角色在场上的位置变化。'],
  stable:['额外试验 · 同一角色两次传送间隔至少半秒','沿用质量分摊和施法间隔。任一角色被传送后，30 帧内自己和对手都不能再次传送该角色。两份原稿仍频繁尝试传送，胜负反转，不能据此判断哪位选手更强。']
};
let mode='recovery',side=0,g,t=0,playing=false,base,raf;
const title=i=>names[g.order[i]],seconds=t=>(t/60).toFixed(2);
ArcaneArt.portrait($('icon'),0);
for(let i=0;i<2;i++){
  $('p'+i).innerHTML='<canvas width="144" height="144"></canvas><div class="bars"><div class="row"><b></b><small></small></div>'+['HP','MP'].map(k=>'<div class="stat '+k.toLowerCase()+'">'+k+'<i><u></u></i><span></span></div>').join('')+'</div>';
  ArcaneArt.portrait($('p'+i).firstChild,i);
}
function tag(x,y,text,color){
  ink.font='bold 13px -apple-system, sans-serif';ink.textAlign='center';
  const w=ink.measureText(text).width+16;
  x=Math.max(w/2+3,Math.min(1149-w/2,x));y=Math.max(14,Math.min(545,y));
  ink.fillStyle=color;ink.strokeStyle='#fffbe4';ink.lineWidth=1.6;ink.beginPath();ink.roundRect(x-w/2,y-12,w,24,6);ink.fill();ink.stroke();
  ink.fillStyle='white';ink.fillText(text,x,y+4);
}
function paint(){
  const [actors,rocks]=g.view[t];
  const f={tick:t,actors:actors.map(([x,y,vx,vy],i)=>({x,y,vx,vy,hit:g.hits.some(([at,j])=>i===j&&at===t)})),
    rocks:rocks.map(([x,y,r,hp,maxHP,natural])=>({x,y,r,hp,maxHP,natural})),count:0,orbs:[],zones:[]};
  draw($('map'),{frames:[f],events:[]},0,'match');
  ink.setTransform(1.5,0,0,1.5,0,0);ink.clearRect(0,0,1152,560);
  for(let i=0;i<2;i++){
    const [x,y,,,hp,mp,wait]=actors[i],box=$('p'+i);
    const hop=g.jumps.findLast(([at,j])=>j===i&&at<=t&&at>t-9);
    if(hop){
      const [at,,x0,y0,x1,y1]=hop;
      ink.save();ink.globalAlpha=(1-(t-at)/9)*.8;ink.lineWidth=3;ink.strokeStyle=colors[i];ink.setLineDash([8,6]);
      ink.beginPath();ink.moveTo(16*x0,16*y0);ink.lineTo(16*x1,16*y1);ink.stroke();ink.setLineDash([]);
      ink.beginPath();ink.arc(16*x0,16*y0,13,0,Math.PI*2);ink.stroke();ink.restore();
    }
    const blow=g.hits.findLast(([at,j])=>j===i&&at<=t&&at>t-21);
    if(blow)tag(x*16,y*16+39,'−'+blow[2]+' HP','#ad3627');
    tag(x*16,y*16-49,title(i),colors[i]);
    box.querySelector('b').textContent=title(i);
    box.querySelector('small').textContent=!hp?'已倒下':wait?'施法间隔 '+seconds(wait)+'s':'可施法';
    box.querySelectorAll('.stat').forEach((bar,k)=>{
      const value=k?mp:hp,max=g.view[0][0][i][k+4];
      bar.querySelector('u').style.width=value/max*100+'%';
      bar.querySelector('span').textContent=value+'/'+max;
    });
  }
  $('time').innerHTML='<b>'+seconds(t)+'s</b><small>第 '+t+' 帧</small>';
  $('seek').value=t;
  const hit=g.hits.findLast(h=>h[0]<=t),change=g.changes.findLast(h=>h[0]<=t);
  let info='双方入场　·　'+title(0)+' 执蓝，'+title(1)+' 执橙';
  if(hit)info=seconds(hit[0])+'s　'+title(hit[1])+' 碰撞受伤　−'+hit[2]+' HP';
  if(change&&(!hit||change[0]>hit[0]))info=seconds(change[0])+'s　'+title(change[1])+' 兑换　'+change[2];
  if(t===g.tick)info=title(g.winner)+' 获胜　·　剩余 '+g.hp[g.winner]+' HP　·　共 '+g.tick+' 帧';
  $('event').textContent=info;
  $('counter').textContent='已播放 '+seconds(t)+' / '+seconds(g.tick)+' 秒';
  $('play').textContent=playing?'暂停':t===g.tick?'重播':'播放';
}
function pause(){playing=false;cancelAnimationFrame(raf)}
function jump(next){pause();t=Math.max(0,Math.min(g.tick,next));paint()}
function step(now){
  const frame=Math.min(g.tick,Math.floor((now-base)*.06*Number($('speed').value)));
  if(frame===g.tick)pause();
  if(frame!==t){t=frame;paint()}
  if(playing)raf=requestAnimationFrame(step);
}
function play(){
  if(playing){jump(t);return}
  if(t===g.tick)t=0;
  base=performance.now()-t/.06/Number($('speed').value);
  playing=true;paint();raf=requestAnimationFrame(step);
}
function choose(key,index){
  mode=key;side=index;g=games[mode][side];$('seek').max=g.tick;
  for(const btn of document.querySelectorAll('nav button'))btn.setAttribute('aria-pressed',btn.dataset.id===mode);
  [0,1].forEach(i=>$('g'+i).setAttribute('aria-pressed',i===side));
  const c=$('track').getContext('2d');
  c.clearRect(0,0,960,20);c.fillStyle='#c56838';
  for(const [at] of g.hits)c.fillRect(12+936*at/g.tick,0,3,5);
  $('label').textContent=notes[mode][0];$('description').textContent=notes[mode][1];
  $('stats').innerHTML=['本局 <b>'+seconds(g.tick)+' 秒</b>','首次受伤 <b>第 '+g.hits[0][0]+' 帧</b>','角色大幅位移 <b>'+g.jumps.length+' 次</b>','血蓝兑换 <b>'+g.changes.length+' 次</b>',g.denied?'间隔内传送被拒 <b>'+g.denied+' 次</b>':''].filter(Boolean).map(x=>'<span>'+x+'</span>').join('');
  jump(0);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>choose(b.dataset.id,side));
[0,1].forEach(i=>$('g'+i).onclick=()=>choose(mode,i));
$('play').onclick=play;
$('next').onclick=()=>jump(g.hits.find(h=>h[0]>t)?.[0]??g.tick);
$('prev').onclick=()=>jump(g.hits.findLast(h=>h[0]<t)?.[0]??0);
$('seek').oninput=e=>jump(+e.target.value);
$('speed').onchange=()=>{if(playing){pause();play()}};
document.onkeydown=e=>{
  if(e.target.matches('select,input')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();play()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();jump(t+(e.key==='ArrowLeft'?-1:1))}
};
choose(mode,0);
