// 站桩回春试验。双方各将 30 点投入生命，轮流执蓝方和橙方。
// 只用选手可见的输入，魔力换生命的最终入账由当前裁判决定。
'use strict';
const {match}=require('../game/arena.cjs');
const {fighter,styles}=require('../game/fighters.cjs');

function healer(side,counter=true){
  const enemy=side?'blue':'amber';
  return {hz:10,decide({host,tick,self,local}){
    const missing=Math.floor(self.maxHP-self.hp);
    if(missing>0 && self.mp>=2){
      return {type:'exchange',from:'mp',amount:Math.min(2*missing,Math.floor(self.mp))};
    }
    if(!counter || self.mp<85 || tick<(local.next??0))return;
    local.next=tick+90;
    return {type:'create',kind:'fire',energy:24,hz:20,source:host,
      decide({host:id,self:ball,world,local:flight,myShares}){
        const foe=world[enemy],dx=foe.x-ball.x,dy=foe.y-ball.y,d=Math.hypot(dx,dy);
        if(!flight.fired){
          flight.fired=true;
          flight.ttl=Math.round(d/24*20);
          return {type:'push',target:id,source:host,direction:[dx+foe.vx*d/24,dy+foe.vy*d/24],impulse:115};
        }
        const amount=myShares[id]??ball.energy;
        if((d<=1.8 || --flight.ttl<=0) && amount>0)return {type:'release',target:id,amount};
      }};
  }};
}
function trial(counter){
  const rows=[];
  for(const foe of styles)for(const side of [0,1]){
    const pair=[];
    pair[side]=healer(side,counter);
    pair[1-side]=fighter(1-side,foe.id);
    const game=match([30,30]).begin(pair);
    while(game.step()){}
    const {actors,stats}=game.frames.at(-1);
    rows.push({opponent:foe.name,side,win:game.winner===side,ko:actors[side].hp===0,
      ticks:game.tick,casts:stats[side].casts,failed:stats[side].failed});
  }
  return rows;
}
if(require.main===module){
  for(const counter of [false,true]){
    const rows=trial(counter);
    console.log(counter?'站桩回血并反击':'站桩只回血');
    console.table(rows);
    console.log(rows.length+' 局，获胜 '+rows.filter(r=>r.win).length+' 局，被击倒 '+rows.filter(r=>r.ko).length+' 局');
  }
}
module.exports={healer,trial};
