'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {cleanBook,cleanStyle,direction,styleFor,selectSounds}=require('./stage/effects.cjs');
const {camera,stateAt}=require('./stage/camera.cjs');
const assets=require('./stage/assets.cjs');
const {preview,html}=require('../workspace/training/preview.cjs');
const {editList}=require('../renderer/soundtrack.cjs');
const {combine}=require('../renderer/season.cjs');
const {gunzipSync}=require('node:zlib');
const entries={a:require('../workspace/examples/starweaver.cjs'),b:require('../workspace/examples/phoenix.cjs')};
const data=preview(entries);
const rounds=data.games.map((game,i)=>{
  const cast=data.meta.games[i].order.map(k=>data.meta.players[k]);
  return {game,cast,books:cast.map(p=>p.effects)};
});

test('外观字典仅拷贝合法的纯数据，不执行访问器，图层与强度有界',()=>{
  const layer={shape:'ring',phase:'flight',count:-1,radius:1e20,spin:-8,delay:200,duration:2};
  const style=cleanStyle({title:'  一二三四五六七八九十甲乙丙 ',get cutin(){throw Error('不应执行')},
    color:'#fff',accent:'#aB0123',length:49,scale:4,impact:'constructor',trail:'arc',core:()=>1,
    layers:[layer,{shape:'x',phase:'cast'},null,layer,layer],sound:'https://example.org',html:'<b>'});
  assert.deepEqual(style,{accent:'#aB0123',trail:'arc',scale:1.6,length:32,title:'一二三四五六七八九十甲乙',
    layers:[0,1].map(()=>({shape:'ring',phase:'flight',count:1,radius:6,spin:-2,delay:24,duration:6}))});
  const bad=JSON.parse('{"__proto__":{"x":2},"constructor":{},"prototype":{},"合法":{"scale":1}}');
  assert.deepEqual(Object.keys(cleanBook(bad)),['合法']);
  assert.equal(Object.keys(cleanBook(Object.fromEntries(Array.from({length:100},(_,i)=>[i,{}])))).length,48);
  assert.equal(cleanBook({'123456789012345678901':{}})['123456789012345678901'],undefined);
  assert.equal(cleanBook(null).__proto__,undefined);
  assert.equal(styleFor('焰环','fire',{},0).core,'wheel');
  assert.equal(styleFor('无配置','ice',{},1).core,'spear');
});

test('同名技能按归属区分，换边后轨迹、切入、命中层与配音都随角色',()=>{
  for(const [i,{game,cast,books}] of rounds.entries()){
    const plan=direction(game,books),first=plan.at(game.frames[18],18);
    assert.equal(first.visible[i].fx.title,'星弦回月');
    assert.equal(first.visible[1-i].fx.title,'赤日焚天');
    const orb=game.frames[18].orbs.find(o=>o.visual==='月轮');
    assert.equal(plan.object(orb).core,'wheel');
    assert.equal(plan.object(orb).layers.length,4);
    assert.equal(plan.object({...orb,merged:true}).core,'spear');
    const sameName=direction(game,[{'月轮':{title:'蓝'}},{'月轮':{title:'橙'}}]);
    assert.equal(sameName.object(orb).title,i?'橙':'蓝');
    const hit=game.events.find(e=>e.type==='damage'&&e.side===i);
    const q=plan.at(game.frames[hit.tick],hit.tick).recent.find(e=>e.type==='damage');
    assert.equal(q.fx.impact,'slash');
    assert.equal(q.fx.title,'星弦回月');
    const words=plan.sounds(-1,game.tick,cast).filter(e=>e.speech);
    assert.deepEqual(words.map(e=>e.sample),['星弦回月','雷光一闪','星弦回月','雷光一闪']);
    const seek=plan.at(game.frames[18],18);
    assert.deepEqual(seek,first);
    assert.deepEqual(seek,direction(game,books).at(game.frames[18],18));
  }
});

test('同帧连锁默认显示最贵的一招，招牌技可覆盖，两侧同时切入',()=>{
  const {game}=rounds[0],e=game.events.filter(e=>e.tick===1);
  const input={events:[{type:'create',tick:1,side:0,text:'前奏',cost:2},...e],
    frames:[game.frames[0],{...game.frames[1],count:e.length+1}]};
  const choose=books=>direction(input,books).at(input.frames[1],1);
  const standard=choose([{},{}]);
  assert.deepEqual(standard.visible.map(v=>v.fx.title),['月轮','日坠']);
  assert.equal(standard.recent.filter(q=>q.cast).length,2);
  const lead=choose([{前奏:{signature:true}},{日坠:{cutin:false}}]);
  assert.equal(lead.visible[0].fx.title,'前奏');
  assert.equal(lead.poses[0].cast,lead.visible[0]);
  assert.equal(lead.visible[1],null);
  assert.equal(lead.poses[1].cast.fx.title,'日坠');
});

test('多种同方弹体都在接触点时退回元素样式，不猜测命中者',()=>{
  const {game,books}=rounds[0],damage=game.events.find(e=>e.type==='damage');
  const t=damage.tick,frames=game.frames.slice(0,t+1),before=frames[t-1];
  const orb=before.orbs.find(o=>o.visual==='月轮');
  frames[t-1]={...before,orbs:[...before.orbs,{...orb,visualId:-1,visual:'另一招'}]};
  const plan=direction({frames,events:game.events},books);
  const hit=plan.at(frames[t],t).recent.find(e=>e.type==='damage');
  assert.equal(hit.fx.core,'spear');
  assert.deepEqual(hit.fx.layers,[]);
});

test('不同画幅中跟拍和全图的地面坐标可逆，补间不修改原帧',()=>{
  const {game}=rounds[0],snapshot=JSON.stringify(game.frames);
  for(const [w,h] of [[320,512],[390,488],[1440,620],[2300,860]]){
    for(let i=0;i<=game.tick;i+=5){
      const f=stateAt(game,i,.67);
      for(const follow of [true,false]){
        const cam=camera(game,f,w,h,follow);
        for(const actor of f.actors){
          const p=cam.project(actor),roundtrip=cam.world(p.x,p.y);
          assert.ok(p.x>0&&p.x<w&&p.y>0&&p.y<h);
          assert.ok(Math.hypot(actor.x-roundtrip.x,actor.y-roundtrip.y)<1e-9);
          if(follow)assert.ok(cam.project(actor,7).y>0);
        }
      }
    }
  }
  assert.equal(JSON.stringify(game.frames),snapshot);
});

test('声音有独立限流，跳帧和一次收集结果相同，未录招名不播放错误语音',()=>{
  const {game,cast,books}=rounds[0],plan=direction(game,books);
  const all=selectSounds(plan.sounds(-1,game.tick,cast),assets.sounds);
  const incremental=[],limits={};
  for(let t=0;t<game.tick+6;t+=6)
    incremental.push(...selectSounds(plan.sounds(t-6,Math.min(game.tick,t),cast),assets.sounds,limits));
  assert.deepEqual(incremental,all);
  assert.deepEqual(selectSounds([{tick:1,speech:true,sample:'新招'},{tick:1,sample:'hit'},
    {tick:2,sample:'hit'}],assets.sounds),[{tick:1,sample:'hit'}]);
  const {samples,tracks}=editList(data,30);
  assert.equal(samples,(11+(Math.ceil(data.games[0].tick/2)+Math.ceil(data.games[1].tick/2))/30)*24000);
  assert.equal(tracks.find(t=>t.n===1).offset,2*24000+800);
  assert.equal(tracks.filter(t=>t.n===1).length,8);
  assert.equal(Object.keys(assets.sounds[1].clips).length,15);
});

test('练习回放只携带裁判快照和展示信息，恶意招名不能提前闭合脚本',()=>{
  const payload='</script><b>';
  const original=data.meta.players.a;
  const copy={...data,meta:{...data.meta,players:{...data.meta.players,a:{...original,
    effects:{[payload]:{title:payload}}}}}};
  const page=html(copy);
  assert.ok(!page.includes(payload));
  assert.ok(!page.includes('const steer=[34'));
  assert.ok(!page.includes('/* voicebank */null'));
  assert.ok(!page.includes('/* stills */[]'));
  const saved=JSON.parse(page.match(/id="data">([^<]+)<\/script>/)[1]);
  assert.equal(saved.meta.players.a.effects[payload].title,payload);
});

test('循环赛按场解压，拒绝重复、缺场、混版或同名换角',()=>{
  const duel=(a,b)=>({meta:{version:'0.1.9',players:{a:{label:a,name:a},b:{label:b,name:b}},
    wins:{a:1,b:1}},games:[{tick:25},{tick:40}]});
  const ab=duel('甲','乙'),ac=duel('甲','丙'),bc=duel('乙','丙');
  const ses=combine([ab,ac,bc]);
  assert.equal(ses.players.length,3);
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(ses.matches[1].data,'base64'))),ac);
  assert.throws(()=>combine([ab,ac]),/完整/);
  assert.throws(()=>combine([ab,duel('乙','甲')]),/重复/);
  const variant=duel('甲','丁');variant.meta.version='0.1.8';
  assert.throws(()=>combine([ab,variant]),/版本/);
  const rename=duel('乙','丁');rename.meta.players.a.name='戊';
  assert.throws(()=>combine([ab,rename]),/角色/);
});
