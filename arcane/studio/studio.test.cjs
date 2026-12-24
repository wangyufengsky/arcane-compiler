'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {rules,runWorker,hash,play,checkRoster}=require('./contest.cjs');
const {ticket,produce,files}=require('./producer.cjs');
const {scan,collect,roundRobin}=require('./cli.cjs');
const {facts}=require('./report.cjs');
const examples=['triggers','stamina'].map(n=>fs.readFileSync(path.join(__dirname,'../workspace/examples',n+'.cjs'),'utf8'));
test('同一份 Bot 增删表现声明，冻结裁判的两局事件和每一帧逐字节一致',()=>rules(ref=>{
  const sources=['starweaver','phoenix'].map(n=>fs.readFileSync(path.join(__dirname,'../workspace/examples',n+'.cjs'),'utf8'));
  for(const pair of [sources,sources.slice().reverse()]){
    const styled=runWorker(ref,pair);
    const plain=runWorker(ref,pair.map(s=>s+'\ndelete module.exports.effects; delete module.exports.ai;'));
    assert.ok(styled.roster.every(p=>Object.keys(p.effects).length===2));
    assert.deepEqual(styled.roster.map(r=>r.ai),pair===sources?['astra','opus']:['opus','astra']);
    assert.ok(plain.roster.every(p=>!p.effects&&!p.ai));
    assert.equal(hash(JSON.stringify(styled.game)),hash(JSON.stringify(plain.game)));
    assert.deepEqual(styled.game.events.filter(e=>e.type==='error'),[]);
  }
}));
function storage(t){
  const tmp=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'arcane-pair-'));
  t.after(()=>tmp.remove());
  const inbox=path.join(tmp.path,'inbox'),out=path.join(tmp.path,'output');
  const folder=path.join(inbox,'测试换边');
  fs.mkdirSync(folder,{recursive:true});
  return {inbox,out,folder,age:0,log(){}};
}
test('分开到达、未写完、重名与不受支持的收件都不启动比赛',t=>{
  const opts=storage(t),root=opts.folder;
  const put=(name,s)=>fs.writeFileSync(path.join(root,name),s);
  put('a.cjs',examples[0]);assert.equal(scan(opts)[0].status,'waiting');
  put('B.cjs',examples[1]);assert.equal(collect(root,60000),null);
  assert.equal(collect(root,0).official,false);
  fs.mkdirSync(path.join(root,'a'));put('a/bot.cjs',examples[0]);
  assert.equal(scan(opts)[0].status,'error');
  put('Neon.cjs',examples[1]);assert.throws(()=>collect(root,0));
  assert.throws(()=>ticket({id:'../out',sources:examples}));
  assert.equal(fs.existsSync(opts.out),false);
});
test('按身份而非复制顺序给两个 bot.cjs 排座，复赛固定角色和加点',t=>{
  const {folder,out}=storage(t);
  for(const [i,name] of ['Astra','Neon'].entries()){
    fs.mkdirSync(path.join(folder,name));
    fs.writeFileSync(path.join(folder,name,'bot.cjs'),examples[1-i]);
  }
  const job=collect(folder,0);
  assert.equal(job.official,true);assert.deepEqual(job.sources,examples);
  assert.throws(()=>play(job,out),/Neon.*角色/);
  assert.equal(fs.existsSync(path.join(out,'results.json')),false);
});
test('指定版本使用各自的裁判，新版收件可按身份安排 DSF 的双人对局',t=>{
  const {folder}=storage(t);
  fs.writeFileSync(path.join(folder,'DSF.cjs'),examples[1]);
  fs.writeFileSync(path.join(folder,'Astra.cjs'),examples[0]);
  const job=collect(folder,0);
  assert.deepEqual(job.teams,['astra','dsf']);
  assert.deepEqual(job.sources,examples);
  assert.equal(job.version,'0.1.9');
  const old=ticket({id:'v0.1.8-复赛',sources:examples,official:true});
  assert.equal(old.version,'0.1.8');
  assert.notEqual(old.referee,job.referee);
  assert.throws(()=>ticket({id:'v0.1.99-测试',sources:examples}),/未登记/);
  for(const {version} of [old,job])rules(ref=>{
    assert.ok(fs.readFileSync(path.join(ref,'PROMPT.txt'),'utf8').includes('v'+version));
  },version);
  fs.writeFileSync(path.join(folder,'Neon.cjs'),examples[0]);
  assert.throws(()=>collect(folder,0),/混合/);
});
test('Sol 和氢分别登记，首次自检后锁定角色名和加点，支持原角色更新战术',t=>{
  const {folder,out}=storage(t);
  fs.writeFileSync(path.join(folder,'氢.cjs'),examples[1]+"\nmodule.exports.ai='opus';");
  fs.mkdirSync(path.join(folder,'Sol'));
  fs.writeFileSync(path.join(folder,'Sol/bot.cjs'),examples[0]);
  const job=collect(folder,0);
  assert.deepEqual(job.teams,['sol','氢']);
  assert.equal(job.official,true);
  assert.notEqual(job.digest,ticket({...job,teams:['neon','astra']}).digest);
  const registry=path.join(out,'.roster');
  const meta=play(job,path.join(out,'results'),registry);
  assert.deepEqual([meta.players.a.label,meta.players.b.label],['Sol','氢']);
  assert.deepEqual([meta.players.a.ai,meta.players.b.ai],['sol','gemini_s']);
  assert.deepEqual(meta.games.map(g=>g.order),[['a','b'],['b','a']]);
  const roster=[meta.players.a,meta.players.b].map(({name,hp})=>({name,hp}));
  assert.doesNotThrow(()=>checkRoster(job.teams,roster,job.version,registry));
  assert.throws(()=>checkRoster(job.teams,[{...roster[0],hp:0},roster[1]],job.version,registry),/Sol.*角色/);
  assert.throws(()=>checkRoster(job.teams,[roster[0],{...roster[1],name:'换人'}],job.version,registry),/氢.*角色/);
  assert.throws(()=>checkRoster(job.teams,roster,'0.1.8',registry),/未登记/);
});
test('六人循环赛等齐六份再开始，十五组无重复，每人五个对手，整轮锁定同一版交卷',t=>{
  const opts=storage(t);
  const root=path.join(opts.inbox,'v0.1.9-循环赛');
  fs.renameSync(opts.folder,root);
  const labels=['氢','Sol','Astra','DSF','Neon','Opus'];
  for(const tag of labels.slice(0,-1))fs.writeFileSync(path.join(root,tag+'.cjs'),tag);
  assert.equal(scan(opts)[0].status,'waiting');
  assert.equal(fs.existsSync(opts.out),false);
  fs.writeFileSync(path.join(root,'Opus.cjs'),'Opus');
  const jobs=roundRobin(root,0);
  assert.equal(jobs.length,15);
  assert.equal(new Set(jobs.map(j=>j.id)).size,15);
  assert.equal(new Set(jobs.map(j=>[...j.teams].sort().join('/'))).size,15);
  for(const label of labels)assert.equal(jobs.filter(j=>j.sources.includes(label)).length,5);
  for(const j of jobs){
    assert.equal(j.version,'0.1.9');
    assert.deepEqual(j.teams,j.sources.map(s=>s.toLowerCase()));
  }
  fs.appendFileSync(path.join(root,'氢.cjs'),'改稿');
  assert.notEqual(roundRobin(root,0)[0].digest,jobs[0].digest);
  fs.writeFileSync(path.join(root,'A.cjs'),'普通对战');
  assert.throws(()=>roundRobin(root,0),/混合/);
});
test('战报按承受方分离直击、地火、碰撞和岩浆，旧版直击默认为零',()=>{
  const frames=[{tick:0,actors:[{},{}],stats:[{received:18,direct:9,lava:3},{received:4,lava:1}]}];
  const events=[{type:'impact',side:0,loss:4}];
  const {sides}=facts({frames,events});
  assert.deepEqual(sides.map(s=>[s.direct,s.fire,s.impact,s.lava]),[[9,2,4,3],[0,3,0,1]]);
});
test('完整比赛独立复验，编码中断后仅重试渲染，成功后不重跑不覆盖',t=>{
  const opts=storage(t);
  for(const [i,name] of ['A','B'].entries())fs.writeFileSync(path.join(opts.folder,name+'.cjs'),examples[i]);
  let contests=0,encodes=0;
  opts.contest=(...args)=>{contests++;return play(...args)};
  opts.encode=(dir,meta)=>{
    encodes++;
    assert.deepEqual(meta.games.map(g=>g.order),[['a','b'],['b','a']]);
    assert.deepEqual(meta.wins,{a:0,b:2});
    assert.ok(meta.check.a.length===4 && meta.check.b.length===4);
    assert.equal(scan(opts)[0].status,'busy');
    if(encodes===1)throw Error('模拟编码失败');
    for(const f of ['replay.html','preview.png','match.mp4'])fs.writeFileSync(path.join(dir,f),'测试替身');
    return {test:true};
  };
  const first=scan(opts)[0];
  assert.match(first.error,/模拟编码失败/);
  assert.equal(fs.existsSync(path.join(opts.out,first.id)),false);
  assert.equal(scan(opts)[0].status,'blocked');
  const {dir,status}=scan({...opts,retry:true})[0];
  assert.equal(status,'done');
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'complete.json')));
  for(const f of files)assert.equal(manifest.outputs[f],hash(fs.readFileSync(path.join(dir,f))));
  assert.match(fs.readFileSync(path.join(dir,'post.txt'),'utf8'),/岩浆/);
  assert.equal(scan(opts)[0].status,'existing');
  fs.appendFileSync(path.join(opts.folder,'A.cjs'),'\n');
  assert.match(scan(opts)[0].error,/新的场次/);
  assert.deepEqual([contests,encodes],[1,2]);
});
test('选手代码不能直接 require 文件或使用宿主 process，超时不判胜负',()=>{
  rules(ref=>{
    for(const expression of ['require("fs")','process.env'])assert.throws(()=>runWorker(ref,[expression]),/not defined/);
    assert.throws(()=>runWorker(ref,['for(;;){}'],'play',220),/超时/);
  });
});
test('自检错误不会阻塞其他场次，不完整记录不进入成品目录',t=>{
  const opts=storage(t);
  const job=ticket({id:'失败',sources:examples});
  assert.throws(()=>produce(job,{...opts,contest(){throw Error('复验不一致')}}),/复验不一致/);
  assert.ok(!fs.existsSync(path.join(opts.out,'失败')));
  const other=ticket({id:'另一场',sources:examples});
  assert.throws(()=>produce(other,{...opts,contest(){throw Error('已开始独立检查')}}),/已开始独立检查/);
});
test('战报只统计裁判确认的伤害，排除主动燃血，近身低速只记结算帧',()=>{
  const frames=[0,1,2].map(tick=>({tick,actors:[0,1].map(i=>({x:i*3,y:0,vx:0,vy:0,hp:80-(tick?20:0),energy:10})),
    stats:[0,1].map(i=>({received:i&&tick===2?4:0,used:4}))}));
  const f=facts({frames,events:[]});
  assert.deepEqual(f.first,{tick:2,side:1,loss:4});assert.equal(f.still,2);
});
