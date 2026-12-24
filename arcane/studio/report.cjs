'use strict';
const fs=require('node:fs'),path=require('node:path');
const {hash}=require('./contest.cjs');
const n=x=>String(Number(x.toFixed(2)));
const sec=t=>n(t/60)+' 秒';
const clean=s=>String(s).replace(/[\x00-\x1f\x7f]/g,' ').replace(/[<>&|*_[\]`~#\\]/g,c=>'&#'+c.charCodeAt(0)+';');

function facts(game){
  const {frames,events}=game;
  const last=frames.at(-1);
  const sides=last.actors.map((actor,i)=>{
    const stat=last.stats[i];
    const errors=events.filter(e=>e.side===i&&e.type==='error');
    const impact=events.filter(e=>e.side===i&&e.type==='impact').reduce((s,e)=>s+e.loss,0);
    const direct=stat.direct??0,lava=stat.lava??0;
    const fire=Math.max(0,stat.received-direct-impact-lava);
    return {hp:actor.hp,mp:actor.energy,casts:stat.casts,failed:stat.failed,spent:stat.mpSpent,
      peak:0,motion:0,impact,lava,direct,fire,firstError:errors[0]?.text};
  });
  let near=0,still=0,first=null,largest=null;
  for(const frame of frames){
    const [a,b]=frame.actors;
    for(const [i,p] of frame.actors.entries()){
      const side=sides[i];
      side.peak=Math.max(side.peak,frame.stats[i].used);
      if(!frame.tick)continue;
      const prev=frames[frame.tick-1].actors[i];
      side.motion+=Math.hypot(prev.x-p.x,prev.y-p.y);
      // 裁判在施法之后才记录 received，燃血不算作受击。
      const loss=frame.stats[i].received-frames[frame.tick-1].stats[i].received;
      if(loss>.0000001){
        const hit={tick:frame.tick,side:i,loss};
        first??=hit;
        if(!largest||loss>largest.loss)largest=hit;
      }
    }
    if(frame.tick && Math.hypot(a.x-b.x,a.y-b.y)<=5){
      near++;
      if(Math.hypot(a.vx,a.vy)<2 && Math.hypot(b.vx,b.vy)<2)still++;
    }
  }
  const count=type=>events.filter(e=>e.type===type).length;
  return {sides,near,still,first,largest,merges:count('merge'),cancels:count('cancel'),collapses:count('collapse')};
}
function report(dir,meta){
  const {wins,players,games}=meta;
  const player=k=>clean(players[k].name)+'（'+clean(players[k].label)+'）';
  const name=k=>clean(players[k].name);
  const title=(meta.demo?'示例赛 · ':'')+player('a')+' 对阵 '+player('b');
  const score=wins.a+' ∶ '+wins.b;
  const verdict=wins.a===wins.b?'双方战平':player(wins.a>wins.b?'a':'b')+'获胜';
  const opening=title+'，两局换边后比分为 '+score+'，'+verdict+'。';
  const body=['# '+title,'','**'+score+'　'+verdict+'**　·　熔心圆庭 v'+meta.version,
    '','[观看成片](match.mp4) · [逐帧回放](replay.html) · [裁判记录](results/results.json)','',
    '![比赛画面](preview.png)',''];
  const articles=[];
  const feedback={a:[],b:[]};
  for(const [i,result] of games.entries()){
    const file='game-'+(i+1)+'.json';
    const bytes=fs.readFileSync(path.join(dir,'results',file));
    if(hash(bytes)!==result.digest)throw Error('复验摘要不匹配 · '+file);
    const game=JSON.parse(bytes);
    const f=facts(game),{order,victor,tick}=result;
    const label=i?'换边局':'首局';
    const end=victor?player(victor)+'胜':game.frames.at(-1).actors.every(p=>p.hp===0)?'同时倒下，平局':'内庭僵局，平局';
    const summary=label+'用时 '+sec(tick)+'，'+end+'。';
    const first=f.first?'第 '+f.first.tick+' 帧首次出现伤害。':'全局双方均未受伤。';
    const peak=f.largest?'第 '+f.largest.tick+' 帧，'+name(order[f.largest.side])+'单帧受到 '+n(f.largest.loss)+' 点伤害，为本局最高。':'';
    const terrain=(f.collapses?'场地塌陷了 '+f.collapses+' 次。':'场地尚未塌陷。')+
      (f.merges||f.cancels?'同类球融合 '+f.merges+' 次，冰火相消 '+f.cancels+' 次。':'');
    const movement=f.near?'双方相距 5 格以内共 '+f.near+' 帧，其中双方速度都低于 2 格/秒的有 '+f.still+' 帧。':'双方始终相距 5 格以上。';
    const loser=victor&&order.find(k=>k!==victor);
    let focus='';
    if(loser){
      const s=f.sides[order.indexOf(loser)];
      const winner=f.sides[order.indexOf(victor)];
      const total=game.frames.at(-1).stats[order.indexOf(loser)].received;
      focus=name(victor)+'还剩 '+n(winner.hp)+' HP。';
      const [kind,loss]=[['岩浆',s.lava],['撞石',s.impact],['冰火直击',s.direct],['地火',s.fire]]
        .sort((a,b)=>b[1]-a[1])[0];
      if(total>0 && loss>=total/2){
        focus+=name(loser)+'因'+kind+'损失 '+n(loss)+' HP，占所受伤害的 '+n(100*loss/total)+'%。';
      }
    }
    body.push('## '+label+' · '+end,'',[summary+first+peak,focus,terrain+movement].filter(Boolean).join('\n\n'),'',
      '| 位置 | 选手 | 剩余 HP / MP | 创造 | 耗魔 | 直击损血 | 地火损血 | 撞石损血 | 岩浆损血 | 移动格数 | 请求失败 | 预算峰值 |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    articles.push({tick,victor,end,focus,peak,first,terrain,movement,summary});
    f.sides.forEach((s,j)=>{
      const key=order[j],team=j?'橙':'蓝';
      body.push('| '+[team,player(key),n(s.hp)+' / '+n(s.mp),s.casts,n(s.spent),n(s.direct),n(s.fire),n(s.impact),n(s.lava),
        n(s.motion),s.failed,s.peak].join(' | ')+' |');
      feedback[key].push(label+'执'+team+'方，'+summary+'你剩余 '+n(s.hp)+' HP、'+n(s.mp)+' MP。'+
        '直击损失 '+n(s.direct)+' HP，地火损失 '+n(s.fire)+' HP，撞石损失 '+n(s.impact)+' HP，岩浆损失 '+n(s.lava)+' HP。'+
        '请求失败 '+s.failed+' 次，计算预算峰值 '+s.peak+'/120。'+
        (s.firstError?'首次错误为「'+clean(s.firstError)+'」。':'')+peak+movement,'');
    });
    body.push('','[本局原始帧与事件](results/'+file+')','');
  }
  body.push('两局各自独立复跑，帧和事件的 SHA-256 完全一致。逻辑时钟为每秒 60 帧，受伤统计不含主动燃血。');
  fs.writeFileSync(path.join(dir,'REPORT.md'),body.join('\n')+'\n');
  const [a,b]=articles;
  const same=['tick','victor','focus','peak','first','terrain','movement'].every(key=>a[key]===b[key]);
  const post=[opening,''];
  if(same){
    post.push('两局都在第 '+a.tick+' 帧（'+sec(a.tick)+'）结束。'+a.first+a.peak,
      '','两局的关键数据一致。'+a.focus+a.terrain+a.movement);
  }else{
    post.push(a.summary+a.first+a.focus+a.peak,'',b.summary+b.focus+b.peak,'',
      '从走位看，首局'+a.movement+'换边后'+b.movement);
  }
  fs.writeFileSync(path.join(dir,'post.txt'),post.join('\n')+'\n');
  fs.mkdirSync(path.join(dir,'feedback'),{recursive:true});
  for(const k of ['a','b'])fs.writeFileSync(path.join(dir,'feedback',k+'.txt'),
    '熔心圆庭 v'+meta.version+' · '+player(k)+'\n\n'+opening+'\n\n'+feedback[k].join('\n'));
}
module.exports={facts,report};
