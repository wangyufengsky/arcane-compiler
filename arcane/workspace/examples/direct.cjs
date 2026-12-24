// 双相星 · 火球可一次耗尽，冰球可保留余能。消耗比例完全由这份 Bot 在命中时选择。
'use strict';
module.exports={
  name:'双相星',hp:30,
  create(side){
    const me=side?'amber':'blue',foe=side?'blue':'amber';
    let next=0,shots=0;
    return {
      hz:10,
      onTick({self,world,tick,map}){
        const b=world[foe],dx=b.x-self.x,dy=b.y-self.y,d=Math.hypot(dx,dy);
        const x=map.center.x-self.x,y=map.center.y-self.y;
        const outside=Math.hypot(x,y)>(map.next?.radius??map.radius)-4;
        const turn=Math.floor(tick/96)%2?1:-1;
        const actions=[{type:'move',x:outside?x:dx*.65-dy*turn,y:outside?y:dy*.65+dx*turn}];
        if(tick<next||self.mp<48||d<.1)return actions;
        next=tick+72;
        const kind=shots++%2?'ice':'fire';
        const lead=Math.min(.8,d/40+.16);
        const direction=[dx+b.vx*lead,dy+b.vy*lead];
        if(!Math.hypot(...direction))return actions;
        actions.push({
          type:'create',kind,energy:15,source:me,label:kind==='ice'?'碎冰':'流火',hz:20,
          onCreate({host}){
            return {type:'push',target:host,source:me,direction,force:30,duration:20};
          },
          onHit({host,hit,world,myShares,self,local}){
            if(hit.target!==foe)return;
            const units=Math.round((myShares[host]??self.energy)*10);
            if(!units)return;
            // 全额能击倒就直接收尾。其他时候冰球用六成，余能留到后续帧。
            const full=kind==='fire'||world[foe].hp<=units/5;
            const amount=(full?units:Math.max(1,Math.floor(units*.6)))/10;
            local.landed=true;
            return {type:'damage',target:hit.target,amount};
          },
          onTick({host,self,world,local,myShares,age}){
            const b=world[foe],amount=myShares[host]??self.energy;
            if(!b||!amount)return;
            // 地形以球心为圆心，继续飞到对手脚下时再铺冰。
            if(age>=90 || (local.landed && Math.hypot(b.x-self.x,b.y-self.y)<Math.sqrt(amount/5)))
              return {type:'release',target:host,amount};
          }
        });
        return actions;
      }
    };
  }
};
