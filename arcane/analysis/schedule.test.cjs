'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const { programs }=require('./programs.cjs');
const { role, fireball, createRock }=require('./magic-tools.cjs');
const { fly }=require('./flight.cjs');
const { HZ, DT }=ArcaneWorld;

test('一秒内角色决策 10 次、追踪球调整 10 次、防御程序检查 60 次，普通球自由滑行',()=>{
  const me=role(), tracker=fireball(me,20), guard=createRock(me,20), plain=fireball(me,5);
  const sim=programs({me,tracker,guard,plain},{goal:{x:0,y:30}});
  Object.assign(plain,{x:5,vx:5});
  let moves=0, checks=0;
  const adjustments=[];
  sim.attach('me',()=>{moves++;},10);
  sim.attach('tracker',({self,world})=>({
    target:'tracker',source:'tracker',impulse:1,
    direction:[world.goal.x-self.x,world.goal.y-self.y]
  }),10);
  sim.attach('guard',({world})=>{if(world.plain.x>0) checks++;},60);
  for(let i=0;i<HZ;i++){
    adjustments.push(...sim.step());
    fly([plain,tracker],DT);
  }
  assert.deepEqual([moves,checks],[10,60]);
  assert.deepEqual(adjustments.map(e=>e.tick),[0,6,12,18,24,30,36,42,48,54]);
  assert.equal(sim.used,90); // 80 次程序执行，10 次操作请求。
  assert.deepEqual([me.energy,plain.energy,tracker.energy],[55,5,19]);
  assert.ok(Math.abs(plain.x-10)<1e-9 && tracker.y>0);
});

test('不能整除 60 的频率均匀排入物理步，低于每秒一次也不漂移',()=>{
  const sim=programs({me:role()});
  const ticks=[], slow=[];
  sim.attach('me',({tick})=>{ticks.push(tick);},7);
  sim.attach('me',({tick})=>{slow.push(tick);},0.5);
  for(let i=0;i<10*HZ;i++) sim.step();
  assert.equal(ticks.length,70);
  assert.deepEqual(ticks.slice(0,7),[0,9,18,26,35,43,52]);
  assert.deepEqual(slow,[0,120,240,360,480]);
});

test('对局中可切换频率和暂停。当前步已排好的程序不受其他程序临时调频影响',()=>{
  const sim=programs({me:role()});
  const ticks=[];
  sim.attach('me',({tick})=>{
    if(tick===2) setHz(60);
    if(tick===5) setHz(0);
    if(tick===8) setHz(10);
  });
  const setHz=sim.attach('me',({tick})=>{ticks.push(tick);},1);
  for(const invalid of [-1,NaN,61,Infinity]) assert.throws(()=>setHz(invalid),/频率/);
  for(let i=0;i<16;i++) sim.step();
  assert.deepEqual(ticks,[0,3,4,5,9,15]);
});

test('角色和实体共享最近一秒的预算，耗尽时物理继续，恢复后只处理当前步',()=>{
  const me=role(), orb=fireball(me,10);
  orb.vx=4;
  const sim=programs({me,orb},{},{budgetPerSecond:3});
  const entries=[];
  sim.attach('me',({tick})=>{entries.push(tick);});
  sim.attach('orb',()=>({target:'orb',source:'orb',impulse:10,direction:[0,1]}));
  const events=[];
  for(let i=0;i<=HZ;i++){
    events.push(...sim.step());
    if(i<HZ) fly([orb],DT);
  }
  assert.deepEqual(entries,[0,60]);
  assert.deepEqual(events.map(e=>e.tick),[0,60]);
  assert.equal(orb.energy,8);
  // 第一次受推前质量为 10 / 5 = 2，沿 y 的速度增量为 10 / 2 = 5。
  assert.ok(Math.abs(orb.x-4)<1e-9 && Math.abs(orb.y-5)<1e-9);
});

test('只够执行程序时不施力、不扣魔力，也不把旧请求留到下一秒',()=>{
  const me=role(), orb=fireball(me,10);
  const sim=programs({me,orb},{},{budgetPerSecond:1});
  const pause=sim.attach('me',()=>({target:'orb',source:'me',impulse:10,direction:[1,0]}));
  assert.deepEqual(sim.step(),[]);
  assert.equal(sim.used,1);
  pause(0);
  for(let i=0;i<HZ;i++) assert.deepEqual(sim.step(),[]);
  assert.deepEqual([sim.used,me.energy,orb.vx],[0,90,0]);
});

test('失败请求仍占用计算额度，不影响对手的额度',()=>{
  const me=role(), rival=role();
  const a=programs({me},{rival},{budgetPerSecond:2});
  const b=programs({rival},{me},{budgetPerSecond:2});
  a.attach('me',()=>({target:'me',source:'rival',impulse:10,direction:[1,0]}));
  b.attach('rival',()=>({target:'rival',source:'rival',impulse:10,direction:[1,0]}));
  assert.match(a.step()[0].error,/非己方来源/);
  assert.deepEqual([a.used,b.used],[2,0]);
  assert.equal(b.step()[0].cost,1);
  assert.deepEqual([b.used,me.energy,me.vx,rival.energy,rival.vx],[2,100,0,99,1]);
});

test('跨越整秒边界不会凭空补满预算，暂停和重新挂载也不能重置用量',()=>{
  const sim=programs({me:role()},{},{budgetPerSecond:1});
  const calls=[];
  const setHz=sim.attach('me',({tick})=>{calls.push(tick);},0);
  for(let i=0;i<59;i++) sim.step();
  setHz(60);
  sim.step();
  setHz(0);
  sim.attach('me',({tick})=>{calls.push(tick);},60);
  for(let i=0;i<60;i++) sim.step();
  assert.deepEqual(calls,[59,119]);
});
