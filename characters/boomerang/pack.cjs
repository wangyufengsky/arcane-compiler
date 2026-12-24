// 将《回旋镖大作战》原素材整理为离线游戏纹理。仅打包角色文件，不读取网页或执行包内脚本。
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {cast}=require('../../arcane/game/stage/identities.cjs');
const {createHash}=require('node:crypto');
const sha=b=>createHash('sha256').update(b).digest('hex');
// 两眼中点与眼间距，以原始立绘的像素计。每格眼睛都落在 (256,272)，留出发饰和手臂。
const art=[
  ['astra','GPT_大_Astra',867,103,45],
  ['opus','Claude_大_Opus',491,171,80],
  ['gemini','Gemini',496,243,94],
  ['deepseek','DeepSeek',503,258,95],
  ['sol','GPT_小_Sol',829,153,67],
  ['gemini_s','Gemini_小',497,247,91],
  ['fable','Fable',468,163,70],
  ['grok','Grok',507,246,85],
  ['glm','GLM',507,239,90],
  ['kimi','Kimi',512,216,83],
  ['qwen','Qwen_千问',523,164,71],
  ['mimo','小米MiMo',467,183,85],
  ['doubao',null,512,459,152]
];
// 透明发丝和底色只在打包时合成一次。这样缩放切入画面时不需要跨浏览器重复预乘。
function backdrop(c,gem){
  const w=512,h=720;
  function wash(y,colors){
    const g=c.createLinearGradient(0,y,w,h-y);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    c.fillStyle=g;c.fillRect(0,0,w,h);
  }
  wash(h,['#0c1429','#232744','#0b1631']);
  wash(0,[gem+'c9',gem+'58',gem+'08']);
  for(const [j,x] of [34,65,147,162,242,301,545,587,604,692,745,797].entries()){
    const width=[16,7,44,11][j%4];
    c.fillStyle=j%3?gem+'30':'#fff3b026';
    c.beginPath();c.moveTo(x,0);c.lineTo(x+width,0);c.lineTo(x+width*.15-h*.7,h);
    c.lineTo(x-h*.7,h);c.fill();
  }
}
async function pack(root){
  if(!root)throw Error('请指定素材解压后含 characters、boomerang 和 LICENSE 的目录');
  const read=f=>fs.readFileSync(path.join(root,f)),write=(f,b)=>fs.writeFileSync(path.join(__dirname,f),b);
  const files={},sheet=createCanvas(2048,2880),c=sheet.getContext('2d');
  const license=read('LICENSE');
  if(!license.toString().includes('Copyright (c) 2026 meow-ai-arena contributors'))throw Error('许可文件不匹配');
  c.imageSmoothingQuality='high';
  c.fillStyle='#0b142a';c.fillRect(0,0,sheet.width,sheet.height);
  for(const [i,[key,name,cx,cy,eye]] of art.entries()){
    const model=read('characters/boomerang/'+key+'.json');
    if(JSON.parse(model).key!==key)throw Error(key+' 模型与身份不符');
    const file=name?'boomerang/renderer/assets/avatars/'+name+'.png':'characters/boomerang/doubao_正面.png';
    const png=read(file),img=await loadImage(png);
    const x=i%4*512,y=Math.floor(i/4)*720,s=96/eye;
    if(cast[i].id!==key)throw Error(key+' 与选手表的顺序不一致');
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,512,720);c.clip();
    backdrop(c,cast[i].gem);
    c.drawImage(img,256-cx*s,272-cy*s,img.width*s,img.height*s);
    c.restore();
    files[key]={tile:i,image:file,imageSha256:sha(png),modelSha256:sha(model)};
    write(key+'.json',model);
  }
  write('LICENSE',license);
  write('sources.json',JSON.stringify(files,null,2)+'\n');
  write('faces.webp',sheet.toBuffer('image/webp',96));
}
if(require.main===module)pack(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1});
