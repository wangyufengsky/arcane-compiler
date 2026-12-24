// 仅对自己编写或审阅过的本地 Bot 运行。练习回放不属于正式比赛或复验。
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {controller,validate}=require('./check.cjs');
const {match}=require('../../game/arena.cjs');
const {declared}=require('../../game/stage/identities.cjs');
const {cleanBook}=require('../../game/stage/effects.cjs');
const template=path.join(__dirname,'viewer.tpl');
const sample=name=>path.resolve(__dirname,'../examples/'+name+'.cjs');

function preview(entries){
  const meta={players:{},games:[],wins:{a:0,b:0},draws:0,version:'0.1.9 练习'};
  const games=[];
  for(const id of ['a','b']){
    const entry=entries[id];
    validate(entry);
    const ai=declared(entry);
    meta.players[id]={name:entry.name,...(ai?{ai}:{}),label:'练习 '+id.toUpperCase(),
      effects:cleanBook(Object.getOwnPropertyDescriptor(entry,'effects')?.value)};
  }
  for(const order of [['a','b'],['b','a']]){
    const pair=order.map(key=>entries[key]);
    const game=match(pair.map(p=>p.hp)).begin(pair.map(controller));
    while(game.step()){}
    const {tick,frames,events,winner}=game;
    const victor=order[winner]??null;
    if(victor)meta.wins[victor]++;else meta.draws++;
    meta.games.push({order,victor});games.push({tick,frames,events,winner});
  }
  return {meta,games};
}
function html(data){
  if(!fs.existsSync(template))return require('../../renderer/studio.cjs').replay(data);
  return fs.readFileSync(template,'utf8').replace('<!-- data -->',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
}
function main([a=sample('starweaver'),b=sample('phoenix'),out]){
  const data=preview({a:require(path.resolve(a)),b:require(path.resolve(b))});
  for(const [key,p] of Object.entries(data.meta.players)){
    const seen=new Set();
    for(const [i,g] of data.games.entries()){
      const side=data.meta.games[i].order.indexOf(key);
      for(const e of g.events)if(e.side===side){
        if(e.type==='create'||e.type==='push')seen.add(e.text);
        if(e.type==='exchange')seen.add('燃血');
      }
    }
    const look=label=>p.effects[label]?.title||label;
    const unused=Object.keys(p.effects).filter(k=>!seen.has(k));
    console.log(p.name+' · '+[...seen].map(look).join(' / '));
    if(unused.length)console.log('这两局没有触发的配置 · '+unused.join(' / '));
  }
  const dir=fs.existsSync(template)?process.cwd():path.resolve(__dirname,'../../studio/output');
  const file=out?path.resolve(out):path.join(dir,'练习回放-'+Date.now()+'.html');
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,html(data),{flag:'wx'});
  console.log(file);
}
if(require.main===module)try{main(process.argv.slice(2))}
catch(error){console.error('未能生成练习回放 · '+error.message);process.exitCode=1}
module.exports={preview,html};
