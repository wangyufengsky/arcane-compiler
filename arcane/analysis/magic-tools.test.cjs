// 独立算例，见 docs/magic-tools.md。只使用可信的试算参数，不加载正式裁判。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { drift, fly } = require('./flight.cjs');
const { rock, slide } = require('./terrain.cjs');
const { role, fireball, createRock, push } = require('./magic-tools.cjs');
const {teleport}=require('./legacy-teleport.cjs');

test('造岩石按投入付费，投入四倍，半径翻倍，质量和初始耐久都变为四倍', () => {
  const me=role();
  me.x=2;
  const light=createRock(me,5), heavy=createRock(me,20);
  assert.deepEqual([me.energy,light.mass,light.hp,light.r],[75,5,5,0.625]);
  assert.deepEqual([heavy.x,heavy.y,heavy.vx,heavy.vy,heavy.mass,heavy.hp,heavy.r],
    [2,0,0,0,20,20,1.25]);
  assert.throws(()=>createRock(me,80),/余额不足/);
  assert.throws(()=>createRock(me,-5),/投入/);
  assert.throws(()=>push(heavy,[1,0],10,light),/耐久/);
  assert.equal(me.energy,75);
  for (const stone of [light,heavy]) push(stone,[1,0],20,me);
  assert.deepEqual([light.vx,heavy.vx,me.energy],[4,1,71]);
  light.hp=0;
  assert.throws(()=>push(light,[1,0],10,me),/破碎/);
  assert.equal(me.energy,71);
});

test('标准火球保持静止，重球同推力更慢，放大只增加面积与费用', () => {
  const me = role(), small = fireball(me,5), big = fireball(me,50);
  drift(small,1);
  assert.deepEqual([small.x,small.y,small.mass,big.mass,me.energy], [0,0,1,10,45]);
  for (const ball of [small,big]) push(ball,[1,0],10,me);
  assert.deepEqual([small.vx,big.vx,me.energy], [10,1,43]);
  const wide = fireball(me,5,2);
  assert.deepEqual([wide.radius,wide.energy,me.energy], [1,5,23]);
});
test('角色留在原地，分十次追推远去的球终速相同，走得更短且付费更多', () => {
  function run(n) {
    const me = role(), ball = fireball(me,50);
    for (let i=0; i<n; i++) {
      push(ball,[1,0],100/n,me);
      drift(ball,1/n);
    }
    return [me.energy,ball.vx,ball.x];
  }
  assert.deepEqual(run(1), [40,10,10]);
  const [balance,speed,position] = run(10);
  assert.deepEqual([balance,speed], [38.6,10]);
  assert.ok(Math.abs(position - 5.5) < 1e-10);
});
test('传送质量和距离各十倍，价格相差一百倍', () => {
  const me = role(), ball = fireball(me,5);
  teleport(ball,{x:6,y:8},me);
  assert.equal(me.energy,94);
  const other = role();
  teleport(other,{x:60,y:80},other);
  assert.equal(other.energy,0);
});
test('角色支付或魔法自付，只有指定的来源扣款，本次速度增量相同', () => {
  function run(selfPay) {
    const me = role(), ball = fireball(me,50);
    push(ball,[1,0],100,selfPay?ball:me);
    return [me.energy,ball.energy,ball.vx,ball.mass];
  }
  assert.deepEqual(run(false), [40,50,10,10]);
  assert.deepEqual(run(true), [50,40,10,8]);
});
test('角色推动后由火球自主传送，保留速度，每一笔都能追溯', () => {
  const me = role(), ball = fireball(me,50);
  push(ball,[1,0],100,me);
  drift(ball,1);
  teleport(ball,{x:10,y:10},ball);
  drift(ball,1);
  assert.deepEqual([ball.x,ball.y,ball.vx,ball.vy], [20,10,10,0]);
  assert.deepEqual([me.energy,ball.energy], [40,40]);
  assert.equal(me.energy + ball.energy + 10 + 10,100);
  // 现有 40 点、质量 8。传送 50 格恰好够，51 格才会超支。
  assert.throws(() => teleport(ball,{x:71,y:10},ball),/余额不足/);
  assert.deepEqual([ball.energy,ball.mass,ball.x,ball.y],[40,8,20,10]);
});
test('角色能付本地费用但不够支付传输损耗，失败后火球可另行决定自付', () => {
  const me = role(), ball = fireball(me,50);
  ball.x=20;
  me.energy=1.9;
  const before=structuredClone([me,ball]);
  assert.throws(()=>push(ball,[0,1],10,me,ball),/余额不足/);
  assert.deepEqual([me,ball],before);
  push(ball,[1,0],10,ball);
  push(ball,[0,1],10,ball);
  assert.deepEqual([ball.energy,ball.vx,ball.vy],[48,1,10/(49/5)]);
});
test('消耗 30 点后缩小并保持原速度，后续传送和推力使用新质量', () => {
  const me = role(), ball = fireball(me,50);
  push(ball,[3,4],100,me);
  assert.deepEqual([ball.mass,ball.radius,ball.vx,ball.vy],[10,Math.sqrt(10)/2,6,8]);
  teleport(ball,{x:0,y:30},ball);
  assert.deepEqual([ball.energy,ball.mass,ball.radius,ball.vx,ball.vy],[20,4,1,6,8]);
  drift(ball,1);
  assert.deepEqual([ball.x,ball.y],[6,38]);
  teleport(ball,{x:16,y:38},me);
  assert.equal(me.energy,36);
  push(ball,[3,4],40,me);
  // 现在距施法者 √(16²+38²) 格，40 冲量收费 12.3。
  assert.deepEqual([ball.vx,ball.vy,ball.mass,me.energy],[12,16,4,23.7]);
});
test('推力和传输都可跨越全场，远程控制与同距离供能的成本一致', () => {
  for (const [d,cost] of [[0,2],[10,3],[20,4],[50,7],[100,12],[300,32]]) {
    const me = role(), target = role();
    target.x = d;
    push(target,[1,0],20,me);
    assert.deepEqual([target.vx,me.energy],[2,100-cost]);
    const caster=role(), orb=fireball(caster,50);
    orb.x=d;
    push(orb,[1,0],20,caster,orb);
    assert.deepEqual([orb.vx,caster.energy,orb.energy],[2,50-cost,50]);
  }
});
test('传送按移动前的供能距离计费，供能距离与平移距离分开计算', () => {
  const me=role(), orb=fireball(me,50);
  orb.x=20;
  teleport(orb,{x:30,y:0},me,orb);
  assert.deepEqual([orb.x,orb.energy,me.energy],[30,50,30]);
  teleport(orb,{x:40,y:0},me,orb);
  assert.deepEqual([orb.x,orb.energy,me.energy],[40,50,5]);
});
test('远程供能创建物体只增加消耗，不增加新物体的初始能量或耐久', () => {
  const me=role(), orb=fireball(me,50);
  orb.x=12; orb.y=16;
  const another=fireball(orb,5,1,me);
  const stone=createRock(orb,10,me);
  assert.deepEqual([me.energy,orb.energy,another.energy,stone.hp],[20,50,5,10]);
});
test('向左跑动时受向上冲量，初速度合成，随后普通地面比冰面更快恢复向左跑', () => {
  function run(icy) {
    const caster = role(), runner = role();
    caster.y = 20;
    runner.vx = -4;
    push(runner,[0,-1],30,caster);
    assert.deepEqual([runner.vx,runner.vy,Math.hypot(runner.vx,runner.vy)],[-4,-3,5]);
    assert.deepEqual([caster.energy,runner.energy],[94,100]);
    const field = {x:0,y:0,r:10};
    const fields = icy ? [{...field,kind:'inertia',power:4},{...field,kind:'friction',power:.25}] : [];
    for (let i=0; i<ArcaneWorld.HZ; i++) {
      Object.assign(runner,ArcaneWorld.motion(runner,fields,{x:-1,y:0},4));
      assert.equal(runner.vx,-4);
    }
    return runner;
  }
  const normal = run(false), ice = run(true);
  assert.ok(Math.abs(normal.vy+3*Math.exp(-7)) < 1e-9);
  assert.ok(Math.abs(ice.vy+3*Math.exp(-7/4)) < 1e-9);
  assert.ok(Math.abs(normal.y+0.403689)<1e-6);
  assert.ok(Math.abs(ice.y+1.395832)<1e-6);
  assert.equal(normal.x,ice.x);
});
test('反向冲量刚好抵消已有动量时短暂停住，继续跑动会重新起步', () => {
  const caster = role(), runner = role();
  runner.vx = -4;
  push(runner,[1,0],40,caster);
  assert.equal(runner.vx,0);
  const next = ArcaneWorld.motion(runner,[],{x:-1,y:0},4);
  assert.ok(next.vx<0 && next.vx>-4);
});
test('同一颗火球匀速飞过 10 格和 100 格，可交给地火的能量、质量、半径与速度都不变', () => {
  const me = role(), ball = fireball(me,50);
  push(ball,[1,0],100,me);
  for (const [seconds,expectedX] of [[1,10],[9,100]]) {
    drift(ball,seconds);
    assert.equal(ball.x,expectedX);
    assert.deepEqual([ball.energy,ball.mass,ball.radius,ball.vx,me.energy],
      [50,10,Math.sqrt(10)/2,10,40]);
  }
});
test('双方自费推动融合球，冲量相加且与先后无关', () => {
  for (const reverse of [false,true]) {
    const me = role(), rival = role();
    rival.x = 15;
    const a = fireball(me,30), b = fireball(rival,20);
    push(a,[1,0],60,me);
    push(b,[-1,0],60,rival);
    const {survivors:[out]} = fly([a,b],1);
    assert.deepEqual([out.energy,out.mass,out.vx],[50,10,0]);
    const turns = [[[1,0],40,me],[[-1,0],20,rival]];
    if (reverse) turns.reverse();
    for (const args of turns) push(out,...args);
    assert.deepEqual([me.energy,rival.energy,out.energy,out.vx],[58.8,71.1,50,2]);
  }
});
test('相同推力可作用于自己、对方、双方的魔法和岩石，只扣施力者的 MP', () => {
  const me = role(), rival = role();
  me.x = rival.x = 14;
  me.y = rival.y = 5;
  const mine = fireball(me,10), theirs = fireball(rival,10);
  const stone = rock();
  for (const target of [me,rival,mine,theirs,stone]) {
    push(target,[0,1],20,me);
    assert.equal(target.vx,0);
    assert.equal(target.vy,20/target.mass);
  }
  assert.deepEqual([me.energy,rival.energy,mine.energy,theirs.energy,stone.hp],
    [80,90,10,10,20]);
  for (let i=0; i<ArcaneWorld.HZ; i++) slide(stone,false);
  assert.deepEqual([stone.x,stone.vx,stone.vy],[14,0,0]);
  assert.ok(Math.abs(stone.y-5.125)<1e-9);
});
test('双方从不同方向推同一块岩石，摩擦使它沿合成方向滑到停止', () => {
  const a = role(), b = role(), stone = rock();
  a.x = b.x = stone.x;
  b.y = 10;
  push(stone,[1,0],60,a);
  push(stone,[0,1],80,b);
  assert.deepEqual([a.energy,b.energy,stone.vx,stone.vy],[92.5,90,3,4]);
  for (let i=0; i<2*ArcaneWorld.HZ; i++) slide(stone,false);
  assert.deepEqual([stone.vx,stone.vy],[0,0]);
  assert.ok(Math.abs(stone.x-15.875)<1e-9);
  assert.ok(Math.abs(stone.y-7.5)<1e-9);
});
test('同样侧推 20 冲量，提前出手更贵但能避开接触，等到近处则来不及', () => {
  function contact(distanceLeft,cost) {
    const me = role(), rival = role();
    me.x = 20;
    const orb = fireball(rival,50);
    push(orb,[1,0],100,rival);
    drift(orb,(20-distanceLeft)/10);
    push(orb,[0,1],20,me);
    assert.deepEqual([me.energy,rival.energy,orb.energy,orb.vx,orb.vy],[100-cost,40,50,10,2]);
    // 角色静止，半径取地形试算中的 0.5 格。检测接下来整段路径。
    return ArcaneWorld.interval(orb.x-me.x,orb.y-me.y,orb.vx*3,orb.vy*3,orb.radius+0.5);
  }
  assert.equal(contact(20,4),null);
  assert.ok(contact(5,2.5));
});
test('对手的火球可以先被推停，再被推回。余额不足时保持原轨迹', () => {
  const me = role(), rival = role(), orb = fireball(rival,50);
  push(orb,[1,0],100,rival);
  me.x = 10;
  me.energy = 30;
  assert.throws(()=>push(orb,[1,0],-100,me),/冲量大小/);
  assert.throws(()=>push(orb,[-1,0],201,me),/余额不足/);
  assert.deepEqual([orb.vx,me.energy],[10,30]);
  push(orb,[-1,0],100,me);
  assert.deepEqual([orb.vx,me.energy],[0,15]);
  push(orb,[-1,0],100,me);
  assert.deepEqual([orb.vx,me.energy,orb.energy,rival.energy],[-10,0,50,40]);
});
test('自付时分次推动会逐次变轻，最后一推的速度增量更大', () => {
  const me = role(), once = fireball(me,50), split = fireball(me,50);
  push(once,[1,0],100,once);
  for (let i=0; i<10; i++) push(split,[1,0],10,split);
  assert.deepEqual([once.energy,split.energy,once.vx],[40,40,10]);
  assert.ok(Math.abs(split.vx-11.03311496965) < 1e-10);
});
test('半径倍率随球保留，能量耗尽后停止运动且不能继续作为目标或来源', () => {
  const me = role(), ball = fireball(me,10,2);
  push(ball,[1,0],10,me);
  teleport(ball,{x:25,y:0},ball);
  assert.deepEqual([ball.energy,ball.mass,ball.radius,ball.vx],[5,1,1,5]);
  teleport(ball,{x:75,y:0},ball);
  assert.deepEqual([ball.energy,ball.mass,ball.radius],[0,0,0]);
  drift(ball,1);
  assert.equal(ball.x,75);
  assert.throws(() => push(ball,[1,0],10,me),/火球已消散/);
  assert.throws(() => teleport(me,{x:1,y:0},ball),/火球已消散/);
  assert.equal(me.energy,59);
});
