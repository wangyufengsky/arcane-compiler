// 本地自检。使用正式的熔心圆庭裁判，仅对自己写的可信代码运行。
'use strict';
const path=require('node:path');
const {match}=require('../../game/arena.cjs');

function validate(entry){
  if(typeof entry?.name!=='string'||!entry.name.trim())throw Error('请导出非空字符串 name 作为角色名');
  if(!Number.isInteger(entry.hp)||entry.hp<0||entry.hp>60)throw Error('hp 应是 0 至 60 的整数加点');
  if(typeof entry.create!=='function')throw Error('缺少 create(side) 工厂函数');
}

function controller(entry,side){
  const bot=entry.create(side);
  if(![bot?.onTick,bot?.decide,bot?.onCreate,bot?.onTimer,bot?.onNotice].some(f=>typeof f==='function'))
    throw Error('角色缺少决策或事件回调');
  if(bot.hz!==undefined && (!Number.isFinite(bot.hz)||bot.hz<0||bot.hz>60))throw Error('hz 应在 0 至 60 之间');
  return bot;
}

// 练习用的最基本直线施法。只展示如何把角色的 ID 带入新物体回调。
function practice(side){
  const enemy=side===0?'amber':'blue';
  return {hz:10,decide({tick,host:me,self,world}){
    const actions=[{type:'move',x:0,y:Math.floor((tick+45)/90)%2?1:-1}];
    if(tick%108!==0 || self.mp<42)return actions;
    const foe=world[enemy];
    const direction=[foe.x-self.x,foe.y-self.y];
    actions.push({type:'create',source:me,kind:'fire',energy:15,hz:20,
      decide({tick,host,self,local,world,myShares}){
        if(local.start===undefined){
          local.start=tick;
          return {type:'push',source:me,target:host,direction,force:30,duration:10};
        }
        const foe=world[enemy],amount=myShares[host]??self.energy;
        if(amount>0 && (Math.hypot(foe.x-self.x,foe.y-self.y)<1.5||tick-local.start>=120))
          return {type:'release',target:host,amount};
      }});
    return actions;
  }};
}

function train(entry){
  validate(entry);
  const rows=[],feedback=[];
  for(const [target,other] of [['静止靶',()=>({decide:()=>null})],['移动陪练',practice]]){
    for(const side of [0,1]){
      const seat=side?'橙':'蓝';
      let game;
      try{
        const players=[],points=[30,30];
        points[side]=entry.hp;
        players[side]=controller(entry,side);
        players[1-side]=other(1-side);
        game=match(points).begin(players);
        while(game.step()){}
      }catch(e){
        throw Error([target,seat+'方',game?'tick '+game.tick:'初始化',e.message].join(' · '),{cause:e});
      }
      const f=game.frames.at(-1),s=f.stats[side];
      const hp=i=>Number(f.actors[i].hp.toFixed(1));
      rows.push({对手:target,己方:seat,结果:game.winner===-1?'平':game.winner===side?'胜':'负',
        帧数:game.tick,己方HP:hp(side),对手HP:hp(1-side),创造:s.casts,释放:s.releases,
        直击造成:+game.events.filter(e=>e.type==='damage'&&e.side===side&&e.victim!==side).reduce((sum,e)=>sum+e.loss,0).toFixed(2),
        直击承受:+s.direct.toFixed(2),请求失败:s.failed,预算峰值:Math.max(...game.frames.map(frame=>frame.stats[side].used))});
      const errors=game.events.filter(e=>e.side===side && e.type==='error');
      for(const message of new Set(errors.map(e=>e.text))){
        const first=errors.find(e=>e.text===message);
        feedback.push(target+' · '+seat+'方 · 首次失败在 tick '+(first.tick-1)+' · '+message);
      }
    }
  }
  return {rows,feedback};
}

if(require.main===module){
  try{
    const file=path.resolve(process.argv[2]??'bot.cjs');
    const entry=require(file);
    const {rows,feedback}=train(entry);
    console.log(entry.name+' · '+(42+entry.hp)+' HP / '+(140-entry.hp)+' MP / 100 SP');
    console.table(rows);
    for(const line of feedback)console.log(line);
    console.log('四局自检已完成。请求失败会消耗预算，预算峰值 120 表示可能有动作未执行。');
  }catch(e){
    console.error('自检未完成。'+e.message);
    process.exitCode=1;
  }
}
module.exports={validate,controller,train};
