// 只对固定摘要的这一对初稿做离线试算。临时解压赛前包，保持游戏和计分目录只读。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const pilot=path.resolve(__dirname,'../../tournament/pilot');
const sha=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
const entry=id=>path.join(pilot,'entries',id+'.cjs');
const ids=['neon','astra'];
function patch(file,from,to){
  const raw=fs.readFileSync(file,'utf8');
  assert.equal(raw.split(from).length,2);
  fs.writeFileSync(file,raw.replace(from,to));
}
function generate(){
  assert.equal(process.versions.node.split('.')[0],'24');
  const archive=path.join(pilot,'Arcane-Compiler-0.1.2-Training.zip');
  assert.equal(sha(fs.readFileSync(archive)),'b6feafdffedf6104f0614ed2201f7587f3acd9f0bd9a1c1a143b6594c317043e');
  const records=require(path.join(pilot,'results/results.json'));
  const tmp=fs.mkdtempDisposableSync(path.join(require('node:os').tmpdir(),'arcane-tempo-'));
  try{
    const dir=fs.realpathSync(tmp.path);
    execFileSync('/usr/bin/unzip',['-q',archive,'-d',dir]);
    const stone=path.join(dir,'analysis/terrain.cjs'),scheduler=path.join(dir,'analysis/programs.cjs');
    const orig=fs.readFileSync(stone);
    const both=mode=>[0,1].map(side=>{
      const result=JSON.parse(execFileSync(process.execPath,[
        '--permission','--disallow-code-generation-from-strings','--disable-proto=throw','--max-old-space-size=384',
        ...[__filename,dir,...ids.map(entry)].map(p=>'--allow-fs-read='+p),
        __filename,dir,String(side)
      ],{timeout:25000,maxBuffer:32*1024*1024,cwd:dir,env:{}}));
      if(mode==='original')assert.equal(result.hash,records.games[side].digest);
      return result;
    });
    const original=both('original');
    patch(stone,'health-impact','health-Math.min(durability,impact)');
    patch(stone,'Math.min(health,impact)','Math.min(health,durability,impact)');
    const cap=both('cap');
    fs.writeFileSync(stone,orig);
    patch(stone,'if (!impact) return 0;',`if (!impact) return 0;
  const harm=Math.max(0,Math.round((closing-safeSpeed)*10*stone.mass/(stone.mass+actor.mass)));`);
    patch(stone,'health-impact','health-harm');
    patch(stone,'Math.min(health,impact)','Math.min(health,harm)');
    const mass=both('mass');
    patch(scheduler,'const team=new Map();','const team=new Map(); let ready=0;');
    patch(scheduler,'if (!remaining || !alive(caster,tick)) break;',`if (tick<ready && request.type!=='move') continue;
        if (!remaining || !alive(caster,tick)) break;`);
    patch(scheduler,'usage[slot]=available-remaining;',`const load=log.reduce((n,e)=>n+(e.error?0:e.type==='exchange'?parseFloat(e.label):e.cost),0);
    if(load>0)ready=tick+Math.ceil(Math.round(load*10)*3/20);
    globalThis.locks[owner]=ready;
    usage[slot]=available-remaining;`);
    const recovery=both('recovery');
    const arena=path.join(dir,'game/arena.cjs');
    patch(arena,'const moves=[','const stable=new WeakMap(); const moves=[');
    patch(arena,'const fee=teleport(body,req,payer,caster,owner);',`if((stable.get(body)??0)>tick)throw Error('角色传送间隔');
      const fee=teleport(body,req,payer,caster,owner);
      if(body.kind==='role')stable.set(body,tick+30);`);
    const stable=both('stable');
    return {original,cap,mass,recovery,stable};
  }finally{tmp.remove()}
}
function simulate(dir,side){
  const order=side?ids.slice().reverse():ids.slice();
  const hashes={neon:'32d981be8e8218dd81a1fdbca098ce265fae2007956ef17c466c7a42af71e3e6',astra:'3b2921a848ecc5a246d4255f73ce3af81fd6dd5cbd15d0e09b490179c85708d2'};
  for(const id of order)assert.equal(sha(fs.readFileSync(entry(id))),hashes[id]);
  globalThis.locks={blue:0,amber:0};
  const {match}=require(path.join(dir,'game/arena.cjs'));
  const pair=order.map(id=>require(entry(id)));
  const g=match(pair.map(p=>p.hp)).begin(pair.map((b,i)=>b.create(i)));
  const waits=[[0,0]];
  while(g.step())waits.push(Object.values(locks).map(x=>Math.max(0,x-g.tick)));
  const {frames,events,winner,tick}=g;
  const hash=sha(JSON.stringify({order,tick,winner,frames,events}));
  const v=x=>+x.toFixed(3),hits=[],jumps=[],changes=[];
  const view=frames.map((f,t)=>{
    assert.equal(f.orbs.length+f.zones.length,0,'本实验播放器只支持这两份纯岩石初稿的实际对局');
    if(t)for(const [i,p] of f.actors.entries()){
      const prev=frames[t-1],delta=v(f.stats[i].received-prev.stats[i].received);
      if(delta>0)hits.push([t,i,delta]);
      const a=prev.actors[i];
      if(Math.hypot(a.x-p.x,a.y-p.y)>.5)jumps.push([t,i,v(a.x),v(a.y),v(p.x),v(p.y)]);
    }
    return [f.actors.map((p,i)=>[v(p.x),v(p.y),v(p.vx),v(p.vy),v(p.hp),v(p.energy),waits[t][i]]),
      f.rocks.map(r=>[v(r.x),v(r.y),v(r.r),r.hp,r.maxHP,+!!r.natural])];
  });
  for(const e of events)if(e.type==='exchange')changes.push([e.tick,e.side,e.text]);
  const hp=frames.at(-1).actors.map(p=>v(p.hp));
  return {order,tick,winner,hash,hp,hits,jumps,changes,view,denied:events.filter(e=>e.type==='error'&&e.text==='角色传送间隔').length};
}
if(require.main===module){
  if(process.argv[2])process.stdout.write(JSON.stringify(simulate(process.argv[2],Number(process.argv[3]))));
  else{
    const games=generate();
    for(const [key,pair] of Object.entries(games))for(const g of pair)
      console.log(key,g.order[0],g.tick,g.hp,'首伤',g.hits[0]?.[0],'受伤帧',g.hits.length,'角色大幅位移',g.jumps.length,'兑换',g.changes.length,'受阻',g.denied);
    const read=name=>fs.readFileSync(path.resolve(__dirname,name),'utf8');
    if(fs.existsSync(path.join(__dirname,'page.html'))){
      const js=[read('../../web-play/art.js'),read('../../release/courtyard.js'),'const games='+JSON.stringify(games).replaceAll('<','\\u003c')+';',read('player.js')].join('\n');
      fs.writeFileSync(path.join(__dirname,'replay.html'),read('page.html').replace('/* code */',()=>js));
    }
  }
}
