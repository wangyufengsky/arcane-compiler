'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {outcrops,width,spawns}=require('./map.cjs');
const {match,STALEMATE}=require('./arena.cjs');
const {fighter}=require('./fighters.cjs');
const {report,restore}=require('./replay.cjs');
const {ground}=require('./ground.cjs');
const lava=require('./lava.cjs');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
function run(g,t){while(g.tick<t && g.step()){}return g.frames.at(-1)}
const move=(x,y)=>({type:'move',x,y});
const cast=(kind,source='blue',energy=10)=>[
  {type:'create',source,kind,energy,as:'$o'},
  {type:'release',target:'$o',amount:energy}
];
const shore=t=>t===8?move(-1,0):t===154?move(0,0):null;
test('正方形地图的圆台旋转对称，五次向内塌陷，原有岩浆绝不恢复成陆地',()=>{
  let remaining=Infinity;
  for(const {at,stage} of lava.rings){
    let n=0;
    const p=lava.phase(at);
    for(let y=.5;y<width;y++)for(let x=.5;x<width;x++){
      const v=lava.molten(p,x,y);
      assert.equal(v,lava.molten(p,width-x,y));
      assert.equal(v,lava.molten(p,width-y,x));
      if(!v)n++;
      if(stage && lava.molten(lava.phase(at-1),x,y))assert.ok(v);
    }
    assert.ok(n<remaining);remaining=n;
  }
  assert.ok(remaining>0);
  assert.ok(lava.within(lava.phase(0).safe,72,38));
  assert.ok(!lava.within(lava.phase(0).safe,72,39));
  assert.ok(!lava.within(lava.phase(0).safe,63,63));
  assert.equal(lava.phase(180).notice.radius,29);
});
test('静止双方在同一帧收到唯一预警，零频程序也能反应。低频更新读到剩余帧数',()=>{
  const actions=[[],[]],later=[];
  function bot(side){
    return {hz:side?0:1,onNotice({tick,notice,map}){
      assert.ok(Object.isFrozen(map)&&Object.isFrozen(notice)&&Object.isFrozen(notice.safe));
      assert.throws(()=>{notice.safe.r=0},TypeError);
      actions[side].push([tick,notice.stage,notice.remaining,notice.at]);
      return move(side?-1:1,0);
    },onTick({tick,notice}){if(notice)later.push([tick,notice.remaining])}};
  }
  const g=match().begin([bot(0),bot(1)]);
  const before=run(g,179);
  assert.equal(before.stage.notice,null);
  const start=run(g,180);
  assert.equal(start.stage.notice.remaining,180);
  const f=run(g,181);
  assert.ok(f.actors[0].x>spawns[0].x && f.actors[1].x<spawns[1].x);
  assert.equal(run(g,359).stage.notice.remaining,1);
  const after=run(g,360);
  assert.equal(after.stage.stage,1);assert.equal(after.stage.notice,null);
  assert.deepEqual(actions,[[[180,1,180,360]],[[180,1,180,360]]]);
  assert.deepEqual(later,[[180,180],[240,120],[300,60]]);
  assert.deepEqual(g.events.filter(e=>e.side===-1).map(e=>[e.tick,e.type]),[[180,'notice'],[360,'collapse']]);
});
test('同一次广播覆盖角色及其造物。0 Hz 造物可在广播当帧供能放火',()=>{
  const calls=[];
  const g=match().begin([{hz:0,onNotice({notice}){calls.push(notice.at)},
    onCreate:()=>({type:'create',source:'blue',energy:3,kind:'fire',hz:0,
      onNotice({notice,host}){calls.push(notice.at);return {type:'release',target:host,amount:3}}
    })},{}]);
  const f=run(g,181);
  assert.deepEqual(calls,[360,360]);assert.equal(f.zones.length,1);assert.equal(f.orbs.length,0);
});
test('冰在落地帧凝固脚下岩浆，火融化后立即恢复烫伤。旧的 Bot 观察不会变',()=>{
  const seen=new Map();
  const g=match().begin([{hz:60,onTick({tick,map,self}){
    if([200,201,211].includes(tick))seen.set(tick,{map,x:self.x,y:self.y});
    if(tick===200)return cast('ice');
    if(tick===210)return cast('fire');
    return shore(tick);
  }},{}]);
  const f=run(g,212);
  assert.equal(g.frames[200].actors[0].heat,.4);
  near(g.frames[201].actors[0].hp,g.frames[210].actors[0].hp);
  assert.equal(g.frames[201].actors[0].heat,0);
  assert.equal(f.actors[0].heat,.4);
  assert.deepEqual([...seen.values()].map(({map,x,y})=>map.at(x,y).kind),['lava','ice','lava']);
});
test('不同半径的火只打开局部缺口，冰耗尽的格子与 Bot 查询一致',()=>{
  const floor=ground();
  floor.lay({kind:'ice',x:2,y:30,r:2,energy:20,duration:2,start:0},0);
  floor.lay({kind:'fire',x:2,y:30,r:.5,energy:2,duration:2,start:0},1);
  const state=t=>lava.observeMap(lava.phase(t),[],floor.iceSnapshot(t));
  assert.equal(state(0).at(2,30).kind,'lava');
  assert.equal(state(0).at(3,30).kind,'ice');
  assert.equal(state(120).at(3,30).kind,'lava');
});
test('投入岩浆的岩石可站立并承重。过桥不撞石，石桥熔尽后脚下重新是岩浆',()=>{
  const g=match().begin([{hz:60,onTick({tick,map,world,self}){
    if(!tick)return [{type:'create',source:'blue',as:'$r',kind:'rock',energy:20,dx:-1,dy:0},
      {type:'push',source:'blue',target:'$r',direction:[-1,0],force:100,duration:15}];
    if(tick===200){
      assert.equal(map.at(self.x,self.y).kind,'rock');
      assert.equal(Object.values(world).filter(o=>o.bridge).length,1);
    }
    return tick===125?move(-1,0):tick===177?move(0,0):null;
  }},{}]);
  const f=run(g,310);
  assert.ok(g.frames[200].rocks[outcrops.length].bridge);
  near(g.frames[200].rocks[outcrops.length].hp,6.7);
  near(g.frames[200].actors[0].hp,g.frames[250].actors[0].hp);
  assert.equal(f.rocks.length,outcrops.length);assert.equal(f.actors[0].heat,.4);
  assert.deepEqual(g.events.filter(e=>e.type==='sink'||e.type==='impact').map(e=>e.type),['sink']);
});
test('深浆中有冰和石桥时只受余热，新淹没的环带可完全隔热',()=>{
  const s=lava.phase(660),rock={x:6,y:38,r:1.25,hp:10};
  lava.setBridge(rock,s);
  assert.equal(lava.surface(s,6,38,true,[]).damage,.15);
  assert.equal(lava.surface(s,6,38,false,[rock]).damage,.15);
  assert.equal(lava.surface(s,3,30,false,[rock]).damage,.4);
  assert.equal(lava.surface(s,30,30,false,[]).damage,0);
  assert.equal(lava.surface(s,11,38,true,[]).damage,0);
});
test('最后一次广播后保留半径 9 的内庭，站桩不扣血，持续无损才平局',()=>{
  const calls=[[],[]];
  const players=[0,1].map(i=>({hz:60,onNotice({notice,tick}){
    calls[i].push(tick);assert.equal(notice.at-tick,180);assert.ok(notice.safe);
  },onTick({tick}){
    if(tick===0)return move(i?-1:1,0);
    if(tick===150)return move(0,0);
  }}));
  const g=match([30,30]).begin(players);
  run(g,1440);assert.equal(g.winner,null);
  const final=run(g,1560);assert.equal(final.stage.next,null);
  assert.deepEqual(final.stage.safe,{x:38,y:38,r:9});
  assert.deepEqual(calls[0],[180,480,780,1080,1380]);assert.deepEqual(calls[0],calls[1]);
  for(const tick of [1560,1860,3000,100000]){
    const phase=lava.phase(tick);
    assert.equal(phase.notice,null);assert.equal(phase.radius,9);
    assert.equal(lava.surface(phase,47,38,false,[]).damage,0);
    assert.equal(lava.surface(phase,47.1,38,false,[]).damage,.4);
    assert.equal(lava.surface(phase,47.1,38,true,[]).damage,0);
  }
  run(g,1560+STALEMATE-1);assert.equal(g.winner,null);
  const f=run(g,5000);
  assert.equal(g.winner,-1);assert.equal(g.tick,1560+STALEMATE);
  assert.deepEqual(f.actors.map(p=>p.hp),[72,72]);
  assert.equal(g.events.filter(e=>e.type==='collapse').length,5);
  assert.equal(g.events.at(-1).type,'stalemate');
});
test('内庭交锋会重新计数，超过僵局帧数仍能凭魔法分胜负',()=>{
  const players=[0,1].map(i=>({hz:10,onTick({tick,host}){
    if(tick===0)return move(i?-1:1,0);
    if(tick===150)return move(0,0);
    if(i===0 && (tick===3300||tick===3480))return cast('fire',host,20);
  }}));
  const g=match([30,30]).begin(players);
  const f=run(g,3420);assert.equal(g.winner,null);assert.ok(f.quiet<120);
  run(g,3900);assert.equal(g.winner,1);
});
test('手动凝冰可以在塌陷预警内存档复算，下一步从同一帧继续',()=>{
  const plans=['hunt','wall'],series=match(),commands=[{tick:180,x:0,y:0,spell:'freeze'}];
  const game=series.begin([fighter(0,'hunt',t=>t===180?commands[0]:{}),fighter(1,'wall')]);
  const f=run(game,181);
  assert.equal(f.stats[0].mpSpent,20);
  const data=JSON.parse(JSON.stringify(report(series,[{plans,commands,game,human:true}])));
  const other=restore(data).rounds[0].game;
  assert.deepEqual(other.frames[181],f);
  assert.deepEqual(run(other,201),run(game,201));
});
