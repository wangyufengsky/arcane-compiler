// 选场后才解压对应的两局。使用 textContent 和 Canvas 呈现全部赛程文本。
function seasonView(images,stage,{version,players:roster,matches}){
  const lobby=el('season'),arena=document.querySelector('main');
  const {portrait}=stage.cinema;
  let filter=null,shown=false,current=null,lastCard=null,busy=false;
  function node(tag,text,cls){
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text!=null)e.textContent=text;
    return e;
  }
  function time(t){
    const n=Math.round(t/60);
    return Math.floor(n/60)+'分'+String(n%60).padStart(2,'0')+'秒';
  }
  function picture(player,flip,width,height){
    const c=node('canvas');
    c.width=width;c.height=height;
    const actor=Mages.pick(player,player.id%2);
    portrait(c.getContext('2d'),actor,0,0,width,height,flip);
    return c;
  }
  document.body.style.backgroundImage='linear-gradient(180deg,#060919b0,#050819f5),url("'+images[1].src+'")';
  lobby.append(document.querySelector('main .credits').cloneNode(true));
  el('stats').textContent=version+'　 /　 '+roster.length+' 位选手　 ·　 '+matches.length+' 组　 ·　 '+matches.length*2+' 局　 ·　 '+
    time(matches.reduce((n,m)=>n+m.frames[0]+m.frames[1],0));
  for(const p of roster){
    const b=node('button');
    b.append(picture(p,false,322,245),node('strong',p.name),node('span',p.label));
    b.title='筛选 '+p.name+' 的场次';
    b.onclick=()=>{filter=filter===p.id?null:p.id;draw()};
    el('heroes').append(b);
  }
  function draw(){
    el('cards').replaceChildren();
    for(const [i,b] of [...el('heroes').children].entries())b.setAttribute('aria-pressed',filter===i);
    el('heading').textContent=filter===null?'全部对阵':roster[filter].name+' 的对阵';
    el('all').hidden=filter===null;
    el('reveal').textContent=shown?'隐藏赛果':'显示赛果';
    el('reveal').setAttribute('aria-pressed',shown);
    for(const [i,m] of matches.entries()){
      if(filter!==null&&!m.ids.includes(filter))continue;
      const [a,b]=m.ids.map(k=>roster[k]),btn=node('button',null,'duel');
      const pair=node('div',null,'pair');
      pair.append(node('b',a.label),node('em',shown?m.score.join(' ∶ '):'VS'),node('b',b.label));
      const tile=node('div',null,'matchInfo');
      tile.append(pair,node('small','第 '+(i+1)+' 组　 ·　 '+time(m.frames[0]+m.frames[1])));
      btn.append(picture(a,false,119,146),tile,picture(b,true,119,146));
      btn.setAttribute('aria-label',a.name+' 对战 '+b.name);
      btn.onclick=()=>enter(m,btn,a,b);
      el('cards').append(btn);
    }
  }
  async function enter(m,btn,a,b){
    if(busy)return;
    busy=true;lastCard=btn;btn.setAttribute('aria-busy','true');
    el('status').textContent='正在准备对局…';
    try{
      if(!globalThis.DecompressionStream)throw Error('请用支持 gzip 解压的新版浏览器打开这份放映厅。');
      const bytes=Uint8Array.from(atob(m.data),c=>c.charCodeAt(0));
      const json=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const data=await new Response(json).json();
      current=projectMatch(stage,data);
      let best;
      for(const [i,g] of data.games.entries()){
        for(const e of g.events)if(e.type==='damage'&&(!best||e.loss>best.loss))best={i,tick:e.tick,loss:e.loss};
      }
      el('moment').hidden=!best;
      el('moment').onclick=()=>{
        current.pause();current.seek(best.i,Math.max(0,best.tick-42));el('play').click();
      };
      el('matchTitle').textContent=a.name+'　VS　'+b.name;
      el('status').textContent='';lobby.hidden=true;arena.hidden=false;
      el('play').focus();
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)el('play').click();
    }catch(err){
      el('status').textContent='载入失败 · '+err.message;
    }finally{
      busy=false;btn.removeAttribute('aria-busy');
    }
  }
  el('all').onclick=()=>{filter=null;draw()};
  el('reveal').onclick=()=>{shown=!shown;draw()};
  el('lobby').onclick=()=>{
    current?.dispose();current=null;
    arena.hidden=true;lobby.hidden=false;lastCard?.focus();
  };
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&current)el('lobby').click()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)current?.pause()});
  draw();
}
