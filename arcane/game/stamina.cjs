// 生命和魔力有余额。体力只约束本帧合力，不能储存或借到下一帧。
'use strict';
require('../engine/world.js');
const {DT,distance}=ArcaneWorld;
const {successor}=require('../analysis/flight.cjs');
const {debit}=require('../analysis/shares.cjs');
const {maxStamina,forcePerSP,maxAcceleration,runSpeed,projectileSpeed,
  iceGrip,rockDrag,forcePrice}=require('./balance.cjs');

function limit(body){
  const cap=body.kind==='role'?runSpeed:projectileSpeed;
  const speed=Math.hypot(body.vx,body.vy);
  if(speed>cap){body.vx*=cap/speed;body.vy*=cap/speed}
}

// 先合力再按质量求加速度。同帧所有程序和双方共享同一个物体的物理上限。
function integrate(body,x,y,ice=false){
  const grip=ice?iceGrip:1;
  let ax=x/body.mass,ay=y/body.mass;
  if(body.kind==='role'){
    // 质量 10、满体力时，推进力恰好抵消 20 格/秒下的地面阻力。
    const drag=maxStamina*forcePerSP/(10*runSpeed)*grip;
    ax-=drag*body.vx;ay-=drag*body.vy;
  }
  const scale=Math.max(1,Math.hypot(ax,ay)/maxAcceleration);
  body.vx+=ax/scale*DT;body.vy+=ay/scale*DT;
  if(body.kind==='rock'){
    const v=Math.hypot(body.vx,body.vy);
    const k=v?Math.max(0,1-rockDrag*grip*DT/v):0;
    body.vx*=k;body.vy*=k;
  }
  limit(body);
}
const live=o=>o && (o.kind==='role'||o.kind==='rock'?o.hp>0:
  (o.kind==='ice'||o.kind==='fire')&&o.energy>0);
const follow=o=>successor(o)??o;
function initial(){
  return {maxStamina,stamina:maxStamina,staminaMove:0,staminaSpell:0};
}
// 费用单位为十分之一点。按本帧实际分配的体力计算，末尾只向上取整一次。
function costOf(channel,sp){
  const {body,caster,payer,contact}=channel;
  const direct=contact && caster===payer && (payer.kind==='fire'||payer.kind==='ice');
  const factor=direct ? .5 : (1+distance(caster,body)/20)*(1+distance(payer,caster)/20);
  return Math.ceil(sp*forcePrice*10*factor-1e-10);
}
function stamina(players){
  const queues=players.map(()=>new Map());
  function submit(i,ctx){
    const {request:r,body,caster,payer,owner,contact,canPay}=ctx;
    const {key,force,duration=1,direction}=r;
    if(key!==undefined && (typeof key!=='string'||!key.length))throw Error('施力标识须为非空字符串');
    if(r.type==='stopPush'){
      if(key===undefined)throw Error('停止施力需要 key');
      queues[i].delete(key);
      return {type:r.type};
    }
    if('impulse' in r)throw Error('本版 push 使用 force 与 duration，已移除 impulse');
    if(!canPay||!payer||!(payer.energy>0))throw Error('供能来源不可用');
    if(!live(body)||!(body.mass>0)||!live(caster))throw Error('施力目标或宿主无效');
    if(!Number.isInteger(force)||force<1||force>maxStamina||
       !Number.isSafeInteger(duration)||duration<=0)throw Error('force 为 1 至 100 的整数，duration 为正整数帧');
    if(!Array.isArray(direction)||direction.length!==2||!direction.every(Number.isFinite))throw Error('施力方向无效');
    const [x,y]=direction,d=Math.hypot(x,y);
    if(!(d>0&&Number.isFinite(d)))throw Error('施力方向须为非零有限向量');
    const id=key??Symbol();
    queues[i].set(id,{id,body,caster,payer,owner,force,left:duration,x:x/d,y:y/d,first:true,contact});
    return {type:'startPush'};
  }
  function step(objects,moves,onIce,record){
    const forces=new Map();
    function add(body,x,y,sp){
      const a=forces.get(body)??{x:0,y:0};
      a.x+=x*sp*forcePerSP;a.y+=y*sp*forcePerSP;
      forces.set(body,a);
    }
    const present=new Set([...players,...objects]);
    for(const [i,actor] of players.entries()){
      const q=queues[i];
      let demand=0;
      for(const ch of q.values()){
        for(const k of ['body','caster','payer'])ch[k]=follow(ch[k]);
        if([ch.body,ch.caster,ch.payer].every(b=>present.has(b)&&live(b)))demand+=ch.force;
        else q.delete(ch.id);
      }
      const factor=maxStamina/Math.max(maxStamina,demand);
      let used=0;
      for(const ch of q.values()){
        const {body,payer,caster,owner}=ch;
        if(!live(body)||!live(payer)||!live(caster)){q.delete(ch.id);continue}
        const amount=ch.force*factor,cost=costOf(ch,amount);
        try{debit(payer,cost,owner)}catch(err){
          q.delete(ch.id);
          record(i,{error:err.message});
          continue;
        }
        used+=amount;
        add(body,ch.x,ch.y,amount);
        record(i,{type:'push',first:ch.first,target:body.kind==='role'?ch.body===actor?owner:'foe':null,
          contact:ch.contact,force:amount,cost:cost/10,ballPaid:payer.kind!=='role',
          point:{x:body.x,y:body.y},angle:Math.atan2(ch.y,ch.x)});
        ch.first=false;
        if(--ch.left===0)q.delete(ch.id);
      }
      const m=moves[i];
      actor.ice=onIce(actor);
      actor.staminaSpell=Math.min(maxStamina,used);
      actor.stamina=maxStamina-actor.staminaSpell;
      actor.staminaMove=m.x||m.y?actor.stamina:0;
      add(actor,m.x,m.y,actor.staminaMove*(actor.ice?iceGrip:1));
    }
    for(const body of present){
      if(!live(body))continue;
      const f=forces.get(body);
      integrate(body,f?.x??0,f?.y??0,body.kind==='role'?body.ice:body.kind==='rock'&&onIce(body));
    }
  }
  return {submit,step};
}
module.exports={stamina,initial,limit,integrate,costOf};
