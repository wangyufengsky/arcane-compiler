// 只运行已审阅且摘要完全匹配的四份新旧稿。Node 权限参数不能替代不可信代码沙箱。
'use strict';
const path=require('node:path'), fs=require('node:fs'), {execFileSync}=require('node:child_process');
const hash=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
const assert=require('node:assert/strict');
const here=(...parts)=>path.join(__dirname,...parts);
const archive=here('..','Arcane-Compiler-0.1.7-Training.zip');
const submissions={
  neon:'19ba94c196c347104248627b148213039e609f7dd7205e5d004fae252d4b17b0',
  astra:'46bc0fb62f8993a65cd08f6bc7c4cc28b863476b91d3e5e90f4ca697997e3d5c',
  neonOld:'31b8d84be20b93dff31dde28406699411ef038ee10200f8467d83312671f0ba2',
  astraOld:'1836f2a69b4dee6770fe1ac4b23b4fa63374bcd1b39aacaa01a60529dba1cdc4'
};
const file=id=>id.endsWith('Old')?here('..','entries',id.slice(0,-3)+'.cjs'):here('entries',id+'.cjs');
const schedule=[
  ['neon','astraOld'],
  ['neonOld','astra'],
  ['neon','astra']
].flatMap(pair=>[pair,pair.slice().reverse()]);
const referee='32269ccd01165e8179bad0bcf6ec98924364ef6f05ed19ea19d42b885251c0fb';
function contest(){
  assert.equal(process.versions.node.split('.')[0],'24');
  assert.equal(hash(fs.readFileSync(archive)),referee);
  const ids=Object.keys(submissions);
  for(const id of ids)assert.equal(hash(fs.readFileSync(file(id))),submissions[id]);
  const tmp=fs.mkdtempDisposableSync(path.join(require('node:os').tmpdir(),'arcane-invite-'));
  try{
    const ref=fs.realpathSync(tmp.path);
    execFileSync('/usr/bin/unzip',['-q',archive,'-d',ref]);
    const spawn=(mode,order)=>JSON.parse(execFileSync(process.execPath,[
      '--permission','--disallow-code-generation-from-strings','--disable-proto=throw',
      '--max-old-space-size=384',...[__filename,ref,...order.map(file)].map(p=>'--allow-fs-read='+p),
      __filename,mode,ref,...order
    ],{cwd:ref,env:{},timeout:30000,maxBuffer:96*1024*1024,encoding:'utf8'}));
    const results={referee,submissions,check:{},games:[],wins:{neon:0,astra:0},draws:0};
    for(const id of ids){
      const test=spawn('check',[id]);
      results.check[id]=test;
      console.log(id,test.name,test.hp,test.hz,test.rows.map(r=>r.结果+' '+r.帧数+' 帧'));
    }
    const files={};
    for(const [i,order] of schedule.entries()){
      const official=i>=4;
      const game=spawn('play',order),second=spawn('play',order);
      const digest=hash(JSON.stringify(game));
      assert.equal(hash(JSON.stringify(second)),digest,'复验与原始记录有差异');
      const observed=spawn('observe',order);
      assert.equal(hash(JSON.stringify(observed.game)),digest,'观察记录与正赛有差异');
      const {tick,winner,frames}=game;
      const last=frames.at(-1),victor=order[winner]??null;
      if(official){if(victor)results.wins[victor]++;else results.draws++}
      results.games.push({official,order,tick,victor,digest,hp:last.actors.map(a=>a.hp),mp:last.actors.map(a=>a.energy),stats:last.stats});
      console.log(i+1,order,tick,victor,last.actors.map(a=>[a.hp,a.energy]),last.stats.map(s=>s.failed));
      files['game-'+(i+1)+'.json']=JSON.stringify(game);
      files['trace-'+(i+1)+'.json']=JSON.stringify(observed.trace);
      const expected=game.events.filter(e=>e.type==='impact').map(({tick,side,loss})=>[tick,side,loss]);
      assert.deepEqual(observed.detail.impacts.map(({tick,side,loss})=>[tick,side,loss]),expected);
      files['contacts-'+(i+1)+'.json']=JSON.stringify(observed.detail);
    }
    files['results.json']=JSON.stringify(results,null,2)+'\n';
    fs.mkdirSync(here('results'),{recursive:true});
    for(const [name,data] of Object.entries(files)){
      const dest=here('results',name);
      if(fs.existsSync(dest))assert.equal(hash(fs.readFileSync(dest)),hash(data),name+' 与留档不一致');
      else fs.writeFileSync(dest,data,{flag:'wx'});
    }
    console.log('复验与观察局均逐帧一致',results.wins,results.draws);
  }finally{tmp.remove()}
}

// 重跑时只旁观公开请求、结算结果和场上物体。正赛与复验不安装观察器。
function observe(ref){
  // 记录同帧生成并耗尽的岩石和真实接触点。只在单独的观察局安装，之后比对所有帧。
  const ids=new WeakMap(),detail={impacts:[],pairs:[],paths:[]};
  let tick=0,players;
  const terrain=require(path.join(ref,'analysis/terrain.cjs'));
  const hit=terrain.applyImpact;
  terrain.applyImpact=(p,r,...args)=>{
    const info={tick,id:ids.get(r),label:r.visual,side:players.indexOf(p),x:r.x,y:r.y,r:r.r,actor:[p.x,p.y]};
    const loss=hit(p,r,...args);
    detail.impacts.push({...info,loss});
    return loss;
  };
  const flight=require(path.join(ref,'analysis/flight.cjs'));
  const run=flight.fly;
  flight.fly=(inputs,dt,roles,...more)=>{
    players=roles;tick++;
    const moving=inputs.filter(o=>o.visual&&o.energy>0&&o.energy<=.101&&o.kind==='ice'&&/针|回星/.test(o.visual));
    const starts=moving.map(o=>[o.x,o.y]);
    const result=run(inputs,dt,roles,...more);
    const idx=inputs.map(o=>ids.get(o));
    for(const e of result.contacts){
      if(!e.pair)continue;
      const parts=e.pair.map(i=>idx[i]);
      detail.pairs.push({tick,type:e.type,parts,point:e.point});
      if(e.type==='merge')idx[e.result]=parts.join('+');
    }
    moving.forEach((o,i)=>detail.paths.push({id:ids.get(o),tick,from:starts[i],to:[o.x,o.y]}));
    return result;
  };
  const ports=require(path.join(ref,'analysis/programs.cjs'));
  const trace=[],programs=ports.programs;
  // 捕捉实际执行的请求，包括嵌套 onCreate 和飞行阶段的 onHit。只留 JSON 数据。
  ports.programs=(own,other,options)=>{
    const side=Object.keys(own)[0],handle=options.handle;
    const p=programs(own,other,{...options,handle(ctx){
      const {tick,request,host,caster,body,contact}=ctx;
      const loc=o=>o&&[o.x,o.y,o.vx,o.vy,o.energy??o.hp];
      const turn={tick,side,host,request:{...request},contact,from:loc(caster),target:loc(body)};
      trace.push(turn);
      try{
        const result=handle(ctx);
        turn.result=result;
        return result;
      }catch(e){turn.error=e.message;throw e}
    }});
    const register=p.register;
    p.register=(id,body,...args)=>{ids.set(body,id);return register(id,body,...args)};
    return p;
  };
  return {trace,detail};
}
function worker(mode,ref,...order){
  assert(['check','play','observe'].includes(mode));
  for(const id of order)assert.equal(hash(fs.readFileSync(file(id))),submissions[id]);
  const trace=mode==='observe'?observe(ref):null;
  const {match}=require(path.join(ref,'game/arena.cjs'));
  const {train,controller}=require(path.join(ref,'workspace/training/check.cjs'));
  const entries=order.map(id=>require(file(id)));
  entries.forEach((bot,i)=>{
    assert.deepEqual([bot.name,bot.hp],order[i].startsWith('neon')?['折跃星陨',50]:['晷羽',42]);
  });
  if(mode==='check'){
    const [bot]=entries;
    return {name:bot.name,hp:bot.hp,hz:[0,1].map(i=>controller(bot,i).hz),...train(bot)};
  }
  const m=match(entries.map(b=>b.hp));
  const g=m.begin(entries.map((b,i)=>controller(b,i)));
  while(g.step()){}
  const game={order,tick:g.tick,winner:g.winner,frames:g.frames,events:g.events};
  return trace?{game,...trace}:game;
}
if(process.argv.length===2)contest();
else process.stdout.write(JSON.stringify(worker(...process.argv.slice(2))));
