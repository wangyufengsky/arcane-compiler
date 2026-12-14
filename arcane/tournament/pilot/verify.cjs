'use strict';
const {chromium}=require('playwright-core');
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
async function check(){
  const browser=await chromium.launch({headless:true});
  try{
    const errors=[];
    const p=await browser.newPage({viewport:{width:1440,height:900},offline:true});
    p.setDefaultTimeout(3000);
    p.on('pageerror',e=>errors.push(e.stack));
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    await p.goto(pathToFileURL(path.join(__dirname,'replay.html')).href);
    const shot=async name=>{if(process.env.ARCANE_CHECK_DIR)await p.screenshot({path:path.join(process.env.ARCANE_CHECK_DIR,name+'.png'),fullPage:true})};
    const stage=async j=>{await p.locator('.step').nth(j).click();assert.equal(await p.inputValue('#seek'),String(j))};
    assert.deepEqual(errors,[]);
    assert.equal(await p.locator('.step').count(),7);
    assert.equal(await p.locator('.op').count(),19);
    await shot('start');
    for(const i of [0,1]){
      await p.click(i?'#g2':'#g1');
      assert.match(await p.innerText('#blue'),i?/Astra/:/Neon/);
      for(let j=0;j<=6;j++){
        await stage(j);
        assert.equal(await p.innerText('#time'),['0.0 ms','16.7 ms','33.3 ms'][Math.floor(j/3)]);
        if(j===5)await shot('turn-'+(i+1));
      }
      assert.match(await p.innerText(i?'#amber':'#blue'),/0\/92/);
      assert.match(await p.innerText(i?'#blue':'#amber'),/84\/84/);
      assert.equal(await p.locator('.op.fail').count(),i);
      assert.equal(await p.locator('.op').count(),i?30:19);
      await shot('finish-'+(i+1));
      await p.click('#prev');assert.equal(await p.inputValue('#seek'),'5');
      await p.click('#next');assert.equal(await p.inputValue('#seek'),'6');
      await p.selectOption('#speed','800');
      await p.click('#play');
      assert.equal(await p.inputValue('#seek'),'0');
      await p.click('#play');
      assert.equal(await p.innerText('#play'),'播放');
      await stage(5);await p.click('#play');
      await p.waitForFunction(()=>document.querySelector('#play').textContent==='重播');
    }
    await p.locator('#seek').press('Home');assert.equal(await p.inputValue('#seek'),'0');
    await p.click('summary');assert.match(await p.innerText('.op.fail'),/传送落点被阻挡/);
    for(const width of [1280,1024,840,768,390,350]){
      await p.setViewportSize({width,height:850});
      for(let i=0;i<2;i++){
        await p.click(i?'#g2':'#g1');
        for(let j=0;j<=6;j++){
          await stage(j);
          assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+width);
          if(i===1&&width===390&&j===5)await shot('mobile');
        }
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Offline OK · two rounds, 14 stages, timeline, controls, costs and 7 widths.');
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
