'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../world.js');
require('../match.js');
require('../../bots/star.js');
require('../../bots/ember.js');
const {lockBuilds, simulate, start, SECONDS}=ArcaneMatch;
const roster=[StarBot,EmberBot];

test('两份手写程序可复现，中场可只换一方，重开还原初版整局',()=>{
  const m=start(roster), first=m.rounds[0];
  assert.deepEqual(first.events.filter(e=>e.type==='exchange').map(e=>[e.from,e.debit,e.credit]),
    [['mp',10,5],['hp',16,8]]);
  assert.deepEqual(first.final.map(p=>[p.hp,p.mp,p.hits,p.damage]),[[56,23,7,84],[41,11,3,30]]);
  assert.equal(first.winner,0);
  assert.deepEqual(m.halftime([0,0]),first);
  const second=m.halftime([1,0]);
  assert.equal(second.builds,first.builds);
  assert.deepEqual(second.frames[0],first.frames[0]);
  assert.ok(second.frames.some(f=>f.fields.some(x=>x.kind==='inertia')));
  assert.notDeepEqual(first.frames[100].players,second.frames[100].players);
  assert.equal(second.winner,1);
  assert.equal(second.final[0].hits,3);
  assert.equal(first.versions[0],0);
  assert.deepEqual(m.restart(),first);
  assert.equal(m.rounds.length,1);
});

test('自定义 HP/MP 上限锁定，修改来源数组、换策略或重开均不能重分',()=>{
  const points=[59,1], m=start(roster,points);
  points[0]=0;
  assert.throws(()=>m.builds[0].hp=0);
  assert.throws(()=>m.builds.splice(0,1));
  assert.throws(()=>lockBuilds([0,61]));
  assert.throws(()=>lockBuilds([-1,10]));
  assert.throws(()=>lockBuilds([.9,2]));
  assert.throws(()=>m.halftime([3,1]));
  for(const r of [m.rounds[0],m.halftime([1,1]),m.restart()]) {
    assert.deepEqual(r.frames[0].players.map(p=>[p.hp,p.mp]),[[139,81],[81,139]]);
    for(const frame of r.frames) for(const p of frame.players){
      assert.ok(p.hp>=0 && p.hp<=p.maxHP && p.mp>=0 && p.mp<=p.maxMP);
      assert.ok(p.x>=p.r && p.x<=ArcaneWorld.W-p.r && p.y>=p.r && p.y<=ArcaneWorld.H-p.r);
    }
  }
});

test('同一时刻双方读独立快照，改观察值不能改裁判，空跑超时判平',()=>{
  const vandal=()=>view=>{
    view.me.hp=0;view.foe.maxMP=99999;view.foe.x=0;
    view.fields.push({kind:'pull'});
    return {};
  };
  const idle=()=>view=>{
    assert.equal(view.foe.hp,102);
    assert.equal(view.me.x,19);
    assert.deepEqual(view.fields,[]);
    return {};
  };
  const r=simulate(lockBuilds(),[vandal,idle]);
  assert.equal(r.end,SECONDS*ArcaneWorld.HZ);
  assert.equal(r.winner,-1);
  assert.deepEqual(r.final,r.frames[0].players);
});

test('同一程序更换技能名称不改变运动、消耗、接触和胜负',()=>{
  const run=label=>simulate(lockBuilds(),[
    ()=>{const bot=StarBot.versions[0].program();return view=>{
      const intent=bot(view);
      intent.actions.forEach(a=>a.label=label);
      return intent;
    };}, EmberBot.versions[0].program
  ]);
  const a=run('画地成牢'), b=run('星光');
  assert.deepEqual(a.frames.map(f=>f.players),b.frames.map(f=>f.players));
  const withoutLabel=({label,...event})=>event;
  assert.deepEqual(a.events.map(withoutLabel),b.events.map(withoutLabel));
  assert.equal(a.winner,b.winner);
});

test('无固定技能槽，足额可连续施放，归零截停并封顶伤害',()=>{
  const burst=()=>({tick,me,foe})=>({actions:tick?[]:Array.from({length:12},(_,i)=>({
    type:'orb',label:'技能'+i,energy:10,angle:Math.atan2(foe.y-me.y,foe.x-me.x)
  }))});
  const r=simulate(lockBuilds([0,0]),[burst,()=>()=>({})]);
  assert.equal(r.final[0].casts,12);assert.equal(r.final[1].hp,0);
  assert.equal(r.final[0].damage,80);
  assert.ok(r.end<ArcaneWorld.HZ*SECONDS);assert.equal(r.winner,0);
});
