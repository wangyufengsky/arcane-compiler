// 供能与程序共用的独立试算。仅运行本地可信算例，不接收参赛代码。
'use strict';
const { ball } = require('./flight.cjs');
const { rock } = require('./terrain.cjs');
const { debit, setOwner } = require('./shares.cjs');
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const role = () => ({kind:'role',x:0,y:0,vx:0,vy:0,mass:10,energy:100});

// 先按十分位计算操作费用和传输损耗，再从付款方一次扣除总额。
function quote(source,caster,localTenths) {
  const loss=Math.ceil(localTenths*distance(source,caster)/20);
  const total=localTenths+loss;
  if(!Number.isSafeInteger(total)||total<0)throw Error('无效费用');
  return {total,loss};
}
function pay(source, caster, target, localTenths, owner, price) {
  if (source.kind==='rock') throw Error('岩石耐久不能供能');
  if (!['role','fire','ice'].includes(source.kind)) throw Error('无效供能来源');
  if ([caster,target].some(b=>b.kind==='rock' && b.hp<=0)) throw Error('岩石已破碎');
  if ([source,caster,target].some(b=>b.mass===0)) throw Error('火球已消散');
  const {total,loss}=price??quote(source,caster,localTenths);
  debit(source,total,owner);
  return {cost:total/10,loss:loss/10};
}
function createOrb(kind, caster, energy, size=1, source=caster, owner, price) {
  if (!['fire','ice'].includes(kind) || !Number.isFinite(energy) || energy<=0 ||
      !Number.isFinite(size) || size<=0) throw Error('无效的魔法球');
  pay(source, caster, caster, 10 * Math.ceil(energy * size ** 2),owner,price);
  const orb=ball(kind,energy,{x:caster.x,y:caster.y,size});
  if(owner!=null) setOwner(orb,owner);
  return orb;
}
const fireball=(...args)=>createOrb('fire',...args);

// 将已有能量交给地面。位置和种类由球决定，位置取释放时的球心。
function release(orb, amount, tick=0, owner) {
  if (!orb || !['ice','fire'].includes(orb.kind) || !(orb.mass>0)) throw Error('需要存续的魔法球');
  if (!Number.isSafeInteger(tick) || tick<0 || !Number.isFinite(amount) || !Number.isSafeInteger(amount*10) || amount<=0)
    throw Error('释放量须为正数，精确到 0.1');
  debit(orb,amount*10,owner);
  return Object.freeze({kind:orb.kind,x:orb.x,y:orb.y,r:Math.sqrt(amount/5),energy:amount,start:tick,duration:4});
}
function createRock(caster, cost=20, source=caster, owner, price) {
  const stone=rock(cost,caster);
  pay(source,caster,caster,10*cost,owner,price);
  return stone;
}
// 由谁施法和由谁付款可不同。试算默认由供能实体就地施法。
function push(target, [x,y], impulse, source, caster=source, {owner,mass=target.mass,price}={}) {
  if (target.mass===0) throw Error('火球已消散');
  if (!Number.isFinite(mass) || mass<=0) throw Error('无法推动没有质量的目标');
  const norm = Math.hypot(x,y);
  if (!Number.isFinite(x)||!Number.isFinite(y)||!norm || !Number.isFinite(norm)) throw Error('方向无效');
  if (!Number.isSafeInteger(impulse) || impulse<=0) throw Error('冲量大小须为正整数');
  // 单次按施力前质量，融合球同一步的推力由调度器传入统一的步初质量。
  const d = distance(caster,target);
  const charge=pay(source,caster,target,Math.ceil(impulse * (20+d) / 20),owner,price);
  target.vx += x / norm * impulse / mass;
  target.vy += y / norm * impulse / mass;
  return charge;
}
module.exports = { role, fireball, createOrb, createRock, push, release, pay, quote };
