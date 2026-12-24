async function startGame(){
  const replay=require('./replay.cjs');
  const {match,STALEMATE}=require('./arena.cjs');
  const {fighter,styles,skills,required}=require('./fighters.cjs');
  const {defaultPoints,BASE,POINTS}=ArcaneMatch;
  const {baseHP,maxStamina,runSpeed,regen,fieldSeconds,hotTicks,damageMultiplier}=require('./balance.cjs');
  const $=id=>document.getElementById(id);
  const {width,height,clampPoint,steer}=require('./map.cjs');
  const stage=createStage(await stageArt());
  const {cleanBook}=require('./effects.cjs');
  const draw=battleView($('screen'),[$('tag0'),$('tag1')],stage), names=Mages.cast.slice(0,2).map(h=>h.name);
  const node=(tag,text,cls)=>{
    const n=document.createElement(tag);
    if(text!=null)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  };
  const button=(text,fn,cls)=>{const el=node('button',text,cls);el.onclick=fn;return el};
  const fmt=n=>Number(n.toFixed(1));
  const costLabel=e=>e.cost?(e.type==='push'?fmt(e.force)+' 体力 · 首帧 ':'')+fmt(e.cost)+(e.ballPaid?' 球能':' 魔力'):'';
  const time=n=>(n/60).toFixed(2)+'s';
  const name=i=>names[i]||'场地';
  const tag=id=>styles.find(o=>o.id===id).name;
  let series,selected,active,frame=0,speed=1,playing=false,raf,then,buffer,wasPlaying=false;
  let destination=null,pending=null,audio=null,sound=false;
  let until=0,lastEvent=-1;
  const rounds=[],keys=new Set();
  const human=()=>active?.human===true;
  const live=()=>human()&&active.game.winner===null;
  const current=()=>active.game.frames[frame];
  const panel=$('dialogBody'),modal=$('modal');
  const options=draw.options;
  const training=document.documentElement.hasAttribute('data-workshop');
  const voices=options.voices=makeVoices();
  function readPrefs(){
    try{return JSON.parse(localStorage.getItem('arcane-looks-1'))||{}}catch{return {}}
  }
  function setLooks(prefs,report=false){
    options.books=[0,1].map(i=>cleanBook(prefs?.books?.[i]));
    options.cast=[0,1].map(i=>Mages.saved(prefs?.skins?.[i],i,report));
  }
  const looks=(report=false)=>({skins:options.cast.map(h=>report?h.legacy??h.id:h.id),books:options.books});
  const prefs=readPrefs();
  setLooks(prefs);
  // 战报只存当场两人。镜像局的橙方单独保存，不能因为它留在原位就覆盖主配置。
  function readBooks(raw){
    const books=new Map();
    for(const h of Mages.cast)if(raw?.[h.id])books.set(h.id,cleanBook(raw[h.id]));
    return books;
  }
  const locker=readBooks(prefs.locker),mirrors=readBooks(prefs.mirrors);
  // cleanStyle 固定了每招的字段顺序。导入两份 JSON 时，招式的排列顺序可以不同。
  function sameBook(a,b){
    const labels=Object.keys(a);
    return labels.length===Object.keys(b).length&&labels.every(k=>JSON.stringify(a[k])===JSON.stringify(b[k]));
  }
  function remember(){
    const [a,b]=options.cast,[blue,orange]=options.books;
    locker.set(a.id,blue);
    if(a.id!==b.id)locker.set(b.id,orange);
    else if(sameBook(blue,orange))mirrors.delete(a.id);
    else mirrors.set(a.id,orange);
  }
  function changeCast(cast){
    remember();
    const [a,b]=cast;
    const second=a.id===b.id?mirrors.get(b.id):undefined;
    options.books=[cleanBook(locker.get(a.id)),cleanBook(second??locker.get(b.id))];
    options.cast=cast;
    saveLooks();
  }
  options.cutin=prefs.cutin??!options.reduced;
  $('cutin').setAttribute('aria-pressed',String(options.cutin));
  function saveLooks(){
    remember();
    try{
      localStorage.setItem('arcane-looks-1',JSON.stringify({...looks(),locker:Object.fromEntries(locker),
        mirrors:Object.fromEntries(mirrors),cutin:options.cutin}));
      return true;
    }catch{return false}
  }
  function faces(){
    options.cast.forEach((h,i)=>{
      names[i]=h.name;
      const plate=$(i?'right':'left'),pic=plate.querySelector('canvas');
      plate.setAttribute('aria-label',h.name);
      plate.querySelector('.name').firstChild.nodeValue=h.name;
      stage.cinema.portrait(pic.getContext('2d'),h,0,0,pic.width,pic.height);
    });
  }
  for(const [i,id] of ['left','right'].entries()){
    const side=$(id),pic=node('canvas');
    pic.width=312;pic.height=235;const holder=node('div',null,'portrait');holder.append(pic);
    const bars=node('div',null,'bars'),title=node('div',names[i],'name');
    const text=node('span');text.id='strategy'+i;title.append(text);bars.append(title);
    for(const stat of ['hp','mp']){
      const bar=node('div',stat.toUpperCase(),'bar '+stat),rail=node('i'),fill=node('u'),amount=node('b');
      fill.id=stat+'Fill'+i;amount.id=stat+i;rail.append(fill);bar.append(rail,amount);bars.append(bar);
    }
    const cast=node('div',null,'casting'),meter=node('i'),progress=node('u'),caption=node('span');
    progress.id='progress'+i;caption.id='casting'+i;meter.append(progress);
    cast.title='体力每帧共 100 点，绿色用于移动，金色用于施力，灰色为空闲';
    cast.append('SP',meter,caption);bars.append(cast);
    side.append(holder,bars);
  }
  function message(text,ms=1150){
    $('message').hidden=false;$('message').textContent=text;
    until=performance.now()+ms;
  }
  function input(tick,self){
    const key=(a,b)=>Number(keys.has(a)||keys.has(b));
    let x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft'),y=key('KeyS','ArrowDown')-key('KeyW','ArrowUp');
    if(x||y)destination=null;
    if(destination){
      const way=steer(self,destination,active.game.frames[tick].rocks);
      if(way)({x,y}=way);
      else destination=null;
    }
    const command={x,y,spell:pending};pending=null;
    if(command.spell || x!==active.last?.x || y!==active.last?.y)active.commands.push({tick,...command});
    active.last=command;
    return command;
  }
  function queue(skill){
    if(!live()||modal.open)return;
    if(!playing)run(true);
    const me=current().actors[0];
    let mp=me.energy,hp=me.hp;
    for(const id of [].concat(pending??[])){
      if(id==='blood'){mp+=10;hp-=20}
      else mp-=required(id==='freeze'?{id}:skills.find(s=>s.id===id));
    }
    if(skill.id==='blood'){
      if(hp<21||mp>me.maxMP-10){message('燃血需要至少 21 HP 和 10 点空余魔力');return}
    }else if(mp<required(skill)){message('预留魔力不足，等待恢复或按 B 燃血');return}
    pending=pending?[].concat(pending,skill.id):skill.id;
  }
  $('blood').onclick=()=>queue({id:'blood'});
  $('freeze').onclick=()=>queue({id:'freeze'});
  skills.forEach((skill,i)=>{
    const b=button('',()=>queue(skill)),pic=node('canvas'),text=node('span',skill.name);
    pic.width=pic.height=32;glyph(pic,skill.icon);
    b.title=skill.info+'。按钮显示建议预留的魔力，施力按帧结算。';b.dataset.skill=skill.id;
    text.append(node('small','备 '+Math.ceil(required(skill))+' MP'));
    b.append(node('kbd',(i+1)%10),pic,text);$('pad').append(b);
  });
  function start(points,plans,manual){
    series=match(points);
    rounds.length=0;
    nextRound(plans,manual);
  }
  function nextRound(plans,manual){
    const game=series.begin(plans.map((s,i)=>fighter(i,s,manual&&i===0?input:null)));
    if(!manual)while(game.step()){}
    rounds.push({game,plans,human:manual,commands:[]});
    select(rounds.length-1,true);
  }
  function select(index,auto){
    active=rounds[index];selected=index;frame=live()?active.game.tick:0;speed=1;lastEvent=-1;
    keys.clear();pending=null;destination=null;until=0;
    $('pilot').hidden=!live();
    faces();
    $('change').querySelector('span').textContent=human()?'AI 对战':'亲自上场';
    $('period').textContent=selected?'下半场':'上半场';
    $('speed').textContent='1×';
    $('speed').disabled=live();$('again').disabled=live();$('time').disabled=live();
    $('time').max=live()?(current().stage.next?.at??Math.max(1,frame)):active.game.tick;
    $('strategy0').textContent=human()?'你':'AI · '+tag(active.plans[0]);
    $('strategy1').textContent='AI · '+tag(active.plans[1]);
    $('board').style.cursor=live()?'crosshair':'default';
    $('finish').hidden=true;
    ticks();paint();
    if(live())message(frame?'已恢复战局 · 移动或施法继续':'你控制'+names[0]+' · 移动或施法开始',60000);
    run(auto&&!live());
  }
  function ticks(){
    const track=$('ticks');track.replaceChildren();
    for(const e of active.game.events){
      if(!['create','merge','cancel','impact','damage','notice','collapse'].includes(e.type))continue;
      const mark=node('i');
      mark.style.left=(100*e.tick/Math.max(1,active.game.tick))+'%';
      mark.style.background=['#3e93d1','#e77133'][e.side]||'#8d6ec4';
      if(e.type==='collapse'){mark.className='collapse';mark.style.background='#d64423'}
      track.append(mark);
    }
  }
  function place(el,p){
    const {x,y}=draw.cam.project(p);
    el.style.left=x*100/draw.cam.W+'%';
    el.style.top=y*100/draw.cam.H+'%';
  }
  function motion(alpha){
    // 实时对战只有已结算帧，沿相邻两帧回放，禁止预测尚未结算的碰撞。
    const offset=live()&&playing&&frame>0?1:0;
    return draw(active.game,frame-offset,alpha,human()?['你',names[1]]:names,playing);
  }
  function paint(alpha=0){
    const game=active.game,f=current(),ended=!live() && frame===game.tick;
    motion(alpha);
    const {stage:s}=f;
    if(live())$('time').max=s.next?.at??Math.max(1,frame);
    $('time').value=frame;
    $('frameLabel').textContent=live()?frame+' 帧':frame+' / '+game.tick+' 帧';
    $('time').style.setProperty('--pct',frame*100/(+$('time').max)+'%');
    $('clock').textContent=[Math.floor(frame/3600),Math.floor(frame/60)%60].map(n=>String(n).padStart(2,'0')).join(':');
    const soon=s.notice && !ended,collapsed=s.stage && frame-s.at<48;
    const steps=$('rings').children;
    for(let i=0;i<steps.length;i++)steps[i].className=i<s.stage?'past':i===s.stage?'now':'';
    $('tide').className=ended?'':soon?'warning':collapsed?'surge':'';
    $('stage').textContent=s.next?'第 '+(s.stage+1)+' 圈':'内庭';
    $('radius').textContent=s.next?'半径 '+s.radius+' → '+s.next.radius+' 格':'永久保留 · 半径 '+s.radius+' 格';
    $('forecast').textContent=ended?'本局结束':!s.next?(f.quiet>STALEMATE/2?'无人掉血 · 僵局将至':'内庭不再塌陷'):
      soon?'红色外环即将塌陷':
      collapsed?'外环已塌陷 · 向圆心撤离':'向圆心靠近';
    $('countdown').textContent=ended?'第 '+frame+' 帧':!s.next?(f.quiet>STALEMATE/2?(STALEMATE-f.quiet)+' 帧后判平':'第 '+frame+' 帧'):(s.next.at-frame)+' 帧后塌陷';
    const score=[0,0];
    for(let i=0;i<=selected;i++){
      const w=rounds[i].game.winner;
      if(w!==null&&w>=0&&(i<selected||ended))score[w]++;
    }
    $('points').textContent=score.join(' ∶ ');
    $('arrival').hidden=!destination||!live();
    if(destination)place($('arrival'),destination);
    f.actors.forEach((p,i)=>{
      for(const [key,value,max] of [['hp',p.hp,p.maxHP],['mp',p.energy,p.maxMP]]){
        $(key+'Fill'+i).style.width=100*value/max+'%';
        $(key+i).textContent=Math.ceil(value)+'/'+max;
      }
      const walk=Math.round(p.staminaMove),spell=Math.round(p.staminaSpell);
      $('casting'+i).textContent=!p.hp?'已倒下':'行 '+walk+' · 施 '+spell;
      $('progress'+i).style.background=staminaGradient(p);

      const hp=$('hpFill'+i);
      hp.closest('.bar').classList.toggle('critical',p.hp<=p.maxHP*.25);
      const before=game.frames[Math.max(0,frame-24)].actors[i];
      const oldWidth=100*before.hp/p.maxHP;
      hp.parentElement.style.background='linear-gradient(to right,#ffe09e '+oldWidth+'%,#313445 '+oldWidth+'%)';
    });
    $('blood').disabled=f.actors[0].hp<21 || f.actors[0].energy>f.actors[0].maxMP-10;
    $('freeze').disabled=f.actors[0].energy<required({id:'freeze'});
    if(live())skills.forEach((skill,i)=>{
      const low=f.actors[0].energy<required(skill);
      $('pad').children[i].classList.toggle('low',low);
    });
    if(f.count!==lastEvent){
      const e=game.events[f.count-1];
      $('news').textContent=e?[time(e.tick),name(e.side),e.text,costLabel(e)].join('  '):'双方就位';
      if(playing && e && e.tick>=frame-3 && lastEvent!==-1){
        if(human() && e.side===0 && e.type==='error')message(e.text);
      }
      lastEvent=f.count;
    }
    if(performance.now()>=until)$('message').hidden=true;
    $('next').textContent=live()?'操作说明':selected?ended?'再来一场':'跳到赛果':rounds[1]?'下半场回放':'中场调整';
    $('finish').hidden=!ended;
    if(ended)result();
  }
  function result(){
    const w=active.game.winner;
    const ko=current().actors.some(p=>p.hp===0);
    const winner=w<0?(ko?'同时倒下，本局平手':'内庭僵局，本局平手'):ko?names[w]+'击倒了'+names[1-w]:names[w]+'赢下本局';
    const score=series.score;
    const text=selected?(score[0]===score[1]?'全场平局':names[score[0]>score[1]?0:1]+'赢得比赛'):winner;
    const f=current();
    const summary=f.actors.map((p,i)=>names[i]+' '+(100*p.hp/p.maxHP).toFixed(1)+'%').join(' · ');
    $('finish').replaceChildren(node('strong',text),node('span',(selected?winner+'　':'')+'剩余生命　'+summary),
      button('详细战报',report));
    if(selected)$('finish').append(button('上半场回放',()=>select(0,true)));
    if(live())return;
    $('pilot').hidden=true;
    $('speed').disabled=$('time').disabled=$('again').disabled=false;
    $('board').style.cursor='default';
    $('time').max=active.game.tick;
  }
  function run(on,finished=false){
    playing=on;
    if(!on&&!finished)voices.stop();
    cancelAnimationFrame(raf);
    $('play').classList.toggle('sun-on',on);
    $('playText').textContent=on?'暂停':live()?(frame?'继续':'开始'):frame===active.game.tick?'重播':'播放';
    if(!on&&active)motion(0);
    if(on){
      $('message').hidden=true;until=0;
      then=performance.now();buffer=0;raf=requestAnimationFrame(pulse);
    }
  }
  function pulse(now){
    if(!playing)return;
    draw.pace(now-then);
    buffer+=Math.max(0,Math.min(120,now-then))*.06*speed;
    then=now;
    if(buffer>=1){
      const n=Math.floor(buffer);buffer-=n;
      if(live()){
        for(let j=0;j<n && active.game.winner===null;j++)active.game.step();
        frame=active.game.tick;
        if(!live())ticks();
      }else frame=Math.min(frame+n,active.game.tick);
      paint(buffer);
      if(!live()&&frame===active.game.tick){run(false,true);return}
    }else motion(buffer);
    raf=requestAnimationFrame(pulse);
  }
  function seek(n){
    if(live())return;
    frame=ArcaneWorld.clamp(n,0,active.game.tick);
    run(false);paint();
  }
  function toggle(){
    if(!playing&&!live()&&frame===active.game.tick)seek(0);
    run(!playing);
  }
  function open(title){
    wasPlaying=playing;run(false);keys.clear();
    $('modalTitle').textContent=title;panel.replaceChildren();
    modal.showModal();modal.scrollTop=0;
  }
  let stopLineup;
  function close(resume=true){
    if(stopLineup){stopLineup();stopLineup=null;modal.classList.remove('lineup')}
    if(modal.classList.contains('editing')){editor.dispose();modal.classList.remove('editing')}
    modal.close();
    if(resume&&wasPlaying)run(true);
  }
  function setup(half,manual){
    open(half?'中场调整':manual?'亲自上场':'新比赛');
    modal.classList.add('lineup');
    if(half)panel.append(node('strong',active.game.winner<0?'上半场平手':names[active.game.winner]+'赢下上半场'));
    panel.append(node('p',half?'加点已锁定。下半场回满生命和魔力，你可以保留策略，也可以换一种打法。':
      `每人有 ${POINTS} 点分给生命和魔力，两局加点锁定。移动和施力共用 ${maxStamina} SP。`));
    const configs=names.map((name,i)=>{
      const section=node('div',null,'config'),row=node('div'),line=node('div');
      const select=node('select'),desc=node('small');
      select.setAttribute('aria-label',name+'战术');
      for(const s of styles)select.append(new Option(s.name,s.id));
      select.value=active.plans[i];select.id='choice'+i;
      const change=()=>{desc.textContent=styles.find(s=>s.id===select.value).desc};
      select.onchange=change;change();
      row.append(node('strong',manual&&!i?'手动操作':'战术'),select);
      const skin=node('select'),costume=node('div',null,'costume');
      skin.id='skin'+i;skin.setAttribute('aria-label',(i?'橙方':'蓝方')+' AI 选手');
      for(const h of Mages.cast)skin.append(new Option(h.name===h.family?h.name:h.name+' · '+h.family,h.id));
      skin.value=options.cast[i].id;skin.disabled=half;
      costume.append(node('strong','选手'),skin);
      if(manual&&i===0){select.hidden=true;desc.textContent='你控制蓝方，用数字键或点选十个招式施法。'}
      const range=node('input'),hp=node('b'),mp=node('b');
      range.type='range';range.min=0;range.max=POINTS;range.value=series.builds[i].hp;
      range.id='build'+i;range.setAttribute('aria-label',name+'生命加点');range.disabled=half;
      const update=()=>{
        hp.textContent='HP '+(baseHP+Number(range.value));
        mp.textContent='MP '+(BASE+POINTS-Number(range.value));
        range.style.setProperty('--pct',range.value/POINTS*100+'%');
      };
      range.oninput=update;update();line.append(hp,range,mp);
      section.append(costume,row,desc,line);
      return {select,range,skin,section};
    });
    stopLineup=lineup({node,button,stage,options,configs,panel,half});
    panel.append(button(half?'开始下半场':'开赛',()=>{
      const plans=configs.map(c=>c.select.value);
      if(!half)changeCast(configs.map((c,i)=>Mages.saved(c.skin.value,i)));
      close(false);
      if(half)nextRound(plans,manual);
      else start(configs.map(c=>Number(c.range.value)),plans,manual);
    },'confirm'));
  }
  function rules(){
    open('对战规则 · 0.1.9');
    for(const text of [
      '每场两局，计时器显示已过时间。生命耗尽即败，同帧倒下算平局。每秒 60 帧，第 360 帧首次塌陷，以后每 300 帧再塌一圈，每次提前 180 帧广播。红色外环将在倒数结束时沉入岩浆，虚线内为下一圈。场地 76 × 76 格，石台半径由 34 格缩至 9 格，内庭永久保留。仅在最后一圈塌陷后连续 1800 帧双方均未掉血，判僵局平手。',
      '岩浆每帧扣 0.4 HP。冰面能凝固岩浆，地火消耗冰层。岩石中心入浆后变成可走的石桥，每 10 帧损失 1 耐久。冰或石桥能挡住普通岩浆。上一圈以外的暗红深浆仍每帧扣 0.15 HP。',
      `蓝方为 ${names[0]}，橙方为 ${names[1]}。基础生命 ${baseHP}，基础魔力 ${BASE}。两方速度上限为每秒 ${runSpeed} 格，恢复 ${regen} 点魔力。支持移动中连续施法。`,
      '头顶三条为生命、魔力、体力。每人每帧 100 点体力，和自己的造物共用。金色是施力，绿色是移动，灰色为空闲。全力施法时仍会滑行，冰上刹车更难。没有读条或冷却。',
      '施力越久耗魔越多。所有物体每帧最多靠力增速 2 格/秒，造物限速 40 格/秒。招式按钮标注建议预留的魔力。按 1 试用追焰，火球会自行修正方向，命中后可用球能低价推人。',
      '按 B 燃血，用 20 点生命换 10 点魔力。不能把魔力换成生命。燃血后至少保留 1 点生命。',
      '火球和冰球碰到角色时，施法程序可以当场花球能直击。每点球能换 2 HP 伤害，花掉的能量不能再铺地。按 6 试全额直击的炎爆，按 3 试半额直击的霜径，按 1 试直击后推人的追焰。',
      `地火和冰面最多持续 ${fieldSeconds} 秒。地火总伤害是释放能量的 ${damageMultiplier} 倍，前 ${hotTicks} 帧释放一半，离开即停止。冰晶飞行时留下星屑，火球带焰尾。青色冲击波表示推力方向，融合球带旋转光环。`,
      '庭院中原有的石障也能挡路、拦球。可以绕到侧翼，或者花魔力推动它们。金色耐久条耗尽后，石障会破碎。',
      '地火可伤双方，离开即停。冰面让转向、刹车变难。岩石能挡路、拦球，每次撞石伤害最多等于该岩石剩余耐久。冰火相遇抵消，同类球融合后各自保留程序和能量份额。',
      '点地面或按 WASD、方向键移动。按 Q 在脚下凝冰。按 4 向行进方向造岩搭桥，静止时朝向对手。按数字键或点按钮可组合施法。点地移动会绕开障碍，不会自动避开岩浆。底部可以切换自动镜头与全图镜头。空格暂停，左右键逐帧回放。',
      '「特效工坊」可以编辑法阵、弹体、命中、拖尾和图层时间。点「应用到对局」生效，保存战报时也会保留配置。想给 AI 使用，复制 Bot 代码到程序末尾，字典键要和 create 的 label 相同。',
      '角落特写可单独关闭。点喇叭可以听到出招音效。Astra 使用星弦声线喊出内置招名，自定义招名没有对应录音时保留题字。'
    ])panel.append(node('p',text));
    skills.forEach((s,i)=>panel.append(node('div',((i+1)%10)+' · '+s.name+'　'+s.info)));
    const credits=node('details',null,'credits');
    credits.append(node('summary','角色美术 · Meow AI Arena'),node('pre',Mages.credits));
    panel.append(credits);
    if(!training){
      const a=node('a','旧版演示','sunLink');a.href='arcane/web-play/release.html';panel.append(a);
    }
  }
  function report(){
    open('战斗记录');
    const f=current();
    for(const [i,s] of f.stats.entries()){
      panel.append(node('p',names[i]+'　创造 '+s.casts+' 次，释放 '+s.releases+' 次，受伤 '+fmt(s.received)+' HP，其中冰火直击 '+fmt(s.direct)+' HP，岩浆 '+fmt(s.lava)+' HP，本秒计算 '+s.used+'/120。'));
    }
    panel.append(node('p',live()?'本局结束后可以定位回放。':'选择任一记录回看当时的场面。'));
    for(const e of active.game.events.slice(0,f.count).reverse()){
      const row=button('',()=>{close(false);seek(e.tick)},'logrow');
      row.disabled=live();
      row.append(node('b',time(e.tick)),node('span',name(e.side)),node('span',e.text),node('small',costLabel(e)));
      panel.append(row);
    }
  }
  function exportReport(){
    const report=replay.report(series,rounds);
    report.appearance=looks(true);
    const link=node('a');link.download='Arcane-Compiler-0.1.9-'+Date.now()+'.json';
    link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
  }
  $('load').onclick=()=>{run(false);$('file').click()};
  $('file').onchange=async()=>{
    const file=$('file').files[0];$('file').value='';
    if(!file)return;
    try{
      if(file.size>1024*1024)throw Error('请使用游戏保存的战报');
      const data=JSON.parse(await file.text());
      if([1,2,3,4,5,6,7,8].includes(data?.version)){
        const old=['','0.1.0','0.1.2','0.1.3','0.1.4','0.1.5','0.1.6','0.1.7','0.1.8'][data.version];
        open('这是 '+old+' 版战报');
        const link=node('a','打开旧版游戏');
        link.href='arcane/game/archive/'+old+'.html';link.target='_blank';link.rel='noopener';
        panel.append(node('p','战斗规则已有调整，请在对应版本读取这份战报。'));
        if(!training)panel.append(link);
        return;
      }
      const saved=replay.restore(data,input);
      setLooks(data.appearance,true);
      series=saved.series;
      rounds.splice(0,rounds.length,...saved.rounds);
      const last=rounds.at(-1);
      select(last.human&&last.game.winner===null?rounds.length-1:0,true);
    }catch(e){
      open('读取失败');panel.append(node('p',e instanceof SyntaxError||e instanceof TypeError?'战报格式有误':e.message));
    }
  };
  async function setSound(on){
    try{
      audio??=new AudioContext();await audio.resume();
      await voices.enable(on,audio);sound=on;
      $('sound').setAttribute('aria-pressed',sound);$('sound').setAttribute('aria-label',sound?'关闭音效':'开启音效');
      return true;
    }catch{message('当前浏览器无法播放音频');return false}
  }
  $('sound').onclick=async()=>{if(await setSound(!sound)&&sound)voices.play('wind',false)};
  $('play').onclick=toggle;
  $('again').onclick=()=>{seek(0);run(true)};
  $('time').oninput=()=>seek(+$('time').value);
  $('speed').onclick=()=>{speed=speed===1?2:speed===2 ? .5 : 1;$('speed').textContent=speed+'×'};
  $('next').onclick=()=>{
    if(live())return rules();
    if(selected===1){
      if(frame!==active.game.tick)seek(active.game.tick);
      else setup(false,human());
    }else if(rounds[1])select(1,true);
    else{seek(active.game.tick);setup(true,human())}
  };
  $('feed').onclick=report;$('export').onclick=exportReport;
  $('manual').onclick=rules;$('change').onclick=()=>setup(false,!human());$('setup').onclick=()=>setup(false,human());
  $('close').onclick=()=>close();
  modal.oncancel=e=>{e.preventDefault();close()};
  const editor=makeWorkshop({node,button,stage,skills,options,modal,panel,open,close,saveLooks,paint,setSound});
  $('workshop').onclick=editor.show;
  $('cutin').onclick=()=>{
    options.cutin=!options.cutin;
    $('cutin').setAttribute('aria-pressed',String(options.cutin));
    saveLooks();paint();
  };
  $('fullscreen').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await $('arcane-sun').requestFullscreen()}
    catch{message('当前浏览器不支持全屏')}
  };
  $('camera').onclick=e=>{
    e.stopPropagation();options.follow=!options.follow;
    $('camera').setAttribute('aria-pressed',options.follow);
    $('camera').querySelector('span').textContent=options.follow?'自动镜头':'全图镜头';
    paint();
  };
  $('board').onclick=e=>{
    if(!live())return;
    const box=$('screen').getBoundingClientRect();
    const p=draw.cam.world((e.clientX-box.left)/box.width*draw.cam.W,(e.clientY-box.top)/box.height*draw.cam.H);
    const goal=clampPoint(p.x,p.y);
    if(current().rocks.some(o=>!o.bridge && ArcaneWorld.distance(o,goal)<o.r+current().actors[0].r)){
      message('这里有岩石，试试点它的另一侧');return;
    }
    destination=goal;
    if(!playing)run(true);
  };
  document.addEventListener('keydown',e=>{
    if(modal.open||e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.code==='Space'&&!e.target.matches('button:focus-visible,input')){e.preventDefault();if(!e.repeat)toggle();return}
    if(e.target.matches('input'))return;
    if(live()){
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.code)){
        keys.add(e.code);if(!playing)run(true);e.preventDefault();
      }
      if(!e.repeat&&e.code==='KeyB')queue({id:'blood'});
      if(!e.repeat&&e.code==='KeyQ')queue({id:'freeze'});
      if(!e.repeat&&/^Digit[0-9]$/.test(e.code))queue(skills[(Number(e.code.slice(-1))+9)%10]);
    }else if(['ArrowRight','ArrowLeft'].includes(e.code)){
      e.preventDefault();seek(frame+(e.code==='ArrowRight'?1:-1));
    }
  });
  document.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',()=>keys.clear());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)run(false)});
  start(defaultPoints,['orbit','hunt'],false);
  const at=new URLSearchParams(location.search).get('frame');
  if(at!==null&&/^\d+$/.test(at))seek(Number(at));
  else if(options.reduced)seek(Math.min(280,active.game.tick));
  if(training||new URLSearchParams(location.search).has('workshop'))editor.show();
  new ResizeObserver(()=>{if(active)paint()}).observe($('board'));
}
startGame();
