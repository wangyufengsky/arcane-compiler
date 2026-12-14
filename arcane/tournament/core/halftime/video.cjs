// 把离线观众页输出为 30 fps 无声录像。对战时间从裁判帧读取，关键帧额外停留供阅读。
'use strict';
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const dest=process.argv[2]||path.join(__dirname,'Halftime.mp4');
const games=require('./results/results.json').games.filter(g=>g.official);
(async()=>{
  const browser=await chromium.launch({headless:true});
  let ff;
  try{
    const p=await browser.newPage({viewport:{width:1280,height:920},offline:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(pathToFileURL(__dirname+'/replay.html').href);
    await p.addStyleTag({content:`
      footer,#prev,#next,#speed,#events,#cam,.axis span:nth-child(2){display:none}
      #play{min-width:110px;font-size:13px;cursor:default}
      #play.hold{background:#9c471c}
      #other{color:#1a5b59;background:#e1f3ee;font-size:13px}
      #anno{color:#a5dbd4}
      .controls{padding-inline:22px}
      #frame{width:134px;font-size:13px}
      input{pointer-events:none}
    `});
    ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','-','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',dest],{stdio:['pipe','ignore','inherit']});
    const finished=once(ff,'close');
    let total=0;
    for(let i=0;i<2;i++){
      const keys=await p.evaluate(i=>{
        document.getElementById('g'+(i+1)).click();
        document.getElementById('anno').textContent='战术标注';
        document.getElementById('other').textContent=i?'换边局　·　Astra 执蓝　/　Neon 执橙':'首局　·　Neon 执蓝　/　Astra 执橙';
        return [...document.querySelectorAll('#marks b')].map(b=>Number(b.textContent.slice(1)));
      },i);
      const end=games[i].tick;
      const holds=i?[52,65,48,70,79,85,76,95]:[65,78,65,79,95,86,66,76];
      for(let n=0;n<=end;){
        const h=holds[keys.indexOf(n)]||0;
        await p.evaluate(([n,h])=>{
          const bar=document.getElementById('seek'),play=document.getElementById('play');
          bar.value=n;bar.dispatchEvent(new Event('input'));
          play.classList.toggle('hold',Boolean(h));play.textContent=h?'关键帧定格':'对战中 · 1×';
        },[n,h]);
        if(errors.length)throw Error(errors[0]);
        const jpg=await p.screenshot({type:'jpeg',quality:94});
        for(let j=0;j<1+h;j++){
          if(!ff.stdin.write(jpg))await once(ff.stdin,'drain');
          total++;
        }
        if(h)console.log('Game',i+1,'tick',n,'video',total);
        if(n===end)break;
        n=Math.min(n+(keys.includes(n+1)?1:2),end);
      }
    }
    ff.stdin.end();
    if((await finished)[0])throw Error('ffmpeg failed');
    console.log('Total frames',total);
  }finally{
    if(ff&&ff.exitCode===null)ff.kill();
    await browser.close();
  }
})().catch(e=>{console.error(String(e).slice(0,400));process.exitCode=1});
