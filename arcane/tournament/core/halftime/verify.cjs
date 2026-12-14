'use strict';
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const url=pathToFileURL(__dirname+'/replay.html').href;
const games=require('./results/results.json').games;
const chapters=require('./viewer/chapters.cjs');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:920},offline:true});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('external request')});
  const click=sel=>p.locator(sel).click(),read=sel=>p.locator(sel).textContent();
  const tick=async()=>Number(await p.inputValue('#seek'));
  const jump=n=>p.locator('#seek').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input'))},n);
  const shot=id=>p.screenshot({path:'/private/tmp/ac17h-'+id+'.png'});
  await p.goto(url);
  assert.deepEqual(errors,[]);
  assert.equal(await p.inputValue('#series'),'4');
  assert.equal(await read('#score'),'VS');
  for(const i of [4,5,0,1,2,3]){
    if(i%2===0)await p.selectOption('#series',String(i));
    await click('#g'+(1+i%2));
    assert.equal(await read('#score'),i%2?'0 ∶ 1':'VS');
    const list=p.locator('#marks button');
    assert.equal(await list.count(),8);
    for(const [j,[t,,title]] of chapters[i].entries()){
      await list.nth(j).click();
      assert.equal(await tick(),t);
      assert.equal(await read('#chapter'),title);
      if([165,698,963,680,1467,189,467,0].includes(t))await shot(i+1+'-'+t);
    }
    assert.equal(await read('#score'),'0 ∶ '+(1+i%2));
    await click('#events');
    assert.equal(await p.locator('#items button').count(),require('./results/game-'+(i+1)+'.json').events.length);
    await p.locator('#items button').first().click();
    assert.equal(await p.locator('#log').isVisible(),false);
    assert.equal(await p.locator('#seek').getAttribute('max'),String(games[i].tick));
  }
  await p.goto(url+'#5-963');
  await p.waitForFunction(()=>document.querySelector('#seek').value==='963');
  assert.match(await read('#indicator'),/回撞/);
  await click('#prev');assert.equal(await tick(),962);
  await click('#next');assert.equal(await tick(),963);
  await p.keyboard.press('ArrowLeft');assert.equal(await tick(),962);
  await p.selectOption('#speed','.25');await click('#play');
  await p.waitForFunction(()=>Number(document.querySelector('#seek').value)>964);
  await click('#play');assert.ok(await tick()>964);
  await click('#chart');assert.ok(Math.abs(await tick()-694)<4);
  await jump(1387);assert.equal(await read('#score'),'0 ∶ 1');
  await p.goto(url+'#6-1226');
  await p.waitForFunction(()=>document.querySelector('#seek').value==='1226');
  assert.match(await read('#indicator'),/回撞/);
  await click('#anno');assert.equal(await p.isVisible('#indicator'),false);
  await click('#anno');assert.equal(await p.isVisible('#indicator'),true);
  await click('#cam');assert.equal(await read('#cam'),'特写');
  await click('#cam');
  for(const width of [1440,1024,960,768,390,320]){
    await p.setViewportSize({width,height:840});
    if(width===390||width===320||width===960)await shot('width'+width);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,'overflow at width '+width);
  }
  assert.deepEqual(errors,[]);
  console.log('OK: offline, 6 games, 48 markers, logs, speed, keys, chart, scores, links, overlays, camera, 6 responsive widths');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,550));process.exitCode=1});
