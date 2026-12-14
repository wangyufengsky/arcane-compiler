// 使用本地可信模块生成离线页面。无网络请求、运行时编译或外部依赖。
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.resolve(__dirname,f),'utf8');
const files=['../engine/world.js','../web-play/art.js','glyph.js',
  ...['terrain','shares','flight','magic-tools','programs'].map(name=>'../analysis/'+name+'.cjs'),
  'scenes.cjs','courtyard.js','client.js'];
function bundle(files){
  const chunks=['(function(){','"use strict";','const modules=Object.create(null);',
    'function require(path){return modules[path.split("/").pop()]}'];
  for(const file of files){
    if(file.endsWith('.js'))chunks.push(read(file));
    else chunks.push('modules["'+path.basename(file)+'"]=(function(){const module={exports:{}};',
      read(file),'return module.exports;})();');
  }
  return chunks.join('\n');
}
function build(inline=false){
  const html=['<style>',read('style.css'),'</style>',read('panel.html'),'<script>',bundle(files),
    'mount(document.getElementById("arcane-sun"),'+inline+');','})();','</script>'].join('\n');
  return inline?html:read('shell.html').replace('<!--game-->',()=>html);
}
if(require.main===module){
  const output=path.resolve(__dirname,'../web-play/release.html');
  fs.writeFileSync(output,build());
  if(process.argv[2])fs.writeFileSync(process.argv[2],build(true));
}
module.exports={build,bundle,files};
