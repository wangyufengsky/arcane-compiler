// 观众页只嵌入裁判记录、绘图函数和解说。无需 Node、外网或选手程序。
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {bundle}=require('../../release/build.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const summary=JSON.parse(read('results/results.json'));
const diagnostic=JSON.parse(read('results/diagnosis.json'));
assert.equal(diagnostic.digest,summary.games[1].digest);
const rounds=summary.games.map(({digest,order,victor},i)=>{
  const input=read('results/game-'+(i+1)+'.json');
  assert.equal(hash(input),digest);
  const game=JSON.parse(input),trace=JSON.parse(read('results/trace-'+(i+1)+'.json'));
  assert.deepEqual(game.order,order);
  assert.equal(order[game.winner]??null,victor);
  assert.equal(game.tick+1,game.frames.length);
  const echoes=[];
  for(const e of trace){
    if(!['晷针','回星'].includes(e.result?.label))continue;
    const start=e.tick+1,points=[e.from.slice(0,2)];
    for(let j=0;j<e.request.after;j++){
      const needle=game.frames[start+j].orbs.find(o=>o.visual===e.result.label);
      if(!needle)break;
      points.push([needle.x,needle.y]);
    }
    if(points.length>1)echoes.push({start,points});
  }
  // 相同岩石、地面和地图状态连续多帧重复，按内容引用，坐标不截断精度。
  const table=[],index=new Map();
  const pack=item=>{
    const key=JSON.stringify(item);
    if(!index.has(key)){index.set(key,table.length);table.push(item)}
    return index.get(key);
  };
  for(const f of game.frames){
    f.rocks=f.rocks.map(pack);f.zones=f.zones.map(pack);f.stage=pack(f.stage);
  }
  return {...game,table,echoes,sites:i?diagnostic.sites:{}};
});
const data=JSON.stringify(rounds).replace(/</g,'\\u003c');
const js=bundle(['../web-play/art.js','../game/map.cjs','../game/lava.cjs','../game/lava-view.js','../game/magic-view.js'])+
  '\nconst rounds='+data+';\n'+read('viewer/replay.js')+'\n})();';
fs.writeFileSync(path.join(__dirname,'replay.html'),read('viewer/page.html')
  .replace('/* css */',()=>read('viewer/style.css')).replace('/* js */',()=>js));
