// 构建网页时内嵌资源，录像直接读同一份本地 JPEG。
'use strict';
const fs=require('node:fs'),path=require('node:path');
const names=['heroes','rivals','caldera'];
const filename=name=>path.join(__dirname,'../../../art/eclipses',name+'.jpg');
const sounds=['effects','star'].map(key=>({
  file:path.join(__dirname,'../../../audio',key+'.mp3'),
  clips:require('../../../audio/'+key+'.json')
}));
const files=['effects.cjs','mages.js','camera.cjs','spells.js','cinema.js','voices.js','stage.js'].map(f=>'../game/stage/'+f);
function embed(code){
  const data=names.map(n=>'data:image/jpeg;base64,'+fs.readFileSync(filename(n)).toString('base64'));
  return code.replace('/* stills */[]',()=>JSON.stringify(data))
    .replace('/* voicebank */null',()=>JSON.stringify(sounds.map(({clips,file})=>({clips,mp3:fs.readFileSync(file).toString('base64')}))));
}
async function images(){
  const {loadImage}=require('@napi-rs/canvas');
  return Promise.all(names.map(name=>loadImage(filename(name))));
}
module.exports={files,embed,images,sounds};
