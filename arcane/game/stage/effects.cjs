// Bot 提供的特效数据。白名单复制，不传给战斗模拟，也不向渲染器传递函数。
'use strict';
const {resolve}=require('./identities.cjs');
const choices={
  cast:{seal:'星轨法阵',wings:'双翼展开',halo:'日冕',fracture:'地裂'},
  core:{comet:'彗核',spear:'棱晶',wheel:'轮刃',nova:'烈日',bolt:'雷矢'},
  trail:{ribbon:'流光',fork:'双螺旋',arc:'闪电',dust:'星尘'},
  impact:{shatter:'晶裂',bloom:'焰花',slash:'十字斩',wave:'震荡波'},
  sound:{auto:'跟随元素',wind:'破风',blast:'爆燃',glass:'碎冰',stone:'落石',none:'静音'},
  shape:{star:'星芒',shard:'碎晶',arc:'弧刃',ring:'光环',spark:'火花'},
  phase:{cast:'起手',flight:'飞行',impact:'命中'}
};
const palettes={
  fire:['#ff5225','#ffcb46'],ice:['#1c9aff','#6bffff'],rock:['#dd873c','#ffe6a5'],
  blood:['#e41d6b','#ff91a1'],push:['#20d9ba','#adffde']
};
const base={
  fire:['wings','comet','ribbon','bloom'],ice:['seal','spear','fork','shatter'],
  rock:['fracture','nova','dust','wave'],blood:['halo','wheel','arc','slash'],push:['halo','bolt','arc','wave']
};
const art={
  '追焰':{core:'comet',trail:'fork',impact:'slash'},
  '连焰':{core:'bolt',trail:'dust'},
  '霜径':{trail:'arc',color:'#2d78fc'},
  '炎爆':{cast:'halo',core:'nova',length:24,scale:1.22,impact:'bloom',accent:'#fff376'},
  '焰环':{cast:'seal',core:'wheel',color:'#ed294e',accent:'#ffbd42',impact:'wave'},
  '地雷':{cast:'fracture',core:'wheel',impact:'bloom'},
  '火径':{core:'bolt',trail:'arc',impact:'shatter'},
  '滚岩':{trail:'ribbon'},'凝冰':{cast:'halo',impact:'wave'}
};
const limit=(n,a,b,def)=>Number.isFinite(n)?Math.min(b,Math.max(a,n)):def;
const own=(o,key)=>o && Object.hasOwn(o,key);
const tint=v=>typeof v==='string' && /^#[0-9a-fA-F]{6}$/.test(v);
const plain=v=>v && typeof v==='object' && !Array.isArray(v);
// 外观声明只读自有数据属性。计算属性既不参与自检，也不会在复验时被调用。
function fields(o,keys){
  const out=Object.create(null);
  for(const key of keys)out[key]=Object.getOwnPropertyDescriptor(o,key)?.value;
  return out;
}
const cleanText=(s,n)=>typeof s==='string'?Array.from(s.slice(0,2*n).replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g,'').trim()).slice(0,n).join(''):'';
function cleanLayer(raw){
  if(!plain(raw))return null;
  raw=fields(raw,['phase','shape','delay','duration','count','radius','spin','color']);
  const phase=raw.phase,shape=raw.shape;
  if(typeof phase!=='string'||!own(choices.phase,phase)||typeof shape!=='string'||!own(choices.shape,shape))return null;
  const layer={phase,shape,delay:Math.round(limit(raw.delay,0,24,0)),duration:Math.round(limit(raw.duration,6,42,24)),
    count:Math.round(limit(raw.count,1,16,6)),radius:limit(raw.radius,.3,6,3),spin:limit(raw.spin,-2,2,.3)};
  if(tint(raw.color))layer.color=raw.color;
  return layer;
}
function cleanStyle(raw){
  const out={};
  if(!plain(raw))return out;
  raw=fields(raw,['cast','core','trail','impact','sound','color','accent','title','cutin','signature','scale','length','layers']);
  for(const key of ['cast','core','trail','impact','sound']){
    const value=raw[key];
    if(typeof value==='string'&&own(choices[key],value))out[key]=value;
  }
  for(const key of ['color','accent'])if(tint(raw[key]))out[key]=raw[key];
  const title=cleanText(raw.title,12);
  if(title)out.title=title;
  if(typeof raw.cutin==='boolean')out.cutin=raw.cutin;
  if(typeof raw.signature==='boolean')out.signature=raw.signature;
  if(Number.isFinite(raw.scale))out.scale=limit(raw.scale,.7,1.6,1);
  if(Number.isFinite(raw.length))out.length=Math.round(limit(raw.length,4,32,16));
  if(Array.isArray(raw.layers)){
    out.layers=[];
    for(let i=0;i<Math.min(4,raw.layers.length);i++){
      const layer=cleanLayer(Object.getOwnPropertyDescriptor(raw.layers,i)?.value);
      if(layer)out.layers.push(layer);
    }
  }
  return out;
}
function cleanBook(book){
  const out=Object.create(null);
  if(!plain(book))return out;
  for(const key of Object.keys(book).slice(0,48)){
    if(!key||key.length>20||key!==cleanText(key,20)||['__proto__','prototype','constructor'].includes(key))continue;
    const desc=Object.getOwnPropertyDescriptor(book,key);
    if(desc?.value && plain(desc.value))out[key]=cleanStyle(desc.value);
  }
  return out;
}
const blue={
  '焰环':{color:'#7841ff',accent:'#ff89e3',trail:'fork',layers:[{shape:'star',phase:'flight',delay:0,duration:31,count:4,radius:2.45,spin:1}]},
  '火径':{color:'#8435ff',accent:'#ffc7fc'},
  '追焰':{color:'#bb27f3',accent:'#ff9dce',trail:'arc'},
  '炎爆':{color:'#a445ff',accent:'#ffbf87'},
  '地雷':{color:'#9960ff',accent:'#ffc994'}
};
function styleFor(label,kind,book,side){
  if(!own(base,kind))kind='fire';
  const [cast,core,trail,impact]=base[kind], [color,accent]=palettes[kind];
  return {title:cleanText(label,12)||'施法',cast,core,trail,impact,color,accent,length:18,scale:1,cutin:true,signature:false,sound:'auto',layers:[],
    ...(own(art,label)?art[label]:{}),...(side===0&&own(blue,label)?blue[label]:{}),...(own(book,label)?book[label]:{})};
}
function kindOf(label){
  if(/冰|霜|雪|寒/.test(label))return 'ice';
  if(/岩|石/.test(label))return 'rock';
  if(label==='燃血')return 'blood';
  if(label==='疾行'||label==='推开对手')return 'push';
  return 'fire';
}
function soundOf(fx,kind){
  if(fx.sound!=='auto')return fx.sound;
  return kind==='ice'?'glass':kind==='rock'?'stone':kind==='fire'?'blast':'wind';
}
function selectSounds(events,bank,limits={}){
  return events.filter(e=>{
    const clips=bank[e.speech?1:0].clips;
    if(!own(clips,e.sample))return false;
    const channel=e.speech?'speech':e.sample==='hit'?'hit':'spell';
    if(e.tick<(limits[channel]??0))return false;
    limits[channel]=e.tick+(e.speech?Math.floor(clips[e.sample][1]*60):9);
    return true;
  });
}
// 按席位累积可见的宣告。每个 tick 只取一招，两个席位互不抢占。
// 从事件流重建，不依赖前一幅画面或墙钟；手动局只增量接收已结算事件。
function direction(game,books){
  const cues=[],calls=[[],[]],primary=[new Map(),new Map()],rocks=new Map(),profiles=[new Map(),new Map()];
  let count=0;
  function lookup(side,label,kind){
    const cache=profiles[side],key=kind+'|'+label;
    if(!cache.has(key))cache.set(key,styleFor(label,kind,books[side],side));
    return cache.get(key);
  }
  function update(end){
    while(count<end){
      const idx=count++,e=game.events[idx],{side,tick,type}=e;
      if(side!==0&&side!==1)continue;
      const frame=game.frames[tick],prior=game.frames[tick-1];
      const creation=type==='create',blood=type==='exchange',push=type==='push'&&e.text!=='命中施力';
      if(!creation&&!blood&&!push&&!['damage','field','impact'].includes(type))continue;
      let label=blood?'燃血':e.text, kind=kindOf(label), target=null;
      if(type==='impact'){
        const actor=frame.actors[side];
        const near=(prior?.rocks||[]).filter(o=>Math.hypot(o.x-actor.x,o.y-actor.y)<=o.r+(actor.r||1)+.91);
        const rock=near.length===1?near[0]:null;
        const fx=lookup(rocks.get(rock?.visualId)??side,rock?.visual||'','rock');
        cues[idx]={side,tick,type,fx,kind:'rock',point:actor,loss:e.loss};
        continue;
      }else if(creation){
        const stone=frame.rocks.find(r=>r.visual===label&&!rocks.has(r.visualId)&&!prior?.rocks.some(p=>p.visualId===r.visualId));
        if(stone){kind='rock';target=stone;rocks.set(stone.visualId,side)}
        else{
          target=frame.orbs.find(o=>o.visual===label&&o.portion?.[side]>0&&!prior?.orbs.some(p=>p.visualId===o.visualId));
          if(target)kind=target.kind;
          else if(frame.zones.length)kind=game.events.slice(idx+1,frame.count).find(a=>a.type==='field'&&a.side===side)?.at?.kind||kind;
        }
      }else if(type==='damage'||type==='field'){
        // 旧裁判的伤害事件不带弹体 ID。仅在接触点附近有唯一一种同方技能时沿用其外观。
        const at=e.point||e.at;
        kind=e.kind||e.at?.kind||kind;
        const near=(prior?.orbs||[]).filter(o=>o.kind===kind&&o.portion?.[side]>0&&at&&
          Math.hypot(o.x-at.x,o.y-at.y)<=o.radius+.72);
        const labels=new Set(near.map(o=>o.visual));
        label=labels.size===1&&!near.some(o=>o.merged)?near[0].visual:'';
        if(!near.length){
          const local=game.events.slice(prior?.count||0,idx).filter(a=>a.side===side&&a.type==='create');
          if(local.length===1)label=local[0].text;
        }
      }
      const fx=lookup(side,label||'',kind);
      const cue={side,tick,type,fx,kind,point:e.point||e.at||target||frame.actors[side],angle:e.angle,
        loss:e.loss,cast:creation||blood||push};
      cues[idx]=cue;
      if(!cue.cast)continue;
      cue.facing=Math.sign(frame.actors[1-side].x-frame.actors[side].x)||(side?-1:1);
      // 同帧连锁常见于「中继 → 发射」。优先展示指定招牌技，再看实际消耗。
      cue.rank=(fx.signature?10000:0)+(creation?1000+(e.cost||0):blood?500:0);
      const prev=primary[side].get(tick);
      if(!prev||prev.rank<cue.rank)primary[side].set(tick,cue);
      if(!fx.cutin)continue;
      const row=calls[side],last=row.at(-1);
      if(last?.tick===tick){
        if(last.rank<cue.rank)row[row.length-1]=cue;
      }else if(!last||tick-last.tick>=84||((e.cost>=48||blood||fx.signature)&&tick-last.tick>=58))row.push(cue);
    }
  }
  function object(o){
    const side=o.kind==='rock'?rocks.get(o.visualId):o.portion?.[1]>0?1:0;
    return lookup(side??0,o.merged?'':o.visual||'',o.kind);
  }
  function at(frame,t){
    update(frame.count);
    const recent=[],poses=[{},{}],visible=[null,null];
    for(let i=frame.count-1;i>=0;i--){
      const e=game.events[i],age=t-e.tick;
      if(age>=68)break;
      const q=cues[i];
      if(q?.cast&&primary[e.side].get(e.tick)!==q)continue;
      if(q?.cast&&age<32)poses[e.side].cast??=q;
      if(age<24&&(e.type==='damage'||e.type==='impact'))poses[e.victim??e.side].hit??=e.tick;
      if(recent.length<40&&(q||e.point))recent.push(q||e);
    }
    for(let i=0;i<2;i++){
      const row=calls[i];
      // 拖动回看时二分确定最后一次宣告。
      let a=0,b=row.length;
      while(a<b){const mid=(a+b)>>>1;if(row[mid].tick<=t)a=mid+1;else b=mid}
      if(a&&t-row[a-1].tick<63)visible[i]=row[a-1];
    }
    return {recent,poses,visible};
  }
  // (from, to] 的音频事件，跳帧不漏播，也不需要逐帧重演。
  function sounds(from,to,cast){
    const frame=game.frames[Math.floor(to)];
    update(frame.count);
    const list=[];
    for(let i=frame.count-1;i>=0&&game.events[i].tick>from;i--){
      const q=cues[i];if(!q)continue;
      const {side,tick,fx,kind}=q;
      if(q.cast&&primary[side].get(tick)===q&&fx.sound!=='none')
        list.push({tick,sample:soundOf(fx,kind)});
      if((q.type==='impact'||q.type==='damage')&&fx.sound!=='none')list.push({tick,sample:'hit'});
    }
    for(let side=0;side<2;side++){
      if(resolve(cast[side])!=='astra')continue;
      const row=calls[side];
      let lo=0,hi=row.length;
      while(lo<hi){const k=(lo+hi)>>>1;if(row[k].tick<=from)lo=k+1;else hi=k}
      while(lo<row.length&&row[lo].tick<=to){
        const q=row[lo++];list.push({tick:q.tick,sample:q.fx.title,speech:true});
      }
    }
    return list.sort((a,b)=>a.tick-b.tick);
  }
  return {object,at,sounds};
}
module.exports={choices,styleFor,cleanStyle,cleanBook,kindOf,direction,cleanText,soundOf,selectSounds};
