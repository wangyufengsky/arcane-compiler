// 独立试算：两次外力（含地面摩擦）作用之间的直线运动与接触。不改动对战裁判。
'use strict';
require('../engine/world.js');
const { cancelAgainstRock,roleContact,applyImpact } = require('./terrain.cjs');
const { mergeShares } = require('./shares.cjs');
const { interval } = ArcaneWorld;
const isRock = body => body.kind==='rock';
const remainingValue = body => isRock(body) ? body.hp : body.energy;
const active = body => remainingValue(body)>0;

// 只记录哪颗球接替了旧球。程序和记忆留在各自的调度器中。
const mergedInto=new WeakMap();
function successor(body) {
  let next=mergedInto.get(body);
  while (next && mergedInto.has(next)) next=mergedInto.get(next);
  return next;
}

function ball(kind, energy, { x=0, y=0, vx=0, vy=0, size=1 }={}) {
  if (kind !== 'ice' && kind !== 'fire') throw Error('仅试算冰球和火球');
  return {
    kind, x, y, vx, vy, energy, size,
    get mass() { return this.energy / 5; },
    get radius() { return 0.5 * Math.sqrt(this.mass) * this.size; }
  };
}

function drift(body, seconds) {
  if (!active(body)) return;
  body.x += body.vx * seconds;
  body.y += body.vy * seconds;
}

// 取接触时刻由 a 指向 b 的法线。擦边、静止或已经分离的石块不再次弹开。
function rockContact(a,b,dt) {
  const vx=a.vx-b.vx, vy=a.vy-b.vy;
  const dx=b.x-a.x-vx*dt, dy=b.y-a.y-vy*dt;
  const length=Math.hypot(dx,dy);
  if (!length) return null;
  const nx=dx/length, ny=dy/length;
  const closing=vx*nx+vy*ny;
  return closing>1e-9 ? {nx,ny,closing} : null;
}

function collideRocks(a,b,{nx,ny,closing}) {
  // 恢复系数暂取 0.5。先施加大小相等、方向相反的冲量，再判断破碎。
  const impulse=1.5*closing/(1/a.mass+1/b.mass);
  const wear=Math.max(1,Math.round(closing*10));
  for (const [stone,sign] of [[a,-1],[b,1]]) {
    stone.vx+=sign*nx*impulse/stone.mass;
    stone.vy+=sign*ny*impulse/stone.mass;
    stone.hp=Math.max(0,Math.round(stone.hp*10)-wear)/10;
  }
}

function firstContact(bodies, seconds) {
  let first = null;
  for (let i=0; i<bodies.length; i++) {
    const a = bodies[i];
    if (!active(a)) continue;
    for (let j=i+1; j<bodies.length; j++) {
      const b = bodies[j];
      if (!active(b)) continue;
      const span = interval(a.x-b.x, a.y-b.y,
        (a.vx-b.vx)*seconds, (a.vy-b.vy)*seconds, (a.radius ?? a.r)+(b.radius ?? b.r));
      if (!span || (first && span[0]>=first.fraction)) continue;
      const hit={i,j,fraction:span[0]};
      if (isRock(a) && isRock(b)) {
        hit.normal=rockContact(a,b,span[0]*seconds);
        if (!hit.normal) continue;
      }
      first=hit;
    }
  }
  return first;
}

function merge(a, b, energy) {
  const mean = (u,v) => (a.mass*u + b.mass*v) / (a.mass+b.mass);
  return ball(a.kind,energy,{
    x:mean(a.x,b.x), y:mean(a.y,b.y),
    vx:mean(a.vx,b.vx), vy:mean(a.vy,b.vy),
    // 半径平方与质量和倍率平方的乘积成正比。新球保留两球总面积。
    size:Math.sqrt(mean(a.size**2,b.size**2))
  });
}

// 球穿过角色时也要检测整段轨迹。已经重叠（包括出生时）不算新接触。
function entering(p,body,dt,touching){
  if(!active(body)||p.hp<=0||dt<=0)return null;
  const x=p.x-body.x,y=p.y-body.y,r=p.r+(body.radius??body.r);
  const d=Math.hypot(x,y);
  // 部分付款会立刻缩小球体。要真正离开本次接触范围后才可再次命中。
  const locked=touching.get(body);
  if(locked?.has(p)){
    if(d<=locked.get(p)+1e-9)return null;
    locked.delete(p);
  }
  if(d<=r+1e-9)return null;
  const span=interval(x,y,(p.vx-body.vx)*dt,(p.vy-body.vy)*dt,r);
  return span && {fraction:span[0],impact:0};
}

function fly(inputs, seconds, players=[], safeSpeed=4,events) {
  // 只追加新实体，接触记录中的下标在本次试算内保持唯一。
  const bodies = inputs.slice();
  const contacts = [];
  let remaining = seconds;
  // 在区间终点也可能有多对同时接触。无新接触时退出。
  for (;;) {
    let hit = firstContact(bodies,remaining);
    let simultaneous;
    // 同时接触时物体间的碰撞优先，先破碎的石头不会穿透掩体。
    for(const [side,p] of players.entries()){
      for(const stone of bodies){
        if(stone.bridge)continue;
        const h=roleContact(p,stone,remaining,safeSpeed) ??
          (events?.watched.has(stone) && entering(p,stone,remaining,events.touching));
        if(!h)continue;
        if(hit?.stone && Math.abs(h.fraction-hit.fraction)<1e-10){
          (simultaneous??=[hit]).push({...h,side,stone});
        }else if(!hit||h.fraction<hit.fraction){
          hit={...h,side,stone};
          simultaneous=undefined;
        }
      }
    }
    const dt = hit ? remaining*hit.fraction : remaining;
    for (const b of bodies) drift(b,dt);
    for(const p of players){p.x+=p.vx*dt;p.y+=p.vy*dt}
    remaining -= dt;
    if (!hit) break;
    if(hit.stone){
      // 同一时刻的第二次接触若留到下一次求交，会被当作初始重叠漏掉。
      for(const {side,stone,impact} of simultaneous??[hit]){
        const player=players[side];
        if(!active(stone)||player.hp<=0)continue;
        // 更早回调的付款可能让同一颗球缩小。
        if(simultaneous && Math.hypot(stone.x-player.x,stone.y-player.y)>player.r+(stone.radius??stone.r)+1e-8)continue;
        if(impact){
          const loss=applyImpact(player,stone,impact);
          contacts.push({type:'impact',side,time:seconds-remaining,loss});
        }
        if(active(stone) && events?.watched.has(stone)){
          const locks=events.touching.get(stone)??new Map();
          locks.set(player,player.r+(stone.radius??stone.r));
          events.touching.set(stone,locks);
          events.contact(stone,player);
        }
      }
      continue;
    }

    const a = bodies[hit.i], b = bodies[hit.j];
    const contact = { time:seconds-remaining, pair:[hit.i,hit.j],point:{x:(a.x+b.x)/2,y:(a.y+b.y)/2} };
    if (hit.normal) {
      collideRocks(a,b,hit.normal);
      if(events?.limit){events.limit(a);events.limit(b)}
      contacts.push({ ...contact, type:'rock-impact', after:[a.hp,b.hp] });
      if(active(a))events?.contact(a,b);
      if(active(b))events?.contact(b,a);
      continue;
    }
    if (isRock(a) || isRock(b)) {
      const each=isRock(a) ? cancelAgainstRock(a,b) : cancelAgainstRock(b,a);
      contacts.push({ ...contact, type:'rock-spell', each, after:[a,b].map(remainingValue) });
      if(active(a))events?.contact(a,b);
      if(active(b))events?.contact(b,a);
      continue;
    }
    const left = Math.round(a.energy*10), right = Math.round(b.energy*10);
    if (a.kind === b.kind) {
      const out = merge(a,b,(left+right)/10);
      mergeShares(out,a,b);
      mergedInto.set(a,out);
      mergedInto.set(b,out);
      if(events && (events.watched.has(a)||events.watched.has(b)))events.watched.add(out);
      a.energy = b.energy = 0;
      contacts.push({ ...contact, type:'merge', result:bodies.length, energy:out.energy });
      bodies.push(out);
      continue;
    }
    const debit = Math.min(left,right);
    a.energy = (left-debit)/10;
    b.energy = (right-debit)/10;
    contacts.push({ ...contact, type:'cancel', each:debit/10,
      after:[a.energy,b.energy] });
    if(active(a))events?.contact(a,b);
    if(active(b))events?.contact(b,a);
    // 幸存球的速度分量保持原值。半径已变，下一次接触必须重新求交。
  }
  return { survivors:bodies.filter(active), contacts };
}

module.exports = {ball, drift, fly, successor};
