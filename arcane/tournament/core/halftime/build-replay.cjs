// 将已核验的裁判帧与观察局接触点打包，页面内不包含选手程序。
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {bundle}=require('../../../release/build.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const summary=require('./results/results.json'),chapters=require('./viewer/chapters.cjs');
const rows=summary.games.map(({digest,order,victor,official},i)=>{
  const input=read('results/game-'+(i+1)+'.json');
  assert.equal(hash(input),digest);
  const g=JSON.parse(input),trace=require('./results/trace-'+(i+1)+'.json');
  const {paths,impacts,pairs}=require('./results/contacts-'+(i+1)+'.json');
  assert.deepEqual(g.order,order);
  assert.equal(order[g.winner]??null,victor);
  assert.equal(g.tick+1,g.frames.length);
  assert.equal(chapters[i].at(-1)[0],g.tick);
  assert.equal(official,i>=4);
  assert.deepEqual(impacts.map(h=>[h.tick,h.side,h.loss]),g.events.filter(e=>e.type==='impact').map(e=>[e.tick,e.side,e.loss]));
  const created=trace.filter(e=>e.result.type==='create');
  const side=e=>e.side==='blue'?0:1;
  const byID=Object.fromEntries(created.map(e=>[e.result.createdId,e]));
  const echoes=[];
  for(const e of created.filter(e=>e.request.after)){
    const start=e.tick+1,id=e.result.createdId;
    const steps=paths.filter(p=>p.id===id&&p.tick>=start&&p.tick<start+e.request.after);
    assert.equal(steps[0]?.tick,start);
    echoes.push({start,side:side(e),label:e.request.label,points:[steps[0].from,...steps.map(p=>p.to)]});
  }
  // 用裁判实体 ID 串起各次推力和最终碰撞，再按名称、出生帧和空间位置核实画面 ID。
  const rebound=impacts.find(h=>h.label==='折跃瞬陨'&&h.side===side(byID[h.id]));
  let tracked=null;
  if(rebound){
    const {id,loss}=rebound,origin=byID[id],start=origin.tick+1,end=rebound.tick;
    const pushes=trace.filter(e=>e.request.type==='push'&&e.request.target===id&&side(e)!==side(origin)).map(e=>e.tick+1);
    const before=g.frames[start-1].rocks;
    const candidates=g.frames[start].rocks.filter(o=>o.visual===rebound.label&&!before.some(p=>p.visualId===o.visualId));
    assert.equal(candidates.length,1);
    const {visualId,r}=candidates[0];
    const trail=[];
    for(let t=start;t<end;t++){
      const o=g.frames[t].rocks.find(p=>p.visualId===visualId);
      assert(o);
      trail.push([o.x,o.y]);
    }
    const last=trail.at(-1);
    assert(Math.hypot(last[0]-rebound.x,last[1]-rebound.y)<1);
    trail.push([rebound.x,rebound.y]);
    tracked={id,r,start,end,pushes,loss,trail};
  }
  const touch=impacts.map(h=>({...h,born:byID[h.id].tick+1}));
  const collisions=pairs.map(p=>({...p,labels:p.parts.map(id=>byID[id]?.request.label||'')})).filter(p=>p.labels.includes('合璧'));
  let k=0;
  for(const e of g.events)if(e.type==='impact'){
    const h=touch[k++];e.text=h.label+'撞击 · '+(e.tick===h.born?'当帧':'造于第 '+h.born+' 帧');
  }
  const table=[],index=new Map();
  const pack=item=>{
    const key=JSON.stringify(item);
    if(!index.has(key)){index.set(key,table.length);table.push(item)}
    return index.get(key);
  };
  for(const f of g.frames){
    f.rocks=f.rocks.map(pack);f.zones=f.zones.map(pack);f.stage=pack(f.stage);
  }
  return {...g,table,echoes,touch,tracked,collisions,chapters:chapters[i]};
});
const data=JSON.stringify(rows).replace(/</g,'\\u003c');
const js=bundle(['../web-play/art.js','../game/map.cjs','../game/lava.cjs','../game/lava-view.js','../game/magic-view.js'])+
  '\nconst allGames='+data+';\n'+read('viewer/player.js')+'\n})();';
fs.writeFileSync(path.join(__dirname,'replay.html'),read('viewer/page.html')
  .replace('/* css */',()=>read('../viewer/style.css')+read('viewer/halftime.css')).replace('/* js */',()=>js));
