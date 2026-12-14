// 单文件训练示例。收到全域广播时提早转移，落入岩浆时消耗 20 MP 自救。
'use strict';
module.exports={
  name:'听潮',hp:30,
  create(){
    const inward=(p,c)=>({type:'move',x:c.x-p.x,y:c.y-p.y});
    return {
      hz:10,
      onNotice({self,notice,local}){
        local.targetRadius=Math.max(1,notice.radius-3);
        return inward(self,notice.center);
      },
      onTick({self,map,local,host}){
        const actions=[];
        const d=Math.hypot(self.x-map.center.x,self.y-map.center.y);
        if(local.targetRadius!==undefined){
          actions.push(d>local.targetRadius?inward(self,map.center):{type:'move',x:0,y:0});
        }
        if(map.at(self.x,self.y).kind==='lava' && self.mp>=20){
          actions.push({type:'create',kind:'ice',energy:10,source:host,as:'$ice'},
            {type:'release',target:'$ice',amount:10});
        }
        return actions;
      }
    };
  }
};
