'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {match,bounds}=require('./arena.cjs');
const {ground}=require('./ground.cjs');
const balance=require('./balance.cjs');
const {spawns,center,outcrops,steer}=require('./map.cjs');
const {fighter,styles,skills}=require('./fighters.cjs');
const {report,restore}=require('./replay.cjs');
const {league}=require('./league.cjs');
const bot=decide=>({hz:10,decide});
const idle=bot(()=>null);
function run(game,t=Infinity){
  while(game.tick<t && game.step()){}
  return game.frames.at(-1);
}
test('离线首页与源文件一致',()=>{
  const html=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../../index.html'),'utf8');
  assert.ok(html===require('./build.cjs').render(),'请运行 npm run build');
});
test('两局使用同一份加点。中场回满并换策略，不能重入或加赛',()=>{
  assert.throws(()=>match([0,61]),/范围/);
  const series=match([7,56]);
  assert.throws(()=>{series.builds[0].hp=0},TypeError);
  const upper=series.begin([fighter(0,'hunt'),idle]);
  assert.throws(()=>series.begin([idle,idle]),/尚未/);
  run(upper);assert.equal(upper.winner,0);assert.equal(upper.step(),false);
  const lower=series.begin([idle,idle]);
  assert.deepEqual(lower.frames[0].actors,upper.frames[0].actors);
  run(lower);assert.equal(lower.tick,1260+Math.ceil(49/.4));assert.equal(lower.winner,1);
  assert.deepEqual(series.score,[1,1]);
  assert.throws(()=>series.begin([idle,idle]),/两局/);
});
const burn=bot(({host,tick})=>tick===0?{type:'create',kind:'fire',energy:60,source:host,
  decide:({host})=>({type:'release',target:host,amount:60})}:null);
test('自己的地火可致死，同一步双方生命归零算平局',()=>{
  for(const [other,winner] of [[idle,1],[burn,-1]]){
    const game=match([0,0]).begin([burn,other]);
    const result=run(game);
    assert.equal(game.tick,1+7);assert.equal(game.winner,winner);
    assert.equal(result.actors[0].hp,0);
    assert.ok(Math.abs(result.stats[0].received-balance.baseHP)<1e-6);
  }
});
test('余额不足、冒用对方来源与已移除的传送无扣费和副作用',()=>{
  const first=bot(({host})=>[
    {type:'create',source:host,kind:'ice',energy:119},
    {type:'create',source:'amber',kind:'fire',energy:30},
    {type:'teleport',source:host,target:host,x:99,y:14},
    {type:'teleport',source:host,target:host,...spawns[1]}
  ]);
  const f=run(match().begin([first,idle]),2);
  assert.equal(f.stats[0].failed,4);assert.equal(f.stats[0].spent,0);
  assert.equal(f.orbs.length,0);assert.equal(f.actors[0].energy,118);
  assert.equal(f.actors[0].x,spawns[0].x);assert.equal(f.actors[1].energy,100);
});
test('角色可以推对手，留下的岩石挡住走位，旧传送不生效',()=>{
  const first=bot(({tick,host})=>tick===0?[
    {type:'push',target:'amber',source:host,force:40,duration:5,direction:[0,1]},
    {type:'move',x:1,y:0},
    {type:'create',source:host,kind:'rock',energy:20,dx:1,dy:0},
    {type:'teleport',source:host,target:host,x:spawns[0].x+2.5,y:spawns[0].y}
  ]:null);
  const game=match().begin([first,idle]);const f=run(game,65);
  assert.ok(f.actors[1].y>spawns[1].y);assert.equal(f.stats[0].failed,1);
  const created=f.rocks.filter(o=>!o.natural);
  assert.equal(created.length,1);assert.ok(f.actors[0].x<created[0].x-2.29);
  assert.equal(f.actors[0].hp,64);
});
test('地面只在交叠处抵消。延迟铺冰后可以重新点火',()=>{
  const g=ground();
  const field={kind:'fire',energy:20,start:0,duration:4,x:10,y:8,r:2};
  g.lay(field,0);g.lay({...field,kind:'ice',start:60,x:12},1);
  const sample=(x,t)=>g.at({x,y:8},t).map(z=>z.kind);
  assert.deepEqual(sample(9,60),['fire']);assert.deepEqual(sample(11,60),['ice']);
  assert.deepEqual(sample(11,120),[]);assert.deepEqual(sample(13,120),['ice']);
  g.lay({...field,start:130},1);assert.deepEqual(sample(11,130),['fire']);
  assert.deepEqual(sample(9,130),['fire','fire']);
});
test('一片地火只分配一次伤害，走出后不持续燃烧',()=>{
  const g=ground(),people=[0,1].map(()=>({x:5,y:5,hp:100}));
  g.lay({x:5,y:5,r:2,kind:'fire',energy:24,start:0,duration:4},0);
  for(let t=0;t<240;t++){
    if(t===120)people[1].x=10;
    g.apply(people,t);
  }
  for(const i of [0,1])assert.ok(Math.abs(people[i].hp-[82,94][i])<1e-6);
});
test('十个操作都在场上生效，跟踪推力和火路的释放都由程序执行',()=>{
  for(const skill of skills){
    const controls=tick=>({x:1,y:0,spell:tick===0?skill.id:null});
    const game=match().begin([fighter(0,'hunt',controls),idle]);
    const f=run(game,360);
    assert.ok(game.events.some(e=>e.text===skill.name),skill.name);
    assert.ok(f.stats[0].spent>0,skill.id);
    if(skill.id==='dash'){assert.equal(game.frames[1].actors[0].energy,116);assert.equal(game.frames[12].stats[0].spent,24)}
    if(skill.id==='road')assert.equal(f.stats[0].releases,12);
    if(skill.id==='chase')assert.ok(f.stats[0].spent>30);
  }
});
test('全部战术两两实战，计算、生命和魔力不越界，场上能发生相消、融合和拦截',()=>{
  const types=new Set();
  for(const a of styles)for(const b of styles){
    const g=match().begin([fighter(0,a.id),fighter(1,b.id)]);
    run(g);for(const e of g.events)types.add(e.type);
    assert.ok([-1,0,1].includes(g.winner));
    for(const f of g.frames){
      for(const p of f.actors){
        assert.ok(p.hp>=0 && p.hp<=p.maxHP && p.energy>=0 && p.energy<=p.maxMP);
        assert.ok(p.x>=bounds.left && p.x<=bounds.right && p.y>=bounds.top && p.y<=bounds.bottom);
      }
      for(const s of f.stats)assert.ok(s.used>=0 && s.used<=120);
      for(const o of f.orbs)assert.ok(o.mass>0 && o.energy>0 && Number.isFinite(o.vx+o.vy));
    }
  }
  for(const kind of ['field','merge','cancel','rock-spell'])assert.ok(types.has(kind),kind);
});
test('半程存档按原输入复算，续局只用新命令，拒绝损坏的战报',()=>{
  const commands=[{tick:0,x:1,y:0,spell:'chase'},{tick:24,x:0,y:-1,spell:null}];
  const series=match(),plans=['hunt','orbit'];
  const input=t=>({x:t<24?1:0,y:t<24?0:-1,spell:t===0?'chase':null});
  const game=series.begin([fighter(0,plans[0],input),fighter(1,plans[1])]);
  run(game,151);
  const data=JSON.parse(JSON.stringify(report(series,[{game,plans,human:true,commands}])));
  const saved=restore(data,()=>({x:0,y:1})).rounds[0].game;
  assert.deepEqual(saved.frames.at(-1),game.frames.at(-1));
  assert.ok(run(saved,190).actors[0].y>run(game,190).actors[0].y);
  data.rounds[0].actors[0].hp=999;
  assert.throws(()=>restore(data),/复算/);
  data.rounds[0].commands[0].spell='unknown';assert.throws(()=>restore(data),/操作/);
  assert.throws(()=>restore({version:0}),/战报/);
});
test('小联赛让同一对选手各执一侧，带着自己的角色加点出场',()=>{
  const entries=[{name:'甲',create:()=>burn,hp:0},{name:'乙',create:()=>idle,hp:60}];
  const {table,games}=league(entries);
  assert.deepEqual(games.map(g=>g.winner),[1,0]);
  assert.equal(table[0].name,'乙');assert.equal(table[0].points,6);
});
test('完全抵消的地形从观察中消失，不能对地火施加推力',()=>{
  const g=ground(),area={x:3,y:4,r:2,energy:20,start:0,duration:4};
  g.lay({...area,kind:'fire'},0);g.lay({...area,kind:'ice',start:30},1);
  assert.deepEqual(g.active(30).map(z=>z.kind),['ice']);
  assert.deepEqual(g.active(60),[]);
  const first=bot(({tick,world,host})=>{
    const flame=Object.keys(world).find(id=>world[id].kind==='flame');
    if(flame)return {type:'push',target:flame,source:host,force:50,direction:[1,0]};
  });
  const f=run(match([0,0]).begin([first,burn]),7);
  assert.equal(f.stats[0].failed,1);assert.equal(f.actors[0].energy,140);
});
test('选手包示例可直接接入裁判，内嵌程序能发射和释放火球',()=>{
  const entry=require('../workspace/examples/counter.cjs');
  const game=match([entry.hp,30]).begin([entry.create(0),idle]);
  const f=run(game);
  assert.ok(f.stats[0].casts>0 && f.stats[0].releases>0);
  assert.equal(f.stats[0].failed,0);
});

test('实战前 10 帧释放一半伤害，同格均分，全程总伤害为能量两倍',()=>{
  const floor=ground(balance),p={x:12,y:14,hp:100},q={...p};
  floor.lay({...p,r:2,kind:'fire',energy:40,start:0,duration:balance.fieldSeconds},0);
  for(let i=0;i<10;i++)floor.apply([p,q],i);
  assert.ok(Math.abs(p.hp-80)<1e-6 && Math.abs(q.hp-80)<1e-6);
  q.x=30;
  for(let i=10;i<180;i++)floor.apply([p,q],i);
  assert.ok(Math.abs(p.hp-40)<1e-6 && Math.abs(q.hp-80)<1e-6);
});
test('新地火压过已耗一半的冰面时只剩一半能量，两者同刻出现则完全抵消',()=>{
  const floor=ground(balance),field={x:12,y:14,r:2,energy:40,start:0,duration:2};
  floor.lay({...field,kind:'ice'},0);
  floor.lay({...field,kind:'fire',start:10},1);
  const p={...field,hp:100};
  for(let t=10;t<180;t++)floor.apply([p],t);
  assert.ok(Math.abs(p.hp-60)<1e-6);
  assert.equal(floor.active(30).length,0);
  floor.lay({...field,kind:'ice',start:200},0);
  floor.lay({...field,kind:'fire',start:200},1);
  assert.equal(floor.active(200).length,0);
});
test('十四块原生岩石对称生成，能拦球和破碎，每局重新生成',()=>{
  const duel=match([0,0]),target=outcrops[0];
  const shooter=bot(({tick,host,self})=>tick===0?{type:'create',kind:'fire',energy:target.energy,
    source:host,decide:({host:id,local})=>{
      if(local.fired)return;
      local.fired=true;
      return {type:'push',source:host,target:id,direction:[target.x-self.x,target.y-self.y],force:100,duration:12};
    }}:null);
  const g=duel.begin([shooter,idle]);
  const initial=g.frames[0].rocks;
  assert.equal(initial.length,14);
  for(const r of initial){
    assert.ok(r.natural && r.hp===r.maxHP);
    assert.ok(initial.some(o=>o.x+r.x===2*center.x && o.y===r.y && o.hp===r.hp));
    assert.ok(initial.some(o=>o.y+r.y===2*center.y && o.x===r.x && o.hp===r.hp));
  }
  const f=run(g,300);
  assert.equal(f.rocks.length,initial.length-1);assert.equal(f.zones.length,0);
  assert.ok(g.events.some(e=>e.type==='rock-spell'));
  run(g);
  assert.deepEqual(duel.begin([idle,idle]).frames[0].rocks,initial);
});
test('场景石障能被角色施力，传送不再可用',()=>{
  const g=match().begin([bot(({host,world})=>{
    const [target,stone]=Object.entries(world).find(([,v])=>v.kind==='rock');
    return [{type:'teleport',target:host,source:host,x:stone.x,y:stone.y},
      {type:'push',target,source:host,force:100,direction:[0,1]}];
  }),idle]);
  const f=run(g,1);assert.equal(f.stats[0].failed,1);
  assert.ok(f.stats[0].spent>0 && f.rocks[0].y>outcrops[0].y);
  assert.equal(f.actors[0].x,spawns[0].x);
});
test('点按岩石后方自动绕行，行走不穿过原生石障',()=>{
  const goal={x:28,y:27.5};
  const g=match().begin([bot(({self,tick})=>({type:'move',...(steer(self,goal,g.frames[tick].rocks)??{x:0,y:0})})),idle]);
  const f=run(g,240);
  assert.ok(ArcaneWorld.distance(f.actors[0],goal)<1);
  for(const frame of g.frames)for(const r of frame.rocks){
    const p=frame.actors[0];
    assert.ok(ArcaneWorld.distance(p,r)>=p.r+r.r-1e-6);
    assert.ok(Math.abs(p.maxHP-p.hp-frame.stats[0].lava)<1e-7);
  }
});
test('默认加点下站着不动，四套对手在不同侧均可于 9 秒内击倒目标',()=>{
  for(const s of styles)for(const i of [0,1]){
    const pair=[idle,idle];pair[i]=fighter(i,s.id);
    const g=match().begin(pair);run(g,9*60);
    assert.equal(g.winner,i,s.name);
    assert.ok(g.tick>=2*60,'应留出起手躲避时间');
  }
});
test('瞬发创造后可以燃血，禁止治疗且保留原加点',()=>{
  const first=bot(({host,tick})=>tick?null:[
    {type:'create',source:host,kind:'ice',energy:30},
    {type:'exchange',from:'hp',amount:20},
    {type:'exchange',from:'mp',amount:20},
    {type:'exchange',from:'hp',amount:52}
  ]);
  const series=match([30,30]),game=series.begin([first,idle]);
  const f=run(game,1);
  assert.deepEqual(game.events.map(e=>e.tick),[1,1,1,1]);
  assert.equal(f.actors[0].hp,52);assert.equal(f.actors[0].energy,60);
  assert.deepEqual(game.events.filter(e=>e.type==='exchange').map(e=>e.text),['20 HP → 10 MP']);
  assert.equal(f.stats[0].failed,2);
  assert.equal(f.actors[0].maxHP,series.builds[0].maxHP);
  assert.equal(f.actors[0].maxMP,series.builds[0].maxMP);
});

test('一帧内可以同时造岩、发射火球和移动，战报精确复现每笔费用',()=>{
  const commands=[{tick:0,x:1,y:0,spell:['wall','chase']}];
  const series=match(),plans=['hunt','wall'];
  const game=series.begin([fighter(0,'hunt',t=>t?{x:0,y:1}:commands[0]),fighter(1,'wall')]);
  run(game,1);
  const f=game.frames[1];
  assert.equal(f.rocks.length,outcrops.length+1);assert.equal(f.orbs[0].energy,18);
  assert.equal(f.actors[0].staminaSpell,36);
  assert.equal(f.actors[0].staminaMove,64);
  assert.equal(f.stats[0].casts,2);
  assert.equal(f.stats[0].spent,64.8);assert.equal(f.stats[0].failed,0);
  assert.ok(f.orbs[0].vx>0 && f.actors[0].vx>0);
  const data=JSON.parse(JSON.stringify(report(series,[{game,plans,human:true,commands}])));
  assert.deepEqual(restore(data).rounds[0].game.frames[1],f);
  // 需要先加速，数帧后才撞到己方掩体。
  const later=run(game,10);
  assert.equal(later.orbs[0].energy,4);
  assert.ok(game.events.some(e=>e.type==='rock-spell'&&e.tick>1));
});
