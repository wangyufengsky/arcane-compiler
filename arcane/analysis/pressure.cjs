// 从已审核、哈希锁定的两份旧稿中只关掉找时机回血的分支，避免反复请求已删除的操作。
// 试验只写临时副本，不影响赛事成绩。只在本机用 Node 24 运行。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const here=path.resolve(__dirname,'../tournament/retest');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const ids=['neon','astra'];
function run(){
  const tmp=fs.mkdtempDisposableSync(path.join(require('node:os').tmpdir(),'arcane-pressure-'));
  try{
    const dir=fs.realpathSync(tmp.path);
    const file=name=>path.join(dir,name);
    const archive=path.join(here,'Arcane-Compiler-0.1.3-Training.zip');
    assert.equal(hash(fs.readFileSync(archive)),'6553943733ea2466d3d8c85b3fb68ea215654fea93b538dd7b393a92d9406d3c');
    execFileSync('/usr/bin/unzip',['-q',archive,'-d',dir]);
    for(const [i,id] of ids.entries()){
      const src=fs.readFileSync(path.join(here,'entries',id+'.cjs'),'utf8');
      assert.equal(hash(src),['bfe2fcaffcbe074f53e36ae5b2e5defce2c47471f59a644be13bcd1865d161eb','944b8bde6123da26151a3ae912da065fd0614abf1dc95c1dfdf5b151d5f4980c'][i]);
      const probe=src.replace('const hpMissing = self.maxHP - self.hp;', 'const hpMissing=0;').replace('const hurt=Math.floor(self.maxHP-self.hp);','const hurt=0;');
      assert.notEqual(src,probe);
      fs.writeFileSync(file(id+'.cjs'),probe);
    }
    const original=fs.readFileSync(file('game/ground.cjs'),'utf8');
    assert(original.includes('const amount=z.energy*rate'));
    fs.writeFileSync(file('game/ground.cjs'),original.replace('const amount=z.energy*rate','const amount=global.factor*z.energy*rate'));
    const runner=file('trial.cjs');
    fs.writeFileSync(runner,`
      const {match}=require('./game/arena.cjs');
      const bots=['neon','astra'].map(id=>require('./'+id+'.cjs'));
      const order=[[0,1],[1,0]];
      for(const factor of [1,1.5,1.75,2,2.5]){
        global.factor=factor;
        for(const pair of order){
          const seats=pair.map(i=>bots[i]);
          const g=match(seats.map(b=>b.hp)).begin(seats.map((b,i)=>b.create(i)));
          while(g.step()){}
          const f=g.frames.at(-1);
          if(f.stats.some(s=>s.failed)||g.events.some(e=>e.type==='exchange'))throw Error('unexpected request');
          console.log(JSON.stringify([factor,pair[0]+1,g.tick,...pair.map(j=>+f.actors[j].hp.toFixed(2))]));
        }
      }
    `);
    const out=[];
    for(const [ticks,rate] of [[15,7],[10,11],[10,16.5]]){
      const balance=file('game/balance.cjs');
      const config=fs.readFileSync(balance,'utf8').replace(/hotTicks:[\d.]+/,'hotTicks:'+ticks).replace(/hotRate:[\d.]+/,'hotRate:'+rate);
      fs.writeFileSync(balance,config);
      const data=execFileSync(process.execPath,['--permission','--allow-fs-read='+dir,'--disable-proto=throw','--disallow-code-generation-from-strings',runner],{cwd:dir,env:{},encoding:'utf8',timeout:30000});
      for(const row of data.trim().split('\n'))out.push([ticks,rate,...JSON.parse(row)]);
    }
    console.log('高热帧数 权重 伤害倍率 局次 帧数 NeonHP AstraHP');
    for(const row of out)console.log(row.join(' '));
    return out;
  }finally{tmp.remove()}
}
if(require.main===module)run();
module.exports={run};
