function mount(root,inline){
  const {spells,simulate}=require('./scenes.cjs');
  const el=Object.fromEntries([...root.querySelectorAll('[data-el]')].map(e=>[e.dataset.el,e]));
  const hints={
    ring:'绕行施力，沿圆周留下地火',chain:'匀速飞行，等间隔释放',road:'沿飞行轨迹逐段铺火',slide:'沿路结冰，观察刹停距离',
    mine:'在中央刹停，靠近才触发',blast:'到达烬羽的位置再释放',clash:'交叠的冰与火等量抵消',share:'融合后各自释放己方份额'
  };
  glyph(el.book,'book');
  el.old.hidden=inline;
  const draw=courtyard(), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let preset,data,frame=0,playing=false,first=true,speed=1,last=0,rest=0,request=0,watch=0;
  let sound=null,enabled=false;
  function tone(hz,volume=.022,duration=.18){
    if(!sound || !enabled || sound.state!=='running')return;
    const osc=sound.createOscillator(),gain=sound.createGain(),now=sound.currentTime;
    osc.type='triangle';osc.frequency.value=hz;
    gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(volume,now+.013);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(gain);gain.connect(sound.destination);osc.start(now);osc.stop(now+duration+.02);
  }
  const seconds=n=>(n/60).toFixed(2);
  const fmt=n=>Number(n.toFixed(1));
  function paintRange(input){
    input.style.setProperty('--pct',100*(+input.value-input.min)/(input.max-input.min)+'%');
  }
  function drawFrame(n){
    frame=Math.max(0,Math.min(n,data.maxTick));
    const f=data.frames[frame],b=f.actors[1];
    draw(el.canvas,data,frame,preset.id);
    el.hp.textContent=String(Math.ceil(b.hp));
    el.life.style.width=b.hp+'%';
    el.rival.style.left=(50+(b.x/60*100-50)*(root.clientWidth<=640?1.19:1))+'%';
    el.rival.style.bottom=(59.5-(b.y-13.6)*8/216*100)+'%';
    el.time.value=frame;paintRange(el.time);
    el.clock.textContent=seconds(frame)+' / '+seconds(data.maxTick)+'s';
    el.energy.textContent=fmt(f.energy)+' / '+data.initial;
    el.meter.setAttribute('aria-valuenow',f.energy);
    el.fill.style.width=(f.energy/data.initial*100)+'%';
    el.fill.style.background=preset.id==='slide'?'#258cbd':'#f09c38';
    el.count.textContent='已释放 '+f.count+' 次';
    const o=f.orbs[0];
    el.ledger.textContent=preset.id==='share' && o?.merged?'星弦 '+fmt(o.portion[0])+' · 烬羽 '+fmt(o.portion[1]):
      '已释放 '+fmt(f.released)+' · 总质量 '+fmt(f.energy/5);
    if(!el.guide.hidden){
      const velocity=o?fmt(Math.hypot(o.vx,o.vy)):0;
      el.stats.textContent='星弦已用 '+fmt(f.spent)+' MP　球速 '+velocity+' 格/秒　烬羽损失 '+fmt(100-b.hp)+' HP'+
        (preset.id==='slide'?'　额外滑行 '+fmt(f.baseline-b.x)+' 格':'')+(f.cancelled?'　空中抵消 '+f.cancelled+' 点':'');
    }
  }
  function activity(active){
    playing=active;
    el.play.classList.toggle('sun-on',playing);
    el.playtxt.textContent=playing?'暂停':first?'演示':frame===data.maxTick?'重播':'播放';
    cancelAnimationFrame(request);
    if(active){last=performance.now();rest=0;request=requestAnimationFrame(animate)}
  }
  function animate(now){
    if(!playing)return;
    rest+=Math.min(100,Math.max(0,now-last))*.06*speed;last=now;
    const steps=Math.floor(rest);
    if(steps){
      rest-=steps;
      const old=data.frames[frame].count;
      drawFrame(frame+steps);
      const count=data.frames[frame].count;
      if(count>old)tone((data.events[count-1].kind==='ice'?660:330)*[1,1.25,1.5,2,1.5][(count-1)%5]);
      if(frame===data.maxTick){activity(false);return}
    }
    request=requestAnimationFrame(animate);
  }
  function save(){
    if(!inline || !window.openai?.setWidgetState)return;
    window.openai.setWidgetState({modelContent:{spell:preset.name,amount:+el.amount.value,interval:seconds(+el.gap.value)},
      privateContent:{id:preset.id,frame,speed,amount:+el.amount.value,gap:+el.gap.value,guide:!el.guide.hidden}})?.catch(()=>{});
  }
  function seek(t){first=false;drawFrame(t);activity(false);save()}
  function launch(){
    first=false;drawFrame(0);activity(true);tone(440);save();
  }
  function toggle(){
    if(first || frame===data.maxTick)return launch();
    activity(!playing);save();
  }
  function rebuild(){
    data=simulate(preset.id,+el.amount.value,+el.gap.value);
    el.time.max=data.maxTick;
    el.meter.setAttribute('aria-valuemax',data.initial);
    el.anum.textContent=el.amount.value+' 点';
    el.gnum.textContent=seconds(el.gap.value)+' s';
    el.formula.textContent='release(球, '+el.amount.value+')  ·  '+
      (preset.id==='share'?'烬羽在 '+seconds(+el.gap.value)+' 秒后释放 20 点':preset.id==='clash'?'冰球延迟 '+seconds(+el.gap.value)+' 秒发射':'每隔 '+seconds(+el.gap.value)+' 秒尝试释放，余量不足时只释放余量');
    paintRange(el.amount);paintRange(el.gap);
    el.log.replaceChildren();el.ticks.replaceChildren();
    for(const e of data.events){
      const mark=document.createElement('i');
      mark.style.left=100*e.tick/data.maxTick+'%';
      if(e.kind==='ice')mark.style.background='#329ac2';
      el.ticks.append(mark);
      const button=document.createElement('button');
      button.textContent=seconds(e.tick)+'s · '+(e.kind==='ice'?'冰':'火')+' '+e.amount;
      button.dataset.kind=e.kind;
      button.onclick=()=>{seek(e.tick);el.canvas.scrollIntoView({block:'nearest'})};
      el.log.append(button);
    }
    drawFrame(frame);
  }
  function choose(s,autoplay,settings={}){
    cancelAnimationFrame(watch);
    preset=s;
    for(const button of el.spells.children) button.setAttribute('aria-pressed',button.dataset.spell===s.id);
    el.title.textContent=s.name;el.info.textContent=s.info;
    el.desc.textContent=hints[s.id];
    const pair=['share','clash'].includes(s.id);
    el.alabel.textContent=s.id==='share'?'星弦释放':'每次释放';
    el.glabel.textContent=s.id==='share'?'双方间隔':s.id==='clash'?'冰球延迟':'释放间隔';
    el.amount.setAttribute('aria-label',el.alabel.textContent);el.gap.setAttribute('aria-label',el.glabel.textContent);
    el.amount.max=s.id==='share'?30:50;
    el.amount.value=settings.amount??s.amount;
    el.gap.min=pair?30:3;el.gap.max=pair?150:72;el.gap.value=settings.gap??s.gap;
    el.speed.textContent=speed+'×';
    el.canvas.setAttribute('aria-label','像素庭院演示 · '+s.name+'，'+hints[s.id]);
    frame=settings.frame??s.focus;
    rebuild();
    first=settings.frame==null;
    if(autoplay && !reduced)launch();else activity(false);
    el.status.textContent='当前招式 '+s.name;
  }
  for(const s of spells){
    const b=document.createElement('button'),icon=document.createElement('canvas');
    icon.width=icon.height=32;icon.setAttribute('aria-hidden','true');
    glyph(icon,s.id);
    b.dataset.spell=s.id;b.append(icon,document.createTextNode(s.name));
    b.onclick=()=>{choose(s,true);save()};
    el.spells.append(b);
  }
  function guide(open){
    el.guide.hidden=!open;el.manual.setAttribute('aria-expanded',open);
    if(open)drawFrame(frame);
  }
  el.manual.onclick=()=>{
    guide(el.guide.hidden);
    if(!el.guide.hidden && !inline)el.guide.scrollIntoView({behavior:reduced?'instant':'smooth',block:'nearest'});
    save();
  };
  el.close.onclick=()=>{guide(false);el.manual.focus();save()};
  el.play.onclick=toggle;el.replay.onclick=launch;
  el.speed.onclick=()=>{
    const rates=[1,0.5,0.25,2];
    speed=rates[(rates.indexOf(speed)+1)%rates.length];
    el.speed.textContent=speed+'×';save();
  };
  el.time.oninput=()=>seek(+el.time.value);
  for(const input of [el.amount,el.gap]){
    input.oninput=()=>{
      activity(false);first=true;cancelAnimationFrame(watch);
      watch=requestAnimationFrame(()=>{rebuild();activity(false);save()});
    };
    input.onchange=()=>{cancelAnimationFrame(watch);rebuild();activity(false);save()};
  }
  el.reset.onclick=()=>{choose(preset,false);save()};
  el.sound.onclick=async()=>{
    try{
      if(!sound)sound=new AudioContext();
      if(sound.state==='suspended')await sound.resume();
      enabled=!enabled;
      el.sound.setAttribute('aria-pressed',enabled);
      el.sound.setAttribute('aria-label',enabled?'关闭音效':'开启音效');
      el.soundtxt.textContent=enabled?'音效开':'音效关';tone(660);
    }catch{el.sound.disabled=true;el.soundtxt.textContent='无音效'}
  };
  function keys(e){
    if(e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,button,a'))return;
    if(e.code==='Space')toggle();
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')seek(frame+(e.key==='ArrowLeft'?-1:1));
    else return;
    e.preventDefault();
  }
  (inline?root:document).addEventListener('keydown',keys);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)activity(false)});
  new ResizeObserver(()=>drawFrame(frame)).observe(root);
  function restore(state){
    const ui=state?.privateContent;
    const s=spells.find(x=>x.id===ui?.id);
    const safe=s&&Number.isInteger(ui.frame)&&Number.isInteger(ui.amount)&&Number.isInteger(ui.gap);
    speed=safe&&[.25,.5,1,2].includes(ui.speed)?ui.speed:1;
    choose(s||spells[0],false,safe?ui:{});
    guide(Boolean(ui?.guide));
  }
  restore(inline?window.openai?.widgetState:null);
  if(inline)window.addEventListener('openai:set_globals',e=>{
    if(e.detail?.globals?.widgetState)restore(e.detail.globals.widgetState);
  });
}
