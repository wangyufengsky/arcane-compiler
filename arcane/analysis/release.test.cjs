'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {role,createOrb,release}=require('./magic-tools.cjs');
const {fly}=require('./flight.cjs');
const {programs,stepTogether}=require('./programs.cjs');
const {terrain,heat}=require('./terrain.cjs');
const {shareOf}=require('./shares.cjs');
const {spells,simulate}=require('../release/scenes.cjs');
const {DT}=ArcaneWorld;

test('同一颗球可分次释放，能量随地形转移，速度不变，地形只在落点生效四秒',()=>{
  for(const kind of ['ice','fire']){
    const me=role(),o=Object.assign(createOrb(kind,me,50),{vx:6,vy:8,x:2,y:3});
    const field=release(o,20,30);
    assert.deepEqual(field,{kind,x:2,y:3,r:2,start:30,energy:20,duration:4});
    assert.deepEqual([o.mass,o.radius,o.vx,o.vy],[6,Math.sqrt(6)/2,6,8]);
    fly([o],1);
    assert.deepEqual([field.x,field.y,o.x,o.y],[2,3,8,11]);
    const rest=release(o,30,90);
    assert.deepEqual([rest.x,rest.y,rest.energy,o.energy,me.energy],[8,11,30,0,50]);
    assert.throws(()=>release(o,1));
    const zones=terrain(field);
    assert.equal(heat(field,field,30,zones),kind==='ice'?0:5*DT);
    assert.equal(heat(field,field,270,zones),0);
  }
});
test('禁止负数、超额、非球体和伪造归属，失败不改动原球',()=>{
  const a=role(),o=createOrb('fire',a,5,1,a,'a');
  for(const n of [0,-1,1.01,5.1,NaN,Infinity,'2']) assert.throws(()=>release(o,n));
  assert.throws(()=>release(a,1));
  assert.throws(()=>release(o,3,0,'b'));
  assert.equal(o.energy,5);
  assert.equal(release(o,.1,0,'a').energy,.1);
  assert.equal(o.energy,4.9);
});
test('只有己方程序能展开原球，按实际执行次数收费，禁止指定任意落点',()=>{
  const a=role(),b=role(),o=createOrb('ice',a,10);
  const p=programs({a,o},{b},{budgetPerSecond:2}),q=programs({b},{a,o});
  const req={type:'release',target:'o',amount:4,x:100,y:999,kind:'fire'};
  p.attach('o',()=>[req,req]);q.attach('b',()=>req);
  const [[ok],[denied]]=stepTogether(p,q);
  assert.match(denied.error,/对手/);
  assert.deepEqual([p.used,o.energy,ok.field.kind,ok.field.x,ok.field.y],[2,6,'ice',0,0]);
  assert.deepEqual(p.step(),[]);
});
test('融合球只释放请求方的份额，余球原速飞行，另一方仍能展开剩余全部',()=>{
  const a=role(),b=role(),x=createOrb('fire',a,30),y=createOrb('fire',b,20);
  x.vx=y.vx=10;
  const p=programs({a,x},{b,y}),q=programs({b,y},{a,x});
  const order=(target,amount)=>({type:'release',target,amount});
  p.attach('x',({host,tick})=>tick?null:[order(host,31),order(host,30),order(host,1)]);
  q.attach('y',({host,tick})=>tick?order(host,20):null);
  const {survivors:[out]}=fly([x,y],0);
  const [[over,ok,empty]]=stepTogether(p,q);
  assert.match(over.error,/份额/);assert.match(empty.error,/份额/);
  assert.deepEqual([ok.field.energy,out.mass,out.vx,shareOf(out,'b')],[30,4,10,20]);
  fly([out],DT);
  const [, [last]]=stepTogether(p,q);
  assert.deepEqual([last.field.x,last.field.energy,out.energy],[10*DT,20,0]);
});
test('八种招式所有回放帧都守恒，调到最小和最大释放量仍在场内',()=>{
  assert.equal(spells.length,8);
  for(const s of spells){
    const pair=['clash','share'].includes(s.id);
    for(const [amount,gap] of [[s.amount,s.gap],[1,pair?150:72],[s.id==='share'?30:50,pair?30:3]]){
      const {initial,frames,events}=simulate(s.id,amount,gap);
      assert.ok(events.length);
      for(const f of frames){
        assert.equal(f.released+f.energy+f.cancelled,initial,s.id);
        assert.ok(f.orbs.every(o=>o.x>=0&&o.x<=60&&o.y>=0&&o.y<=27));
        assert.ok(f.actors.every(p=>p.energy>=0 && p.hp>=0));
      }
    }
  }
});
test('预设的释放时机由轨迹与接触决定，冰面确实让刹车距离变长',()=>{
  assert.deepEqual(simulate('chain').events.map(e=>e.amount),[10,10,10,10,10]);
  assert.equal(simulate('road').events.length,50);
  assert.equal(simulate('ring').events.length,10);
  const slide=simulate('slide').frames.at(-1);
  assert.ok(slide.baseline-slide.actors[1].x>2.3);
  const mine=simulate('mine'), tick=mine.events[0].tick;
  assert.ok(mine.frames[tick-1].actors[1].x>33.6 && mine.frames[tick].actors[1].x<=33.6);
  const clash=simulate('clash').frames[210].zones[0];
  assert.equal(clash.fire.overlapEnd,210);
  assert.ok(clash.ice.overlapEnd>210 && clash.ice.overlapEnd<clash.ice.end);
  assert.deepEqual(simulate('share').events.map(e=>e.amount),[30,20]);
  assert.deepEqual(simulate('share',10).frames.at(-1).orbs[0].portion,[20,0]);
  assert.equal(simulate('blast').frames[180].actors[1].hp,100);
  assert.ok(simulate('blast').frames.at(-1).actors[1].hp<52);
});
