'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {role,fireball,push}=require('./magic-tools.cjs');
const {teleport}=require('./legacy-teleport.cjs');
const {ball,fly}=require('./flight.cjs');
const {rock,cancelAgainstRock}=require('./terrain.cjs');
const {programs,stepTogether}=require('./programs.cjs');
const {shareOf}=require('./shares.cjs');
const {DT}=ArcaneWorld;

function pair(leftEnergy=30,rightEnergy=20){
  const a=role(), b=role(), left=fireball(a,leftEnergy), right=fireball(b,rightEnergy);
  const p=programs({a,left},{b,right}), q=programs({b,right},{a,left});
  return {a,b,left,right,p,q};
}
const amounts=orb=>[shareOf(orb,'a'),shareOf(orb,'b'),orb.energy];
const steer=(host,impulse)=>({target:host,source:host,impulse:Math.abs(impulse),direction:[Math.sign(impulse),0]});

test('30 和 20 融合后遇到 10 点冰球，余 24 和 16，原来两颗球不能重复使用',()=>{
  const {left,right,p,q}=pair();
  const seen=[];
  for(const [player,id] of [[p,'left'],[q,'right']]){
    player.attach(id,({host,myShares,self})=>{seen.push([myShares[host],self.energy]);});
  }
  const {survivors:[out]}=fly([left,right,ball('ice',10)],DT);
  assert.deepEqual(amounts(out),[24,16,40]);
  assert.deepEqual([out.mass,shareOf(left,'a'),shareOf(right,'b')],[8,0,0]);
  stepTogether(p,q);
  assert.deepEqual(seen,[[24,40],[16,40]]);
});

test('双方同时自付推力，按同一初始质量合成，先后顺序不改变速度和费用',()=>{
  for(const reverse of [false,true]){
    const {a,b,left,right,p,q}=pair();
    p.attach('left',({host})=>steer(host,40));
    q.attach('right',({host})=>steer(host,-20));
    const {survivors:[out]}=fly([left,right],DT);
    const events=stepTogether(...(reverse?[q,p]:[p,q])).flat();
    assert.deepEqual(events.map(e=>e.cost).sort(),[2,4]);
    assert.deepEqual(amounts(out),[26,18,44]);
    assert.deepEqual([out.vx,out.mass,a.energy,b.energy],[2,8.8,70,80]);
  }
});

test('超额请求整笔失败，己方用完后能换自己的 MP，不能挪用别人份额',()=>{
  const {a,b,left,right,p,q}=pair(5,20);
  p.attach('left',({host,tick})=>tick===0
    ? [steer(host,51),steer(host,50),steer(host,1)]
    : {...steer(host,10),source:'a'});
  const {survivors:[out]}=fly([left,right],DT);
  const [[over,ok,empty]]=stepTogether(p,q);
  assert.match(over.error,/份额不足/);
  assert.match(empty.error,/份额不足/);
  assert.deepEqual([over.cost,ok.cost,empty.cost,out.vx],[0,5,0,10]);
  assert.deepEqual(amounts(out),[0,20,20]);
  assert.equal(stepTogether(p,q)[0][0].cost,1);
  assert.deepEqual([a.energy,b.energy,out.energy,out.vx],[94,80,20,12.5]);
});

test('再次融合合并同方余额，撞石和冰火抵消按当前余额比例分摊',()=>{
  const a=role(), b=role(), left=fireball(a,30), right=fireball(b,20), extra=fireball(a,10);
  const p=programs({a,left,extra},{b,right});
  programs({b,right},{a,left,extra});
  p.attach('left',({host})=>steer(host,100));
  const {survivors:[out]}=fly([left,right],DT);
  p.step();
  assert.deepEqual(amounts(out),[20,20,40]);
  const {survivors:[next]}=fly([out,extra],DT);
  assert.deepEqual(amounts(next),[30,20,50]);
  const stone=rock(5);
  stone.hp=10;
  cancelAgainstRock(stone,next);
  assert.deepEqual(amounts(next),[24,16,40]);
  fly([next,ball('ice',20,{x:next.x})],DT);
  assert.deepEqual(amounts(next),[12,8,20]);
});

test('远程付款连同损耗一起检查份额，不能通过直接调用绕开归属',()=>{
  const {a,left,right,p}=pair(5,20);
  a.x=20;
  p.attach('a',({world})=>{
    const source=Object.keys(world).find(id=>world[id].kind==='fire');
    return [26,25].map(impulse=>({source,target:'a',impulse,direction:[0,1]}));
  });
  const {survivors:[out]}=fly([left,right],DT);
  assert.throws(()=>push(out,[1,0],1,out),/份额/);
  assert.throws(()=>teleport(out,{x:1,y:0},out),/份额/);
  const [over,ok]=p.step();
  assert.match(over.error,/份额不足/);
  assert.deepEqual([over.cost,ok.cost,ok.loss,a.vy],[0,5,2.5,2.5]);
  assert.deepEqual(amounts(out),[0,20,20]);
});

test('多次小额相消与一次相消等价，交换融合输入顺序不改变零头归属',()=>{
  for(const reverse of [false,true]){
    const {left,right}=pair(3,2);
    const {survivors:[out]}=fly(reverse?[right,left]:[left,right],DT);
    for(let i=1;i<=50;i++){
      fly([out,ball('ice',0.1)],DT);
      const [a,b,total]=amounts(out);
      assert.equal(Math.round((a+b)*10),50-i);
      assert.equal(Math.round(total*10),50-i);
      assert.equal(Math.round(a*10),Math.round((50-i)*0.6));
    }
    assert.deepEqual(amounts(out),[0,0,0]);
  }
});

test('冰球均分只剩 0.1 时不重复发放，付款请求不能伪造选手或质量',()=>{
  for(const reverse of [false,true]){
    const left=ball('ice',5), right=ball('ice',5);
    const p=programs({a:role(),left},{right}), q=programs({b:role(),right},{left});
    q.attach('right',({host})=>({...steer(host,1),owner:'a',mass:0.01}));
    p.attach('left',({host,tick})=>tick?{...steer(host,1),mass:0.01}:null);
    const {survivors:[out]}=fly(reverse?[right,left]:[left,right],DT);
    fly([out,ball('fire',9.9)],DT);
    const [, [denied]]=stepTogether(p,q);
    assert.match(denied.error,/份额不足/);
    assert.deepEqual(amounts(out),[0.1,0,0.1]);
    assert.equal(stepTogether(p,q)[0][0].cost,0.1);
    assert.deepEqual(amounts(out),[0,0,0]);
    assert.equal(out.vx,50);
  }
});
