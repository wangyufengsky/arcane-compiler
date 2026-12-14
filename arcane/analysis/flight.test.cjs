'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ball, fly } = require('./flight.cjs');
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' 与 '+b+' 不符');

test('等量冰火在一步内交会，均停在首次接触的位置并消散', () => {
  const fire = ball('fire',5,{vx:20}), ice = ball('ice',5,{x:11,vx:-20});
  const {survivors,contacts} = fly([fire,ice],1);
  assert.deepEqual(survivors,[]);
  near(contacts[0].time,0.25);
  assert.deepEqual([fire.x,ice.x,fire.energy,ice.energy],[5,6,0,0]);
  assert.equal(fly([fire,ice],1).contacts.length,0);
});

for (const kind of ['fire','ice']) {
  test(kind+' 强的一方变小变轻，斜向飞行的速度、方向和终点不变', () => {
    const strong = ball(kind,50,{vx:6,vy:8});
    const weak = ball(kind==='fire'?'ice':'fire',30,{x:6,y:8,vx:-6,vy:-8});
    const oldRadius = strong.radius;
    const {survivors,contacts} = fly([weak,strong],1);
    assert.equal(survivors.length,1);
    assert.equal(survivors[0],strong);
    assert.deepEqual(contacts[0].after,[0,20]);
    assert.ok(strong.radius<oldRadius);
    assert.deepEqual([strong.mass,strong.radius,strong.vx,strong.vy],[4,1,6,8]);
    near(strong.x,6);
    near(strong.y,8);
  });
}

test('同一步连续相消时重算半径，擦身而过的球不再扣能', () => {
  const ice = ball('ice',50,{vx:20});
  const first = ball('fire',30,{x:6,vx:-1});
  const pass = ball('fire',5,{x:12,y:1.7,vx:-1});
  const last = ball('fire',5,{x:17,vx:-1});
  const {contacts,survivors} = fly([last,pass,ice,first],1);
  assert.deepEqual(contacts.map(c=>c.each),[30,5]);
  near(contacts[1].time,(17-1.5)/21);
  assert.deepEqual([ice.energy,pass.energy,ice.vx],[15,5,20]);
  near(ice.x,20);
  const spent = contacts.reduce((n,c)=>n+2*c.each,0);
  assert.equal(spent+survivors.reduce((n,b)=>n+b.energy,0),90);
});

test('两对冰火在区间终点同时接触都能结算', () => {
  const balls = [0,4].flatMap(y=>[
    ball('fire',5,{y,vx:1}),ball('ice',5,{x:3,y,vx:-1})
  ]);
  assert.equal(fly(balls,1).contacts.length,2);
});

test('按接触时的余额扣账，小数能量和创建时的半径倍率得到保留', () => {
  const fire = ball('fire',20,{size:2,vx:5}), ice = ball('ice',5.1,{x:6,vx:-3});
  fire.energy = 10.2;
  fly([fire,ice],1);
  assert.equal(fire.energy,5.1);
  near(fire.radius,Math.sqrt(5.1/5));
});

test('相向火球动量相抵，在质心留下静止的新球，旧球不再可用', () => {
  const a = ball('fire',30,{vx:10}), b = ball('fire',20,{x:15,vx:-15});
  const {survivors,contacts} = fly([a,b],1);
  assert.equal(survivors.length,1);
  const [out] = survivors;
  assert.deepEqual([out.kind,out.energy,out.mass,out.vx,out.vy],['fire',50,10,0,0]);
  near(out.x,6);
  near(out.radius,Math.sqrt(10)/2);
  assert.deepEqual([a.energy,b.energy],[0,0]);
  assert.deepEqual(contacts.map(c=>c.type),['merge']);
});

test('冰球追尾后以共同速度走完余下时间，交换输入次序结果不变', () => {
  for (const reverse of [false,true]) {
    const a = ball('ice',5,{vx:10}), b = ball('ice',15,{x:4,vx:2});
    const {survivors} = fly(reverse ? [b,a] : [a,b],1);
    assert.equal(survivors.length,1);
    const [out] = survivors;
    assert.deepEqual([out.kind,out.energy,out.mass,out.vx,out.vy],['ice',20,4,4,0]);
    near(out.x,7);
  }
});

test('斜向融合逐轴守恒动量，不同大小的球按接触时的面积相加', () => {
  const a = ball('fire',10.2,{vx:6,size:2}), b = ball('fire',5.1,{x:3,y:3,vy:-6});
  const areaFactor = a.radius**2 + b.radius**2;
  const {survivors:[out]} = fly([a,b],1);
  assert.equal(out.energy,15.3);
  near(out.radius**2,areaFactor);
  near(out.vx,4);
  near(out.vy,-2);
  near(out.x,5);
  near(out.y,-1);
});

test('融合后的新球能在同一步内继续相消，按剩余能量缩小', () => {
  const a = ball('fire',5,{vx:10}), b = ball('fire',5,{x:2});
  const ice = ball('ice',5,{x:5});
  const {survivors,contacts} = fly([a,b,ice],1);
  assert.deepEqual(contacts.map(c=>c.type),['merge','cancel']);
  assert.ok(contacts[1].pair.includes(contacts[0].result));
  assert.equal(survivors.length,1);
  const [out] = survivors;
  assert.deepEqual([out.kind,out.energy,out.vx],['fire',5,5]);
  near(out.x,6);
  near(out.radius,0.5);
});
