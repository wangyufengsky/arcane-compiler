// 本地可信程序的调度器。同一回调的请求按数组顺序执行，失败不回滚已完成操作。
'use strict';
require('../engine/world.js');
const { HZ } = ArcaneWorld;
const { push, release } = require('./magic-tools.cjs');
const { successor } = require('./flight.cjs');
const { setOwner, fused, shareOf } = require('./shares.cjs');

function alive(body,tick) {
  if (!body || body.hp<=0 || tick<body.start || tick>=body.end) return false;
  if (body.kind==='fire' || body.kind==='ice') return body.energy>0;
  return true; // 角色 MP 归零仍可运行程序，岩石以耐久判定。
}

// 只复制公开的标量。实体以后新增的程序、内部状态等不会自动进入对手的观察。
const publicNumbers = ['x','y','vx','vy','mass','radius','r','size','hp','maxHP',
  'mp','maxMP','maxStamina','stamina','staminaMove','staminaSpell','energy','start','end','duration','overlapEnd','power','bridgeRadius','heat'];
function observe(body) {
  const view={};
  if (typeof body.kind==='string') view.kind=body.kind;
  if (body.kind==='rock') view.bridge=!!body.bridge;
  for (const key of publicNumbers) {
    if (Number.isFinite(body[key])) view[key]=body[key];
  }
  if (body.kind==='role') {
    view.mp=body.energy;
    delete view.energy;
  }
  return Object.freeze(view);
}

// 按调频以来的总步数算到期次数，避免把 60/7 这样的间隔取整后逐秒漂移。
function due(script,tick) {
  if (script.hz!==script.requested) {
    script.hz=script.requested;
    script.start=tick;
    script.count=0;
  }
  if (!script.hz || (tick-script.start)*script.hz<script.count*HZ) return false;
  script.count++;
  return true;
}

function programs(owned,others={}, {budgetPerSecond=120,handle}={}) {
  if (!Number.isSafeInteger(budgetPerSecond) || budgetPerSecond<0) throw Error('预算须为非负整数');
  const bodies=new Map(Object.entries(owned));
  for (const [id,body] of Object.entries(others)) {
    if (bodies.has(id)) throw Error('重复实体 ID');
    bodies.set(id,body);
  }
  // 1v1 用角色 ID 表示选手。没有角色的独立算例沿用首个己方实体 ID。
  const ownIds=Object.keys(owned).sort();
  const owner=ownIds.find(id=>owned[id].kind==='role')??ownIds[0];
  for (const id of ownIds) {
    const body=owned[id];
    if (body.kind==='fire' || body.kind==='ice') setOwner(body,owner);
  }
  const scripts=[];
  const names=new WeakMap([...bodies].map(([id,body])=>[body,id]));
  // 每个实例代表一名选手的一局。记忆不挂到公开实体上。
  const team=new Map();
  const usage=Array(HZ).fill(0);
  let tick=0, remaining=budgetPerSecond;
  const originalIds=new Set(bodies.keys());
  const mine=new Set(ownIds);
  let fusionId=0;
  function register(id,body,own=false) {
    if(originalIds.has(id) || bodies.has(id) || /^fusion[0-9]+$/.test(id)) throw Error('实体 ID 不可复用');
    originalIds.add(id);
    bodies.set(id,body);
    names.set(body,id);
    if(own) {
      mine.add(id);
      if(body.kind==='fire'||body.kind==='ice') setOwner(body,owner);
    }
  }
  function attach(host,decide,hz=HZ,{onCreate,onTimer,after,onHit,onNotice}={}) {
    if (!bodies.has(host) || !mine.has(host)) throw Error('非己方实体不能挂载程序');
    const script={host,decide,local:Object.create(null),born:tick,onCreate,onTimer,after,onHit,onNotice};
    function setHz(rate) {
      if (!Number.isFinite(rate) || rate<0 || rate>HZ) throw Error('执行频率超出模拟范围');
      script.requested=rate;
    }
    setHz(hz);
    scripts.push(script);
    return setHz;
  }
  function snapshot() {
    // 双方按旧 ID 排序，给同一步的多个融合结果分配一致的新 ID。
    const replacements=new Map(), ids=new Map();
    for (const [id,body] of bodies) {
      const out=successor(body);
      if (out) replacements.set(id,out);
    }
    for (const id of [...replacements.keys()].sort()) {
      const out=replacements.get(id);
      if (!ids.has(out)) {
        let next;
        // 已退出的旧 ID 也必须保留，不能让旧球的付款权限指向另一颗球。
        do { next='fusion'+(++fusionId); } while (originalIds.has(next));
        ids.set(out,next);
        bodies.set(next,out);
        names.set(out,next);
      }
      bodies.delete(id);
    }
    // 只迁移已有程序，不改变计时、记忆或预算。
    for (const script of scripts) {
      if (replacements.has(script.host)) script.host=ids.get(replacements.get(script.host));
    }
    for(const [id,body] of bodies) {
      if(!alive(body,tick) && !(body.start>tick)) bodies.delete(id);
    }
    return Object.freeze(Object.fromEntries([...bodies]
      .filter(([,body])=>alive(body,tick)).map(([id,body])=>[id,observe(body)])));
  }
  function shares(world){
    return Object.freeze(Object.fromEntries([...bodies]
      .filter(([id,body])=>world[id] && fused(body)).map(([id,body])=>[id,shareOf(body,owner)])));
  }
  // 决策与随后飞行中的命中共享一帧的预算和待提交记忆。
  function begin(world=snapshot(),map,broadcast=false) {
    // 只返还恰好一秒前用过的份额。无预算时也推进时钟，不补发错过的调用。
    const slot=tick%HZ;
    remaining+=usage[slot];
    const available=remaining;
    const scheduled=[];
    for(const s of scripts){
      if(!world[s.host] || !alive(bodies.get(s.host),tick))continue;
      if(s.onCreate && s.born===tick)scheduled.push([s,'onCreate']);
      if(broadcast && s.onNotice)scheduled.push([s,'onNotice']);
      if(s.onTimer && tick-s.born===s.after)scheduled.push([s,'onTimer']);
      if(s.decide && due(s,tick))scheduled.push([s,'decide']);
    }
    const initialShares=shares(world);
    // 同一步只读上一步提交的计划。读写都复制数据，避免通过嵌套引用提前改写。
    const writes=new Map();
    const shared=Object.freeze({
      get(key){return structuredClone(team.get(key));},
      set(key,value){writes.set(key,structuredClone(value));},
      delete(key){writes.set(key,undefined);}
    });
    const log=[];
    function invoke(script,hook,world,myShares,hit){
      const {host,local,born}=script;
      const caster=bodies.get(host);
      if (!remaining || !alive(caster,tick)) return;
      remaining--;
      const callback=script[hook];
      const result=callback({tick,age:tick-born,host,world,self:world[host],local,shared,myShares,casting:null,hit,
        map,notice:map?.notice??null});
      // 只在当前回调中可用的造物别名，不可猜测对手本帧新获得的实体编号。
      const aliases=new Map();
      const resolve=id=>aliases.get(id)??id;
      if (!result) return;
      for (const request of Array.isArray(result)?result:[result]) {
        if (!remaining || !alive(caster,tick)) break;
        remaining--;
        const target=resolve(request?.target),source=resolve(request?.source);
        const {direction,impulse}=request??{};
        const event={tick,host,target,source,cost:0,loss:0};
        try {
          const visible=id=>Object.hasOwn(world,id) || mine.has(id);
          const payer=visible(source)?bodies.get(source):null,body=visible(target)?bodies.get(target):null;
          if(handle){
            const key=request.type==='create'?request.as:undefined;
            if(key!==undefined && (typeof key!=='string'||!key.startsWith('$')||key.length<2||aliases.has(key)))throw Error('本次造物别名无效或已占用');
            const result=handle({request,host,owner,caster,body,payer,tick,hit,contact:!!hit && target===hit.target,
              canPay:(mine.has(source)||fused(payer))&&alive(payer,tick),
              canRelease:(mine.has(target)||fused(body))&&alive(body,tick),
              mass:body&&(fused(body)?world[target]?.mass:body.mass)});
            if(key!==undefined)aliases.set(key,result.createdId);
            Object.assign(event,result);
          }else if (request.type==='release') {
            if (!mine.has(target) && !fused(body)) throw Error('不能释放对手的能量');
            if (!alive(body,tick)) throw Error('目标已失效');
            event.type='release';
            event.field=release(body,request.amount,tick,owner);
            log.push(event);
            continue;
          }else{
            if (request.type && request.type!=='push')throw Error('未知操作');
            if (!mine.has(source) && !fused(payer)) throw Error('非己方来源不可付款');
            if (!alive(payer,tick) || !alive(body,tick)) throw Error('来源或目标已失效');
            const mass=fused(body)?world[target].mass:body.mass;
            Object.assign(event,push(body,direction,impulse,payer,caster,{owner,mass}));
          }
        } catch (err) {
          event.error=err.message;
        }
        log.push(event);
        // 新程序只能看到原观察和新造物自己。父程序的下一条请求在创建回调之后处理。
        if(event.createdId){
          const child=scripts.at(-1),id=event.createdId;
          if(child?.host===id && child.onCreate){
            invoke(child,'onCreate',Object.freeze({...world,[id]:observe(bodies.get(id))}),myShares);
          }
        }
      }
    }
    for(const [script,hook] of scheduled)invoke(script,hook,world,initialShares);
    function hit(body,target,point,direction,view){
      const host=names.get(body);
      if(!view[host])return;
      const info=Object.freeze({target:names.get(target),kind:target.kind,
        x:point.x,y:point.y,direction:Object.freeze(direction)});
      const portions=shares(view);
      for(const s of scripts){
        if(s.host===host && s.onHit)invoke(s,'onHit',view,portions,info);
      }
    }
    function finish(){
      for(const [key,value] of writes){
        if(value===undefined) team.delete(key);
        else team.set(key,value);
      }
      usage[slot]=available-remaining;
      tick++;
    }
    return {log,hit,finish};
  }
  function step(world){
    const frame=begin(world);
    frame.finish();
    return frame.log;
  }
  return {attach,register,snapshot,begin,step,get used(){return budgetPerSecond-remaining;}};
}

// 双方先观察再结算，后执行的程序看不到对方本步刚施加的推力。
function stepTogether(...players) {
  const views=players.map(player=>player.snapshot());
  return players.map((player,i)=>player.step(views[i]));
}

module.exports = { programs, stepTogether };
