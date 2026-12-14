'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../world.js');
require('../match.js');
require('../lab.js');
const { HZ, SPEED, create, step, distance, exchange, motion, quote } = ArcaneWorld;
const fresh = () => create(ArcaneMatch.lockBuilds([0,60]));
const fire = { type:'orb', energy:12, angle:0 };
const pull = { type:'field', kind:'pull', power:24, x:6, y:5.7, r:2.5, ticks:60 };
const cast = (...actions) => [{actions},{}];
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('静止角色无重力，光弹匀速直线飞行',()=>{
  const w=fresh(), start=structuredClone(w.players);
  step(w,cast(fire));
  for(let i=1;i<HZ;i++)step(w,[]);
  for(const p of w.players) {
    assert.equal(distance(start[p.id],p),0);
    assert.equal(p.vy,0);
  }
  close(w.orbs[0].x,start[0].x+11);
  close(w.orbs[0].y,start[0].y);
});

test('加点和空蓝不影响基础移速，付费加速到期后回落',()=>{
  const w=fresh(), move={x:0,y:-1};
  w.players[0].mp=0;
  for(let i=0;i<55;i++)step(w,[{move},{move}]);
  close(w.players[0].vy,w.players[1].vy);
  assert.ok(Math.abs(w.players[0].vy+SPEED)<.01);
  const boost={type:'boost',factor:1.8,ticks:10};
  for(let i=0;i<10;i++)step(w,[{move},{move,actions:[boost]}]);
  assert.ok(w.players[1].vy<w.players[0].vy);
  assert.equal(w.players[1].spent,quote(boost));
  assert.equal(w.players[1].boost,1);
});

test('只在有效时空内施力，到期保留位移和已有速度',()=>{
  const w=fresh(), far=structuredClone(w.players[1]);
  step(w,cast({...pull,ticks:2}));
  assert.ok(w.players[0].vx>0);
  assert.equal(w.fields.length,1);
  assert.deepEqual(w.players[1],far);
  step(w,[]);
  assert.equal(w.fields.length,0);
  const p=w.players[0], next=motion(p,[],{x:0,y:0});
  step(w,[]);
  assert.ok(p.x>5 && p.vx>0);
  close(p.x,next.x);close(p.vx,next.vx);
  assert.deepEqual(w.players[1],far);
});

test('单步穿过窄区，进出两个端点都在外，经过的部分仍受高摩擦影响',()=>{
  const w=fresh();
  step(w,cast({...pull,x:5.09,r:0.025,kind:'friction',power:5},fire));
  const orb=w.orbs[0];
  assert.ok(orb.x>5.115 && orb.vx<11);
  const crossed=w.events.filter(e=>e.body===orb.id);
  assert.deepEqual(crossed.map(e=>e.type),['enter','exit']);
  assert.ok(crossed[0].t>0 && crossed[1].t<1 && crossed[1].t>crossed[0].t);
});

test('引力与斥力对双方同时生效，相同强度叠加后相消，费用分别收取',()=>{
  const w=fresh(), repel={...pull,kind:'push'};
  step(w,[{actions:[pull]},{actions:[repel]}]);
  close(w.players[0].x,5);close(w.players[0].vx,0);
  for(const p of w.players)assert.equal(p.spent,quote(pull));
  const v=fresh();
  step(v,[{}, {actions:[repel]}]);
  assert.ok(v.players[0].vx<0);
});

test('报价检查位置、范围、强度、寿命、余额，技能按返回顺序扣费',()=>{
  for(const bad of [{x:NaN},{y:-1},{power:Infinity},{r:0},{kind:'other'},{ticks:2.5}])
    assert.equal(quote({...pull,...bad}),Infinity);
  for(const change of [{r:5},{power:48},{ticks:120}])assert.ok(quote({...pull,...change})>quote(pull));
  const w=fresh();
  w.players[0].mp=quote(fire);
  step(w,cast(null,{...pull,x:-1},fire,pull,fire));
  assert.equal(w.players[0].mp,0);assert.equal(w.orbs.length,1);assert.equal(w.fields.length,0);
});

test('生命和魔力双向二换一，往返只剩四分之一',()=>{
  for(const from of ['hp','mp']){
    const other=from==='mp'?'hp':'mp';
    const p={maxHP:200,maxMP:200,hp:100,mp:100};
    assert.equal(exchange(p,from,20),10);
    assert.equal(p[from],80);
    assert.equal(p[other],110);
    assert.equal(exchange(p,other,10),5);
    assert.equal(p[from],85);
    assert.equal(p[other],100);
  }
});

test('拆单不提高收益，封顶、保命和非法输入均有效',()=>{
  const p={maxHP:200,maxMP:200,hp:100,mp:80};
  for(const invalid of [0,-2,1,1.5,NaN,Infinity,100,101])assert.equal(exchange(p,'hp',invalid),0);
  assert.equal(p.hp,100);assert.equal(p.mp,80);
  assert.equal(exchange(p,'mp',81),0);
  assert.equal(exchange(p,'mp',1),0);
  assert.equal(p.mp,80);
  for(const from of ['hp','mp']){
    for(let amount=1;amount<90;amount++){
      for(let split=0;split<=amount;split++){
        const a={maxHP:300,maxMP:300,hp:120,mp:120}, other=from==='mp'?'hp':'mp';
        const gained=exchange(a,from,split)+exchange(a,from,amount-split);
        const returned=exchange(a,other,gained);
        assert.ok(gained<=Math.floor(amount/2));
        assert.equal(returned,Math.floor(gained/2));
        if(returned)assert.equal(a[other],120);
        else assert.equal(a[other],120+gained);
        assert.ok(a[from]<=120);
        if(gained>0)assert.ok(a.hp+a.mp<240);
      }
    }
  }
  p.mp=199;
  assert.equal(exchange(p,'hp',10),1);
  assert.equal(p.mp,200);assert.equal(exchange(p,'hp',10),0);
  assert.equal(p.hp,90);
  assert.equal(exchange(p,'mp',21),10);
  assert.equal(p.hp,100);assert.equal(p.mp,179);
});

test('相向光弹只抵消共有能量，幸存者命中一次并消失',()=>{
  const w=fresh();w.players[1].y=w.players[0].y;
  step(w,[{actions:[fire]},{actions:[{...fire,energy:8,angle:Math.PI}]}]);
  for(let i=0;i<100;i++)step(w,[]);
  assert.equal(w.events.find(e=>e.type==='cancel').loss,16);
  assert.equal(w.players[1].hp,136);
  assert.equal(w.players[0].hits,1);
  assert.equal(w.orbs.length,0);
});

test('友方融合与程序分裂只使用现存能量，敌方和旧 ID 均无法再花',()=>{
  const w=fresh(), a={...fire,merge:true};
  step(w,cast(a,{...a,energy:8}));
  assert.equal(w.orbs.length,1);assert.equal(w.orbs[0].energy,19);
  const split={type:'split',id:w.orbs[0].id,angle:.2};
  step(w,[{}, {actions:[split]}]);
  assert.equal(w.orbs.length,1);
  step(w,cast(split,split));
  assert.equal(w.orbs.length,2);
  assert.ok(w.orbs[0].vy*w.orbs[1].vy<0);
  assert.equal(w.orbs.reduce((n,o)=>n+o.energy,0)+w.events.reduce((n,e)=>n+(e.loss||0),0),20);
});

test('实验室偏角命中来自真实运动与接触，等强反向场可解除，移动圆心后落空',()=>{
  for(const kind of ['pull','push']){
    const f=ArcaneLab.preset(kind), direct=ArcaneLab.run(f), counter=ArcaneLab.run(f,true);
    assert.equal(direct.reference.hit,false);assert.equal(direct.hit,true);
    assert.equal(direct.impact.damage,12);assert.equal(direct.frames.at(-1).players[1].hp,108);
    assert.equal(counter.hit,false);assert.deepEqual(counter.path,counter.reference.path);
    assert.equal(counter.cost,direct.cost*2);
    assert.equal(counter.frames.at(-1).players[0].spent,counter.cost+quote(fire));
    assert.equal(ArcaneLab.run({...f,x:12,y:9.7}).hit,false);
  }
});

test('相同指令下低摩擦只在松手后拉开距离，高惯性在拐弯时就改变轨迹',()=>{
  const slide=ArcaneLab.run(ArcaneLab.preset('friction')), turn=ArcaneLab.run(ArcaneLab.preset('inertia'));
  assert.deepEqual(slide.path.slice(0,133),slide.reference.path.slice(0,133));
  assert.ok(slide.deviation>3);
  assert.deepEqual(turn.path.slice(0,91),turn.reference.path.slice(0,91));
  assert.ok(turn.path[120].x>turn.reference.path[120].x+.4);
  assert.ok(turn.deviation>2);
  assert.notDeepEqual(turn.path,ArcaneLab.run(turn.field,true).path);
});
