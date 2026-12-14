'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {programs,stepTogether}=require('./programs.cjs');
const {role,fireball}=require('./magic-tools.cjs');
const {ball,fly}=require('./flight.cjs');
const {DT}=ArcaneWorld;

test('敌方火球融合后两段程序保留各自记忆，基于同一球速施力，交换顺序结果不变',()=>{
  for(const reverse of [false,true]){
    const a=role(), b=Object.assign(role(),{x:15});
    const left=Object.assign(fireball(a,30),{x:5,vx:10});
    const right=Object.assign(fireball(b,20),{x:7.5,vx:-15});
    const p=programs({a,left},{b,right}), q=programs({b,right},{a,left});
    const ids=[];
    function steer(source,impulse){
      return ({tick,host,world,self,local,shared})=>{
        if(!tick){
          local.from=host;
          shared.set('plan',impulse);
          return;
        }
        assert.equal(local.from,source==='a'?'left':'right');
        assert.equal(shared.get('plan'),impulse);
        assert.ok(!world.left && !world.right);
        assert.equal(world[host],self);
        assert.deepEqual([self.energy,self.mass,self.vx],[50,10,0]);
        ids.push(host);
        return {source,target:host,direction:[Math.sign(impulse),0],impulse:Math.abs(impulse)};
      };
    }
    p.attach('left',steer('a',40));
    q.attach('right',steer('b',-20));
    const players=reverse?[q,p]:[p,q];
    stepTogether(...players);
    const {survivors:[out]}=fly([left,right],DT);
    const log=stepTogether(...players).flat().sort((x,y)=>x.source.localeCompare(y.source));
    assert.equal(ids.length,2);
    assert.equal(ids[0],ids[1]);
    assert.deepEqual(log.map(e=>[e.source,e.cost,e.loss]),[['a',5.2,1.2],['b',2.9,0.9]]);
    assert.deepEqual([a.energy,b.energy,out.energy,out.vx,out.vy],[64.8,77.1,50,2,0]);
    assert.deepEqual([p.used,q.used],[3,3]);
  }
});

test('己方冰球连续融合不重复执行，保留调频、暂停和每段程序原本的执行时刻',()=>{
  const a=ball('ice',5), b=ball('ice',5), c=ball('ice',5);
  const sim=programs({a,b,c});
  const calls=[];
  const track=id=>({tick,host,self,local})=>{
    if(!tick){local.id=id;return;}
    calls.push([tick,host,local.id,self.energy]);
  };
  sim.attach('a',track('a'),10);
  sim.attach('b',track('b'),30);
  const setHz=sim.attach('c',track('c'));
  sim.step();
  setHz(0);
  const result=fly([a,b,c],DT);
  assert.equal(result.contacts.length,2);
  for(let i=1;i<=6;i++){
    if(i===5) setHz(10);
    sim.step();
  }
  const id=calls[0][1];
  assert.ok(!['a','b','c'].includes(id));
  assert.deepEqual(calls,[[2,id,'b',15],[4,id,'b',15],[5,id,'c',15],[6,id,'a',15],[6,id,'b',15]]);
});

test('一方停算不妨碍另一方推动融合球，融合不会重置预算',()=>{
  const a=role(), b=role(), left=fireball(a,5), right=fireball(b,5);
  const p=programs({a,left},{b,right},{budgetPerSecond:1});
  const q=programs({b,right},{a,left},{budgetPerSecond:3});
  let runs=0;
  p.attach('left',()=>{runs++;});
  q.attach('right',({tick,host})=>tick?{target:host,source:'b',impulse:4,direction:[0,1]}:null);
  stepTogether(p,q);
  const {survivors:[out]}=fly([left,right],DT);
  stepTogether(p,q);
  assert.deepEqual([runs,p.used,q.used,a.energy,b.energy,out.vy],[1,1,3,95,94.6,2]);
});

test('程序随球迁移不授予对手的付款权，旧球 ID 失效',()=>{
  const a=role(), b=role(), left=fireball(a,5), right=fireball(b,5);
  const p=programs({a,left},{b,right});
  p.attach('left',({host})=>[[host,'b'],[host,'left'],['left','a']].map(([target,source])=>
    ({target,source,impulse:1,direction:[1,0]})));
  const {survivors:[out]}=fly([left,right],DT);
  const log=p.step();
  assert.equal(log.length,3);
  assert.ok(log.every(e=>e.error && e.cost===0));
  assert.deepEqual([a.energy,b.energy,out.energy,out.vx],[95,95,10,0]);
});

test('两处同时融合时双方看到一致的新 ID，不复用已经退出的己方球编号',()=>{
  const fusion2=ball('fire',5), a=ball('fire',5);
  const x=ball('ice',5,{x:10}), y=ball('ice',5,{x:10});
  const p=programs({fusion2,x},{a,y}), q=programs({y,a},{x,fusion2});
  const ids={};
  for(const [player,id] of [[p,'fusion2'],[p,'x'],[q,'a'],[q,'y']]){
    player.attach(id,({host})=>{ids[id]=host;});
  }
  fly([fusion2,a,x,y],DT);
  stepTogether(p,q);
  assert.equal(ids.fusion2,ids.a);
  assert.equal(ids.x,ids.y);
  assert.notEqual(ids.x,ids.a);
  assert.ok(!Object.values(ids).includes('fusion2'));
  assert.throws(()=>p.attach('fusion2',()=>null));
});

test('融合后部分相消时两段程序都保留，完全相消后一起停止',()=>{
  const a=ball('fire',5), b=ball('fire',5), sim=programs({a,b});
  const seen=[];
  for(const id of ['a','b']) sim.attach(id,({self})=>{seen.push([id,self.energy]);});
  const {survivors:[out]}=fly([a,b,ball('ice',5)],DT);
  sim.step();
  fly([out,ball('ice',5)],DT);
  sim.step();
  assert.deepEqual(seen,[['a',5],['b',5]]);
});
