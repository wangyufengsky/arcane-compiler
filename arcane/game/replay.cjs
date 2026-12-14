// 保存建角、策略和操作。读取时只重跑本地规则，不相信文件里给出的生命、比分或事件。
'use strict';
const {match}=require('./arena.cjs');
const {fighter,styles,skills}=require('./fighters.cjs');

const {width}=require('./map.cjs');
const VERSION=8;
function report(series,rounds){
  return {version:VERSION,builds:series.builds,score:series.score,rounds:rounds.map(({plans,human,commands,game})=>{
    const {actors,stats}=game.frames.at(-1);
    const events=game.events.map(({at,...e})=>at?{...e,x:at.x,y:at.y,energy:at.energy}:e);
    return {plans,human,commands,tick:game.tick,winner:game.winner,actors,stats,events};
  })};
}
function restore(data,input){
  if(data?.version!==VERSION||!Array.isArray(data.builds)||!Array.isArray(data.rounds)||
      ![1,2].includes(data.rounds.length))throw Error('无法识别这份战报');
  const series=match(data.builds.map(b=>b.hp));
  const rounds=data.rounds.map(({plans,human,commands,tick,winner,actors})=>{
    if(!Array.isArray(plans)||plans.length!==2||!plans.every(id=>styles.some(s=>s.id===id))||
      typeof human!=='boolean'||!Array.isArray(commands)||commands.length>Math.ceil(tick/6)||
      !Number.isSafeInteger(tick)||tick<0||(!human&&commands.length))
      throw Error('战报中的对局参数无效');
    const byTick=new Map();
    for(const {tick:t,x,y,spell} of commands){
      if(!Number.isInteger(t)||t%6!==0||t<0||t>=tick||byTick.has(t)||
        ![x,y].every(n=>Number.isFinite(n)&&Math.abs(n)<=width)||
        !(spell===null||[].concat(spell).every(id=>id==='blood'||id==='freeze'||skills.some(s=>s.id===id))))throw Error('战报中的操作无效');
      byTick.set(t,{x,y,spell});
    }
    let x=0,y=0;
    const playback=(t,...args)=>{
      if(t>=tick)return input?.(t,...args);
      const change=byTick.get(t);
      if(change)({x,y}=change);
      return {x,y,spell:change?.spell};
    };
    const game=series.begin(plans.map((id,i)=>fighter(i,id,human&&!i?playback:null)));
    while(game.tick<tick && game.step()){}
    const final=game.frames.at(-1);
    if(game.tick!==tick||game.winner!==winner||(!human&&game.winner===null)||
      final.actors.some((p,i)=>['x','y','hp','energy'].some(k=>
        !Number.isFinite(actors?.[i]?.[k])||Math.abs(p[k]-actors[i][k])>1e-6)))
      throw Error('复算结果不同，请使用生成战报的游戏版本');
    return {game,plans,human,commands:commands.slice()};
  });
  return {series,rounds};
}
module.exports={report,restore};
