'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {match}=require('./arena.cjs');
const {controller}=require('../workspace/training/check.cjs');
const {fighter}=require('./fighters.cjs');
const {report,restore}=require('./replay.cjs');
const {spawns}=require('./map.cjs');
const idle={decide(){}};
const game=(blue,amber=idle)=>match([0,0]).begin([blue,amber]);
const run=(g,t)=>{while(g.tick<t&&g.step()){}return g.frames.at(-1)};
const make=(extra={})=>({type:'create',kind:'fire',source:'blue',energy:5,...extra});
const push=(source,target,force,direction=[1,0],duration=1)=>({type:'push',source,target,force,direction,duration});
const launch=(source,target,sign=1)=>push(source,target,10,[sign,0],15);
const shoot=onHit=>({onCreate:()=>make({onHit,onCreate:({host})=>launch('blue',host)})});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);

test('onCreate 当帧执行，各程序独立记忆，onTimer 只按出生帧计时，onTick 支持调频',()=>{
  const calls=[];
  const blue=controller({create:()=>({hz:10,onTick({tick}){
    if(tick===6)return make({hz:20,after:4,
      onCreate({age,host,self,world,local,shared}){
        assert.equal(world[host],self);assert.ok(Object.isFrozen(self));local.n=1;
        shared.set('born',host);calls.push(['create',age]);return launch('blue',host);
      },
      onTimer({age,host,local,shared}){
        assert.equal(shared.get('born'),host);assert.equal(local.n,2);calls.push(['timer',age]);
      },
      onTick({age,local}){calls.push(['tick',age]);local.n++}
    });
  }})},0);
  const g=game(blue);
  near(run(g,7).orbs[0].x,spawns[0].x+2/60);
  run(g,15);
  assert.deepEqual(calls,[['create',0],['tick',1],['timer',4],['tick',4],['tick',7]]);
});
test('hz 为零不影响定时或命中。持续穿过同一角色只触发一次，离开后重入可再触发',()=>{
  const hits=[];
  const g=game({onCreate:()=>make({hz:0,after:89,onCreate:({host})=>launch('blue',host),
    onHit({hit,age}){hits.push([hit.target,age]);assert.equal(hit.kind,'role')},
    onTimer:({host})=>push('blue',host,10,[-1,0],30),onTick(){assert.fail()}})});
  run(g,135);
  assert.deepEqual(hits,[['amber',79],['amber',120]]);
});
test('双方换边均可耗尽 5 点球能推人，角色不二次扣蓝，命中点与帧号正确',()=>{
  for(const side of [0,1]){
    const me=side?'amber':'blue',foe=side?'blue':'amber',sign=side?-1:1;
    let hits=0;
    const seats=[idle,idle];
    seats[side]={onCreate:()=>make({source:me,onCreate:({host})=>launch(me,host,sign),
      onHit({hit,host,self,tick,world}){
        assert.equal(tick,79);assert.equal(hit.target,foe);assert.equal(self.energy,5);
        near(hit.x,world[foe].x-sign*1.05);assert.ok(Object.isFrozen(hit)&&Object.isFrozen(hit.direction));
        hits++;return push(host,hit.target,100,hit.direction,5);
      }})};
    const g=game(...seats),atHit=run(g,80);
    near(atHit.actors[1-side].vx,0);
    assert.equal(atHit.orbs[0].energy,5);
    const f=run(g,85);
    assert.equal(hits,1);assert.equal(f.orbs.length,0);
    assert.equal(f.stats[side].mpSpent,14.4);assert.equal(f.stats[side].spent,19.4);
    near(f.actors[1-side].vx,20*(1-.9**5)*sign);
  }
});
test('命中后创造的冰球立即执行 onCreate，下一帧才参与施力与飞行',()=>{
  let born;
  const g=game(shoot(({hit,host})=>[
    make({kind:'ice',energy:1,onCreate({tick,host}){born=tick;return push('blue',host,2,hit.direction)}}),
    {type:'release',target:host,amount:5}
  ]));
  const f=run(g,80);
  assert.equal(born,79);
  const o=f.orbs[0];assert.equal(o.kind,'ice');assert.equal(o.vx,0);
  near(o.x,spawns[1].x-1.05-.5);
  near(run(g,81).orbs[0].x,o.x+2/60);
});
test('横移躲开、冰火抵消、挡石完全拦截均不会触发后续推人',()=>{
  for(const amber of [
    {onCreate:()=>({type:'move',x:0,y:1})},
    {onCreate:()=>make({source:'amber',kind:'ice',onCreate:({host})=>launch('amber',host,-1)})},
    {onCreate:()=>make({source:'amber',kind:'rock',dx:-1,dy:0})}
  ]){
    const g=game(shoot(()=>assert.fail('不应命中')),amber),f=run(g,110);
    assert.equal(f.stats[0].mpSpent,14.4);assert.equal(g.events.some(e=>e.type==='hit'),false);
  }
});
test('部分付款引起半径缩小，同一次穿过不能反复触发',()=>{
  const g=game(shoot(({host,hit})=>push(host,hit.target,10)));
  const f=run(g,85);
  assert.equal(g.events.filter(e=>e.type==='hit').length,1);
  assert.equal(f.orbs[0].energy,4.9);
});
test('命中可选第三颗球、角色和命中球。超额与冒用敌方不自动补扣',()=>{
  let bank;
  const g=game({onCreate:()=>make({kind:'ice',energy:15,after:10,onTimer:({host})=>push('blue',host,30,[0,-1],5),onCreate:({host})=>{
    bank=host;return push('blue',host,30,[0,1],5);
  }}),after:18,onTimer:()=>make({onCreate:({host})=>launch('blue',host),onHit({host,hit}){
    return [{type:'release',target:host,amount:4.8},push('amber',hit.target,10),
      push(host,hit.target,50),push(bank,hit.target,10),push('blue',hit.target,10),push(host,hit.target,20)];
  }})});
  const before=run(g,98),f=run(g,99);
  assert.equal(f.stats[0].failed,2);near(f.actors[1].vx,.8);
  assert.equal(f.orbs.length,1);assert.ok(f.orbs[0].energy<15);
  near(f.stats[0].mpSpent-before.stats[0].mpSpent,.7);
  assert.equal(f.actors[1].energy,140);
});
test('融合后双方的回调和计时仍在，只花自己的能量份额',()=>{
  const hits=[],timers=[];
  const entry=(me,v)=>({onCreate:()=>make({source:me,after:65,
    onCreate:({host})=>push(me,host,10,[Math.sign(v),0],Math.abs(v)),
    onTimer:({host,age})=>{timers.push([host,age])},
    onHit({host,hit,myShares}){
      hits.push([me,host,myShares[host],hit.target]);
      return [{type:'release',target:host,amount:5.1},push(host,hit.target,100,[1,0],5)];
    }
  })});
  const g=game(entry('blue',20),entry('amber',-4));
  const f=run(g,100);
  assert.deepEqual(timers,[['fusion1',65],['fusion1',65]]);
  assert.deepEqual(hits.map(x=>x.join()).sort(),['amber,fusion1,5,amber','blue,fusion1,5,amber']);
  assert.deepEqual(f.stats.map(s=>s.failed),[1,1]);
  assert.equal(f.orbs.length,0);
});
test('岩石也可触发。伪造命中字段不能享受接触价格',()=>{
  const g=game({onCreate:()=>[
    {...push('blue','amber',10),contact:true,hit:{target:'amber'}},
    make({kind:'rock',dx:1,dy:0,energy:15,
      onCreate:({host})=>push('blue',host,100,[1,0],16),
      onHit:({hit})=>push('blue',hit.target,20)})
  ]});
  const f=run(g,180);
  near(g.events.find(e=>e.type==='push').cost,.6);
  assert.equal(g.events.filter(e=>e.type==='hit').length,1);
  assert.equal(f.stats[0].failed,0);
});
test('新造物递归创建仍受滚动预算限制，耗尽后不补发',()=>{
  let called=0;
  function nested(){called++;return make({energy:1,onCreate:nested})}
  const g=game({onCreate:nested});
  const f=run(g,1);
  assert.equal(f.stats[0].used,120);assert.equal(called,60);
  assert.equal(f.stats[0].casts,60);assert.equal(f.orbs[0].energy,60);
  run(g,65);assert.equal(called,60);
});
test('拒绝无效定时、非法回调和重复周期入口，校验失败不扣费',()=>{
  const g=game({onCreate:()=>[make({onTimer(){}}),make({onTimer(){},after:0}),
    make({onHit:'bad'}),make({onTick(){},decide(){}})]});
  const f=run(g,1);
  assert.equal(f.stats[0].failed,4);assert.equal(f.stats[0].spent,0);assert.equal(f.orbs.length,0);
});
test('追焰的命中消耗使用球能，含触发的回放可以逐帧复算',()=>{
  const series=match(),plans=['hunt','wall'],human=false;
  const g=series.begin(plans.map((id,i)=>fighter(i,id)));
  run(g,Infinity);
  assert.ok(g.events.some(e=>e.type==='push' && e.ballPaid && e.cost===1 && e.force===100));
  const r=report(series,[{game:g,plans,human,commands:[]}]);
  const replay=restore(JSON.parse(JSON.stringify(r))).rounds[0].game;
  assert.deepEqual(replay.frames[196],g.frames[196]);
});
