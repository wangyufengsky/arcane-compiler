'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {match}=require('./arena.cjs');
const {rock,rockImpact}=require('../analysis/terrain.cjs');
const {fly}=require('../analysis/flight.cjs');
const {role}=require('../analysis/magic-tools.cjs');
const {DT}=ArcaneWorld;
const {outcrops,spawns,center}=require('./map.cjs');
const first='e'+(outcrops.length+1);
const idle=()=>null;
const game=(blue,amber=idle,hz=60)=>match([50,50]).begin([{hz,decide:blue},{hz:60,decide:amber}]);
const run=(g,n)=>{while(g.tick<n&&g.step()){}return g.frames.at(-1)};
const make=(kind,energy,extra={})=>({type:'create',source:'blue',kind,energy,dx:1,dy:0,...extra});
const push=(target,force,duration=1)=>({type:'push',source:'blue',target,direction:[1,0],force,duration});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);

test('在起手帧通过自己的局部别名造球、点火、施力和走位，没有排队',()=>{
  const g=game(({tick})=>tick?null:[make('fire',20,{as:'$a'}),
    push('$a',30),{type:'release',target:'$a',amount:5},
    {type:'move',x:0,y:1},make('rock',5,{dx:0,dy:-1})]);
  const f=run(g,1);
  assert.equal(f.stats[0].failed,0);assert.equal(f.actors[0].energy,39.4);
  assert.equal(f.orbs[0].vx,2);assert.equal(f.orbs[0].energy,15);
  assert.equal(f.rocks.length,outcrops.length+1);assert.equal(f.zones.length,1);
  assert.ok(f.actors[0].y>center.y);assert.equal(f.actors[0].hp,91.5);
});
test('先结算的创造保留，超支和重复别名失败，之后仍可花掉余款',()=>{
  const g=game(({tick})=>tick?null:[make('fire',44,{as:'$a'}),make('rock',18),make('ice',1,{as:'$a'}),push('$a',100)]);
  const f=run(g,1);
  assert.equal(f.stats[0].failed,2);assert.equal(f.stats[0].spent,90);
  assert.equal(f.orbs[0].vx,2);assert.equal(f.actors[0].energy,0);
});
test('别名不跨回调，敌方本帧新造物不可猜号，下一帧可施力',()=>{
  const g=game(({tick})=>tick===0?make('fire',10,{as:'$x'}):push('$x',10),
    ()=>({...push(first,10),source:'amber'}));
  assert.equal(run(g,1).orbs[0].vx,0);
  const f=run(g,2);assert.equal(f.orbs[0].vx,1);
  assert.deepEqual(f.stats.map(s=>s.failed),[1,1]);
});
test('远程施力按距离逐帧扣款，异地创造仍按传输距离报价',()=>{
  const g=game(({tick})=>tick===0?push('amber',100):null);
  assert.equal(run(g,1).stats[0].spent,5.8);
  const other=game(({tick})=>tick?null:[make('ice',5,{as:'$m',hz:60,decide:({tick})=>tick===61?make('rock',10):null}),push('$m',10,10)]);
  const end=run(other,62),prior=other.frames[61];
  const d=prior.orbs[0].x-spawns[0].x;
  near(d,56.5/3);
  near(end.stats[0].spent-prior.stats[0].spent,20+Math.ceil(d*5)/5);
});
test('角色和造物在同帧各自行动，消耗同一笔余额',()=>{
  const g=game(({tick})=>tick===0?make('fire',10,{hz:60,decide:({host})=>({type:'release',target:host,amount:10})}):make('rock',10));
  const f=run(g,2);
  assert.equal(f.stats[0].failed,0);assert.equal(f.stats[0].casts,2);
  assert.equal(f.stats[0].releases,1);assert.equal(f.actors[0].energy,50);
});
test('轻岩需持续加速，撞上后仍然只扣 1 HP',()=>{
  const g=game(({tick})=>tick?null:[make('rock',1,{as:'$r'}),push('$r',10,20)]);
  near(run(g,1).rocks[outcrops.length].vx,2-4/60);
  assert.equal(run(g,60).stats[1].received,0);
  const end=run(g,90);assert.equal(end.actors[1].hp,91);
  assert.equal(end.stats[1].received,1);assert.equal(end.rocks.length,outcrops.length);
});
test('取消与过去的施法队列都不再生效',()=>{
  const g=game(({tick})=>tick?null:[make('ice',10),{type:'cancel'},make('rock',10)]);
  const f=run(g,1);assert.equal(f.stats[0].failed,1);assert.equal(f.stats[0].casts,2);
  assert.equal(run(g,10).stats[0].casts,2);
});
test('移除传送，角色、球体与岩石目标都不能被直接改坐标',()=>{
  const g=game(({tick})=>tick===0?make('ice',5):tick===8?['blue','amber','e1',first].map(target=>({
    type:'teleport',target,source:'blue',x:30,y:10})):null);
  const f=run(g,12);
  assert.equal(f.stats[0].failed,4);assert.equal(f.stats[0].spent,10);
  assert.deepEqual(f.actors.map(p=>p.x),spawns.map(p=>p.x));assert.equal(f.orbs[0].x,spawns[0].x);
  assert.equal(f.rocks[0].x,g.frames[0].rocks[0].x);
});
test('高速撞击受到剩余耐久限制，掩体先接触时先结算',()=>{
  const person={...role(),x:55,y:17.5,r:1.05,hp:92};
  const fast=()=>({...rock(1,{x:51.95950849718748,y:17.5}),vx:110.8});
  const cover=()=>rock(1,{x:53.47049150281253,y:17.5});
  for(const pair of [[fast(),cover()],[cover(),fast()]]){
    const a={...person},r=fly(pair,DT,[a],7);
    assert.equal(a.hp,92);assert.equal(r.survivors.length,0);
    assert.deepEqual(r.contacts.map(c=>c.type),['rock-impact']);
  }
  const a={...person},s=fast();s.hp=.3;
  near(rockImpact(a,s,DT,7),.3);near(a.hp,91.7);assert.equal(s.hp,0);
  const ahead={...person,x:53.5};
  const r=fly([fast(),cover()],DT,[ahead],7);
  assert.equal(ahead.hp,91);assert.equal(r.survivors.length,1);
});
