'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {match}=require('./arena.cjs');
const idle={hz:0};
const fire=(kind='fire',onHit,source='blue',force=10,duration=15,energy=5)=>({
  type:'create',source,kind,energy,hz:0,onHit,
  onCreate:({host})=>({type:'push',source,target:host,direction:[source==='blue'?1:-1,0],force,duration})
});
const shoot=(...args)=>({hz:0,onCreate:()=>fire(...args)});
const deal=(amount,target='amber',extra={})=>({type:'damage',target,amount,...extra});
function play(a,b=idle,until=105){
  const g=match([0,0]).begin([a,b]);
  while(g.tick<until&&g.step()){}
  return {g,...g.frames.at(-1),hits:g.events.filter(e=>e.type==='damage')};
}
function near(x,y){assert.ok(Math.abs(x-y)<1e-6,x+' != '+y)}
for(const kind of ['fire','ice']){
  test(kind+' 双侧直击可选择零、部分或全部能量；体积、预算、惯性和血量同帧结算',()=>{
    for(const [side,me,foe] of [[0,'blue','amber'],[1,'amber','blue']]){
      for(const amount of [0,.1,2.5,5]){
        const seats=[idle,idle];
        seats[side]=shoot(kind,({host,hit})=>amount?deal(amount,hit.target,{source:host}):null,me);
        const {g,hits,orbs,stats,actors}=play(...seats,80);
        const p=1-side;
        assert.equal(hits.length,amount?1:0);
        assert.equal(stats[side].failed,0);
        assert.equal(stats[side].mpSpent,14.4);
        near(stats[side].spent,14.4+amount);
        near(actors[p].hp,42-2*amount);
        near(stats[p].direct,2*amount);
        near(stats[p].received,2*amount);
        assert.equal(actors[p].hit,!!amount);
        assert.equal(stats[side].used,amount?2:1);
        if(amount){
          const e=hits[0];assert.equal(e.victim,p);assert.equal(e.side,side);
          assert.equal(e.kind,kind);assert.equal(e.loss,2*amount);
          assert.equal(e.tick,80);assert.ok(Number.isFinite(e.point.x));assert.ok(e.ballPaid);
        }
        if(amount===5)assert.equal(orbs.length,0);
        else{
          near(orbs[0].energy,5-amount);near(orbs[0].mass,(5-amount)/5);
          near(orbs[0].radius,.5*Math.sqrt((5-amount)/5));near(orbs[0].vx,side?-30:30);
        }
        assert.equal(g.frames[79].actors[p].hp,42);
      }
    }
  });
}
test('15 能量的球擦到角色时，直伤立即生效，铺在球心的地形仍按原范围判定',()=>{
  for(const kind of ['fire','ice'])for(const amount of [0,9,15]){
    const onHit=({host,hit})=>[
      ...(amount?[deal(amount,hit.target)]:[]),
      ...(amount<15?[{type:'release',target:host,amount:15-amount}]:[])
    ];
    const {g,actors,zones,stats,orbs}=play(shoot(kind,onHit,'blue',30,20,15),idle,64);
    assert.equal(g.frames[63].actors[1].hp,42);
    assert.equal(actors[1].hp,42-2*amount);
    assert.equal(stats[0].failed,0);
    assert.equal(orbs.length,0);
    assert.equal(zones.length,amount<15?1:0);
    if(zones.length)assert.equal(zones[0][kind].energy,15-amount);
  }
});
test('未选择直伤的旧球、没有命中的球和出生重叠都不会直接扣血',()=>{
  for(const a of [shoot(),shoot('ice',()=>{}),{onCreate:()=>({...fire('fire',()=>assert.fail()),onCreate:undefined})}]){
    const {actors,hits}=play(a);assert.equal(hits.length,0);assert.equal(actors[0].hp+actors[1].hp,84);
  }
  const {hits}=play(shoot('fire',()=>deal(5)),{onCreate:()=>({type:'move',x:0,y:1})});
  assert.equal(hits.length,0);
});
test('伪造命中、错目标、角色付款、非法金额均失败且不扣费，不能重复花掉同一份能量',()=>{
  const launch=fire('fire',({host,hit})=>[
    deal(2,'blue'),deal(2,hit.target,{source:'blue'}),...[0,-1,.01,'1',NaN,Infinity,5.1].map(x=>deal(x)),
    deal(3),deal(3),{type:'release',target:host,amount:2}
  ]);
  const bad=()=>deal(5,'amber',{hit:{target:'amber'},contact:true});
  const {stats,hits,orbs,zones,g}=play({onCreate:()=>[bad(),launch]},idle,80);
  assert.equal(stats[0].failed,11);assert.equal(hits.length,1);assert.equal(hits[0].loss,6);
  near(stats[0].spent,17.4);assert.equal(orbs.length,0);
  assert.equal(zones[0].fire.energy,2);assert.equal(g.frames[80].actors[1].hp,36);
});
test('命中上下文不能传给新造物，不能对石头施加直伤，岩石自身也没有直伤',()=>{
  const fake=()=>deal(2,'amber',{contact:true});
  const child=()=>({type:'create',kind:'ice',source:'blue',energy:1,hz:0,onCreate:fake});
  const a=play(shoot('fire',({hit})=>hit.kind==='role'?[child(),deal(1)]:null));
  assert.equal(a.stats[0].failed,1);assert.equal(a.hits.length,1);
  const b=play(shoot('fire',({hit})=>deal(1,hit.target),'blue',20,15,10),
    {onCreate:()=>({type:'create',kind:'rock',source:'amber',energy:2,dx:-1,dy:0})},78);
  assert.equal(b.hits.length,0);assert.equal(b.stats[0].failed,1);
  const c=play({onCreate:()=>({...fire('rock',fake,'blue',100,16,15),dx:1,dy:0})},idle,180);
  assert.equal(c.hits.length,0);assert.equal(c.stats[0].failed,1);
});
test('缩小后的同一次穿过不重复命中，分离折返后可再次选择本次花费',()=>{
  const g=play({onCreate:()=>({...fire('ice',({hit,self})=>deal(self.energy===5?1:4,hit.target)),
    after:89,onTimer:({host})=>({type:'push',target:host,source:'blue',force:10,duration:30,direction:[-1,0]})})},idle,145);
  assert.deepEqual(g.hits.map(e=>e.loss),[2,8]);assert.equal(g.orbs.length,0);
});
test('融合球只扣自己份额，先直击再用余能施力，不能跨选手借款',()=>{
  const blue=shoot('fire',({host,hit,myShares})=>{
    near(myShares[host],5);
    return [deal(5.1),deal(3),{type:'push',source:host,target:hit.target,direction:hit.direction,force:100,duration:2}];
  },'blue',10,20);
  const amber=shoot('fire',undefined,'amber',10,4);
  const g=play(blue,amber,100);
  assert.equal(g.stats[0].failed,1);assert.equal(g.stats[1].direct,6);assert.ok(g.actors[1].vx>0);
  assert.deepEqual(g.orbs[0].portion,[0,5]);
});
test('致命直击扣完申报能量，实际伤害止于剩余生命；同帧双方仍可同时倒下',()=>{
  const a=play(shoot('ice',()=>deal(25),'blue',50,20,25));
  assert.equal(a.g.winner,0);assert.equal(a.hits[0].loss,42);assert.equal(a.orbs.length,0);
  assert.equal(a.stats[1].received,42);
  const both=source=>({hz:0,after:20,
    onCreate:()=>[{type:'move',x:0,y:1},{type:'create',kind:'ice',source,energy:25,
      onHit:({hit})=>deal(25,hit.target)}],
    onTimer:()=>({type:'move',x:0,y:-1})
  });
  const draw=play(both('blue'),both('amber'));
  assert.equal(draw.g.winner,-1);assert.equal(draw.hits.length,2);
  assert.equal(draw.hits[0].tick,draw.hits[1].tick);
});
test('直伤指令与回调都计入滚动预算，预算用完不补发',()=>{
  const g=play(shoot('fire',()=>[...Array.from({length:119},()=>deal(50)),deal(1)]),idle,80);
  assert.equal(g.stats[0].used,120);assert.equal(g.stats[0].failed,119);assert.equal(g.hits.length,0);
});
