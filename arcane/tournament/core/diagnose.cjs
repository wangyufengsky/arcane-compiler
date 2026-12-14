// 赛后诊断。原稿只读。在临时副本上给折跃星陨的条件分支加计数，再比对整局摘要。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const read=f=>fs.readFileSync(path.join(__dirname,f));
const summary=JSON.parse(read('results/results.json'));
if(process.argv[2]==='worker'){
  const dir=process.cwd();
  const {match}=require(path.join(dir,'game/arena.cjs'));
  const {controller}=require(path.join(dir,'workspace/training/check.cjs'));
  const entries=['astra','neon'].map(id=>require(path.join(dir,id+'.cjs')));
  const game=match(entries.map(b=>b.hp)).begin(entries.map(controller));
  while(game.step()){}
  const {tick,winner,frames,events}=game;
  assert.equal(hash(JSON.stringify({order:['astra','neon'],tick,winner,frames,events})),summary.games[1].digest);
  const start=frames.findLastIndex(f=>f.actors[1].energy<90)+1;
  const rows=entries[1].decisions.filter(r=>r.tick>=start);
  assert.equal(rows.length,tick-start);
  const blockers={},sites={};
  for(const row of rows){
    if(row.rock!=='spawn-rock')continue;
    const [x,y,r]=row.spawn;
    const rocks=frames[row.tick].rocks.filter(o=>Math.hypot(x-o.x,y-o.y)<r+o.r+.08);
    assert(rocks.length);
    for(const o of rocks)blockers[o.visualId]={label:o.visual,hp:o.hp};
    sites[row.tick]={x,y,r,ids:rocks.map(o=>o.visualId),
      overlaps:rocks.some(o=>Math.hypot(x-o.x,y-o.y)<r+o.r-1e-6)};
  }
  const histogram=k=>rows.reduce((a,r)=>{a[r[k]]=(a[r[k]]??0)+1;return a},{});
  process.stdout.write(JSON.stringify({start,end:tick-1,frames:rows.length,fire:histogram('fire'),rock:histogram('rock'),
    minBudget:Math.min(...rows.map(r=>r.budget)),lava:histogram('lava'),blockers,physicalOverlap:Object.values(sites).filter(x=>x.overlaps).length,sites,digest:summary.games[1].digest},null,2)+'\n');
}else{
  const root=fs.mkdtempDisposableSync(path.join(require('node:os').tmpdir(),'arcane-review-'));
  try{
    const folder=fs.realpathSync(root.path);
    const archive='Arcane-Compiler-0.1.7-Training.zip';
    assert.equal(hash(read(archive)),summary.referee);
    execFileSync('/usr/bin/unzip',['-q',path.join(__dirname,archive),'-d',folder]);
    for(const id of ['neon','astra']){
      const buf=read('entries/'+id+'.cjs');
      assert.equal(hash(buf),summary.submissions[id]);
      let src=buf.toString();
      if(id==='neon'){
        const add=(s,code)=>{assert.equal(src.split(s).length,2,s);src=src.replace(s,code+'\n'+s)};
        add('if (foeKillableByLava &&',`const diag={tick,budget:avail(),lava:!!foeKillableByLava,fire:'not-tested',
          rock:dMeFoe<3.8?'too-close':dMeFoe>11.5?'too-far':'not-tested'};
          module.exports.decisions.push(diag);`);
        add('if (spawnValid) {',`diag.spawn=[spawnX,spawnY,rockR];diag.rock=spawnValid?'clear':rocks.some(r=>Math.hypot(spawnX-r.x,spawnY-r.y)<rockR+r.r+.08)?'spawn-rock':
          Math.hypot(spawnX-foe.x,spawnY-foe.y)<rockR+foe.r+.08?'spawn-foe':
          findBlockingRock(spawnX,spawnY,predX,predY,rockR,rocks,.12)?'path-rock':'boundary';`);
        add('if (aim.clear) {',`diag.fire=aim.clear?'clear':solveAim(self,null,imp/mass,foe,rocks,[],orbR,map).clear?'orb':'rock';`);
        src+='\nmodule.exports.decisions=[];\n';
      }
      fs.writeFileSync(path.join(folder,id+'.cjs'),src);
    }
    const out=execFileSync(process.execPath,['--permission','--disable-proto=throw','--disallow-code-generation-from-strings',
      ...[folder,__filename,path.join(__dirname,'results/results.json')].map(f=>'--allow-fs-read='+f),__filename,'worker'],
      {cwd:folder,env:{},timeout:30000});
    fs.writeFileSync(path.join(__dirname,'results/diagnosis.json'),out);
    const {sites,...report}=JSON.parse(out);console.log(report);
  }finally{root.remove()}
}
