// 岩浆场地的独立算例。只研究直线飞行到首次碰人，未接入正式对局。
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {role,createOrb,push,release}=require('./magic-tools.cjs');
const {fly}=require('./flight.cjs');
const {rock}=require('./terrain.cjs');
const {price}=require('../game/casting.cjs');
const runSpeed=7; // 仅重现 0.1.4 的瞬时冲量实验。正式施力见 game/stamina.test.cjs。
const {interval,motion,DT}=ArcaneWorld;

// 对照组和发射费用沿用 0.1.4 的角色报价。推力命中时就地花球能量，
// 每 0.1 能量换 1 冲量。已有魔力在成球时付过，不能再用它铺地。
function direct(distance,impulse){
  const me=role();
  return price(me,me,Math.ceil(impulse*(20+distance)/20)).total/10;
}
function shot({distance=20,kind='fire',energy=5,launch=30,strafe=0,cover=[],onHit}){
  const me=role(),foe={...role(),x:distance,r:1.05,vy:strafe};
  const orb=createOrb(kind,me,energy,1,me,'blue',price(me,me,energy*10));
  push(orb,[1,0],launch,me,me,{owner:'blue',price:price(me,me,launch)});
  const result={spent:Math.round((100-me.energy)*10)/10,orb,foe,frame:null};
  // 一条直线、一名匀速横移或静止的对手。先让已有飞行裁判处理途中的
  // 冰火相消或挡石。球缩小后须按新半径重新找首次接触点。
  let elapsed=0;
  const end=(distance+foe.r+orb.radius)/orb.vx;
  while(orb.energy>0 && elapsed<end){
    const duration=end-elapsed;
    const span=interval(orb.x-foe.x,orb.y-foe.y,orb.vx*duration,-foe.vy*duration,orb.radius+foe.r);
    if(!span)break;
    const dt=duration*span[0];
    const radius=orb.radius;
    fly([orb,...cover],dt);
    elapsed+=dt;
    foe.y+=foe.vy*dt;
    if(orb.radius!==radius)continue;
    result.frame=Math.ceil(elapsed/DT);
    // 仅供本机算例的可信函数。不要把裁判对象传给参赛代码。
    onHit?.({
      energy:orb.energy,
      push:(impulse,direction=[1,0])=>push(foe,direction,impulse,orb,orb,
        {owner:'blue',price:{total:impulse,loss:0}}),
      release:amount=>release(orb,amount,result.frame-1,'blue')
    });
    break;
  }
  return result;
}
const repel=hit=>hit.push(Math.round(hit.energy*10));

test('同样 50 冲量，近处隔空推省蓝，远处命中推省蓝',()=>{
  const hit=shot({onHit:repel});
  assert.deepEqual([hit.spent,hit.frame,hit.foe.vx,hit.orb.energy],[16,37,5,0]);
  assert.deepEqual([5,20,38].map(d=>direct(d,50)),[12.6,20,29]);
  assert.equal(direct(12,50),hit.spent);
});
test('加速要花蓝，命中提前，较远距离才有优势',()=>{
  const fast=shot({launch:50,onHit:repel});
  assert.deepEqual([fast.frame,fast.spent,fast.foe.vx],[23,direct(20,50),5]);
});
test('横移躲开、岩石拦截、冰火完全相消均不触发推人，已付成本保留',()=>{
  for(const opts of [{strafe:runSpeed},{cover:[rock(10,{x:10,y:0})]},
    {cover:[createOrb('ice',{...role(),x:10},5)]}]){
    const r=shot({...opts,onHit:()=>assert.fail('不应触发')});
    assert.deepEqual([r.frame,r.spent,r.foe.vx],[null,16,0]);
  }
});
test('能量受损后只能用余额，一点能量不能触发大推力',()=>{
  const r=shot({cover:[rock(4,{x:10,y:0})],onHit:hit=>{
    assert.equal(hit.energy,1);
    assert.throws(()=>hit.push(120),/余额不足/);
    repel(hit);
  }});
  assert.deepEqual([r.foe.vx,r.orb.energy],[1,0]);
});
test('冰球命中后分配能量，只触发一次，铺冰和推力不能重复花钱',()=>{
  let calls=0;
  const r=shot({kind:'ice',onHit:hit=>{
    calls++;
    const field=hit.release(3);
    assert.deepEqual([field.kind,field.energy],['ice',3]);
    assert.throws(()=>hit.push(50),/余额不足/);
    hit.push(20,[0,-1]);
    assert.throws(()=>hit.release(1));
  }});
  assert.deepEqual([calls,r.foe.vx,r.foe.vy,r.orb.energy],[1,0,-2,0]);
});
test('岸边逆跑，12 能量命中推与隔空 120 冲量获得相同的越界时间',()=>{
  const r=shot({energy:12,launch:72,onHit:repel});
  assert.deepEqual([r.spent,r.foe.vx,direct(20,120)],[38.4,12,48]);
  // 局部试算从触发后的下一整帧开始，岸线在前方半格，无其他碰撞。
  function outside(vx){
    let p={x:0,y:0,vx,vy:0},frames=0;
    for(let i=0;i<60;i++){
      p=motion(p,[],{x:-1,y:0},runSpeed);
      if(p.x>.5)frames++;
    }
    return frames;
  }
  assert.deepEqual([outside(r.foe.vx),outside(120/r.foe.mass),outside(5)],[8,8,0]);
});
