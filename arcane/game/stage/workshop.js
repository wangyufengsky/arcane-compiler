// 工坊使用独立、可逐帧定位的样片；预览绝不推进后台对局。
function effectSample(side,label,kind){
  const frames=[],events=[];
  const origin=side?52:24,sign=side?-1:1,impact={x:origin+sign*27,y:38};
  const travels=kind!=='push'&&kind!=='blood';
  for(let tick=0;tick<=156;tick++){
    const actors=[{x:24,y:38},{x:52,y:38}].map(a=>({...a,hp:80,vx:0,vy:0}));
    if(tick===8)events.push({tick,side,type:travels?'create':kind==='blood'?'exchange':'push',text:label,
      point:kind==='push'?actors[label==='疾行'?side:1-side]:undefined,angle:side?Math.PI:0});
    if(kind==='push'&&tick>=8){
      const target=actors[label==='疾行'?side:1-side],k=Math.min((tick-8)/43,1);
      const step=label==='疾行'?13:3;
      target.x+=sign*step*k*(2-k);
      target.vx=sign*step*2.8*(1-k);
    }
    if(tick===84&&travels){
      if(kind==='rock')events.push({tick,side:1-side,type:'impact',text:'撞石受伤',loss:9});
      else events.push({tick,side,type:'damage',kind,victim:1-side,point:impact,loss:16});
    }
    const k=(tick-8)/76;
    const o={kind,visual:label,visualId:1,portion:side?[0,12]:[12,0],
      x:origin+27*sign*k,y:38-Math.sin(Math.PI*k)*3,vx:sign*21,vy:-Math.cos(Math.PI*k)*7,
      radius:1,r:1.45,hp:30,maxHP:30};
    const show=travels&&tick>=8&&tick<84;
    frames.push({tick,count:events.length,actors,stage:{stage:2,radius:24,deepRadius:29,at:-55},
      orbs:show&&kind!=='rock'?[o]:[],rocks:show&&kind==='rock'?[o]:[],zones:[]});
  }
  return {frames,events};
}
function makeWorkshop({node,button,stage,skills,options,modal,panel,open,close,saveLooks,paint,setSound}){
  const {cleanBook,cleanStyle,choices,styleFor,kindOf,cleanText,soundOf}=require('./effects.cjs');
  const labels=[...skills.map(s=>s.name),'凝冰','燃血','推开对手'];
  let raf;
  const dispose=()=>{cancelAnimationFrame(raf);options.voices.stop()};
  function show(){
    open('特效工坊');
    modal.classList.add('editing');
    const draft=options.books.map(cleanBook);
    const full=()=>!Object.hasOwn(draft[side],label)&&Object.keys(draft[side]).length>=48;
    const snapshot=()=>full()?draft[side]:{...draft[side],[label]:cleanStyle(fx)};
    function sampleBooks(){
      books=draft.slice();
      // 演示用的生命转换在裁判里固定叫「燃血」。只在这段样片里把它映射回当前草稿。
      if(previewKind.value==='blood'&&label!=='燃血')books[side]={'燃血':cleanStyle(fx)};
    }
    let side=0,label=labels[0],fx,playing=!options.reduced,last=0,t=8,game,books,changed=false;
    const wrap=node('div',null,'atelier'),scene=node('div',null,'studioScene'),tools=node('div',null,'palette');
    const canvas=node('canvas');canvas.width=1000;canvas.height=506;
    canvas.setAttribute('aria-label','特效试放，使用示例弹道与命中');
    const head=node('div',null,'studioHead'),actions=node('div',null,'editActions');
    const status=node('div',null,'studioStatus');status.setAttribute('role','status');
    const row=(cls='editRow')=>node('div',null,cls);
    function field(key,title,el){
      const l=node('label',title);
      el.id='fx-'+key;el.setAttribute('aria-label',title);
      l.append(el);return l;
    }
    function select(values,value,fn){
      const el=node('select');
      for(const [k,s] of Object.entries(values))el.append(new Option(s,k));
      el.value=value;
      el.onchange=()=>fn(el.value);
      return el;
    }
    function num(a,b,step,v,fn){
      const el=node('input');el.type='range';el.min=a;el.max=b;el.step=step;el.value=v;
      el.oninput=()=>fn(Number(el.value));
      return el;
    }
    function range(key,title,a,b,step,obj){
      const out=node('b',obj[key]),label=field(key,title,num(a,b,step,obj[key],v=>{
        obj[key]=v;out.textContent=v;update();
      }));
      label.className='range';label.append(out);return label;
    }
    const choose=select({'0':options.cast[0].name+' · 蓝方','1':options.cast[1].name+' · 橙方'},0,v=>{side=Number(v);reset()});
    const pick=select({},'',v=>{label=v;reset()});
    const add=node('input');add.type='text';add.placeholder='Bot 的 label';add.maxLength=20;add.setAttribute('aria-label','自定义技能名');
    const create=button('添加',()=>{
      const name=cleanText(add.value,20);
      if(!name||!Object.hasOwn(cleanBook({[name]:{}}),name)){status.textContent='请输入有效的技能名';return}
      if(!draft[side][name]&&Object.keys(draft[side]).length>=48){status.textContent='每名选手最多保存 48 个技能外观';return}
      draft[side][name]??={};label=name;add.value='';reset();update();
    });
    create.id='addSkill';
    head.append(field('side','角色',choose),field('label','技能',pick),add,create);
    const timebar=row('sampleTime'),stamp=node('output'),toggle=button('暂停',()=>{playing=!playing;last=0;refresh()});
    const scrub=num(0,156,1,0,v=>{playing=false;t=v;refresh()});
    scrub.id='fx-scrub';scrub.setAttribute('aria-label','预览帧');
    toggle.id='fx-play';
    timebar.append(toggle,scrub,stamp);
    const jump=row('sampleMarks');
    const locate=v=>{playing=false;t=v;refresh()};
    for(const [name,frame] of [['起手',17],['飞行',53],['命中',88]])jump.append(button(name,()=>locate(frame)));
    const previewKind=select({fire:'火球',ice:'冰球',rock:'岩石',push:'施力',blood:'燃血'},'fire',v=>reset(v));
    const audition=button('试听喊招',async()=>{
      if(await setSound(true)){
        if(modal.open&&options.voices.has(options.cast[side],fx.title))options.voices.play(fx.title);
      }else status.textContent='当前浏览器不支持音频播放';
    });
    audition.id='fx-listen';audition.title='开启对局声音，试听当前招式';
    jump.append(field('kind','演示',previewKind),audition,node('span','60 帧 / 秒'));
    // 图层条用与实际绘制相同的绝对时间。点击任一条直接定位到其动画中段。
    const lanes=row('lanes');
    function timing(){
      audition.disabled=!options.voices.has(options.cast[side],fx.title);
      audition.textContent=audition.disabled?'暂无配音':'试听喊招';
      const travel=!['push','blood'].includes(previewKind.value);
      jump.children[1].disabled=jump.children[2].disabled=!travel;
      lanes.replaceChildren();
      for(const layer of fx.layers){
        const track=button(choices.phase[layer.phase]+' · '+choices.shape[layer.shape],()=>locate(b+Math.floor(layer.duration*.5)));
        const first=layer.phase==='impact'&&travel?84:8,b=first+layer.delay;
        const cycle=layer.delay+layer.duration;
        const flight=layer.phase==='flight';
        track.disabled=flight&&!travel;
        track.title=track.disabled?'此动作没有飞行阶段':'从第 '+b+' 帧开始，持续 '+layer.duration+' 帧';
        const line=row('lane');line.style.color=layer.color||fx.accent;
        if(!track.disabled)for(let n=b;n<156;n+=cycle){
          const length=Math.min(layer.duration,(flight?84:156)-n);
          if(length<=0)break;
          const bar=node('i');bar.style.left=n/156*100+'%';bar.style.width=length/156*100+'%';line.append(bar);
          if(!flight)break;
        }
        track.append(line);lanes.append(track);
      }
    }
    const details=node('details'),summary=node('summary','Bot 代码与 JSON');
    const code=node('textarea');code.id='fx-json';code.spellcheck=false;code.setAttribute('aria-label','技能特效 JSON');
    const io=row();
    const copy=button('复制 Bot 代码',async()=>{
      const value='module.exports.ai = '+JSON.stringify(options.cast[side].id)+';\nmodule.exports.effects = '+JSON.stringify(snapshot(),null,2)+';';
      try{await navigator.clipboard.writeText(value);status.textContent='已复制，粘贴到 bot.cjs 最后即可'}
      catch{
        const tmp=node('textarea');tmp.value=value;details.append(tmp);tmp.select();
        if(document.execCommand('copy')){tmp.remove();status.textContent='已复制 Bot 代码'}
        else status.textContent='已选中代码，可手动复制';
      }
    });
    copy.id='copyFx';
    const apply=button('载入 JSON',()=>{
      try{
        if(code.value.length>100000)throw Error();
        const raw=JSON.parse(code.value);
        if(!raw||Array.isArray(raw)||typeof raw!=='object')throw Error();
        const book=cleanBook(raw);
        if(Object.keys(raw).length&&!Object.keys(book).length)throw Error();
        draft[side]=book;label=Object.keys(book)[0]||labels[0];reset();changed=true;
        status.textContent=JSON.stringify(raw)===JSON.stringify(book)?'已载入，应用后生效':'已载入，已按允许的字段和数值范围整理';
      }catch{status.textContent='请输入以技能名为键的 JSON 对象，保留原设置'}
    });
    apply.id='importFx';
    const download=button('导出 JSON',()=>{
      const a=node('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));
      a.download='arcane-effects-'+(side?'amber':'blue')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    });
    io.append(apply,download,copy);
    details.append(summary,node('p','JSON 包含该选手的特效。载入会替换草稿。复制 Bot 代码会带上 AI 身份，请粘贴到导出语句之后。'),code,io);
    const resetOne=button('恢复该招默认',()=>{
      delete draft[side][label];reset();changed=true;status.textContent='已恢复这一招，应用后生效';
    });
    resetOne.id='resetFx';
    const save=button('应用到对局',()=>{
      options.books=draft.map(cleanBook);
      const ok=saveLooks();close();paint();
      if(!ok)console.warn('外观已应用到本局，当前浏览器不支持持久保存。');
    },'confirm');
    save.id='saveFx';
    actions.append(resetOne,save);
    scene.append(head,canvas,timebar,jump,lanes,details,status);wrap.append(scene,tools);panel.append(wrap,actions);
    function refresh(){
      stage.render(canvas,game,Math.floor(t),t%1,{cast:options.cast,books,reduced:options.reduced,sampleShot:true});
      if(lanes.childElementCount)lanes.style.setProperty('--cursor',Math.min(100,t/156*100)+'%');
      stamp.textContent=Math.floor(t)+' / 156';
      scrub.value=Math.floor(t);
      toggle.textContent=playing?'暂停':'播放';
    }
    function loop(now){
      if(playing&&!document.hidden){
        if(last)t=(t+Math.min(100,now-last)*.06)%157;
        refresh();
      }
      last=now;
      raf=requestAnimationFrame(loop);
    }
    function update(){
      if(full())return;
      const style=cleanStyle(fx);
      if(!style.title)style.title=cleanText(label,12);
      draft[side][label]=style;changed=true;
      sampleBooks();code.value=JSON.stringify(snapshot(),null,2);
      status.textContent='已修改草稿 · 应用后会随战报保存';timing();refresh();
    }
    function reset(kind){
      const items=Array.from(new Set([...labels,...Object.keys(draft[side])]));
      if(!items.includes(label))label=items[0];
      pick.replaceChildren(...items.map(n=>new Option(n,n)));pick.value=label;
      kind=kind||kindOf(label);
      previewKind.value=kind;
      fx=styleFor(label,kind,draft[side],side);
      fx.layers=fx.layers.map(l=>({...l}));
      sampleBooks();game=effectSample(side,label,kind);
      t=playing?8:17;last=0;code.value=JSON.stringify(snapshot(),null,2);
      status.textContent=changed?'草稿尚未应用':'编辑只改变外观，战斗和伤害照常结算';
      resetOne.disabled=full();
      if(full())status.textContent='已保存 48 招。请先选中已有外观并恢复默认，再编辑新招。';
      populate();timing();refresh();
    }
    function populate(){
      tools.replaceChildren();
      const title=node('input');title.type='text';title.maxLength=12;title.value=fx.title;
      title.oninput=()=>{fx.title=title.value;update()};
      const on=node('input');on.type='checkbox';on.checked=fx.cutin;on.onchange=()=>{fx.cutin=on.checked;update()};
      const signature=node('input');signature.type='checkbox';signature.checked=fx.signature;
      signature.onchange=()=>{fx.signature=signature.checked;update()};
      const top=row();top.append(field('title','招式名',title),field('cutin','特写',on),field('signature','招牌技',signature));
      tools.append(top);
      const colors=row();
      for(const [key,name] of [['color','主色'],['accent','亮色']]){
        const input=node('input');input.type='color';input.value=fx[key];input.oninput=()=>{fx[key]=input.value;update()};
        if(key==='accent')input.oninput=()=>{
          fx.accent=input.value;
          fx.layers.forEach((l,i)=>{if(!l.color)tools.querySelector('#fx-tint-'+i).value=fx.accent});
          update();
        };
        colors.append(field(key,name,input));
      }
      tools.append(colors);
      const forms=row('shapeGrid');
      for(const [key,name] of [['cast','法阵'],['core','弹体'],['trail','拖尾'],['impact','爆发']]){
        const el=select(choices[key],fx[key],v=>{fx[key]=v;update()});
        el.disabled=(key==='core'&&previewKind.value==='rock')||(key!=='cast'&&['push','blood'].includes(previewKind.value));
        forms.append(field(key,name,el));
      }
      const sounds=row();
      const listen=button('试听音效',async()=>{
        if(await setSound(true))options.voices.play(soundOf(fx,previewKind.value),false);
      });
      listen.id='fx-audition';listen.disabled=fx.sound==='none';
      sounds.append(field('sound','音效',select(choices.sound,fx.sound,v=>{fx.sound=v;listen.disabled=v==='none';update()})),listen);
      tools.append(forms,sounds,range('length','拖尾帧数',4,32,1,fx),range('scale','视觉大小',.7,1.6,.05,fx));
      const layers=row('layerHead'),plus=button('＋ 添加图层',()=>{
        fx.layers.push({shape:'star',phase:'cast',delay:0,duration:28,radius:4.8,spin:.45,count:7});
        populate();update();tools.lastElementChild.scrollIntoView({block:'nearest'});
      });
      plus.disabled=fx.layers.length>=4;plus.id='addLayer';
      layers.append(node('strong','附加图层  '+fx.layers.length+' / 4'),plus);tools.append(layers);
      fx.layers.forEach((l,i)=>{
        const box=row('layer'),header=row();
        header.append(select(choices.phase,l.phase,v=>{l.phase=v;update()}),select(choices.shape,l.shape,v=>{l.shape=v;update()}),
          button('移除',()=>{fx.layers.splice(i,1);populate();update()}));
        header.children[0].setAttribute('aria-label','触发阶段');header.children[1].setAttribute('aria-label','形状');
        const swatch=node('input');swatch.type='color';swatch.value=l.color||fx.accent;
        const inherit=button('跟随亮色',()=>{delete l.color;swatch.value=fx.accent;inherit.disabled=true;update()});
        inherit.disabled=!l.color;
        swatch.oninput=()=>{l.color=swatch.value;inherit.disabled=false;update()};
        const color=row();color.append(field('tint-'+i,'图层色',swatch),inherit);
        box.append(header,color);
        for(const [key,name,a,b,step] of [['count','数量',1,16,1],['radius','半径',.3,6,.1],['spin','旋转圈数',-2,2,.05],['delay','延后帧数',0,24,1],['duration','持续帧数',6,42,1]]){
          const el=range(key,name,a,b,step,l);el.querySelector('input').id+='-'+i;box.append(el);
        }
        tools.append(box);
      });
      if(full())for(const el of tools.querySelectorAll('input,select,button'))el.disabled=true;
    }
    reset();raf=requestAnimationFrame(loop);
  }
  return {show,dispose};
}
