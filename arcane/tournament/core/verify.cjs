'use strict';
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const url=pathToFileURL(__dirname+'/replay.html').href;
(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    const p=await browser.newPage({viewport:{width:1260,height:904},offline:true});
    p.setDefaultTimeout(6000);
    const errors=[];
    p.on('pageerror', e=>{errors.push(e.message);console.error(e.message)});
    p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('external request')});
    const click=sel=>p.locator(sel).click(),read=sel=>p.locator(sel).textContent();
    const tick=async()=>Number(await p.inputValue('#seek'));
    const jump=n=>p.locator('#seek').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input'))},n);
    const shot=id=>p.screenshot({path:'/private/tmp/neon-vs-astra-'+id+'.png'});
    await p.goto(url);
    assert.deepEqual(errors,[]);
    assert.equal(await read('#score'),'VS');
    for(const id of [1,2]){
      await click('#g'+id);
      const list=p.locator('#marks button');
      assert.equal(await list.count(),8);
      for(const n of [0,1,2,3,4,5,6,7]){
        const t=[[0,6,41,86,212,534,824,838],[0,86,374,686,840,992,1082,1106]][id-1][n];
        await list.nth(n).click();
        assert.equal(await tick(),t);
        assert.ok((await read('#chapter')).length);
        if([6,86,212,840,992,1106].includes(t))await shot(id+'-'+t);
      }
      assert.equal(await read('#score'),'0 ∶ '+id);
      await click('#events');
      assert.ok(await p.locator('#items button').count()>20);
      await p.locator('#items button').first().click();
      assert.equal(await p.locator('#log').isVisible(),false);
    }
    await p.goto(url+'#1-6');
    await p.waitForFunction(()=>document.querySelector('#seek').value==='6');
    assert.match(await read('#indicator'),/晷针/);
    await click('#next');assert.equal(await tick(),7);
    await p.keyboard.press('ArrowLeft');assert.equal(await tick(),6);
    await click('#prev');assert.equal(await tick(),5);
    await p.selectOption('#speed','.25');await click('#play');
    await p.waitForFunction(()=>Number(document.querySelector('#seek').value)>6);
    await click('#play');assert.ok(await tick()>6);
    await click('#chart');assert.ok(Math.abs(await tick()-419)<4);
    await jump(838);assert.equal(await read('#score'),'0 ∶ 1');
    await p.goto(url+'#2-840');
    await p.waitForFunction(()=>document.querySelector('#seek').value==='840');
    assert.match(await read('#indicator'),/落点/);
    await click('#anno');assert.equal(await p.isVisible('#indicator'),false);
    await click('#anno');assert.equal(await p.isVisible('#indicator'),true);
    await click('#cam');assert.equal(await read('#cam'),'特写');
    await click('#cam');
    for(const width of [1440,1024,960,768,390,320]){
      await p.setViewportSize({width,height:840});
      const w=await p.evaluate(()=>document.documentElement.scrollWidth);
      if(width===390||width===320)await shot('phone'+width);
      assert.equal(w,width,'overflow at width '+width);
    }
    assert.deepEqual(errors,[]);
    console.log('OK: offline, 16 milestones, logs, speed, keys, chart, score, links, overlays, camera, 6 responsive widths');
  }finally{await browser.close()}
})().catch(e=>{console.error(String(e).slice(0,400));process.exitCode=1});
