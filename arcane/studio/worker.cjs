// 仅限本地可信交卷。选手程序不在收件、写报告或渲染的进程里运行。
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {declared} = require('../game/stage/identities.cjs');
const {cleanBook} = require('../game/stage/effects.cjs');
const {match} = require(path.resolve('game/arena.cjs'));
const {validate,controller,train} = require(path.resolve('workspace/training/check.cjs'));

function load(code, i) {
  const context = vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
  // 每个选手分别加载，只提供单文件 CommonJS 入口，不注入系统接口。
  const script = new vm.Script('const module={exports:{}}; (function(exports,module){\n'+
    code+'\n})(module.exports,module); module.exports', {filename:'player-'+i+'.cjs'});
  const entry=script.runInContext(context,{timeout:3000});
  validate(entry);
  if(entry.name.length>64 || /[\x00-\x1f\x7f]/.test(entry.name))throw Error('角色名过长或含控制字符');
  return entry;
}
function run({sources,mode}) {
  const players=sources.map(load);
  const roster=players.map(entry=>{
    const {name,hp}=entry;
    const effects=cleanBook(Object.getOwnPropertyDescriptor(entry,'effects')?.value);
    const ai=declared(entry);
    return {name,hp,...(ai?{ai}:{}),...(Object.keys(effects).length?{effects}:{})};
  });
  if(mode==='check')return {roster,check:players.map(p=>train(p).rows)};
  const game=match(roster.map(p=>p.hp)).begin(players.map(controller));
  while(game.step()){}
  const {tick,winner,frames,events}=game;
  return {roster,game:{tick,winner,frames,events}};
}
try{
  const input=JSON.parse(fs.readFileSync(0,'utf8'));
  process.stdout.write(JSON.stringify(run(input)));
}catch(error){
  process.stderr.write(String(error.message??error).slice(0,512));
  process.exitCode=1;
}
