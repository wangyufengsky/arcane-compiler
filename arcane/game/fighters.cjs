// 四份本地示范战术。这里只能读取当步观察、返回基础操作，没有直接访问裁判状态的途径。
'use strict';
require('../engine/world.js');
const {distance,unit,clamp}=ArcaneWorld;
const {fireSpeed,iceSpeed,manaMultiplier,forcePrice,damageMultiplier}=require('./balance.cjs');
const {within}=require('./lava.cjs');
const {bounds,center,clampPoint}=require('./map.cjs');
const speedOf=id=>id==='ice'?iceSpeed:id==='ring'?18:fireSpeed;
const styles=[
  {id:'hunt',name:'流星追焰',desc:'预判走位，给飞行中的火球补推力。',cycle:['chase','burst','chase','ice']},
  {id:'frost',name:'霜径伏击',desc:'先铺冰再分次铺火。当对手贴近外环，抓住塌陷时机把对手推出去。',cycle:['ice','wake','burst','chase']},
  {id:'wall',name:'岩潮突进',desc:'先铺冰，再推出滚石撞击，穿插炎爆和近身地雷。',cycle:['ice','ram','burst','mine','ram','chase']},
  {id:'orbit',name:'焰环布阵',desc:'绕目标分段铺火，穿插定点感应和直线封路。',cycle:['ring','chase','road','mine','chase']}
];
const skills=[
  {id:'chase',name:'追焰',energy:18,icon:'blast',info:'追踪对手，首次命中预留最多 5 点球能推人，其余直击'},
  {id:'wake',name:'连焰',energy:20,icon:'chain',info:'飞近后分五次释放 4 点'},
  {id:'ice',name:'霜径',energy:12,icon:'slide',info:'命中用一半球能直击，余能沿路铺冰'},
  {id:'wall',name:'造岩',energy:14,icon:'stone',info:'朝对手放下一块阻挡魔法的岩石'},
  {id:'dash',name:'疾行',energy:12,icon:'dash',info:'连续 12 帧用全部体力沿选定方向施力，可在冰面急转'},
  {id:'burst',name:'炎爆',energy:26,icon:'blast',info:'命中用全部球能直击，飞到预判点仍未命中则铺火'},
  {id:'ring',name:'焰环',energy:20,icon:'ring',info:'接近后释放一半能量，再持续施力绕行铺火'},
  {id:'mine',name:'地雷',energy:15,icon:'mine',info:'留在脚下，敌人靠近引爆。及时离开以免受伤'},
  {id:'road',name:'火径',energy:24,icon:'road',info:'在对手前方分十二次铺出火路'},
  {id:'ram',name:'滚岩',energy:8,icon:'stone',info:'创造岩石并持续推向对手，冰上滚动更远，也能拦截来球'}
];
function launch(id,energy){
  if(id==='dash')return {force:100,duration:12};
  if(id==='ram')return {force:80,duration:11};
  return {force:2*energy,duration:speedOf(id)/2};
}
// 手动按钮为持续施力预留魔力。实际结算看每帧距离、分配和存续情况。
function required(skill){
  if(skill.id==='freeze')return 10*manaMultiplier;
  const {id,energy}=skill;
  const base=id==='dash'?0:energy*manaMultiplier;
  if(id==='wall'||id==='mine')return base;
  const {force,duration}=launch(id,energy);
  const margin=id==='dash'?1:1.35;
  return (base*10+duration*Math.ceil(force*forcePrice*10*margin))/10;
}
function forecast(me,foe,speed,extra=0){
  const t=Math.min(1.6,distance(me,foe)/speed+extra);
  return clampPoint(foe.x+foe.vx*t,foe.y+foe.vy*t,1.5);
}
function cast(id,host,foeId,self,foe,move,t0,alias='$ball'){
  if(id==='blood')return [{type:'exchange',from:'hp',amount:20}];
  if(id==='freeze')return [
    {type:'create',source:host,kind:'ice',energy:10,as:alias,label:'凝冰'},
    {type:'release',target:alias,amount:10}
  ];
  const pick=skills.find(s=>s.id===id);
  if(!pick)return [];
  const {energy,name:label}=pick;
  const aim=unit(foe.x-self.x,foe.y-self.y);
  if(id==='dash'){
    const dir=move.x||move.y?unit(move.x,move.y):aim;
    return [{type:'push',source:host,target:host,direction:[dir.x,dir.y],...launch(id,energy)}];
  }
  if(id==='wall')return [{type:'create',source:host,kind:'rock',energy,dx:aim.x,dy:aim.y,label}];
  if(id==='ram'){
    const goal=forecast(self,foe,21,.09);
    const dx=goal.x-self.x,dy=goal.y-self.y;
    return [{type:'create',kind:'rock',energy,dx,dy,source:host,as:alias,label},
      {type:'push',target:alias,source:host,direction:[dx,dy],...launch(id,energy)}];
  }
  const speed=speedOf(id);
  const goal=forecast(self,foe,speed,speed/240);
  const eta=t0+Math.round(60*distance(self,goal)/speed+speed/4);

  // 可将这段回调换成选手自己的程序。新球使用自己的记忆，角色为发射和修正供能。
  function decide({tick,host:ball,self:o,world,myShares,local,shared}){
    const target=world[foeId];
    if(!target)return;
    const available=myShares[ball]??o.energy;
    if(!available)return;
    const dist=distance(o,target);
    const emit=n=>({type:'release',target:ball,amount:Math.min(n,available)});
    if(local.struck)return tick>=local.until?emit(available):null;
    function steer(direction,duration){
      const dv=Math.hypot(...direction);
      if(dv<1)return;
      const force=Math.min(100,Math.ceil(o.mass*Math.min(10,5*dv/duration)));
      const reserve=duration*(force*forcePrice*(1+distance(world[host],o)/20)+.1);
      if(world[host].mp>reserve+2)return {type:'push',target:ball,source:host,direction,force,duration};
    }
    if(id==='mine')return dist<Math.sqrt(energy/5) ? emit(available) : null;
    const age=tick-t0;
    if(id==='ring'){
      if(!local.center && (dist<=1.4 || tick>=eta)){
        local.center=clampPoint(target.x,target.y,3);
        local.begin=tick;
        local.nextDrop=tick+15;
        return emit(10);
      }
      if(local.center){
        const x=o.x-local.center.x,y=o.y-local.center.y,d=Math.hypot(x,y)||1;
        const radial=3*(2.2-d);
        const v=[(x*radial-8*y)/d-o.vx,(y*radial+8*x)/d-o.vy];
        if(tick>=local.nextDrop){
          local.nextDrop=tick+15;
          return emit(3);
        }
        return steer(v,3);
      }
    }
    if(id==='road' && (local.active || dist<=12 || tick>=eta-27)){
      local.active=true;
      if(local.again==null || tick>=local.again){
        local.again=tick+3;
        return emit(2);
      }
    }
    if(id==='ice'||id==='wake'){
      if(id==='ice'?(dist<=1.4||tick>=eta):(dist<=4.5||tick>=eta-6))local.active=true;
      if(local.active && (!local.again || tick>=local.again)){
        local.again=tick+3;
        return emit(4);
      }
    }else if(dist<(id==='burst'?1.35:1.1)|| (id==='burst'&&tick>=eta))return emit(available);
    if(age>240 || o.x<bounds.left+1.5 || o.x>bounds.right-1.5 || o.y<bounds.top+1.5 || o.y>bounds.bottom-1.5)return emit(available);
    if(id==='chase' && age>speed/2 && age%6===0){
      const goal=forecast(o,shared.get('foe')??target,speed);
      const u=unit(goal.x-o.x,goal.y-o.y);
      return steer([speed*u.x-o.vx,speed*u.y-o.vy],6);
    }
    if(o.vx===0 && o.vy===0 && age>6)return emit(available);
  }
  const spell={type:'create',kind:id==='ice'?'ice':'fire',source:host,energy,label,as:alias,onTick:decide,hz:20};
  if(id==='ice'||id==='burst'){
    spell.onHit=({hit,host:ball,self:o,myShares,local})=>{
      if(hit.target!==foeId)return;
      // 示例只预算这一招的初始能量，给融合进来的其他招式留出余量。
      const units=Math.round(Math.min(energy,myShares[ball]??o.energy)*10);
      const amount=(id==='ice'?Math.floor(units/2):units)/10;
      if(id==='ice')local.active=true;
      if(amount>0)return {type:'damage',target:hit.target,amount};
    };
  }
  if(id==='chase'){
    spell.onCreate=({host:ball})=>({type:'push',source:host,target:ball,
      direction:[goal.x-self.x,goal.y-self.y],...launch(id,energy)});
    spell.onHit=({tick,host:ball,hit,myShares,self:o,local,world})=>{
      if(hit.target!==foeId || local.struck)return;
      const available=Math.min(energy,myShares[ball]??o.energy);
      const duration=Math.min(5,Math.floor(available));
      const amount=(Math.round(available*10)-duration*10)/10;
      if(!available)return;
      local.struck=true;
      local.until=tick+duration+1;
      const actions=[];
      if(amount>0)actions.push({type:'damage',target:hit.target,amount});
      if(duration && world[foeId]?.hp>amount*damageMultiplier)
        actions.push({type:'push',source:ball,target:foeId,direction:hit.direction,force:100,duration});
      return actions;
    };
    spell.after=241;
    spell.onTimer=({host:ball,self:o,myShares})=>{
      const amount=myShares[ball]??o.energy;
      if(amount>0)return {type:'release',target:ball,amount};
    };
    return [spell];
  }
  const result=[spell];
  if(id!=='mine')result.push({type:'push',source:host,target:alias,direction:[goal.x-self.x,goal.y-self.y],...launch(id,energy)});
  return result;
}
function fighter(side,style,input=null){
  const profile=styles.find(s=>s.id===style);
  if(!profile)throw Error('未知战术');
  const foeId=side?'blue':'amber';
  return {hz:10,decide({world,tick,self,host,local,shared,map,notice}){
    const foe=world[foeId];
    shared.set('foe',{x:foe.x,y:foe.y,vx:foe.vx,vy:foe.vy});
    const d=distance(self,foe),dir=unit(foe.x-self.x,foe.y-self.y);
    if(input){
      const cmd=input(tick,self,foe)||{};
      const move={x:cmd.x||0,y:cmd.y||0};
      const cmds=[{type:'move',...move}];
      for(const [i,id] of [].concat(cmd.spell??[]).entries()){
        const target=id==='wall' && (move.x||move.y)?{x:self.x+move.x,y:self.y+move.y}:foe;
        cmds.push(...cast(id,host,foeId,self,target,move,tick,'$input'+i));
      }
      return cmds;
    }
    const turn=(style==='frost'?-1:1)*(Math.floor((tick+(style==='wall'?48:0))/102)%2===0?1:-1);
    const approach=clamp((d-(style==='wall'?12:style==='hunt'?9:16))/4,-1,1);
    const lateral=turn*(d>21 ? .34 : .88);
    const move={x:dir.x*approach-dir.y*lateral+(center.x-self.x)*.041,y:dir.y*approach+dir.x*lateral};
    const here=Object.values(world);
    let threat=false;
    for(const obj of here){
      const dist=distance(obj,self);
      if(obj.kind==='flame' && dist<obj.r+1.4){
        move.x+=(self.x-obj.x)*1.7;
        move.y+=(self.y-obj.y)*1.7;
      }
      if(obj.kind==='rock'&&!obj.bridge&&dist<obj.r+2.4){
        move.x+=(self.x-obj.x)*.65;
        move.y+=(self.y-obj.y)*.65;
      }
      if(obj.kind==='fire' && dist<10 && dist>5 && (self.x-obj.x)*obj.vx+(self.y-obj.y)*obj.vy>0)threat=true;
    }
    if(self.y>bounds.bottom-3)move.y-=1.6;
    if(self.y<bounds.top+3)move.y+=1.6;
    // 读公开地图。预警时提前撤出下一圈，平时从移动方向中挑选不踩岩浆的近路。
    const retreat=notice && (style!=='orbit'||notice.remaining<=30);
    const safe=retreat && notice.safe?notice.safe:map.safe,standing=map.at(self.x,self.y);
    if(safe){
      const away=distance(self,center),margin=away-safe.r+3.6;
      if(margin>0){
        move.x+=(center.x-self.x)*1.4*margin/away;
        move.y+=(center.y-self.y)*1.4*margin/away;
      }
    }
    const angle=Math.atan2(move.y,move.x);
    let best=Infinity;
    for(const offset of [0,.6,-.6,1.2,-1.2,1.8,-1.8,2.4,-2.4,Math.PI]){
      const x=Math.cos(angle+offset),y=Math.sin(angle+offset);
      let risk=Math.abs(offset);
      for(const length of [1,2,4]){
        const px=self.x+x*length,py=self.y+y*length,cell=map.at(px,py);
        risk+=cell.kind==='outside'?10:cell.damage*7;
        if(safe && !within(safe,px,py))risk+=3;
      }
      if(risk<best){best=risk;move.x=x;move.y=y}
      if(!risk)break;
    }
    const actions=[{type:'move',...move}];
    if(standing.kind==='lava' && self.mp>=20 && tick>=(local.freeze??0)){
      local.freeze=tick+18;
      return actions.concat(cast('freeze',host,foeId,self,foe,move,tick));
    }
    if(style==='frost' && map.safe && tick>=(local.shove??0)){
      const edge=notice?.safe && notice.remaining<=12?notice.radius:map.radius;
      const gap=edge-distance(foe,center);
      if(gap<1.2 && gap>-2 && self.mp>=20*(1+d/20)){
        local.shove=tick+42;
        return actions.concat({type:'push',source:host,target:foeId,force:100,duration:9,
          direction:[foe.x-center.x,foe.y-center.y]});
      }
    }
    const moving=Math.hypot(foe.vx,foe.vy)>1;
    local.still=moving?0:(local.still??0)+1;
    if(style==='wall' && threat && self.mp>40 && tick>=(local.wall??0) && d>6){
      local.wall=tick+210;
      actions.push(...cast('wall',host,foeId,self,foe,move,tick));
      return actions;
    }
    local.next??=(side?24:6);
    local.index??=0;
    // 连续看见对手停步，直接瞄准所在位置，省下封路、铺冰和埋伏的耗蓝。
    const planned=profile.cycle[local.index%profile.cycle.length];
    const id=local.still>=4 || (planned==='mine'&&d>10)?'burst':planned;
    const cost=required(skills.find(s=>s.id===id));
    if(tick>=local.next && d<38){
      // 允许用最后的生命换取终局一搏。只在差少量魔力且落后时付费。
      const blood=self.mp<cost && self.mp+10>=cost && map.stage>=4 && self.hp>21 && self.hp/self.maxHP<foe.hp/foe.maxHP;
      if(self.mp>=cost||blood){
        if(blood)actions.push({type:'exchange',from:'hp',amount:20});
        actions.push(...cast(id,host,foeId,self,foe,move,tick));
        local.index++;
        // 预留走位、转向费用。内置 Bot 的出手节奏，非裁判限制。
        local.next=tick+(id==='ice'?24:id==='mine'?15:45);
      }
    }
    return actions;
  }};
}
module.exports={styles,skills,fighter,required};
