// 选人预览使用实战绘制器。只改变阵容草稿，按「开赛」后才写回。
function lineup({node,button,stage,options,configs,panel,half}){
  const {portrait,team}=stage.cinema;
  const grid=node('div',null,'teams'),choices=node('div',null,'roster');
  const tip=node('div',null,'rosterTitle'),sides=['蓝方','橙方'];
  const start=performance.now();
  let active=0,raf,last=0;
  const cards=configs.map(({section,skin,select,range},i)=>{
    const banner=button('',()=>target(i),'banner'),face=node('canvas'),model=node('canvas');
    const title=node('span',null,'identity'),name=node('strong'),family=node('em');
    const badge=node('span',sides[i],'teamBadge');
    face.width=512;face.height=337;
    model.width=380;model.height=358;
    face.className='bust';model.className='miniature';
    title.append(name,family);
    banner.append(face,model,title,badge);
    section.style.setProperty('--team',team[i]);
    banner.disabled=half;
    section.prepend(banner);
    grid.append(section);
    const c=model.getContext('2d');
    let hero,began;
    function animate(now){
      const t=options.reduced?0:(now-start)*.06;
      const turn=i?-1:1,dx=turn*(22+7*Math.sin(t*.043));
      const p={x:0,y:0,hp:1,vx:0,vy:0},other={...p,x:dx};
      const pose={};
      if(!options.reduced&&now-began<480)pose.cast={tick:t-(now-began)*.06,fx:{cast:'halo'}};
      c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,model.width,model.height);
      c.translate(190,316);
      const gleam=c.createRadialGradient(0,0,0,0,0,154);
      gleam.addColorStop(0,hero.gem+'9a');gleam.addColorStop(1,hero.gem+'00');
      c.save();c.scale(1,.24);c.fillStyle=gleam;c.fillRect(-156,-156,312,312);
      for(const r of [98,116]){
        c.beginPath();c.arc(0,0,r,0,Math.PI*2);
        c.lineWidth=4;c.strokeStyle=r===98?'#ffffe3b3':hero.gem+'99';c.stroke();
      }
      c.restore();stage.sprite(c,hero,i,t,p,other,pose,15.9);
    }
    function show(enter){
      hero=half?options.cast[i]:Mages.saved(skin.value,i);
      began=enter?performance.now():-Infinity;
      section.style.setProperty('--gem',hero.gem);
      name.textContent=hero.name;family.textContent=hero.family;
      banner.setAttribute('aria-label',sides[i]+' · '+hero.name+(half?'':' · 更换选手'));
      select.setAttribute('aria-label',hero.name+'战术');
      range.setAttribute('aria-label',hero.name+'生命加点');
      portrait(face.getContext('2d'),hero,0,0,face.width,face.height,!!i);
      animate(performance.now());
    }
    skin.onchange=()=>{show(true);target(i)};
    show(false);
    return {animate,banner,section,skin};
  });
  panel.append(grid);
  if(!half){
    choices.setAttribute('role','group');
    for(const h of Mages.cast){
      const tile=button('',()=>{
        const {skin}=cards[active];skin.value=h.id;skin.onchange();
      },'candidate');
      tile.dataset.ai=h.id;tile.title=h.name+' · '+h.family;
      const face=node('canvas');face.width=156;face.height=162;
      portrait(face.getContext('2d'),h,0,0,face.width,face.height);
      tile.append(face,node('span',h.name));choices.append(tile);
    }
    panel.append(tip,choices);
    target(0);
  }
  function target(i){
    active=i;
    const label='为'+sides[i]+'选择 AI';
    choices.setAttribute('aria-label',label);
    choices.style.setProperty('--team',team[i]);
    tip.replaceChildren(node('strong',label),node('span','点上方角色切换阵营'));
    tip.style.setProperty('--team',team[i]);
    cards.forEach(({banner,section},k)=>{
      banner.setAttribute('aria-pressed',i===k);
      section.classList.toggle('picked',i===k);
    });
    for(const tile of choices.children){
      tile.setAttribute('aria-pressed',tile.dataset.ai===cards[i].skin.value);
      tile.classList.toggle('opponent',tile.dataset.ai===cards[1-i].skin.value);
      tile.style.setProperty('--other',team[1-i]);
    }
  }
  function loop(now){
    if(!document.hidden&&now-last>=32){for(const card of cards)card.animate(now);last=now}
    raf=requestAnimationFrame(loop);
  }
  if(!options.reduced)raf=requestAnimationFrame(loop);
  return ()=>cancelAnimationFrame(raf);
}
