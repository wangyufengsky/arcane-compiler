'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { rock, obstruction, rockImpact, intercept, run, heat, terrain, coverage, ice, fire } = require('./terrain.cjs');
const { HZ, motion } = ArcaneWorld;
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' 与 '+b+' 不符');

test('两名角色高速相撞会分开，双方都不受碰撞伤害', () => {
  const world = ArcaneWorld.create([{maxHP:80,maxMP:80},{maxHP:90,maxMP:70}]);
  const [a,b] = world.players;
  Object.assign(a,{x:10,y:5,vx:10});
  Object.assign(b,{x:11,y:5,vx:-10});
  ArcaneWorld.step(world,[{},{}]);
  near(b.x-a.x,a.r+b.r);
  near(a.vx,0);
  near(b.vx,0);
  assert.deepEqual([a.hp,b.hp],[80,90]);
});

const runner = () => ({x:12,y:5,vx:0,vy:0,r:0.5,hp:80});
test('角色撞石、石撞角色和相向运动，正面接近速度相同则双方损失相同', () => {
  for (const [vx,sx] of [[10,0],[0,-10],[4,-6],[15,5]]) {
    const actor=runner(), stone=rock();
    actor.vx=vx;
    stone.vx=sx;
    assert.equal(rockImpact(actor,stone,0.1),6);
    assert.deepEqual([actor.hp,stone.hp],[74,14]);
  }
});
test('正常跑动、同速并行、分离、切向擦过和已破碎的岩石不造成伤害', () => {
  const actor=runner(), stone=rock();
  actor.vx=4;
  assert.equal(rockImpact(actor,stone,1),0);
  actor.vx=stone.vx=10;
  assert.equal(rockImpact(actor,stone,1),0);
  stone.vx=20;
  assert.equal(rockImpact(actor,stone,1),0);
  stone.vx=0;
  actor.y=stone.y+stone.r+actor.r;
  assert.equal(rockImpact(actor,stone,1),0);
  actor.y=stone.y;
  assert.equal(stone.hp,20);
  stone.hp=0;
  assert.equal(rockImpact(actor,stone,1),0);
  assert.equal(actor.hp,80);
});
test('只算正面接近的分量，贴住不重复扣血，分开再撞可再次受伤', () => {
  const actor=runner(), stone=rock();
  actor.vx=10;
  actor.y+=1.4; // 偏移为半径和的 0.8 倍，正面分量为 6。
  near(rockImpact(actor,stone,1),2);
  actor.y=stone.y;
  actor.x=stone.x-stone.r-actor.r;
  for(let i=0;i<HZ;i++) assert.equal(rockImpact(actor,stone),0);
  near(actor.hp,78);
  near(stone.hp,18);
  actor.x=12;
  near(rockImpact(actor,stone,0.1),6);
  near(actor.hp,72);
  near(stone.hp,12);
});
test('一步越过整块岩石也能检出碰撞，角色剩余生命不限制岩石损耗', () => {
  const actor=runner(), stone=rock();
  actor.vx=10;
  actor.hp=3;
  assert.equal(rockImpact(actor,stone,1),3);
  assert.deepEqual([actor.hp,stone.hp],[0,14]);
});
test('剧烈碰撞一次撞碎岩石，立即恢复通行且不再拦截魔法或造成伤害', () => {
  const actor=runner(), stone=rock(), end={x:18,y:5};
  actor.vx=25;
  assert.ok(obstruction(actor,end,stone,actor.r));
  assert.equal(rockImpact(actor,stone),20);
  assert.deepEqual([actor.hp,stone.hp],[60,0]);
  assert.equal(obstruction(actor,end,stone,actor.r),null);
  const orb={r:0.17,energy:5};
  assert.equal(intercept(stone,actor,end,orb),false);
  assert.equal(orb.energy,5);
  assert.equal(rockImpact(actor,stone),0);
});
test('光弹和多次碰撞消耗同一份岩石耐久，十分位损耗可准确归零', () => {
  const actor=runner(), stone=rock(), end={x:18,y:5};
  assert.ok(intercept(stone,actor,end,{r:0.17,energy:19}));
  actor.vx=4.1;
  // 每段从相同的分离位置重新开始。
  for(let i=0;i<10;i++) assert.equal(rockImpact(actor,stone,0.1),0.1);
  assert.deepEqual([actor.hp,stone.hp],[79,0]);
  assert.equal(obstruction(actor,end,stone,actor.r),null);
});

test('地火只结算停留时段，离开即停止，重新进入继续，四秒后熄灭', () => {
  const frames = run({flame:true});
  near(frames[2*HZ].loss,0);
  near(frames[3*HZ].loss,5);
  near(frames[5*HZ].loss,5);
  const inside = {x:12,y:5}, outside = {x:18,y:5};
  near(heat(outside,inside,180),5/HZ/3);
  near(heat(inside,inside,240),0);
  near(run({flame:true,release:true}).at(-1).loss,10);
});
test('冰面不改匀速直行，松手滑得更远，换向会保留更多原速度', () => {
  near(run({frost:true}).at(-1).x,run().at(-1).x);
  const dry = run({release:true}), ice = run({release:true,frost:true});
  near(dry[135].x,ice[135].x);
  assert.ok(ice.at(-1).x > dry.at(-1).x + 1);
  const p = { x:13,y:5,vx:4,vy:0 }, turn = {x:0,y:1};
  const normal = motion(p,[],turn,4);
  const slippery = motion(p,[{...p,kind:'inertia',power:4,r:4}],turn,4);
  assert.ok(slippery.vx>normal.vx && slippery.vy<normal.vy);
});
test('原地岩石挡住双向直行和穿过它的光弹，绕行可通过，耐久归零后恢复直路', () => {
  const stone = rock(), a = {x:2,y:5}, b = {x:22,y:5}, detour = {x:14,y:1};
  const hit = (from,to,radius) => !!obstruction(from,to,stone,radius);
  assert.ok(hit(a,b,.5) && hit(b,a,.5));
  assert.ok(!hit(a,detour,.5) && !hit(detour,b,.5));
  near(run({obstacle:'still'}).at(-1).x,12.25);
  for (const [energy,left] of [[12,8],[8,0]]) {
    const orb = {r:.17,energy};
    assert.ok(intercept(stone,a,b,orb));
    assert.deepEqual([orb.energy,stone.hp],[0,left]);
  }
  assert.equal(stone.hp,0);
  assert.ok(!hit(a,b,.5) && !hit(a,b,.17));
});
test('同一推力使石块在普通地面挡路，在冰上滑出通道，冰消失后石块留在新位置', () => {
  const dry = run({obstacle:'push'});
  const ice = run({obstacle:'push',frost:true});
  near(5-dry.at(-1).y,.78125);
  near(5-ice.at(-1).y,3.125);
  near(ice[4*HZ].y,ice.at(-1).y);
  assert.ok(dry.at(-1).blocked && !ice.at(-1).blocked);
  near(ice.at(-1).x,22);
});

test('同地点等量冰火抵消，松手距离与普通地面一致，岩石仍能阻挡', () => {
  const opts = {frost:true, flame:true, release:true};
  near(run(opts).at(-1).x,run({release:true}).at(-1).x);
  const still = run({...opts, release:false, obstacle:'still'}).at(-1);
  assert.ok(still.blocked);
  near(still.loss,0);
  const pushed = run({...opts, release:false, obstacle:'push'}).at(-1);
  assert.ok(!pushed.blocked);
  near(pushed.loss,0);
  near(run({flame:true,obstacle:'push'}).at(-1).loss,10);
});

test('局部相交只清空交集，跨过火区、普通地面和冰面时分别结算', () => {
  const cold = {...ice,x:14,r:2,energy:20};
  const zones = terrain(fire,cold);
  assert.deepEqual(zones,terrain(cold,fire));
  const a = {x:10,y:5}, b = {x:16,y:5};
  near(heat(a,b,0,zones),5/HZ/3);
  near(coverage(a,b,0,zones.ice,zones.fire),1/3);
  const mid = {x:13,y:5};
  near(heat(mid,mid,0,zones),0);
  near(coverage(mid,mid,0,zones.ice,zones.fire),0);
});

test('同范围 20 点地火对 15 点冰，只留下 1 秒地火，反向同理', () => {
  const cold = {...fire,kind:'ice',energy:15};
  const hot = terrain(fire,cold);
  near(hot.fire.overlapEnd,HZ);
  near(hot.ice.overlapEnd,0);
  near(heat(fire,fire,HZ-1,hot),5/HZ);
  near(heat(fire,fire,HZ,hot),0);
  const frozen = terrain({...cold,energy:20},{...fire,energy:15});
  near(frozen.ice.overlapEnd,HZ);
  near(frozen.fire.overlapEnd,0);
});

test('后施放只抵消当时的余量，已耗掉的部分不会在对方到期后恢复', () => {
  const later = {...fire,kind:'ice',start:2*HZ,energy:10,duration:1};
  const zones = terrain(later,fire);
  near(heat(fire,fire,2*HZ-1,zones),5/HZ);
  for (const tick of [2*HZ,3*HZ,4*HZ]) {
    near(heat(fire,fire,tick,zones),0);
    near(coverage(fire,fire,tick,zones.ice,zones.fire),0);
  }
});

test('错开时间或位置，原来的地形持续时间不变', () => {
  for (const cold of [{...ice,start:4*HZ},{...ice,x:20}]) {
    const zones = terrain(fire,cold);
    assert.equal(zones.fire.overlapEnd,zones.fire.end);
    assert.equal(zones.ice.overlapEnd,zones.ice.end);
  }
});
