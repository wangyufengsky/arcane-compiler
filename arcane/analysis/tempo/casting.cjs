// 晴空庭院 v0.1.2 的独立施法试算。适用于本次两个 60 Hz 角色程序，不改计分或原稿。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const pilot=path.resolve(__dirname,'../../tournament/pilot');
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const hashes={neon:'32d981be8e8218dd81a1fdbca098ce265fae2007956ef17c466c7a42af71e3e6',astra:'3b2921a848ecc5a246d4255f73ce3af81fd6dd5cbd15d0e09b490179c85708d2'};
const entry=id=>path.join(pilot,'entries',id+'.cjs');
const players=['blue','amber'];
const preset={
  original:{},cap:{cap:true},
  noTeleport:{allow:'none'},selfOnly:{allow:'self'},
  noTeleportCap:{allow:'none',cap:true},selfOnlyCap:{allow:'self',cap:true},
  noTeleportSerial:{allow:'none',cap:true,serial:true,base:6},
  selfOnlySerial:{allow:'self',cap:true,serial:true,base:6},
  gates:{cap:true,warp:true},
  serial:{cap:true,warp:true,serial:true,base:6},
  serialFlash:{cap:true,warp:true,serial:true,base:6,flash:6},
  serialOnly:{warp:true,serial:true,base:6}
};

// 每人维护自己的施法序列。移动照常执行。只有已开始的传送向双方公开。
function timing(controllers,rules){
  let publicGates=Object.freeze([]);
  const states=controllers.map(()=>({queue:[],casting:[],last:-1,starts:[],sent:[],calls:[]}));
  function duration(r,world,i){
    if(r.type!=='teleport')return rules.base??0;
    if(r.target===players[i])return rules.flash??0;
    if(players.includes(r.target))return 24;
    return world[r.target]?.kind==='rock'?(rules.rock??12):6;
  }
  function announce(tick){
    publicGates=Object.freeze(states.flatMap(s=>s.casting.filter(c=>c.type==='teleport').map(c=>
      Object.freeze({by:c.by,target:c.target,x:c.x,y:c.y,start:c.start,due:c.due,remaining:c.due-tick}))));
  }
  const bots=controllers.map((c,i)=>{
    assert.equal(c.hz,60);
    const s=states[i];
    return {hz:60,decide(ctx){
      const {tick,world}=ctx;
      s.calls.push(tick);
      const submitted=[].concat(c.decide({...ctx,gates:publicGates,busy:!!(s.queue.length||s.casting.length)})||[]);
      const actions=submitted.filter(r=>!rules.allow||r.type!=='teleport'||
        (rules.allow==='self'&&r.target===players[i]));
      if(!rules.warp&&!rules.serial){
        for(const r of actions)if(r.type!=='move'){
          s.starts.push({tick,type:r.type,due:tick,target:r.target});
          s.sent.push({tick,type:r.type,target:r.target});
        }
        return actions;
      }
      const moves=actions.filter(r=>r.type==='move'),magic=actions.filter(r=>r.type!=='move');
      assert(magic.every(r=>!r.decide),'本试算不支持带回调的造物');
      const out=moves.slice();
      const busy=s.casting.length||s.queue.length;
      function finish(cast){
        out.push(cast.request);s.sent.push({tick,type:cast.type,target:cast.target});s.last=tick;
      }
      function start(request){
        const span=duration(request,world,i);
        const cast={...request,request,by:players[i],start:tick,due:tick+span};
        s.starts.push({tick,type:request.type,due:cast.due,target:request.target});
        if(span)s.casting.push(cast);
        else finish(cast);
      }
      const done=s.casting.filter(c=>c.due<=tick);
      s.casting=s.casting.filter(c=>c.due>tick);
      done.forEach(finish);
      if(!rules.serial){
        magic.forEach(start);
      }else{
        if(!busy)s.queue.push(...structuredClone(magic));
        if(!s.casting.length&&s.queue.length){
          if(s.last!==tick||duration(s.queue[0],world,i)>0)start(s.queue.shift());
        }
        assert(s.casting.length<=1);
        assert(out.length-moves.length<=1);
      }
      return out;
    }};
  });
  return {bots,states,announce};
}

function setup(root,cap){
  const terrain=require(path.join(root,'analysis/terrain.cjs'));
  const hit=terrain.rockImpact;
  if(cap)terrain.rockImpact=(p,r,...args)=>{
    const hp=p.hp,h=r.hp,loss=hit(p,r,...args);
    if(loss<=h)return loss;
    p.hp=Math.round(10*(hp-h))/10;
    return h;
  };
  return require(path.join(root,'game/arena.cjs')).match;
}
function run(match,controllers,rules,hp=[30,30],limit=1440){
  const clock=timing(controllers,rules);
  const g=match(hp).begin(clock.bots);
  while(g.winner===null && g.tick<limit){
    clock.announce(g.tick);
    g.step();
  }
  return {g,states:clock.states};
}
function duel(root,mode,side){
  const rules=preset[mode],evidence=[];
  if(mode==='noTeleport'){
    const terrain=require(path.join(root,'analysis/terrain.cjs')),impact=terrain.rockImpact;
    terrain.rockImpact=(a,r,...args)=>{
      const loss=impact(a,r,...args);
      if(loss)evidence.push({maxHP:a.maxHP,loss,actor:[a.x,a.y],rock:[r.x,r.y],velocity:[r.vx,r.vy]});
      return loss;
    };
  }
  const match=setup(root,rules.cap);
  const order=side?['astra','neon']:['neon','astra'];
  const pair=order.map(id=>{
    assert.equal(sha(fs.readFileSync(entry(id))),hashes[id]);
    return require(entry(id));
  });
  const {g,states}=run(match,pair.map((p,i)=>p.create(i)),rules,pair.map(p=>p.hp));
  const {frames,events,winner,tick}=g,f=frames.at(-1);
  const hash=sha(JSON.stringify({order,tick,winner,frames,events}));
  const shifts=f.actors.map((_,i)=>frames.slice(1).filter((a,k)=>{
    const p=a.actors[i],prev=frames[k].actors[i];
    return Math.hypot(p.x-prev.x,p.y-prev.y)>.5;
  }).length);
  return {order,hash,tick,evidence:evidence.length?evidence:undefined,winner:order[winner]??'draw',hp:f.actors.map(a=>+a.hp.toFixed(2)),
    received:f.stats.map(s=>+s.received.toFixed(2)),first:frames.find(x=>x.stats.some(s=>s.received))?.tick??null,
    shifts,failed:f.stats.map(s=>s.failed),exchanges:events.filter(e=>e.type==='exchange').length,
    fields:f.stats.map(s=>s.releases),casts:f.stats.map(s=>s.casts),
    callbacks:states.map(s=>s.calls.length),starts:states.map(s=>s.starts.length),
    teleports:events.filter(e=>e.type==='teleport').length};
}

// 独立对照，攻击沿横向从蓝方直达橙方。引导传送组从偏离中线的位置起飞，避免提前自然撞到靶子。
function probe(match,{defense='still',warp=false,delay=12,interval=1,serial=false,impulse=112}={}){
  let fired=false,reacted=null;
  const attack={hz:60,decide({tick,world,busy}){
    if(!tick)return {type:'create',kind:'rock',source:'blue',energy:1,dx:warp?0:1,dy:warp?1:0};
    if(fired||!world.e7||busy)return;
    fired=true;
    const actions=[{type:'push',source:'blue',target:'e7',direction:[1,0],impulse}];
    if(warp)actions.push({type:'teleport',source:'blue',target:'e7',x:53.66,y:17.5});
    return actions;
  }};
  const guard={hz:60,decide({tick,world,gates}){
    if(tick%interval||reacted!==null||defense==='still')return;
    if(warp?!gates.some(x=>x.target==='e7'):!(world.e7?.vx>0))return;
    reacted=tick;
    if(defense==='wall')return {type:'create',kind:'rock',energy:1,source:'amber',dx:-1,dy:0};
    if(defense==='step')return {type:'move',x:0,y:-1};
    if(defense==='flash')return {type:'teleport',source:'amber',target:'amber',x:55,y:12};
  }};
  const {g,states}=run(match,[attack,guard],{warp,rock:delay,serial,base:serial?6:0},[50,50],65);
  const f=g.frames.at(-1);
  return {defense,warp,delay:warp?delay:null,serial,impulse,interval,reacted,
    first:g.frames.find(a=>a.stats[1].received)?.tick??null,damage:f.stats[1].received,
    attackMP:f.stats[0].spent,defenseMP:f.stats[1].spent,failed:g.events.filter(e=>e.type==='error').map(e=>e.text),
    beforeContact:!warp&&defense==='wall'&&interval===1&&impulse===112&&!serial?
      g.frames[19].rocks.filter(s=>!s.natural):undefined,
    push:states[0].sent.find(x=>x.type==='push')?.tick??null};
}
function checks(root){
  const match=setup(root,false),out=[];
  for(const serial of [false,true])for(const defense of ['still','step','wall']){
    out.push(probe(match,{defense,serial}));
  }
  for(const delay of [12,18,24])for(const defense of ['still','step','wall','flash']){
    out.push(probe(match,{defense,warp:true,delay}));
  }
  out.push(probe(match,{defense:'step',interval:6}));
  out.push(probe(match,{defense:'step',impulse:60}));
  out.push(probe(match,{defense:'still',impulse:60}));
  return out;
}
function main(){
  const archive=path.join(pilot,'Arcane-Compiler-0.1.2-Training.zip');
  assert.equal(sha(fs.readFileSync(archive)),'b6feafdffedf6104f0614ed2201f7587f3acd9f0bd9a1c1a143b6594c317043e');
  const records=require(path.join(pilot,'results/results.json'));
  const tmp=fs.mkdtempDisposableSync(path.join(require('node:os').tmpdir(),'arcane-cast-'));
  try{
    const root=fs.realpathSync(tmp.path);
    execFileSync('/usr/bin/unzip',['-q',archive,'-d',root]);
    const trial=(mode,side=0)=>JSON.parse(execFileSync(process.execPath,[
      '--permission','--disallow-code-generation-from-strings','--disable-proto=throw','--max-old-space-size=384',
      ...[__filename,root,...Object.keys(hashes).map(entry)].map(p=>'--allow-fs-read='+p),
      __filename,root,mode,String(side)
    ],{timeout:30000,env:{},cwd:root}));
    const probes=trial('probe');
    for(const p of probes)console.log('probe',p.defense,p.delay??'-',p.serial,p.impulse,p.interval,p.first,p.damage,p.attackMP,p.failed.join());
    const games={};
    for(const key of Object.keys(preset)){
      const pair=games[key]=[trial(key,0),trial(key,1)];
      if(key==='original')pair.forEach((g,i)=>assert.equal(g.hash,records.games[i].digest));
      console.log(key,...pair.map(g=>[g.tick,g.first,g.winner,g.hp,g.received,g.teleports,g.failed].join('/')));
    }
    for(const [k,pair] of Object.entries(games))for(const g of pair){
      if(preset[k].allow==='none')assert.equal(g.teleports,0);
      if(preset[k].serial)assert(g.starts.every(n=>n<=g.tick));
    }
    const straight=probes.filter(p=>!p.warp&&p.interval===1&&p.impulse===112);
    for(const p of straight){
      assert.equal(p.push,p.serial?13:1);
      if(p.defense==='step')assert.equal(p.damage,0);
      if(p.defense==='still')assert.equal(p.first,p.serial?32:20);
    }
    for(const p of probes.filter(p=>p.warp&&p.defense==='wall')){
      assert.equal(p.damage,0);
      assert(p.failed.includes('传送落点被阻挡'));
    }
    const [a,b]=straight.find(p=>p.beforeContact).beforeContact;
    const contactFraction=obj=>(obj.x-a.x-obj.r-a.r)*60/a.vx;
    const contactOrder={wall:contactFraction(b),role:contactFraction({x:55,r:1.05})};
    assert(contactOrder.wall>0 && contactOrder.wall<contactOrder.role && contactOrder.role<1);
    fs.writeFileSync(path.join(__dirname,'casting-results.json'),JSON.stringify({preset,probes,games,contactOrder},null,2)+'\n');
  }finally{tmp.remove()}
}
if(require.main===module){
  const [root,mode,seat]=process.argv.slice(2);
  if(root)process.stdout.write(JSON.stringify(mode==='probe'?checks(root):duel(root,mode,+seat)));
  else main();
}
