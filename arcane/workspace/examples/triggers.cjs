// 演示四种回调和两种付款来源。造球花 10 MP，角色逐帧付费加速，推人时只花球能。
'use strict';
module.exports={
  name:'轻焰',hp:30,
  create(side){
    const me=side?'amber':'blue',enemy=side?'blue':'amber';
    return {
      hz:10,
      onTick({tick,self,world}){
        if(tick%96 || self.mp<16)return;
        const target=world[enemy];
        const direction=[target.x-self.x,target.y-self.y];
        return {
          type:'create',source:me,kind:'fire',energy:5,label:'轻焰',
          onCreate({host}){
            return {type:'push',source:me,target:host,direction,force:10,duration:15};
          },
          onHit({hit,host,self,myShares}){
            if(hit.target!==enemy)return;
            const duration=Math.min(5,Math.floor(myShares[host]??self.energy));
            if(duration>0)return {type:'push',source:host,target:hit.target,direction:hit.direction,force:100,duration};
          },
          after:108,
          onTimer({host,self,myShares}){
            const amount=myShares[host]??self.energy;
            if(amount>0)return {type:'release',target:host,amount};
          }
        };
      }
    };
  }
};
