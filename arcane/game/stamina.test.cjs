'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {match}=require('./arena.cjs');
const {integrate,costOf}=require('./stamina.cjs');
const {outcrops,spawns}=require('./map.cjs');
const {role}=require('../analysis/magic-tools.cjs');
const {rock}=require('../analysis/terrain.cjs');
const {ball}=require('../analysis/flight.cjs');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const run=(g,n)=>{while(g.tick<n && g.step()){}return g.frames.at(-1)};
const duel=(a,b={})=>match([0,0]).begin([a,b]);
const walk={type:'move',x:1,y:0};
const cast=(target,force,duration=1,extra={})=>({type:'push',source:'blue',target,direction:[1,0],force,duration,...extra});
const make=(energy,extra={})=>({type:'create',source:'blue',kind:'ice',energy,as:'$i',...extra});

test('满体力起步，施力挤占移动额度，松手依惯性滑行。双方都能读到分配',()=>{
  let seen;
  const g=duel({onCreate:()=>[walk,cast('amber',60,2,{direction:[0,-1]})]},
    {after:1,onTimer:({world})=>{seen=world.blue}});
  const f=run(g,1),[a,b]=f.actors;
  assert.deepEqual([a.maxStamina,a.staminaMove,a.staminaSpell,a.stamina],[100,40,60,40]);
  near(a.vx,.8);near(a.vy,0);near(b.vy,-1.2);near(b.vx,0);
  near(f.stats[0].mpSpent,3.5);
  const second=run(g,2);
  assert.equal(seen.staminaSpell,60);assert.equal(seen.staminaMove,40);assert.ok(Object.isFrozen(seen));
  assert.equal(second.actors[0].stamina,40);
  const third=run(g,3);
  assert.equal(third.actors[0].staminaMove,100);assert.equal(third.actors[0].staminaSpell,0);
  assert.ok(third.actors[1].vy<0 && third.actors[1].vy>second.actors[1].vy);
  assert.equal(third.stats[0].mpSpent,second.stats[0].mpSpent);
});
test('移动和力按矢量合成。满额外放无保底，已有速度不会被清空',()=>{
  const g=duel({onCreate:()=>walk,after:10,onTimer:()=>cast('amber',100,4)},
    {after:10,onTimer:()=>cast('blue',50,1,{source:'amber',direction:[0,-1]})});
  const initial=run(g,10).actors[0];
  const p=run(g,11).actors[0];
  assert.equal(p.staminaMove,0);near(p.vx,initial.vx*.9);near(p.vy,-1);
  assert.equal(run(g,15).actors[0].staminaMove,100);
});
test('施力来自角色和造物时按比例平分体力，换付款源不会增加额度',()=>{
  const g=duel({onCreate:()=>[walk,cast('blue',80),make(30,{onCreate:({host})=>
    cast('amber',80,1,{source:host,direction:[0,-1]})})]});
  const f=run(g,1),[a,b]=f.actors;
  assert.equal(a.staminaMove,0);near(a.vx,1);near(b.vy,-1);
  near(f.stats[0].spent,63.9);near(f.stats[0].mpSpent,61);
});
test('每帧扣魔力。替换和停止只影响自己的同名施力，不收未来的费用',()=>{
  const g=duel({hz:60,onTick({tick}){
    if(!tick)return cast('blue',25,300,{key:'turn'});
    if(tick===2)return cast('blue',50,10,{key:'turn',direction:[0,1]});
    if(tick===3)return {type:'stopPush',key:'turn'};
  }},{onCreate:()=>({type:'stopPush',key:'turn'})});
  near(run(g,2).stats[0].mpSpent,1);
  const f=run(g,3);near(f.actors[0].vy,1);near(f.actors[0].staminaSpell,50);
  const end=run(g,10);near(end.stats[0].mpSpent,2);near(end.actors[0].stamina,100);
  assert.equal(end.stats[0].failed,0);assert.ok(end.actors[0].vy>0);
});
test('魔力不足只停本条施力。不借未来回复，不阻塞本帧走位',()=>{
  const g=duel({onCreate:()=>[make(69),walk,cast('blue',100,12)]});
  near(run(g,1).actors[0].energy,0);
  const f=run(g,2);assert.equal(f.stats[0].failed,1);assert.equal(f.actors[0].staminaMove,100);
  assert.equal(run(g,10).stats[0].failed,1);assert.equal(g.frames[10].stats[0].spent,140);
});
test('同质量同力同加速度。重物起步慢。冰面转向、停止更慢，滑行更远',()=>{
  const a=role(),b=ball('fire',50),stone=rock(20);
  for(const o of [a,b,stone])integrate(o,600,0);
  near(a.vx,1);near(b.vx,1);near(stone.vx,.5-4/60);
  const ice={...a};integrate(a,0,0);integrate(ice,0,0,true);
  near(a.vx,.9);near(ice.vx,.975);
  const dry=role(),slick=role();
  for(let t=0;t<240;t++){integrate(dry,1200,0);integrate(slick,300,0,true)}
  near(dry.vx,20);assert.ok(slick.vx<dry.vx && slick.vx>19);
  integrate(dry,0,1200);integrate(slick,0,300,true);assert.ok(dry.vy>slick.vy);
});
test('双方对同一冰球施力，反向相抵，同向也只积分一次',()=>{
  for(const sign of [1,-1]){
    const g=duel({onCreate:()=>make(5,{after:1,onTimer:({host})=>cast(host,10)})},
      {after:1,onTimer:({world})=>cast(Object.keys(world).find(k=>world[k].kind==='ice'),10,1,
        {source:'amber',direction:[sign,0]})});
    const f=run(g,2);near(f.orbs[0].vx,sign===1?2:0);
    assert.deepEqual(f.actors.map(p=>p.staminaSpell),[10,10]);
  }
});
test('旧版 0.02 质量冰针即使叠加多次推也无法一帧跨场。第 20 帧才达 40',()=>{
  const fire=()=>[make(1),{type:'release',target:'$i',amount:.9},cast('$i',60,22),cast('$i',40,22)];
  for(const dodge of [false,true]){
    let hit;
    const g=duel({onCreate(){const req=fire();req[0].onHit=({tick,hit:h})=>{if(h.target==='amber')hit=tick};return req}},
      dodge?{after:48,onTimer:()=>({type:'move',x:0,y:1})}:{});
    const o=run(g,1).orbs[0];
    near(o.mass,.02);near(o.vx,2);near(o.x-spawns[0].x,2/60);
    near(run(g,19).orbs[0].vx,38);near(run(g,20).orbs[0].vx,40);
    run(g,80);assert.ok(g.frames.every(f=>f.orbs.every(o=>Math.hypot(o.vx,o.vy)<=40+1e-7)));
    assert.equal(hit,dodge?undefined:64);
  }
});
test('贴身新岩与静止目标只差 0.003 格，同帧全力推仍低于撞伤门槛',()=>{
  // 用已知速度飞到对手附近，以球为施法位置。首帧 +2，之后以精确速度飞行。
  const radius=1.25*Math.sqrt(1/20);
  const g=duel({onCreate:()=>make(5,{after:79,
    onCreate:({host})=>cast(host,10,15),
    onTimer:({self,host})=>{
      const d=spawns[1].x-self.x,r=self.radius+radius+.2;
      const x=(d*d+r*r-(1.05+radius+.003)**2)/(2*d*r);
      const y=Math.sqrt(1-x*x);
      return [make(1,{kind:'rock',dx:x,dy:y,as:'$r'}),
        cast('$r',100,1,{direction:[d-r*x,-r*y]}),{type:'release',target:host,amount:4.9}];
    }})});
  const f=run(g,80);assert.equal(f.stats[0].failed,0);
  assert.equal(f.rocks.length,outcrops.length+1);assert.equal(f.stats[1].received,0);
  assert.ok(f.actors[1].vx>0);assert.equal(f.actors[0].staminaSpell,100);
});
test('无效参数、旧 impulse 和空标识均不施力也不扣款',()=>{
  const g=duel({onCreate:()=>[...[
    {impulse:240},{force:0},{force:101},{force:1.2},{duration:0},{duration:Infinity},
    {direction:[0,0]},{direction:[NaN,1]},{key:''}
  ].map(opts=>cast('blue',50,1,opts)),{type:'stopPush'}]});
  const f=run(g,1);assert.equal(f.stats[0].failed,10);assert.equal(f.stats[0].spent,0);
  assert.equal(f.actors[0].staminaSpell,0);
});
test('传输与目标两段距离计价，命中球的本地付款享受半价',()=>{
  const caster=ball('ice',10),payer={...role(),x:20},body={...role(),y:20};
  assert.equal(costOf({caster,payer,body},50),40);
  assert.equal(costOf({caster,payer:caster,body,contact:true},50),5);
});

test('施力持续跨越同类融合，方向与剩余时长都保留，质量改用融合后的总量',()=>{
  const g=duel({onCreate:()=>[make(5),make(5,{as:'$second'}),cast('$i',10,3)]});
  const first=run(g,1);
  assert.equal(first.orbs.length,1);assert.equal(first.orbs[0].merged,true);
  near(first.orbs[0].vx,1);
  const end=run(g,4);
  near(end.orbs[0].vx,3);assert.equal(end.actors[0].staminaSpell,0);
  assert.deepEqual(g.frames.slice(1).map(f=>f.actors[0].staminaSpell),[10,10,10,0]);
});
test('提前释放宿主，后续施力停止，角色从该帧恢复全部走位能力',()=>{
  const g=duel({onCreate:()=>[walk,make(5,{
    onCreate:({host})=>cast('amber',40,100,{key:'pull'}),
    after:2,onTimer:({host})=>({type:'release',target:host,amount:5})
  })]});
  const f=run(g,2);assert.equal(f.actors[0].staminaMove,60);
  const next=run(g,3);assert.equal(next.actors[0].staminaMove,100);
  assert.equal(next.stats[0].mpSpent,f.stats[0].mpSpent);
  assert.equal(run(g,20).stats[0].failed,0);
});
test('同一移动输入在冰面上起步更慢，初始运动由本帧铺冰决定',()=>{
  const g=duel({onCreate:()=>[walk,make(5),{type:'release',target:'$i',amount:5}]},
    {onCreate:()=>walk});
  const [a,b]=run(g,1).actors;
  near(a.vx,.5);near(b.vx,2);assert.equal(a.staminaMove,100);
});
