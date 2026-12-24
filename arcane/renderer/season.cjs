// 从公开展示字段汇总循环赛。原始交卷、训练日志和复验摘要不会复制到观赛页。
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {gzipSync}=require('node:zlib');
const {load,viewerCode,viewerTemplate}=require('./studio.cjs');
const {safeId}=require('../studio/producer.cjs');
function combine(duels){
  const roster=new Map(),met=new Set(),matches=[];
  let version;
  for(const duel of duels){
    const {meta,games}=duel;
    if(version&&meta.version!==version)throw Error('不能合并不同版本的比赛');
    version=meta.version;
    const ids=['a','b'].map(k=>{
      const {name,label,ai}=meta.players[k];
      if(!name||!label||roster.has(label)&&(roster.get(label).name!==name||roster.get(label).ai!==ai))throw Error('赛程中的角色信息不一致');
      if(!roster.has(label))roster.set(label,{id:roster.size,name,label,...(ai?{ai}:{})});
      return roster.get(label).id;
    });
    const key=ids.slice().sort((a,b)=>a-b).join('-');
    if(ids[0]===ids[1]||met.has(key))throw Error('赛程含重复对阵');
    met.add(key);
    matches.push({ids,score:[meta.wins.a,meta.wins.b],frames:games.map(g=>g.tick),
      data:gzipSync(JSON.stringify(duel)).toString('base64')});
  }
  if(!matches.length||matches.length!==roster.size*(roster.size-1)/2)throw Error('未找到完整循环赛');
  return {version,players:[...roster.values()],matches};
}
function seasonHtml(data){
  const css=fs.readFileSync(path.join(__dirname,'season.css'),'utf8');
  return viewerTemplate(viewerCode(true)).replace('双局回放','循环赛放映厅')
    .replace('</style>',()=>css+'\n</style>')
    .replace('<main>',`<section id="season">
      <header><div><small>奥 术 编 译 器　 /　 ARCANE COMPILER</small>
      <h1>熔心圆庭<span>循环赛</span></h1><p id="stats"></p></div>
      <button id="reveal" aria-pressed="false">显示赛果</button></header>
      <div id="heroes"></div>
      <div class="listTitle"><h2 id="heading">全部对阵</h2><button id="all" hidden>查看全部</button></div>
      <div id="cards"></div><p id="status" role="status"></p>
    </section>
    <main hidden><div class="seasonBar">
      <button id="lobby">‹ 返回赛程</button><strong id="matchTitle"></strong>
      <button id="moment">关键一击</button>
    </div>`)
    .replace('<!-- data -->',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
}
function build(folder,id){
  const prefix=safeId(id)+'-';
  const jobs=fs.readdirSync(folder,{withFileTypes:true})
    .filter(d=>d.isDirectory()&&d.name.startsWith(prefix)).map(d=>path.join(folder,d.name)).sort();
  // 每次只读取一场，将两个回合压缩成一个独立片段。
  function* read(){
    const entrants=new Map();
    for(const dir of jobs){
      const raw=JSON.parse(fs.readFileSync(path.join(dir,'results/results.json'),'utf8'));
      for(const p of Object.values(raw.players)){
        if(entrants.has(p.label)&&entrants.get(p.label)!==p.sha256)throw Error('同一选手的交卷版本不一致');
        entrants.set(p.label,p.sha256);
      }
      yield load(dir);
    }
    if(entrants.size!==require('../tournament/direct/roster.json').length)throw Error('六人循环赛尚未齐备');
  }
  return seasonHtml(combine(read()));
}
if(require.main===module){
  try{
    const id=safeId(process.argv[2]||'v0.1.9-循环赛');
    const folder=path.join(__dirname,'../studio/output');
    const file=path.join(folder,id+'-放映厅-'+Date.now()+'.html');
    fs.writeFileSync(file,build(folder,id),{flag:'wx'});
    console.log(file);
  }catch(error){console.error(error.message);process.exitCode=1}
}
module.exports={combine,seasonHtml,build};
