// Opus · 在敌人转向时抢进，用快慢不同的两种攻击预判落点。
'use strict';
module.exports={
  name:'Opus',ai:'opus',hp:38,
  create(side){
    const me=side?'amber':'blue',enemy=side?'blue':'amber';
    let next=0,shots=0;
    return {hz:10,onTick({tick,self,world,map}){
      const b=world[enemy],dx=b.x-self.x,dy=b.y-self.y,d=Math.hypot(dx,dy);
      const x=map.center.x-self.x,y=map.center.y-self.y;
      const dodge=Math.floor(tick/72)%2?-.86:.86;
      const edge=Math.hypot(x,y)>(map.next?.radius??map.radius)-4;
      const rush=d>9?.94:-.34;
      const actions=[{type:'move',x:edge?x:rush*dx-dodge*dy,y:edge?y:rush*dy+dodge*dx}];
      const sun=shots%3===0;
      if(tick<next||self.mp<(sun?66:44)||d<.01)return actions;
      next=tick+(sun?90:72);
      shots++;
      const lead=Math.min(.72,d/41+(sun?.22:.1));
      const aim=[dx+b.vx*lead,dy+b.vy*lead];
      if(!Math.hypot(...aim))return actions;
      actions.push({
        type:'create',source:me,label:sun?'日坠':'飞羽',kind:'fire',energy:sun?21:13,hz:20,
        onCreate({host}){
          return {type:'push',target:host,source:me,direction:aim,force:sun?42:28,duration:20};
        },
        onTick({age,host,myShares,self,world}){
          const foe=world[enemy],amount=myShares[host]??self.energy;
          if(amount&&(age>=84||Math.hypot(foe.x-self.x,foe.y-self.y)<Math.sqrt(amount/5)))
            return {type:'release',target:host,amount};
        },
        onHit({hit,host,myShares,self}){
          const amount=myShares[host]??self.energy;
          if(hit.target===enemy&&amount)return {type:'damage',target:enemy,amount};
        }
      });
      return actions;
    }};
  }
};

module.exports.effects={
  '日坠':{title:'赤日焚天',signature:true,color:'#fa2716',accent:'#ffeb68',cast:'halo',
    core:'nova',trail:'ribbon',length:27,scale:1.39,impact:'bloom',layers:[
      {phase:'cast',shape:'arc',radius:5.6,count:6,spin:.32,duration:32},
      {phase:'flight',shape:'shard',radius:2.85,count:8,spin:-.62,duration:28},
      {phase:'impact',shape:'spark',radius:5.7,count:15,spin:.08,duration:23},
      {phase:'impact',shape:'ring',color:'#ffbb39',delay:6,radius:6,count:12,duration:32}
    ]},
  '飞羽':{title:'凤翼穿云',color:'#fa4420',accent:'#ffb553',cast:'wings',core:'spear',
    trail:'dust',length:24,scale:1.18,impact:'slash',
    layers:[{phase:'cast',shape:'spark',count:13,radius:5.5,duration:32}]}
};
