// 单独的地形对照。复用对战裁判的移动和线段碰撞，不向正式对战注册技能。
'use strict';
require('../engine/world.js');
const { HZ, DT, interval, motion } = ArcaneWorld;

const ice = { kind:'ice', x:13, y:5, r:4, start:0, duration:4, energy:80 };
const fire = { kind:'fire', x:12, y:5, r:2, start:0, duration:4, energy:20 };
// 20 点对应原地形算例。受损只减少耐久，破碎前保持创建时的质量和面积。
function rock(cost=20, {x=14,y=5}={}) {
  if (!Number.isSafeInteger(cost) || cost<=0) throw Error('岩石投入须为正整数');
  return {kind:'rock', x, y, vx:0, vy:0, r:1.25*Math.sqrt(cost/20), mass:cost, hp:cost};
}

// 一片冰、一片火。start 以模拟步计，duration 以秒计。
// 两片圆的交集内能量均匀，所以只需在相遇时计算一次各自的新结束时刻。
function terrain(...fields) {
  const zones = {};
  for (const f of fields) {
    if (zones[f.kind]) throw Error('此对照只支持一片冰和一片火');
    const ticks = f.duration*HZ;
    const end = f.start+ticks;
    zones[f.kind] = { ...f, end, overlapEnd:end, rate:f.energy/(Math.PI*f.r*f.r*ticks) };
  }
  const { ice:a, fire:b } = zones;
  if (!a || !b || Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r) return zones;
  const now = Math.max(a.start,b.start);
  if (now>=Math.min(a.end,b.end)) return zones;
  const delta = (a.end-now)*a.rate - (b.end-now)*b.rate;
  // 仅缩短交叠处的寿命，耗尽后不随另一片地形的到期而恢复。
  a.overlapEnd = now + Math.max(0,delta)/a.rate;
  b.overlapEnd = now + Math.max(0,-delta)/b.rate;
  return zones;
}

function passage(from, to, region, radius=0) {
  return interval(from.x-region.x, from.y-region.y, to.x-from.x, to.y-from.y, region.r+radius);
}

// 返回路径在有效地形中的时间比例。即使一步跨过两条边界，也只扣除交集。
function coverage(from,to,tick,zone,other) {
  if (!zone || tick<zone.start || tick>=zone.end) return 0;
  const span = passage(from,to,zone);
  if (!span) return 0;
  const length = span[1]-span[0];
  if (!other || tick<other.start || zone.overlapEnd===zone.end) return length;
  const clash = passage(from,to,other);
  if (!clash) return length;
  const common = Math.max(0,Math.min(span[1],clash[1],zone.overlapEnd-tick)-Math.max(span[0],clash[0]));
  const overlap = Math.max(0,Math.min(span[1],clash[1])-Math.max(span[0],clash[0]));
  return length-overlap+common;
}
function obstruction(from,to,stone,radius) {
  return stone?.hp > 0 ? passage(from,to,stone,radius) : null;
}

// 只计算候选接触，不提前扣血。飞行裁判会先与岩石和球的接触比较时间。
function roleContact(actor,stone,dt=DT,safeSpeed=4) {
  if(stone?.kind!=='rock'||stone.hp<=0||actor.hp<=0||dt<=0)return null;
  const x=actor.x-stone.x,y=actor.y-stone.y,r=actor.r+stone.r;
  if(Math.hypot(x,y)<=r+1e-9)return null;
  const vx=actor.vx-stone.vx,vy=actor.vy-stone.vy;
  const span=interval(x,y,vx*dt,vy*dt,r);
  if(!span)return null;
  const t=span[0]*dt;
  const closing=-((x+vx*t)*vx+(y+vy*t)*vy)/r;
  const impact=Math.round((closing-safeSpeed)*10);
  return impact>0?{fraction:span[0],impact}:null;
}
function applyImpact(actor,stone,impact) {
  const spent=Math.min(Math.round(stone.hp*10),impact);
  const loss=Math.min(actor.hp,spent/10);
  // 保留地火造成的非整十分位生命变化，岩石耐久按十分位结算。
  actor.hp=Math.round((actor.hp-loss)*1e10)/1e10;
  stone.hp=(Math.round(stone.hp*10)-spent)/10;
  return loss;
}
function rockImpact(actor,stone,dt=DT,safeSpeed=4) {
  const hit=roleContact(actor,stone,dt,safeSpeed);
  return hit?applyImpact(actor,stone,hit.impact):0;
}
// 两种算例（静态线段和动态飞行）只在确认接触后调用一次。
function cancelAgainstRock(stone, orb) {
  const hp=Math.round(stone.hp*10), energy=Math.round(orb.energy*10);
  const spent=Math.min(hp,energy);
  stone.hp=(hp-spent)/10;
  orb.energy=(energy-spent)/10;
  return spent/10;
}
function intercept(stone, from, to, orb) {
  if (orb.energy<=0 || !obstruction(from,to,stone,orb.radius ?? orb.r)) return false;
  cancelAgainstRock(stone,orb);
  return true;
}

// 摩擦沿当前速度的反方向作用。若在步内停下，只积分实际滑动的时间。
function slide(stone, onIce) {
  if (stone.hp<=0) return;
  const speed = Math.hypot(stone.vx,stone.vy);
  if (!speed) return;
  const decel = onIce ? 1 : 4;
  const elapsed = Math.min(DT, speed/decel);
  const ratio = Math.max(0,speed-decel*DT)/speed;
  const travel = (1+ratio)*elapsed/2;
  stone.x += stone.vx*travel;
  stone.y += stone.vy*travel;
  stone.vx *= ratio;
  stone.vy *= ratio;
}

// 每个时间片的火焰能量只释放一次，空烧的部分不积攒。此处只算一名过路者。
function heat(from, to, tick, zones=terrain(fire)) {
  if (!zones.fire) return 0;
  return coverage(from,to,tick,zones.fire,zones.ice)*zones.fire.energy/zones.fire.duration*DT;
}

function iceFields(p,tick,zones) {
  if (!zones.ice) return [];
  const to = { x:p.x+p.vx*DT, y:p.y+p.vy*DT };
  const active = coverage(p,to,tick,zones.ice,zones.fire);
  if (!active) return [];
  // motion 内部会再乘原圆内的路径比例，这里只调整其中仍是冰的部分。
  const span = passage(p,to,zones.ice);
  const ratio = active/(span[1]-span[0]);
  return [
    { ...zones.ice, kind:'friction', power:0.25**ratio },
    { ...zones.ice, kind:'inertia', power:4**ratio }
  ];
}

function run({ frost=false, flame=false, obstacle='none', release=false }={}) {
  const stone = obstacle==='none' ? null : rock();
  if (obstacle==='push') stone.vy = -50/stone.mass;
  const zones = terrain(...[frost && ice, flame && fire].filter(Boolean));
  // 控制组已经向右以 4 格/秒奔跑。角色只试直行，不自动寻路或沿石壁滑行。
  let p = { x:2, y:5, vx:4, vy:0 }, loss = 0, blocked = false;
  const frames = [];
  for (let tick=0; tick<=5*HZ; tick++) {
    frames.push({ x:p.x, y:stone?.y ?? null, loss, blocked });
    if (tick===5*HZ) break;
    if (stone) slide(stone,coverage(stone,stone,tick,zones.ice,zones.fire)>0);
    const moving = !(release && tick>=2.25*HZ);
    const next = motion(p, iceFields(p,tick,zones), {x:moving?1:0,y:0},4);
    // 这条路线中，最早接触发生在石块已停稳后。
    const span = obstruction(p,next,stone,0.5);
    if (span) {
      next.x = p.x+(next.x-p.x)*span[0];
      next.vx = 0;
      blocked = true;
    }
    loss += heat(p,next,tick,zones);
    p = next;
  }
  return frames;
}

module.exports = { rock, slide, obstruction, rockImpact, roleContact, applyImpact, cancelAgainstRock, intercept, run, heat, terrain, coverage, ice, fire };
