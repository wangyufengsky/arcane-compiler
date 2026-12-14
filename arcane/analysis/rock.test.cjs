'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ball, fly } = require('./flight.cjs');
const { rock, obstruction, intercept } = require('./terrain.cjs');
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8,a+' 与 '+b+' 不符');
const stone = (cost,x,vx=0) => ({...rock(cost),x,y:0,vx});

test('轻石撞重石，动量守恒，双方损耗耐久并按新速度走完余下时间', () => {
  for (const reverse of [false,true]) {
    const a=stone(20,0,10), b=stone(40,7);
    const {contacts,survivors}=fly(reverse?[b,a]:[a,b],1);
    assert.equal(contacts.length,1);
    assert.equal(survivors.length,2);
    const t=(7-a.r-b.r)/10;
    near(contacts[0].time,t);
    near(a.vx,0);
    near(b.vx,5);
    near(a.mass*a.vx+b.mass*b.vx,200);
    near(a.x,10*t);
    near(b.x,7+5*(1-t));
    assert.deepEqual([a.hp,b.hp,a.mass,b.mass],[10,30,20,40]);
    assert.equal(fly([a,b],1).contacts.length,0);
  }
});

test('斜撞逐轴守恒动量，切向速度不变，贴住但正在分离时不再结算', () => {
  const a=stone(20,0,6), b=stone(20,5);
  b.y=1.5;
  const {contacts}=fly([a,b],0.5);
  assert.equal(contacts.length,1);
  near(a.vx+b.vx,6);
  near(a.vy+b.vy,0);
  near(-0.6*a.vx+0.8*a.vy,-3.6);
  near(-0.6*b.vx+0.8*b.vy,0);
  assert.deepEqual([a.hp,b.hp],[15.2,15.2]);
  assert.equal(fly([a,b],1).contacts.length,0);
});

test('静止贴合或切向擦过不损耗，强烈碰撞能使两石同时破碎', () => {
  const a=stone(20,0), b=stone(20,2.5);
  assert.equal(fly([a,b],1).contacts.length,0);
  b.y=2.5;
  a.vx=5;
  assert.equal(fly([a,b],1).contacts.length,0);
  assert.deepEqual([a.hp,b.hp],[20,20]);
  const l=stone(5,0,4), r=stone(5,5,-4);
  assert.equal(fly([l,r],1).survivors.length,0);
  assert.deepEqual([l.hp,r.hp],[0,0]);
  near(l.mass*l.vx+r.mass*r.vx,0);
});

for (const kind of ['ice','fire']) {
  test(kind+' 撞岩石，球弱则石留，等量则都消失，球强则缩小后继续飞', () => {
    for (const energy of [10,20,50]) {
      const s=stone(20,6), orb=ball(kind,energy,{vx:10});
      const {contacts,survivors}=fly([s,orb],1);
      assert.equal(contacts.length,1);
      assert.equal(contacts[0].each,Math.min(20,energy));
      assert.equal(s.hp,Math.max(0,20-energy));
      assert.equal(orb.energy,Math.max(0,energy-20));
      assert.equal(survivors.length,energy===20?0:1);
      if (energy<20) assert.deepEqual([s.mass,s.r],[20,1.25]);
      if (energy>20) {
        assert.equal(survivors[0],orb);
        assert.deepEqual([orb.energy,orb.mass,orb.vx,orb.vy],[30,6,10,0]);
        near(orb.radius,Math.sqrt(6)/2);
        near(orb.x,10);
      }
    }
  });
}

test('破石后同一步内穿过第二块岩石、再遇冰球，按接触时的余量结算', () => {
  const a=stone(20,5), b=stone(10,11);
  const fire=ball('fire',50,{vx:20}), ice=ball('ice',5,{x:17});
  const {contacts,survivors}=fly([fire,ice,b,a],1);
  assert.deepEqual(contacts.map(c=>c.each),[20,10,5]);
  assert.deepEqual(survivors,[fire]);
  near(contacts[1].time,(11-b.r-Math.sqrt(6)/2)/20);
  assert.deepEqual([fire.energy,fire.mass,fire.vx,a.hp,b.hp],[15,3,20,0,0]);
  near(fire.x,20);
  assert.equal(obstruction({x:0,y:0},fire,a,0.5),null);
});

test('移动岩石使用当前耐久，斜向冰球通过后不变向、不减速', () => {
  const s=stone(20,4.2,-1), orb=ball('ice',15.3,{vx:6,vy:8});
  s.y=4.8;
  s.hp=10.2;
  fly([orb,s],1);
  assert.deepEqual([orb.energy,orb.vx,orb.vy,s.hp],[5.1,6,8,0]);
  near(orb.x,6);
  near(orb.y,8);
});

test('同一步中先撞石再碰火球，按撞后的速度求交、按受损后的耐久抵消', () => {
  const a=stone(20,0,10), b=stone(40,7);
  const orb=ball('fire',40,{x:13,vx:-2});
  const {contacts,survivors}=fly([a,b,orb],1);
  assert.deepEqual(contacts.map(c=>c.type),['rock-impact','rock-spell']);
  assert.deepEqual(contacts[0].after,[10,30]);
  assert.equal(contacts[1].each,30);
  assert.deepEqual(survivors,[a,orb]);
  assert.deepEqual([b.hp,orb.energy,orb.vx],[0,10,-2]);
  near(orb.x,11);
});

test('地形线段拦截和飞行试算共用等量扣除规则', () => {
  const s=stone(20,5), orb=ball('fire',25);
  assert.ok(intercept(s,orb,{x:10,y:0},orb));
  assert.deepEqual([s.hp,orb.energy],[0,5]);
});
