'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {build,bundle,files}=require('../release/build.cjs');
const stage=require('./stage/assets.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
function render(){
  const modules=files.filter(f=>!['client.js','scenes.cjs','courtyard.js','../web-play/art.js'].includes(f)).concat([
    '../engine/match.js','../game/balance.cjs','../game/map.cjs','../game/lava.cjs','../game/ground.cjs','../game/casting.cjs',
    '../game/stamina.cjs','../game/arena.cjs','../game/fighters.cjs','../game/replay.cjs','../game/lava-view.js','../game/magic-view.js',
    ...stage.files,'../game/stage/battle.js','../game/stage/workshop.js','../game/stage/lineup.js','../game/client.js']);
  const code=stage.embed(bundle(modules))+'\n})();';
  return read('page.html')
    .replace('/* style */',()=>read('style.css')+'\n'+read('stage/workshop.css')+'\n'+read('stage/lineup.css'))
    .replace('/* game */',()=>code);
}
if(require.main===module){
  fs.writeFileSync(path.join(__dirname,'../../index.html'),render());
  fs.writeFileSync(path.join(__dirname,'../web-play/release.html'),build());
}
module.exports={render};
