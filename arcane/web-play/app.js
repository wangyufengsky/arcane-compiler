(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const { HZ, W, H, clamp } = ArcaneWorld;
  const { names, hues, render } = ArcaneView;
  const { palette, X, Y, S } = ArcaneArt;
  const { BASE, POINTS } = ArcaneMatch;
  const roster = [StarBot, EmberBot];
  const htmlIcon = id => '<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const label = (id, text = roster[id].name) => '<strong style="color:'+palette[id]+'">'+text+'</strong>';
  const version = (i,j) => roster[i].versions[j];
  const sec = t => (t/HZ).toFixed(2);
  const timestamp = s => '00:' + String(s).padStart(2,'0');
  const win = r => r.winner === -1 ? '平局' : roster[r.winner].name + '胜';
  const endLabel = n => n ? '下半场' : '上半场';
  let match = ArcaneMatch.start(roster), half = 0, lab = null, field = ArcaneLab.preset('pull');
  let tick = 0, playing = true, trails = true, lastTime = 0, fraction = 0;
  let suspended = false, duelTick = 0, duelPlaying = false, stacked = false;
  const current = () => lab || match.rounds[half];

  ArcaneScenery.sky($('sky'));
  ArcaneScenery.stage($('stage'));
  function team(i) {
    const bar = key => '<div class="meter '+key+'"><span>'+key.toUpperCase()+'</span>'+
      '<div class="track"><i id="'+key+'Bar'+i+'"></i></div><span class="number" id="'+key+i+'"></span></div>';
    return '<div class="team '+(i?'right':'')+'"><div class="avatar"><canvas width="144" height="144" id="avatar'+i+'"></canvas></div>'+
      '<div class="stats"><div class="playerName"><strong>'+roster[i].name+'</strong><span id="strategy'+i+'"></span>'+
      '<span class="bot">手写 Bot</span></div>'+bar('hp')+bar('mp')+'</div></div>';
  }
  $('hud').innerHTML = team(0)+'<div class="timer"><div id="period"></div><div id="clock"></div><div class="versus">VS</div></div>'+team(1);
  roster.forEach((_,i) => ArcaneArt.portrait($('avatar'+i),i));
  $('presets').innerHTML = Object.keys(names).map(k => '<button data-mode="'+k+'" style="--tone:'+hues[k]+'">'+htmlIcon(k)+names[k]+'</button>').join('');
  function range(el) {
    const value = (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min));
    el.style.setProperty('--progress', (100*value)+'%');
  }
  function setText(el,text) { if(el.textContent!==text) el.textContent=text; }
  function eventText(e) {
    switch (e.type) {
      case 'hit': return e.label + '命中 · −'+e.damage+' HP';
      case 'cancel': return '光弹相消 · −'+e.loss+' 能量';
      case 'exchange': return e.debit+' '+e.from.toUpperCase()+' → '+e.credit+(e.from==='hp'?' MP':' HP');
      case 'split': case 'merge': return (e.type==='split'?'光弹分裂':'光弹融合')+' · −'+e.loss+' 能量';
      default: return '施放'+e.label+' · −'+e.cost+' MP';
    }
  }
  const listed = e => !['wall','expire','enter','exit'].includes(e.type);
  const escapeText = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const eventLine = e => (e.type==='cancel' ? '双方' : label(e.owner))+'　'+escapeText(eventText(e));
  function effectText(f) {
    if (f.kind==='friction') return '松手制动 ×'+f.power+(f.power>1?'，光弹也会减速':'');
    if (f.kind==='inertia') return '转向与受力响应 ÷'+f.power;
    return (f.kind==='pull'?'向心':'离心')+'加速度 '+f.power+' m/s²';
  }
  function showEffects(frame) {
    const key = frame.fields.map(f=>f.id+f.kind).join(',');
    if ($('active').dataset.last !== key) {
      $('active').innerHTML=frame.fields.map(f =>
        '<button data-field="'+f.id+'" style="--tone:'+hues[f.kind]+'" title="查看范围和费用">'+
          htmlIcon(f.kind)+names[f.kind]+'<b></b></button>').join('') || '暂无';
      $('active').dataset.last=key;
    }
    frame.fields.forEach((f,i)=>setText($('active').children[i].lastElementChild,
      (Math.ceil((f.end-tick)*10/HZ)/10).toFixed(1)+'s'));
    let i=frame.eventCount-1;
    while(i>=0 && !listed(current().events[i])) i--;
    const event = current().events[i];
    const text = event ? eventLine(event) : '双方就位';
    if ($('flash').dataset.last!==text) {
      $('flash').innerHTML=text; $('flash').dataset.last=text;
    }
  }
  function draw() {
    const r=current(), frame=r.frames[tick];
    render($('live'),r,tick,trails);
    $('timeline').max=r.end;
    $('timeline').value=tick;
    range($('timeline'));
    const readout=lab?sec(tick)+'s':timestamp(Math.floor(tick/HZ));
    const total=lab?sec(r.end)+'s':timestamp(Math.ceil(r.end/HZ));
    if ($('readout').dataset.last!==readout+total) {
      $('readout').innerHTML='<b>'+readout+'</b> / '+total;
      $('readout').dataset.last=readout+total;
    }
    $('endBar').hidden=!!lab || tick!==r.end;
    if(lab) return;
    setText($('period'),endLabel(half));
    setText($('clock'),timestamp(Math.ceil((ArcaneMatch.SECONDS*HZ-tick)/HZ)));
    for (const p of frame.players){
      setText($('strategy'+p.id),version(p.id,r.versions[p.id]).name);
      for (const key of ['hp','mp']){
        const max=p['max'+key.toUpperCase()], value=p[key], el=$(key+p.id);
        if(el.dataset.last!==value+'/'+max){
          el.innerHTML='<b>'+value+'</b>/'+max;
          el.dataset.last=value+'/'+max;
          $(key+'Bar'+p.id).style.transform='scaleX('+value/max+')';
        }
      }
    }
    showEffects(frame);
    if(tick===r.end){
      setText($('endText'),endLabel(half)+'结束 · '+win(r));
      $('advance').innerHTML=(half?'查看对比':'进入中场')+htmlIcon('chev');
    }
  }
  function setPlaying(next) {
    playing=next;
    lastTime=0; fraction=0;
    $('toggle').setAttribute('aria-label',playing?'暂停':tick===current().end?'重播':'继续');
    $('toggle').innerHTML=htmlIcon(playing?'pause':'play');
  }
  function seek(to, play=false) {
    tick=clamp(Math.round(to),0,current().end);
    setPlaying(play && tick<current().end);draw();
  }
  function toggle() {
    if(playing) setPlaying(false);
    else seek(tick===current().end?0:tick,true);
  }
  function animate(now) {
    if(playing && !$('modal').open && !document.hidden) {
      const dt=lastTime ? Math.min(0.2,(now-lastTime)/1000) : 0;
      lastTime=now;
      fraction+=dt*HZ*Number($('speed').value);
      const steps=Math.floor(fraction);
      if(steps>0){
        fraction-=steps;
        tick=Math.min(current().end,tick+steps);
        if(tick===current().end) setPlaying(false);
        draw();
      }
    }
    requestAnimationFrame(animate);
  }
  function mode() {
    $('hud').hidden=$('info').hidden=$('half').hidden=$('trails').hidden=!!lab;
    $('labHead').hidden=$('labInfo').hidden=$('stack').hidden=!lab;
    $('duelTab').setAttribute('aria-pressed',String(!lab));
    $('labTab').setAttribute('aria-pressed',String(!!lab));
    $('restart').title=lab?'恢复当前实验的预设':'按原加点从上半场重开';
    $('restart').querySelector('span').textContent=lab?'重置':'重开';
    $('restart').setAttribute('aria-label',lab?'重置实验':'重开');
    $('half').innerHTML=(half?'回到中场':'中场调整')+htmlIcon('chev');
    document.body.classList.toggle('lab',!!lab);
  }
  function playHalf(index,at=0,auto=true) {
    lab=null;half=index;mode();seek(at,auto);
  }
  function updateLab(auto=true) {
    lab=ArcaneLab.run(field,stacked);
    const {kind,power,r,ticks}=field;
    mode();
    for(const b of $('presets').children) b.setAttribute('aria-pressed',String(b.dataset.mode===kind));
    $('experiment').textContent=lab.walk?'向右移动，1.5 秒转向上，2.2 秒松手':'沿水平方向发射，试着让光弹命中烬羽';
    const extra=ArcaneLab.layer(field);
    const counter=lab.walk ? (extra.kind==='inertia'?'高惯性':'低摩擦') : names[extra.kind];
    const same=stacked && !lab.walk && extra.power===power;
    $('hint').textContent='拖动场地圆心 · '+(same?'等强引力和斥力相消，光弹沿直线飞行':effectText(field));
    $('stack').style.setProperty('--tone',hues[extra.kind]);
    $('stack').setAttribute('aria-pressed',String(stacked));
    $('stack').innerHTML=htmlIcon(extra.kind)+(stacked?'移除':'叠加')+counter;
    $('stack').title='同一范围和时长 · '+effectText(extra);
    $('radius').value=r;
    const [min,max]= {pull:[1,40],push:[1,40],friction:[.1,4],inertia:[.2,8]}[kind];
    Object.assign($('power'),{min,max,step:max>=10?1:.1,value:power});
    $('duration').value=ticks/HZ;
    for(const id of ['radius','power','duration'])range($(id));
    $('radiusVal').textContent=r.toFixed(1)+' m';
    $('powerVal').textContent=lab.walk?'×'+power:power+' m/s²';
    $('durationVal').textContent=(ticks/HZ).toFixed(1)+' s';
    const result=lab.walk?'终点相差 '+lab.deviation.toFixed(2)+' m':lab.hit?'落空 → 命中':'落空 → 落空';
    $('outcome').textContent=result+' · 场地 '+lab.cost+' MP';
    seek(auto?0:lab.end,auto);
  }
  $('labTab').onclick=()=>{
    if(!lab) { duelTick=tick; duelPlaying=playing; updateLab(); }
  };
  $('duelTab').onclick=()=>{ if(lab)playHalf(half,duelTick,duelPlaying); };
  $('presets').onclick=e=>{
    const button=e.target.closest('button');
    if(button) { stacked=false;field=ArcaneLab.preset(button.dataset.mode);updateLab(); }
  };
  $('stack').onclick=()=>{stacked=!stacked;updateLab();};
  for (const id of ['radius','power','duration']) {
    $(id).oninput=()=>{
      field.r=Number($('radius').value);field.power=Number($('power').value);
      field.ticks=Math.round(HZ*Number($('duration').value));updateLab(false);
    };
    $(id).onchange=()=>seek(0,true);
  }
  function place(e) {
    const box=$('live').getBoundingClientRect();
    field.x=clamp(((e.clientX-box.left)*1344/box.width-X)/S,0,W);
    field.y=clamp(((e.clientY-box.top)*620/box.height-Y)/S,0,H);
    updateLab(false);
  }
  $('live').onpointerdown=e=>{
    if(!lab || !e.isPrimary) return;
    $('live').setPointerCapture(e.pointerId); place(e);
  };
  $('live').onpointermove=e=>{ if(lab && $('live').hasPointerCapture(e.pointerId)) place(e); };
  $('live').onpointerup=e=>{
    if(lab && $('live').hasPointerCapture(e.pointerId)){
      $('live').releasePointerCapture(e.pointerId);seek(0,true);
    }
  };
  $('toggle').onclick=toggle;
  $('timeline').oninput=e=>seek(Number(e.target.value));
  $('step').onclick=()=>seek(tick+1);
  $('restart').onclick=()=>{
    if(lab){stacked=false;field=ArcaneLab.preset(field.kind);updateLab();}
    else {match.restart();playHalf(0);}
  };
  $('trails').onclick=()=>{trails=!trails;$('trails').setAttribute('aria-pressed',String(trails));draw();};
  document.addEventListener('visibilitychange',()=>lastTime=0);
  document.addEventListener('keydown',e=>{
    if($('modal').open || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('select'))return;
    if(e.code==='Space' && !e.target.matches('button:focus-visible')) { e.preventDefault();toggle(); }
    if(['ArrowLeft','ArrowRight'].includes(e.key) && !e.target.matches('input')){
      e.preventDefault();seek(tick+(e.key==='ArrowLeft'?-1:1));
    }
  });

  function modal(title,body) {
    if(!$('modal').open) suspended=playing;
    setPlaying(false);
    $('dialogTitle').textContent=title;
    $('dialogBody').innerHTML=body;
    $('modal').showModal();$('modal').scrollTop=0;
  }
  function close(resume=true) {
    $('modal').close();setPlaying(resume && suspended);
  }
  $('closeModal').onclick=()=>close();
  $('modal').oncancel=e=>{e.preventDefault();close();};
  $('modal').onclick=e=>{
    const b=$('modal').getBoundingClientRect();
    if(e.target===$('modal') && (e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))close();
  };
  $('rules').onclick=()=>modal('规则手册',
    '<p>两位选手都是本地手写 Bot。每场两局，各 24 秒。生命归零即败，超时比较剩余生命比例，相同比例为平局。按两局胜场数定总胜负。</p>'+
    '<h3>场地对双方都有效</h3><p>平面没有默认重力，基础移速均为 3.6 米/秒。引力拉近，斥力推开。摩擦改变松手后的滑行，高摩擦也会减慢光弹。惯性影响转向和受力响应。点击场下的效果可看详情。</p>'+
    '<h3>光弹与资源</h3><p>光弹触碰对手后，剩余能量转为伤害。敌方光弹相遇会相互抵消。每秒恢复 5 MP。20 HP 可换 10 MP，20 MP 可换 10 HP。</p>'+
    '<h3>中场与回看</h3><p>双方各分配 60 点，开赛后锁定。中场可换策略，下半场满状态从原点再战。拖动时间轴或点战斗记录回看，空格暂停，左右方向键逐帧。重开保留加点，恢复初版策略。</p>'+
    '<h3>物理实验室</h3><p>拖动圆心或调节参数。白色虚线表示普通轨迹，蓝线表示同样指令施法后的轨迹。切回现场会恢复原来的播放位置。</p>');
  $('builds').onclick=()=>{
    const points=match.builds.map(b=>b.hp);
    modal('加点设置','<p>基础各 80 点。拖动增加 HP，剩余点数分给 MP。新对局开赛后锁定，中场只能换策略。</p>'+
      roster.map((bot,i)=>'<div class="row">'+label(i)+'<span id="allocation'+i+'"></span>'+
        '<input type="range" min="0" max="'+POINTS+'" value="'+points[i]+'" id="allocationInput'+i+'" aria-label="'+bot.name+' 生命加点"></div>').join('')+
      '<div class="dialogFoot"><button id="defaults">恢复默认</button><button class="primary" id="newMatch">锁定并开始新对局</button></div>');
    function refresh() {
      points.forEach((hp,i)=>{
        $('allocation'+i).textContent='HP '+(BASE+hp)+'  (+'+hp+')　MP '+(BASE+POINTS-hp)+'  (+'+(POINTS-hp)+')';
        const slider=$('allocationInput'+i);
        slider.value=hp; range(slider);
        slider.oninput=()=>{points[i]=Number(slider.value);refresh();};
      });
    }
    refresh();
    $('defaults').onclick=()=>{points.splice(0,2,...ArcaneMatch.defaultPoints);refresh();};
    $('newMatch').onclick=()=>{close(false);match=ArcaneMatch.start(roster,points);playHalf(0);};
  };
  function table(rounds) {
    return '<table><thead><tr><th>选手</th><th>策略</th><th>命中</th><th>伤害</th><th>剩余 HP</th></tr></thead><tbody>'+
      rounds.map((r,n)=>r.final.map((p,i)=>'<tr><td>'+(rounds.length>1?(n?'下 · ':'上 · '):'')+label(i)+'</td><td>'+version(i,r.versions[i]).name+'</td><td>'+p.hits+'</td><td>'+p.damage+'</td><td>'+p.hp+'/'+p.maxHP+'</td></tr>').join('')).join('')+'</tbody></table>';
  }
  function intermission() {
    const first=match.rounds[0];
    const selected=match.rounds[1]?.versions || [1,0];
    modal('中场调整 · 上半场'+win(first),table([first])+
      '<p>下半场从相同起点、满 HP 和 MP 开始。先只换星弦的策略，观察预判与高惯性对命中的影响。</p>'+
      roster.map((bot,i)=>{
        const b=match.builds[i];
        return '<div class="row">'+label(i)+'<span>已锁定　HP '+b.maxHP+' · MP '+b.maxMP+'</span>'+
          '<div class="choice">'+bot.versions.map((v,j)=>'<label><input type="radio" name="bot'+i+'" value="'+j+'" '+(selected[i]===j?'checked':'')+'>'+(j?'新版':'初版')+' · '+v.name+'</label>').join('')+
          '<small id="desc'+i+'"></small></div></div>';
      }).join('')+
      '<div class="dialogFoot"><button id="rewatch">回看上半场</button><button id="continue" class="primary">开始下半场</button></div>');
    const choices=()=>roster.map((_,i)=>Number(document.querySelector('input[name="bot'+i+'"]:checked').value));
    const describe=()=>choices().forEach((v,i)=>$('desc'+i).textContent=version(i,v).description);
    describe();
    document.querySelectorAll('.choice input').forEach(el=>el.onchange=describe);
    $('rewatch').onclick=()=>{close(false);playHalf(0);};
    $('continue').onclick=()=>{match.halftime(choices());close(false);playHalf(1);};
  }
  function results() {
    const totals=roster.map((_,i)=>match.rounds.filter(r=>r.winner===i).length);
    const outcome=totals[0]===totals[1]?'平局':roster[totals[0]>totals[1]?0:1].name+'胜';
    modal('赛后对比 · '+outcome+'　'+totals.join(' ∶ '),'<p>同一角色、相同加点。两局只改变了所选策略。</p>'+table(match.rounds)+
      '<div class="dialogFoot"><button id="first">回看上半场</button><button id="last">回看下半场</button><button id="reprogram" class="primary">再试中场调整</button></div>');
    $('first').onclick=()=>{close(false);playHalf(0);};
    $('last').onclick=()=>{close(false);playHalf(1);};
    $('reprogram').onclick=intermission;
  }
  $('advance').onclick=()=>half?results():intermission();
  $('half').onclick=intermission;
  $('history').onclick=()=>{
    const events=current().events.slice(0,current().frames[tick].eventCount).filter(listed).reverse();
    modal(endLabel(half)+' · 战斗记录','<p>'+(events.length?'已播放到 '+sec(tick)+' 秒。点击记录停在事件结算帧。':'开局后会在这里记录施法、接触和转化。')+'</p>'+
      events.map(e=>'<button class="logLine" data-tick="'+(e.tick+1)+'"><time>'+sec(e.tick+1)+'s</time>'+eventLine(e)+htmlIcon('chev')+'</button>').join(''));
    document.querySelectorAll('.logLine').forEach(el=>el.onclick=()=>{close(false);seek(Number(el.dataset.tick));});
  };
  $('active').onclick=e=>{
    const el=e.target.closest('[data-field]');
    if(!el)return;
    const f=current().frames[tick].fields.find(item=>item.id===Number(el.dataset.field));
    if(!f)return;
    modal(f.label+' · '+names[f.kind],'<p>'+label(f.owner)+' 施放，覆盖区内双方都会受影响。'+effectText(f)+'。</p>'+
      '<div class="row">中心坐标（米）<b>('+f.x.toFixed(2)+', '+f.y.toFixed(2)+')</b></div>'+
      '<div class="row">半径 / 消耗<b>'+f.r+' m / '+f.cost+' MP</b></div>'+
      '<div class="row">持续时间 / 剩余<b>'+sec(f.end-f.start)+' s / '+sec(f.end-tick)+' s</b></div>');
  };
  playHalf(0);
  if(location.hash==='#lab')$('labTab').click();
  requestAnimationFrame(animate);
})();
