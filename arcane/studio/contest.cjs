'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {spawnSync,execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {version}=require('../../package.json');
const hash=data=>createHash('sha256').update(data).digest('hex');
const archives={
  '0.1.8':['stamina','2ad29645bc895a118f97c40935c1a3df2dffac5c308d5f17613c4aa477833f05'],
  '0.1.9':['direct','6a34bba19005c71468c9aa7fad6334e6ef00f336180ebefc444179ec1a29906c']
};
function refereeFor(build){
  if(!Object.hasOwn(archives,build))throw Error('未登记的裁判版本 '+build);
  return archives[build][1];
}
const referee=refereeFor(version);
const {resolve}=require('../game/stage/identities.cjs');
const worker=path.join(__dirname,'worker.cjs');
const seats=['a','b'];
const entrants=new Map(require('../tournament/direct/roster.json').map(p=>[p.tag.toLowerCase(),p]));

// 新选手通过正式自检后登记。普通 A/B 对战、示例赛和选手自己的训练不写入名单。
function checkRoster(teams,roster,build,registry){
  const pending=[];
  for(const [i,key] of teams.entries()){
    const entrant=entrants.get(key);
    if(!entrant || (!entrant.role && build==='0.1.8'))throw Error('该版本未登记选手 '+key);
    const {name,hp}=roster[i];
    const file=path.join(registry,entrant.tag+'.json');
    if(!entrant.role&&!fs.existsSync(file)){
      pending.push({file,name,hp});
      continue;
    }
    const locked=entrant.role?{name:entrant.role,hp:entrant.hp}:JSON.parse(fs.readFileSync(file,'utf8'));
    if(name!==locked.name||hp!==locked.hp)throw Error(entrant.tag+' 的角色或加点与邀请赛不符');
  }
  for(const {file,name,hp} of pending){
    fs.mkdirSync(registry,{recursive:true});
    fs.writeFileSync(file,JSON.stringify({name,hp})+'\n',{flag:'wx'});
  }
}

function runWorker(ref, sources, mode='play', timeout=60000){
  const result=spawnSync(process.execPath,[
    '--permission','--no-addons','--disable-proto=throw','--disallow-code-generation-from-strings',
    '--max-old-space-size=512','--allow-fs-read='+ref,'--allow-fs-read='+worker,
    '--allow-fs-read='+require.resolve('../game/stage/effects.cjs'),
    '--allow-fs-read='+require.resolve('../game/stage/identities.cjs'),worker
  ],{cwd:ref,env:{},input:JSON.stringify({sources,mode}),encoding:'utf8',timeout,killSignal:'SIGKILL',
    maxBuffer:128*1024*1024});
  if(result.error || result.status!==0){
    const msg=result.error?.code==='ETIMEDOUT'?'运行超时，未判胜负':result.error?.message||result.stderr||result.signal;
    throw Error('裁判进程失败 · '+String(msg).slice(0,600));
  }
  return JSON.parse(result.stdout);
}
function rules(callback,build=version){
  if(process.versions.node.split('.')[0]!=='24')throw Error('本版复测使用 Node.js 24');
  const expected=refereeFor(build);
  const archive=path.resolve(__dirname,'../tournament',archives[build][0],'Arcane-Compiler-'+build+'-Training.zip');
  const data=fs.readFileSync(archive);
  if(hash(data)!==expected)throw Error('训练包版本或摘要不匹配，请先核对参赛规则');
  const tmp=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'arcane-referee-'));
  try{
    const ref=fs.realpathSync(tmp.path);
    const zip=path.join(ref,'ref.zip');
    fs.writeFileSync(zip,data);
    execFileSync('unzip',['-q',zip,'-d',ref]);
    return callback(ref);
  }finally{tmp.remove()}
}

function play({id,sources,official=false,demo=false,version:build=version,teams=['neon','astra']},dir,registry=path.join(dir,'.roster')){
  return rules(ref=>{
    const {roster,check}=runWorker(ref,sources,'check',120000);
    if(official)checkRoster(teams,roster,build,registry);
    const players={};
    for(const [i,key] of seats.entries()){
      const {name,hp}=roster[i];
      const label=official?entrants.get(teams[i]).tag:(demo?'示例 ':'选手 ')+key.toUpperCase();
      players[key]={name,hp,label,sha256:hash(sources[i])};
      const ai=resolve({name,label,ai:roster[i].ai});
      if(ai)players[key].ai=ai;
      if(roster[i].effects)players[key].effects=roster[i].effects;
    }
    const meta={id,version:build,referee:refereeFor(build),node:process.version,players,demo,official,
      check:{a:check[0],b:check[1]},games:[],wins:{a:0,b:0},draws:0};
    fs.mkdirSync(dir,{recursive:true});
    for(const [i,order] of [['a','b'],['b','a']].entries()){
      const input=order.map(key=>sources[seats.indexOf(key)]);
      const run=()=>{
        const r=runWorker(ref,input);
        assert.deepEqual(r.roster,order.map(key=>roster[seats.indexOf(key)]),'角色信息与自检不一致');
        return JSON.stringify(r.game);
      };
      const data=run(),digest=hash(data);
      if(hash(run())!==digest)throw Error('第 '+(i+1)+' 局复验不一致，未生成比赛结果');
      const game=JSON.parse(data);
      const victor=order[game.winner]??null;
      if(victor)meta.wins[victor]++;else meta.draws++;
      meta.games.push({order,tick:game.tick,victor,digest});
      fs.writeFileSync(path.join(dir,'game-'+(i+1)+'.json'),data);
    }
    fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(meta,null,2)+'\n');
    return meta;
  },build);
}
module.exports={version,referee,refereeFor,hash,play,rules,runWorker,entrants,checkRoster};
