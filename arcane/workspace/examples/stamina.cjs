// 「折线」演示持续施力、主动松手和转向。直接用训练包自检，无需导入裁判。
'use strict';
module.exports={
  name:'折线',hp:30,
  create(side){
    const enemy=side?'blue':'amber';
    return {hz:10,onTick({tick,host,self,world,map,local}){
      const foe=world[enemy];
      const dx=foe.x-self.x,dy=foe.y-self.y,d=Math.hypot(dx,dy)||1;
      const turn=Math.floor(tick/72)%2?1:-1;
      const cx=map.center.x-self.x,cy=map.center.y-self.y;
      const nearEdge=Math.hypot(cx,cy)>map.radius-4;
      const actions=[{type:'move',x:nearEdge?cx:dx*.4-turn*dy,y:nearEdge?cy:dy*.4+turn*dx}];
      // 连续 12 帧推对手。松手时，走位立刻取回 60 点体力，速度仍要慢慢改变。
      if(nearEdge && tick<local.until){
        actions.push({type:'stopPush',key:'wave'});
        local.until=tick;
      }else if(!nearEdge && d<12 && self.mp>=26 && tick>=(local.next??0)){
        actions.push({type:'push',key:'wave',force:60,duration:12,source:host,target:enemy,direction:[dx/d,dy/d]});
        local.until=tick+12;
        local.next=tick+60;
      }
      return actions;
    }};
  }
};
