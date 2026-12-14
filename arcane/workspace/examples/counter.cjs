// 借势。角色改道迎面飞来的球，自己创造的球独立决定何时引爆。
// 在项目根目录执行 node arcane/workspace/examples/counter.cjs
'use strict';
const {match}=require('../../game/arena.cjs');
const {fighter}=require('../../game/fighters.cjs');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function create(side){
  const enemy=side?'blue':'amber';
  return {hz:10,decide({host,tick,world,self,local}){
    const foe=world[enemy];
    const dx=foe.x-self.x, dy=foe.y-self.y;
    const actions=[{type:'move',x:Math.abs(dx)>14?dx:0,y:Math.floor(tick/150)%2?-5:5}];
    if(self.mp<20)return actions;
    for(const [id,o] of Object.entries(world)){
      if(o.kind!=='fire'||distance(o,self)>7)continue;
      if((self.x-o.x)*o.vx+(self.y-o.y)*o.vy<=0)continue;
      // 推力向上或向下，改变飞行方向。无须拥有这颗球，费用由我承担。
      actions.push({type:'push',target:id,source:host,direction:[0,o.y>self.y?1:-1],force:30,duration:5});
      return actions;
    }
    if(self.mp>=56.8 && tick>=(local.next??0)){
      local.next=tick+145;
      // 同一回调内的别名只活一帧。发射之后由造物接管定时与命中判断。
      const born=tick;
      actions.push({type:'create',kind:'fire',as:'$orb',energy:20,source:host,hz:10,
        decide({tick,self:ball,host:id,world:now,myShares}){
          const amount=myShares[id]??ball.energy;
          if(amount>0 && (distance(ball,now[enemy])<2||tick-born>96||ball.x<9||ball.x>63))
            return {type:'release',target:id,amount};
        }});
      actions.push({type:'push',target:'$orb',source:host,direction:[dx,dy],force:40,duration:11});
    }
    return actions;
  }};
}
const entry={name:'借势',hp:30,create};
if(require.main===module){
  const game=match([entry.hp,30]).begin([entry.create(0),fighter(1,'hunt')]);
  while(game.step()){}
  const {stats,actors}=game.frames.at(-1);
  console.table(actors.map((p,i)=>({战术:i?'流星追焰':entry.name,剩余生命:+p.hp.toFixed(2),
    剩余魔力:p.energy,创造:stats[i].casts,释放:stats[i].releases})));
  console.log(game.winner<0?'平局':['借势','流星追焰'][game.winner]+'胜');
}
module.exports=entry;
