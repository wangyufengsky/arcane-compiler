'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {build,bundle,files}=require('../release/build.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
function render(){
  const modules=files.filter(f=>!['client.js','scenes.cjs','courtyard.js'].includes(f)).concat([
    '../engine/match.js','../game/balance.cjs','../game/map.cjs','../game/lava.cjs','../game/ground.cjs','../game/casting.cjs','../game/stamina.cjs','../game/arena.cjs','../game/fighters.cjs','../game/replay.cjs','../game/lava-view.js','../game/magic-view.js','../game/view.js','../game/client.js']);
  const code=bundle(modules)+'\n})();';
  return read('page.html')
    .replace('/* style */',()=>read('../release/style.css')+'\n'+read('style.css')+'\n'+read('view.css'))
    .replace('/* game */',()=>code);
}
if(require.main===module){
  fs.writeFileSync(path.join(__dirname,'../../index.html'),render());
  fs.writeFileSync(path.join(__dirname,'../web-play/release.html'),build());
}
module.exports={render};
