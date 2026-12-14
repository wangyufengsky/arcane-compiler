// 每组打两局，第二局交换场地、先手和身份。角色带着相同加点换边。
'use strict';
const {match}=require('./arena.cjs');
const {styles,fighter}=require('./fighters.cjs');
const roster=styles.map(({name,id})=>({name,hp:30,create:side=>fighter(side,id)}));

function league(entries=roster){
  const table=entries.map(({name})=>({name,win:0,draw:0,loss:0,points:0}));
  const games=[];
  for(let a=0;a<entries.length;a++){
    for(let b=a+1;b<entries.length;b++){
      for(const order of [[a,b],[b,a]]){
        const pair=order.map(i=>entries[i]);
        const game=match(pair.map(e=>e.hp)).begin(pair.map((e,i)=>e.create(i)));
        while(game.step()){}
        const {winner}=game;
        order.forEach((index,side)=>{
          const row=table[index];
          if(winner===side){row.win++;row.points+=3}
          else if(winner===-1){row.draw++;row.points++}
          else row.loss++;
        });
        // 只统计结算帧。近身或静止本身可以是合理选择，单独看两者同时发生的比例。
        let close=0,still=0;
        for(const {tick,actors:[a,b]} of game.frames){
          if(!tick || Math.hypot(a.x-b.x,a.y-b.y)>5)continue;
          close++;
          if(Math.hypot(a.vx,a.vy)<2 && Math.hypot(b.vx,b.vy)<2)still++;
        }
        games.push({players:pair.map(e=>e.name),winner,ticks:game.tick,close,still,
          firstHit:game.frames.find(f=>f.stats.some(s=>s.received>0))?.tick??null,
          knockout:game.frames.at(-1).actors.some(p=>p.hp===0),
          remaining:game.frames.at(-1).actors.map(p=>+(p.hp/p.maxHP*100).toFixed(2))});
      }
    }
  }
  return {table:table.sort((a,b)=>b.points-a.points),games};
}
if(require.main===module){
  const {table,games}=league();
  for(const {players:[a,b],remaining:[x,y],winner,ticks,knockout} of games){
    console.log(a+' vs '+b+'   '+(ticks/60).toFixed(1)+' 秒 '+(knockout?(winner===-1?'同时倒下':'击倒'):'内庭僵局')+'   '+x+'% / '+y+'%   '+(winner===-1?'平局':[a,b][winner]+'胜'));
  }
  const average=(rows,key)=>rows.length?(rows.reduce((n,r)=>n+r[key],0)/rows.length/60).toFixed(1)+' 秒':'未发生';
  console.log(games.length+' 局中 '+games.filter(g=>g.knockout).length+' 局击倒，平均用时 '+average(games,'ticks')+
    '，平均首次受伤时间 '+average(games.filter(g=>g.firstHit!=null),'firstHit'));
  const sum=key=>games.reduce((n,g)=>n+g[key],0);
  console.log('共 '+sum('ticks')+' 帧，双方相距不超过 5 格有 '+sum('close')+' 帧，其中双方速度均低于 2 格/秒有 '+sum('still')+' 帧');
  console.table(table.map(p=>({战术:p.name,胜:p.win,平:p.draw,负:p.loss,积分:p.points})));
}
module.exports={league,roster};
