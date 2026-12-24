// 独立端到端验收。用本地裁判生成无伤平局，再用首帧构造极短的合成平局。
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright-core');
const {chromiumPath,load} = require('./studio.cjs');
const {combine,seasonHtml} = require('./season.cjs');
const {match} = require('../game/arena.cjs');

async function check(dir) {
  fs.mkdirSync(path.join(dir,'results'));
  const save=(name,data)=>fs.writeFileSync(path.join(dir,'results',name+'.json'),JSON.stringify(data));
  const players=[0,1].map(i=>({hz:60,onTick({tick}){
    if(tick===0 || tick===150) return {type:'move',x:tick===150?0:i?-1:1,y:0};
  }}));
  const g=match([30,30]).begin(players);
  while(g.step()) {}
  assert.equal(g.winner,-1);
  assert.ok(g.frames.at(-1).stats.every(s=>s.received===0));
  save('game-1',g);
  save('game-2',{frames:g.frames.slice(0,2),events:[],winner:-1,tick:1});
  const unsafe='</script><script>window.injected=true</script>';
  const meta={id:'test',version:require('../../package.json').version,players:{a:{name:unsafe,label:'示例甲',hp:30},
    b:{name:'示例角色',label:unsafe,hp:30}},wins:{a:0,b:0},draws:2,
    games:[{order:['a','b'],tick:g.tick,victor:null},{order:['b','a'],tick:1,victor:null}]};
  save('results',meta);
  const run=()=>execFileSync(process.execPath,[path.join(__dirname,'render.cjs'),dir],
    {env:{...process.env,ARCANE_RENDER_TEST:'1'},stdio:'pipe'});
  run();
  const html=path.join(dir,'replay.html');
  assert.ok(!fs.readFileSync(html,'utf8').includes(unsafe));
  assert.equal(fs.readFileSync(path.join(dir,'preview.png')).toString('ascii',1,4),'PNG');
  const [stream]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',
    path.join(dir,'match.mp4')])).streams;
  assert.deepEqual([stream.width,stream.height,stream.r_frame_rate],[1280,720,'5/1']);
  assert.equal(Number(stream.nb_frames),11*5+Math.ceil(g.tick/12)+1);
  const browser=await chromium.launch({executablePath:chromiumPath(chromium)});
  try {
    const page=await browser.newPage({offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(html).href);
    assert.equal(await page.evaluate(()=>window.injected),undefined);
    await page.waitForFunction(()=>document.getElementById('time').textContent.includes('帧'));
    await page.click('#forward');
    assert.equal(await page.inputValue('#seek'),'1');
    await page.click('#back');
    assert.equal(await page.inputValue('#seek'),'0');
    await page.click('#second');
    assert.equal(await page.getAttribute('#seek','max'),'1');
    await page.selectOption('#rate','4');
    await page.click('#play');
    await page.waitForFunction(()=>document.getElementById('play').textContent==='播放');
    assert.equal(await page.inputValue('#seek'),'1');
    await page.click('#first');
    await page.locator('#seek').press('End');
    assert.equal(await page.inputValue('#seek'),String(g.tick));
    await page.click('#result');
    const season=path.join(dir,'test-season.html');
    fs.writeFileSync(season,seasonHtml(combine([load(dir)])));
    await page.goto(pathToFileURL(season).href);
    await page.waitForSelector('#cards button');
    assert.equal(await page.evaluate(()=>window.injected),undefined);
    await page.click('#reveal');
    assert.equal(await page.textContent('.pair em'),'0 ∶ 0');
    await page.click('#cards button');await page.waitForSelector('#lobby');
    await page.click('#second');
    assert.equal(await page.inputValue('#seek'),'0');
    assert.equal(await page.isVisible('#moment'),false);
    await page.keyboard.press('Escape');
    assert.ok(await page.isVisible('#heroes'));
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
  meta.wins.a=1;
  save('results',meta);
  assert.throws(run,/总比分不一致/);
  console.log('通过：无伤平局 '+g.tick+' 帧、合成短局、文本转义、离线交互、完整视频和比分校验');
}
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'arcane-render-'));
check(dir).finally(()=>fs.rmSync(dir,{recursive:true,force:true})).catch(e=>{
  console.error(e.message);
  process.exitCode=1;
});
