// 只运行已审阅且摘要完全匹配的两份复测稿。Node 权限参数不能替代不可信代码沙箱。
'use strict';
const path=require('node:path'), fs=require('node:fs'), {execFileSync}=require('node:child_process');
const hash=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
const assert=require('node:assert/strict');
const here=(...parts)=>path.join(__dirname,...parts);
const archive=here('Arcane-Compiler-0.1.3-Training.zip');
const submissions={
  neon:'bfe2fcaffcbe074f53e36ae5b2e5defce2c47471f59a644be13bcd1865d161eb',
  astra:'944b8bde6123da26151a3ae912da065fd0614abf1dc95c1dfdf5b151d5f4980c'
};
const file=id=>here('entries',id+'.cjs');
const referee='6553943733ea2466d3d8c85b3fb68ea215654fea93b538dd7b393a92d9406d3c';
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
    for(const [i,order] of [ids,ids.slice().reverse()].entries()){
      const game=spawn('play',order),second=spawn('play',order);
      const digest=hash(JSON.stringify(game));
      assert.equal(hash(JSON.stringify(second)),digest,'复验与首局记录有差异');
      const observed=spawn('observe',order);
      assert.equal(hash(JSON.stringify(observed.game)),digest,'观察记录与正赛有差异');
      const {tick,winner,frames}=game;
      const last=frames.at(-1),victor=order[winner]??null;
      if(victor)results.wins[victor]++;else results.draws++;
      results.games.push({order,tick,victor,digest,hp:last.actors.map(a=>a.hp),mp:last.actors.map(a=>a.energy),stats:last.stats});
      console.log(i+1,order,tick,victor,last.actors.map(a=>[a.hp,a.energy]),last.stats);
      files['game-'+(i+1)+'.json']=JSON.stringify(game);
      files['trace-'+(i+1)+'.json']=JSON.stringify(observed.trace);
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
  const ports=require(path.join(ref,'analysis/programs.cjs'));
  const trace=[],programs=ports.programs;
  // 在观察局记录帧初快照、请求与结算。保留实体 ID，避免误把融合球认作同一颗球。
  ports.programs=(own,other,options)=>{
    const side=Object.keys(own)[0],p=programs(own,other,options);
    const {step,attach}=p;
    let requests,tick=0;
    p.attach=(id,decide,hz)=>attach(id,ctx=>{
      const actions=decide(ctx);
      if(actions)for(const action of [].concat(actions))requests.push({host:ctx.host,...action});
      return actions;
    },hz);
    p.step=world=>{
      const record=trace[tick]??={tick,world,turns:[]};
      requests=[];
      const log=step(world);
      record.turns.push({side,requests,log});
      tick++;
      return log;
    };
    return p;
  };
  return trace;
}
function worker(mode,ref,...order){
  assert(['check','play','observe'].includes(mode));
  for(const id of order)assert.equal(hash(fs.readFileSync(file(id))),submissions[id]);
  const trace=mode==='observe'?observe(ref):null;
  const {match}=require(path.join(ref,'game/arena.cjs'));
  const {train,controller}=require(path.join(ref,'workspace/training/check.cjs'));
  const entries=order.map(id=>require(file(id)));
  entries.forEach((bot,i)=>{
    assert.deepEqual([bot.name,bot.hp],order[i]==='neon'?['折跃星陨',50]:['晷羽',42]);
  });
  if(mode==='check'){
    const [bot]=entries;
    return {name:bot.name,hp:bot.hp,hz:[0,1].map(i=>controller(bot,i).hz),...train(bot)};
  }
  const m=match(entries.map(b=>b.hp));
  const g=m.begin(entries.map((b,i)=>controller(b,i)));
  while(g.step()){}
  const game={order,tick:g.tick,winner:g.winner,frames:g.frames,events:g.events};
  return trace?{game,trace}:game;
}
if(process.argv.length===2)contest();
else process.stdout.write(JSON.stringify(worker(...process.argv.slice(2))));
