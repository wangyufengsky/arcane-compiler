// 熔心圆庭正式对局裁判。无 DOM、墙钟或随机数。每步结算完两人再判胜。
'use strict';
require('../engine/world.js');
require('../engine/match.js');
const {programs}=require('../analysis/programs.cjs');
const {createOrb,createRock,role,release}=require('../analysis/magic-tools.cjs');
const {fly}=require('../analysis/flight.cjs');
const {fused,shareOf,debit}=require('../analysis/shares.cjs');
const {price}=require('./casting.cjs');
const {rock}=require('../analysis/terrain.cjs');
const balance=require('./balance.cjs');
const {baseHP,impactThreshold,regen,fieldSeconds}=balance;
const {initial,stamina,limit}=require('./stamina.cjs');
const {ground}=require('./ground.cjs');
const {HZ,DT,unit,clamp,distance,exchange}=ArcaneWorld;
const {lockBuilds}=ArcaneMatch;
const lava=require('./lava.cjs');
const {bounds,spawns,outcrops}=require('./map.cjs');
const STALEMATE=30*HZ;
const ids=['blue','amber'];
function validateHooks(spec,role=false){
  for(const key of ['decide','onCreate','onTimer','onTick','onHit','onNotice']){
    if(spec[key]!==undefined && typeof spec[key]!=='function')throw Error(key+' 必须是函数');
  }
  if(spec.onTick && spec.decide)throw Error('onTick 与 decide 只能选一个');
  if(spec.onTimer ? !Number.isSafeInteger(spec.after)||spec.after<1 : spec.after!==undefined)
    throw Error('onTimer 需要正整数帧数 after');
  if(role && spec.onHit)throw Error('onHit 请挂在创造的球或岩石上');
}
const inside=(p,r=0)=>p.x>=bounds.left+r&&p.y>=bounds.top+r&&p.x<=bounds.right-r&&p.y<=bounds.bottom-r;
function contain(p){
  for(const [key,lo,hi] of [['x',bounds.left,bounds.right],['y',bounds.top,bounds.bottom]]){
    const next=clamp(p[key],lo+p.r,hi-p.r);
    if(next!==p[key]){p[key]=next;p['v'+key]=0}
  }
}
function separate(a,b){
  const d=distance(a,b),amount=a.r+b.r-d;
  if(amount<=0)return;
  const dx=d?(b.x-a.x)/d:1,dy=d?(b.y-a.y)/d:0;
  const closing=Math.max(0,(a.vx-b.vx)*dx+(a.vy-b.vy)*dy);
  const share=b.mass/(a.mass+b.mass);
  for(const [p,k] of [[a,-share],[b,1-share]]){
    p.x+=dx*amount*k;p.y+=dy*amount*k;p.vx+=dx*closing*k;p.vy+=dy*closing*k;
    contain(p);
  }
}
function arena(builds,controllers){
  const players=builds.map((b,i)=>Object.assign(role(),{...spawns[i],...initial(),r:1.05,
    hp:b.maxHP,energy:b.maxMP,maxHP:b.maxHP,maxMP:b.maxMP,hit:false,ice:false,heat:0}));
  const drives=stamina(players);
  const moves=[{x:0,y:0},{x:0,y:0}];
  const floor=ground(balance),objects=[],events=[],frames=[],port=[];
  const watched=new WeakSet(),touching=new WeakMap();
  const stats=players.map(()=>({casts:0,releases:0,spent:0,mpSpent:0,received:0,direct:0,lava:0,failed:0}));
  let quiet=0,tick=0,serial=0,winner=null,stage=lava.phase(0);
  const note=(side,type,text,extra={})=>events.push({tick:tick+1,side,type,text,...extra});
  function register(body,side=-1){
    const id='e'+(++serial);
    port.forEach((p,i)=>p.register(id,body,i===side));
    return id;
  }
  function obstructed(pos,r,ignore){
    return players.concat(objects.filter(o=>o.kind==='rock'&&o.hp>0))
      .some(o=>o!==ignore && distance(pos,o)<r+o.r-1e-6);
  }
  function action(i,ctx){
    const {request:req,owner,caster,payer,body,canPay,canRelease}=ctx;
    const {type}=req;
    if(type==='move'){
      if(caster!==players[i] || !Number.isFinite(req.x)||!Number.isFinite(req.y))throw Error('移动方向无效');
      moves[i]=unit(req.x,req.y);
      return {type};
    }
    if(type==='exchange'){
      if(req.from!=='hp')throw Error('仅允许生命换魔力');
      const p=players[i], copy={hp:p.hp,mp:p.energy,maxHP:p.maxHP,maxMP:p.maxMP};
      const credit=caster===p && exchange(copy,req.from,req.amount);
      if(!credit)throw Error('无法兑换');
      p.hp=copy.hp;p.energy=copy.mp;
      return {type,label:req.amount+' HP → '+credit+' MP'};
    }
    if(type==='damage'){
      // 命中凭据来自调度器，不能从请求里指定碰撞对象或转移付款方。
      if(!ctx.contact || ctx.hit.kind!=='role' || !players.includes(body) || body.hp<=0)
        throw Error('直伤只能在 onHit 中对刚命中的存活角色使用');
      if((caster.kind!=='ice' && caster.kind!=='fire') || (req.source!==undefined && payer!==caster))
        throw Error('直伤只能消耗命中的冰球或火球自身能量');
      const amount=req.amount;
      if(!Number.isFinite(amount) || amount<=0 || !Number.isSafeInteger(amount*10))
        throw Error('直伤消耗须为 0.1 的正整数倍');
      debit(caster,amount*10,owner);
      const victim=players.indexOf(body);
      const loss=Math.min(body.hp,amount*balance.damageMultiplier);
      body.hp=Math.round((body.hp-loss)*1e10)/1e10;
      body.hit=true;
      stats[victim].direct+=loss;
      return {type,kind:caster.kind,victim,loss,cost:amount,ballPaid:true,
        point:{x:ctx.hit.x,y:ctx.hit.y}};
    }
    if(type==='release'){
      if(!canRelease)throw Error('不能释放该物体的能量');
      return {type,field:release(body,req.amount,tick,owner)};
    }
    if(type==='push'||type==='stopPush')return drives.submit(i,ctx);
    if(type!=='create')throw Error('未知操作');
    if(!canPay || !payer || !(payer.energy>0))throw Error('供能来源不可用');
    const before=payer.energy;
    let label,created,createdId;
    if(type==='create'){
      const {kind,energy,hz=20,decide,onTick,onCreate,onHit,onTimer}=req;
      validateHooks(req);
      if(!Number.isSafeInteger(energy)||energy<1||!Number.isFinite(hz)||hz<0||hz>HZ)throw Error('创造参数无效');
      if(kind==='rock'){
        if(!Number.isFinite(req.dx)||!Number.isFinite(req.dy)||!Math.hypot(req.dx,req.dy))throw Error('岩石方向无效');
        const direction=unit(req.dx,req.dy);
        const r=1.25*Math.sqrt(energy/20),d=(caster.r??caster.radius)+r+.2;
        const pos={x:caster.x+d*direction.x,y:caster.y+d*direction.y};
        if(!inside(pos,r)||obstructed(pos,r))throw Error('岩石落点被阻挡');
        created=Object.assign(createRock(caster,energy,payer,owner,price(payer,caster,energy*10)),pos,{maxHP:energy});
        lava.setBridge(created,stage);
      }else{
        if(!['fire','ice'].includes(kind) || ![1,2].includes(req.size??1)) throw Error('球体参数无效');
        created=createOrb(kind,caster,energy,req.size??1,payer,owner,price(payer,caster,energy*10*(req.size??1)**2));
      }
      objects.push(created);
      const id=register(created,i);createdId=id;
      if(onHit)watched.add(created);
      if(onTick||decide||onCreate||onTimer||onHit||req.onNotice)port[i].attach(id,onTick??decide,hz,req);
      label=typeof req.label==='string'?req.label.slice(0,20):({fire:'火球',ice:'冰球',rock:'岩石'})[kind];
      created.visual=label;
    }else throw Error('未知操作');
    return {type,label,createdId,cost:Math.round((before-payer.energy)*10)/10,ballPaid:payer.kind!=='role'};
  }
  for(let i=0;i<2;i++){
    const p=programs({[ids[i]]:players[i]},{[ids[1-i]]:players[1-i]},{handle:event=>action(i,event)});
    port.push(p);
    const controller=controllers[i];
    validateHooks(controller,true);
    p.attach(ids[i],controller.onTick??controller.decide,controller.hz??10,controller);
  }
  for(const pos of outcrops){
    const stone=Object.assign(rock(pos.energy,pos),{maxHP:pos.energy,natural:true});
    lava.setBridge(stone,stage);
    objects.push(stone);
    register(stone);
  }
  function record(i,log){
    for(const e of log){
      if(e.error){
        stats[i].failed++;
        note(i,'error',e.error);
        continue;
      }
      stats[i].spent=Math.round((stats[i].spent+e.cost)*10)/10;
      if(!e.ballPaid)stats[i].mpSpent=Math.round((stats[i].mpSpent+e.cost)*10)/10;
      if(e.type==='damage'){
        const {kind,victim,loss,cost,point}=e;
        const element=kind==='ice'?'冰球':'火球';
        note(i,'damage',element+'直击 −'+Number(loss.toFixed(2))+' HP',
          {kind,victim,loss,cost,point,ballPaid:true});
      }else if(e.field){
        const zone=floor.lay({...e.field,duration:fieldSeconds},i);
        register({...zone,get end(){return zone.until},kind:zone.kind==='ice'?'frost':'flame'});
        stats[i].releases++;
        note(i,'field',(zone.kind==='ice'?'冰面':'地火')+' · '+zone.energy,{at:zone});
      }else if(e.label){
        if(e.type==='create')stats[i].casts++;
        note(i,e.type,e.label,{cost:e.cost,ballPaid:e.ballPaid,start:e.start,to:e.to});
      }else if(e.type==='push' && e.first && e.target){
        note(i,'push',e.contact?'命中施力':e.target===ids[i]?'疾行':'推开对手',{cost:e.cost,ballPaid:e.ballPaid,point:e.point,angle:e.angle,force:e.force});
      }
    }
  }
  function move(turns,order){
    const health=players.map(p=>p.hp);
    const rocks=objects.filter(o=>o.kind==='rock'&&o.hp>0);
    for(const p of players)p.hit=false;
    drives.step(objects,moves,body=>floor.at(body,tick).some(z=>z.kind==='ice'),
      (i,e)=>record(i,[e]));
    const count=objects.length;
    function contact(body,target){
      if(!watched.has(body))return;
      const normal=unit(target.x-body.x,target.y-body.y);
      const r=body.radius??body.r;
      const point={x:body.x+normal.x*r,y:body.y+normal.y*r};
      const dir=unit(body.vx,body.vy);
      const direction=dir.x||dir.y?[dir.x,dir.y]:[normal.x,normal.y];
      // 先同步双方的融合 ID 和公开观察，再允许命中程序改变剩余轨迹。
      const views=port.map(p=>p.snapshot());
      for(const i of order){
        const turn=turns[i];
        turn.hit(body,target,point,direction,views[i]);
        if(turn.log.length){
          note(i,'hit','命中触发',{point});
          record(i,turn.log.splice(0));
        }
      }
    }
    const {survivors,contacts}=fly(objects,DT,players,impactThreshold,{watched,touching,contact,limit});
    // 命中创造的物体可以立刻执行 onCreate，下一帧才参与飞行。
    const born=objects.slice(count);
    players.forEach(contain);
    objects.splice(0,objects.length,...survivors,...born.filter(o=>o.kind==='rock'?o.hp>0:o.energy>0));
    for(const e of contacts){
      if(e.type==='impact'){
        players[e.side].hit=true;
        note(e.side,'impact','撞石受伤',{loss:e.loss});
        continue;
      }
      const message={merge:'同类球融合',cancel:'冰火相消','rock-spell':'岩石拦截','rock-impact':'岩石相撞'}[e.type];
      note(-1,e.type,message,{point:e.point});
    }
    for(const o of objects){
      if(o.kind!=='rock'){
        if(!inside(o))o.energy=0;
        continue;
      }
      contain(o);
      lava.setBridge(o,stage);
    }
    for(let pass=0;pass<3;pass++){
      separate(players[0],players[1]);
      for(const r of rocks)if(r.hp>0&&!r.bridge)for(const p of players)separate(p,r);
    }
    for(const b of [...players,...rocks])limit(b);
    const stones=objects.filter(o=>o.kind==='rock' && o.hp>0);
    for(const stone of stones)lava.setBridge(stone,stage);
    floor.apply(players,tick);
    for(const [i,p] of players.entries()){
      const icy=floor.at(p,tick).some(z=>z.kind==='ice');
      const {damage,kind}=lava.surface(stage,p.x,p.y,icy,stones);
      if(damage!==p.heat){
        const text=damage===0?'回到安全地面':kind==='lava'?'踏入岩浆':'圈外余热';
        note(i,'heat',text,{damage});
      }
      p.heat=damage;
      if(damage){
        const loss=Math.min(p.hp,damage);
        stats[i].lava+=loss;
        p.hp-=loss;
        p.hit=true;
      }
      stats[i].received+=health[i]-p.hp;
      if((tick+1)%6===0)p.energy=Math.min(p.maxMP,Math.round(p.energy*10+regen)/10);
      if(p.hp<1e-8)p.hp=0;
    }
    for(const o of stones){
      lava.erode(o);
      if(!o.hp)note(-1,'sink','石桥熔尽',{point:{x:o.x,y:o.y}});
    }
    for(let i=objects.length-1;i>=0;i--)if(objects[i].hp<=0)objects.splice(i,1);
  }
  const visualIds=new WeakMap();let visualSerial=0;
  function visualId(o){
    if(!visualIds.has(o))visualIds.set(o,++visualSerial);
    return visualIds.get(o);
  }
  function capture(){
    frames.push({tick,stage,quiet,actors:players.map(p=>({...p})),
      orbs:objects.filter(o=>o.kind!=='rock'&&o.energy>0).map(o=>({...o,visualId:visualId(o),merged:fused(o),
        portion:ids.map(id=>shareOf(o,id))})),
      rocks:objects.filter(o=>o.kind==='rock'&&o.hp>0).map(o=>({...o,visualId:visualId(o)})),
      zones:floor.active(tick).map(z=>({[z.kind]:z})),count:events.length,
      stats:stats.map((s,i)=>({...s,used:port[i].used}))});
  }
  function step(){
    if(winner!==null)return false;
    // 在双方做决定前取得快照。冲突操作的优先方按角色决策周期轮换。
    const swap=Math.floor(tick/6)%2;
    const order=[swap,1-swap],views=port.map(p=>p.snapshot()),turns=[];
    const map=lava.observeMap(stage,objects,floor.iceSnapshot(tick));
    for(const i of order)turns[i]=port[i].begin(views[i],map,stage.notice?.remaining===lava.lead);
    for(const i of order)record(i,turns[i].log.splice(0));
    move(turns,order);
    // 不让不同 JS 运行时的三角函数末位误差随追踪、转向逐帧放大。
    for(const b of [...players,...objects]){
      for(const k of ['x','y','vx','vy'])b[k]=Math.round(b[k]*1e10)/1e10;
    }
    for(const turn of turns)turn.finish();
    tick++;
    if(players.some(p=>!p.hp)){
      winner=players[0].hp?0:players[1].hp?1:-1;
    }else{
      // 广播与地形在 tick 边界同时更新。此帧的双方下一次观察都能看到它。
      stage=lava.phase(tick);
      if(stage.notice?.remaining===lava.lead){
        const text='第 '+stage.notice.stage+' 圈塌陷';
        events.push({tick,side:-1,type:'notice',text:lava.lead+' 帧后'+text,notice:stage.notice});
      }
      if(stage.at===tick){
        for(const o of objects)if(o.kind==='rock')lava.setBridge(o,stage);
        events.push({tick,side:-1,type:'collapse',stage:stage.stage,
          text:stage.next?'第 '+stage.stage+' 圈塌陷':'最后一圈塌陷 · 内庭永久保留'});
      }
      // 内庭不伤人。进入内庭后，任何一方掉血都会重置僵局计数。
      if(!stage.next && tick>stage.at){
        quiet=players.some((p,i)=>p.hp<frames[tick-1].actors[i].hp)?0:quiet+1;
        if(quiet>=STALEMATE){
          winner=-1;
          events.push({tick,side:-1,type:'stalemate',text:'内庭连续 '+STALEMATE+' 帧无人掉血 · 平局'});
        }
      }
    }
    capture();return true;
  }
  capture();
  return {step,frames,events,get tick(){return tick},get winner(){return winner}};
}
function match(points){
  const builds=Object.freeze(lockBuilds(points,baseHP).map(b=>Object.freeze({...b,maxStamina:balance.maxStamina})));
  const rounds=[];
  function begin(controllers){
    if(rounds.length && rounds.at(-1).winner===null)throw Error('当前局尚未结束');
    if(rounds.length===2)throw Error('两局已结束');
    const game=arena(builds,controllers);
    rounds.push(game);return game;
  }
  return {builds,begin,get rounds(){return rounds.slice()},get score(){
    return [0,1].map(i=>rounds.filter(r=>r.winner===i).length);
  }};
}
module.exports={arena,match,bounds,STALEMATE};
