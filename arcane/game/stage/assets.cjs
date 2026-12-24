// 浏览器、离线训练包和正式出片从同一套素材构建。
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {cast}=require('./identities.cjs');
const root=path.join(__dirname,'../../..');
const dir=path.join(root,'characters/boomerang');
const read=name=>fs.readFileSync(path.join(dir,name),'utf8');
const credits=read('CREDITS.txt')+'\n'+read('LICENSE');
const sources=JSON.parse(read('sources.json'));
const models=cast.map(({id,tile})=>{
  const model=JSON.parse(read(id+'.json'));
  if(model.key!==id||sources[id]?.tile!==tile)throw Error('模型与头像索引不一致 '+id);
  return model;
});
const artwork=[['webp',path.join(dir,'faces.webp')],['jpeg',path.join(root,'art/eclipses/caldera.jpg')]];
const sounds=['effects','star'].map(key=>({
  file:path.join(root,'audio',key+'.mp3'),
  clips:require('../../../audio/'+key+'.json')
}));
const files=['identities.cjs','effects.cjs','mages.js','camera.cjs','spells.js','cinema.js','voices.js','stage.js'].map(f=>'../game/stage/'+f);
function characters(code){
  return code.replace('/* cast data */null',()=>JSON.stringify({models,credits}).replaceAll('<','\\u003c'));
}
function embed(code){
  const data=artwork.map(([type,file])=>'data:image/'+type+';base64,'+fs.readFileSync(file).toString('base64'));
  return characters(code).replace('/* stills */[]',()=>JSON.stringify(data))
    .replace('/* voicebank */null',()=>JSON.stringify(sounds.map(({clips,file})=>({clips,mp3:fs.readFileSync(file).toString('base64')}))));
}
async function images(){
  const {loadImage}=require('@napi-rs/canvas');
  return Promise.all(artwork.map(([,file])=>loadImage(file)));
}
module.exports={files,embed,images,sounds,characters,credits};
