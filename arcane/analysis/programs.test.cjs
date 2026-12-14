'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { role, fireball, createRock, push } = require('./magic-tools.cjs');
const { ball, fly } = require('./flight.cjs');
const { programs } = require('./programs.cjs');
const { terrain, ice } = require('./terrain.cjs');

test('双方角色和自主火球免费读取全场，距离和中间的岩石不遮挡观察', () => {
  const me=role(), rival=role(), orb=fireball(me,20), stone=createRock(me,20);
  Object.assign(rival,{x:299,y:0,vx:-4,hp:72});
  stone.x=150;
  orb.x=1;
  const frost=terrain({...ice,x:295}).ice;
  const a=programs({me,orb,stone},{rival,frost});
  const b=programs({rival},{me,orb,stone,frost});
  const views=[];
  for (const [sim,id] of [[a,'me'],[a,'orb'],[b,'rival']]) {
    sim.attach(id,({world})=>{views.push(world);});
  }
  assert.deepEqual(a.step(),[]);
  assert.deepEqual(b.step(),[]);
  assert.equal(views.length,3);
  for (const view of views) {
    assert.deepEqual(view,views[0]);
    assert.deepEqual([view.rival.x,view.rival.vx,view.rival.hp,view.rival.mp],[299,-4,72,100]);
    assert.deepEqual([view.orb.energy,view.orb.mass,view.stone.hp,view.frost.x],[20,4,20,295]);
  }
  assert.deepEqual([me.energy,orb.energy,rival.energy],[60,20,100]);
});

test('全场只读快照排除程序、私有记忆和未执行指令，下一步更新位置与存续状态', () => {
  const me=role(), rival=role(), orb=fireball(me,5);
  Object.assign(rival,{program:()=>{},memory:{plan:'turn'},nextAction:'move'});
  const frost=terrain({...ice,start:1,duration:1/60}).ice;
  const sim=programs({me,orb},{rival,frost}), views=[];
  sim.attach('me',({world})=>{views.push(world);});
  sim.step();
  const first=views[0];
  for (const key of ['program','memory','nextAction']) assert.ok(!(key in first.rival));
  assert.throws(()=>{first.rival.x=100;},TypeError);
  assert.throws(()=>{delete first.orb;},TypeError);
  assert.equal(rival.x,0);
  assert.ok(first.orb && !first.frost);
  rival.x=17;
  orb.energy=0;
  sim.step();
  assert.equal(first.rival.x,0);
  assert.equal(views[1].rival.x,17);
  assert.ok(!views[1].orb && views[1].frost);
  sim.step();
  assert.ok(!views[2].frost);
});

// 从同一个瞬间开始比较。创建与发射已付费，角色余 40 MP，球在 20 格外。
function launch() {
  const me=role(), orb=fireball(me,50);
  push(orb,[1,0],100,me);
  fly([orb],2);
  return {me,orb};
}

const steer = source => ({target:'orb',direction:[0,-1],impulse:20,source});

test('施法和传输分别计价，同样的转向不因改用远程供能而免除距离费', () => {
  for (const [host,source,cost,loss,mp,energy] of [
    ['me','me',4,0,36,50], ['me','orb',8,4,40,42],
    ['orb','orb',2,0,40,48], ['orb','me',4,2,36,50]
  ]) {
    const {me,orb}=launch(), sim=programs({me,orb});
    sim.attach(host,()=>steer(source));
    const [event]=sim.step();
    assert.deepEqual([event.host,event.source,event.cost,event.loss],[host,source,cost,loss]);
    assert.deepEqual([me.energy,orb.energy,orb.vx,orb.vy],[mp,energy,10,-2]);
  }
});

test('冰球远程供能损耗向上取到十分位，付款失败时日志和状态都不记支出', () => {
  const me=role(), ice=ball('ice',10,{x:5});
  const sim=programs({me,ice});
  sim.attach('ice',()=>({target:'ice',direction:[0,1],impulse:10,source:'me'}));
  me.energy=1.2;
  const [failed]=sim.step();
  assert.match(failed.error,/余额不足/);
  assert.deepEqual([failed.cost,failed.loss,me.energy,ice.vy],[0,0,1.2,0]);
  me.energy=1.3;
  const [ok]=sim.step();
  assert.deepEqual([ok.cost,ok.loss,me.energy,ice.vy,ice.energy],[1.3,0.3,0,5,10]);
});

test('角色负责发射，火球按目标当前位置自行调整，后续角色无需再发指令', () => {
  const me=role(), orb=fireball(me,50), beacon={x:20,y:-5};
  const sim=programs({me,orb},{beacon});
  sim.attach('me',({tick})=>tick===0
    ? {target:'orb',direction:[1,0],impulse:100,source:'me'} : null);
  sim.attach('orb',({self,world})=>{
    if (self.x<20) return;
    const target=world.beacon;
    return {target:'orb',direction:[target.x-self.x,target.y-self.y],impulse:20,source:'orb'};
  });
  assert.equal(sim.step()[0].host,'me');
  fly([orb],2);
  assert.equal(sim.step()[0].host,'orb');
  assert.deepEqual([me.energy,orb.energy,orb.vx,orb.vy],[40,48,10,-2]);
  fly([orb],0.1);
  beacon.x=orb.x;
  beacon.y=5;
  sim.step();
  assert.ok(orb.vy>0);
  assert.deepEqual([me.energy,orb.energy],[40,46]);
});

test('同一步内角色与火球都能施法，看到同一初始速度，费用和冲量各算一次', () => {
  const {me,orb}=launch(), sim=programs({me,orb});
  sim.attach('me',()=>({...steer('me'),direction:[1,0]}));
  sim.attach('orb',({self})=>self.vx===10 ? steer('orb') : null);
  assert.deepEqual(sim.step().map(e=>e.cost),[4,2]);
  assert.deepEqual([me.energy,orb.energy,orb.vx,orb.vy],[36,48,12,-2]);
});

test('魔法被完全抵消时，旧实体上的程序停止', () => {
  const {me,orb}=launch(), sim=programs({me,orb});
  let calls=0;
  sim.attach('orb',()=>{ calls++; return steer('me'); });
  sim.step();
  const result=fly([orb,ball('ice',50,{x:orb.x,y:orb.y})],0.1);
  assert.equal(result.survivors.length,0);
  assert.deepEqual(sim.step(),[]);
  assert.deepEqual([calls,me.energy,orb.energy],[1,36,0]);
});

test('火球自付耗尽，余下请求立即停止', () => {
  const me=role(), orb=fireball(me,5), sim=programs({me,orb});
  sim.attach('me',()=>null);
  sim.attach('orb',()=>[{...steer('orb'),impulse:50},steer('me')]);
  assert.equal(sim.step().length,1);
  assert.deepEqual([orb.energy,me.energy],[0,95]);
  assert.deepEqual(sim.step(),[]);
});

test('岩石程序可由远处的角色供能，不能消耗耐久或对方的魔力', () => {
  const me=role(), stone=createRock(me,20), rival=role();
  stone.x=20;
  rival.x=25;
  const sim=programs({me,stone},{rival});
  assert.throws(()=>sim.attach('rival',()=>null),/非己方/);
  sim.attach('stone',()=>['rival','stone','me'].map(source=>({
    source,target:'rival',direction:[1,0],impulse:20
  })));
  const log=sim.step();
  assert.match(log[0].error,/非己方/);
  assert.match(log[1].error,/耐久/);
  assert.deepEqual([log[2].cost,log[2].loss],[5,2.5]);
  assert.deepEqual([me.energy,stone.hp,rival.energy,rival.vx],[75,20,100,2]);
  stone.hp=0;
  assert.deepEqual(sim.step(),[]);
});
