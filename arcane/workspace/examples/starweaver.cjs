// Astra · 转向的冰轮和直射的雷矢。把本文件作为一份独立交卷即可。
'use strict';
module.exports={
  name:'Astra',ai:'astra',hp:27,
  create(side){
    const me=side?'amber':'blue',enemy=side?'blue':'amber';
    let next=0,shots=0;
    return {hz:10,onTick({tick,self,world,map}){
      const target=world[enemy],dx=target.x-self.x,dy=target.y-self.y,d=Math.hypot(dx,dy);
      const x=map.center.x-self.x,y=map.center.y-self.y;
      const escape=Math.hypot(x,y)>(map.next?.radius??map.radius)-3;
      const turn=Math.floor(tick/102)%2?1:-1,advance=d>13?.8:-.15;
      const actions=[{type:'move',x:escape?x:advance*dx-turn*dy,y:escape?y:advance*dy+turn*dx}];
      if(tick<next||d<.01||self.mp<53)return actions;
      next=tick+96;
      const moon=shots++%2===0,lead=Math.min(.55,d/42+.12);
      const angle=moon?.44*turn:0;
      const a=Math.atan2(dy+target.vy*lead,dx+target.vx*lead)+angle;
      actions.push({
        type:'create',source:me,label:moon?'月轮':'闪星',kind:moon?'ice':'fire',energy:moon?13:16,hz:15,
        onCreate({host}){
          return {type:'push',target:host,source:me,direction:[Math.cos(a),Math.sin(a)],force:32,duration:moon?13:19};
        },
        onTick({age,host,world,self,myShares}){
          const amount=myShares[host]??self.energy;
          if(age>=92&&amount)return {type:'release',target:host,amount};
          if(!moon||age<16||age>52||world[me].mp<8)return;
          // 先向外划弧，再用目标速度与当前速度的差给冰轮转向。
          const b=world[enemy],x=b.x-self.x,y=b.y-self.y;
          const dt=Math.min(.65,Math.hypot(x,y)/35);
          const theta=Math.atan2(y+dt*b.vy,x+dt*b.vx);
          const steer=[34*Math.cos(theta)-self.vx,34*Math.sin(theta)-self.vy];
          if(Math.hypot(...steer)>2)return {type:'push',source:me,target:host,direction:steer,force:26,duration:3};
        },
        onHit({host,hit,self,myShares}){
          const amount=myShares[host]??self.energy;
          if(hit.target===enemy&&amount)return {type:'damage',target:enemy,amount};
        }
      });
      return actions;
    }};
  }
};

// 这里用的键就是 create.label。title 只负责出现在画面里。
module.exports.effects={
  '月轮':{title:'星弦回月',signature:true,color:'#6731ff',accent:'#80fdff',cast:'seal',
    core:'wheel',trail:'fork',length:26,scale:1.31,impact:'slash',layers:[
      {phase:'cast',shape:'shard',radius:5.7,count:12,spin:-.32,duration:34},
      {phase:'flight',shape:'star',color:'#ffaaff',radius:2.75,count:5,spin:.85,duration:37},
      {phase:'impact',shape:'arc',radius:5.6,count:3,spin:-.3,duration:28},
      {phase:'impact',shape:'star',radius:5.9,count:9,delay:7,duration:31}
    ]},
  '闪星':{title:'雷光一闪',color:'#3e62fb',accent:'#fdb5ff',cast:'wings',
    core:'bolt',trail:'arc',length:21,scale:1.13,impact:'shatter',
    layers:[{phase:'impact',shape:'spark',count:11,radius:6,duration:30}]}
};
