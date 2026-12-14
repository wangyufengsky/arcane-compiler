'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const { programs }=require('./programs.cjs');
const { role, fireball }=require('./magic-tools.cjs');
const { fly }=require('./flight.cjs');
const { HZ, DT }=ArcaneWorld;

test('十颗火球各自计算推力，全部报告就绪后同时出发，一秒后到达同一半径',()=>{
  const me=role(), rival=Object.assign(role(),{x:150,y:150});
  const ids=Array.from({length:10},(_,i)=>'orb'+i);
  // 从已布好阵的局面开始。十颗静止的球离目标分别为 10 到 19 格。
  const orbs=ids.map((id,i)=>{
    const a=i*2*Math.PI/ids.length;
    return Object.assign(fireball(me,5),{
      x:rival.x+(10+i)*Math.cos(a), y:rival.y+(10+i)*Math.sin(a)
    });
  });
  const sim=programs({me,...Object.fromEntries(ids.map((id,i)=>[id,orbs[i]]))},{rival});
  const orders=[], events=[];
  sim.attach('me',({tick,shared})=>{
    if(tick===0) shared.set('plan',{target:'rival',radius:6});
    if(!shared.get('go') && ids.every(id=>shared.get(id))){
      orders.push(tick);
      shared.set('go',true);
    }
  },10);
  for(const id of ids) sim.attach(id,({world,self,local,shared})=>{
    const plan=shared.get('plan');
    if(!plan || local.launched) return;
    if(!local.push){
      const target=world[plan.target];
      const dx=target.x-self.x, dy=target.y-self.y;
      const impulse=Math.round(self.mass*(Math.hypot(dx,dy)-plan.radius));
      local.push={target:id,source:id,direction:[dx,dy],impulse};
      shared.set(id,true);
    }
    if(shared.get('go')){
      local.launched=true;
      return local.push;
    }
  },10);
  for(let i=0;i<18+HZ;i++){
    events.push(...sim.step());
    assert.equal(fly(orbs,DT).contacts.length,0);
  }
  assert.deepEqual(orders,[12]);
  assert.deepEqual(events.map(e=>[e.tick,e.host,e.cost]),ids.map((id,i)=>[18,id,(4+i)/10]));
  for(const orb of orbs) assert.ok(Math.abs(Math.hypot(orb.x-rival.x,orb.y-rival.y)-6)<1e-9);
  assert.equal(me.energy,50);
  assert.ok(Math.abs(orbs.reduce((sum,orb)=>sum+orb.energy,0)-41.5)<1e-9);
});

test('同一步读取旧计划，读写均不保留嵌套对象的引用，同名写入按注册顺序覆盖',()=>{
  const me=role(), orb=fireball(me,5), sim=programs({me,orb});
  const plan={path:[{x:10}]};
  const seen=[];
  sim.attach('me',({tick,shared})=>{
    if(tick===0){
      shared.set('plan',plan);
      plan.path[0].x=20;
      shared.set('name','角色');
    }
    const copy=shared.get('plan');
    if(copy) copy.path[0].x=30;
    if(tick===1) shared.delete('plan');
  });
  sim.attach('orb',({tick,shared})=>{
    if(tick===0) shared.set('name','火球');
    seen.push([shared.get('plan')?.path[0].x,shared.get('name')]);
  });
  for(let i=0;i<3;i++) sim.step();
  assert.deepEqual(seen,[[undefined,undefined],[10,'火球'],[undefined,'火球']]);
});

test('私有记忆随程序保留，暂停不丢失，另一程序及新局从空白开始',()=>{
  const me=role(), sim=programs({me});
  const counts=[];
  function count({local}){
    local.n=(local.n??0)+1;
    counts.push(local.n);
  }
  const setHz=sim.attach('me',count);
  sim.step();
  setHz(0);
  sim.step();
  sim.attach('me',count);
  setHz(60);
  sim.step();
  const next=programs({me});
  next.attach('me',count);
  next.step();
  assert.deepEqual(counts,[1,2,1,1]);
});

test('火球消散后程序停止，已经报告的情报仍能被低频运行的角色读到',()=>{
  const me=role(), orb=fireball(me,5), sim=programs({me,orb});
  const reports=[];
  sim.attach('orb',({tick,shared})=>{
    shared.set('lastSeen',tick);
  });
  sim.attach('me',({shared})=>{reports.push(shared.get('lastSeen'));},10);
  sim.step();
  orb.energy=0;
  for(let i=0;i<6;i++) sim.step();
  assert.deepEqual(reports,[undefined,0]);
  assert.deepEqual([sim.used,me.energy],[3,95]);
});

test('双方同名计划互不串读，公开观察和对敌施力都不提供记忆访问权',()=>{
  const me=role(), rival=role(), orb=fireball(me,5);
  const a=programs({me,orb},{rival}), b=programs({rival},{me,orb});
  a.attach('orb',({tick,shared,local})=>{
    if(!tick){
      local.route='绕行';
      shared.set('plan','包围');
    } else assert.equal(shared.get('plan'),'包围');
  });
  b.attach('rival',({tick,shared,world})=>{
    for(const view of [world.me,world.orb]){
      assert.ok(!('local' in view) && !('shared' in view));
    }
    if(!tick){
      assert.equal(shared.get('plan'),undefined);
      shared.set('plan','撤退');
      return {target:'orb',source:'rival',direction:[1,0],impulse:1};
    }
    assert.equal(shared.get('plan'),'撤退');
  });
  a.step();
  b.step();
  assert.equal(orb.vx,1);
  a.step();
  b.step();
  const next=programs({me,orb},{rival});
  next.attach('me',({shared})=>assert.equal(shared.get('plan'),undefined));
  next.step();
});
