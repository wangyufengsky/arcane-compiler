'use strict';
const {chromium}=require('playwright-core');
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
async function check(){
  const browser=await chromium.launch({headless:true});
  try{
    const errors=[];
    const p=await browser.newPage({viewport:{width:1440,height:970},offline:true});
    p.setDefaultTimeout(4000);
    p.on('pageerror',e=>errors.push(e.stack));
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    await p.goto(pathToFileURL(path.join(__dirname,'replay.html')).href);
    const shot=async name=>{if(process.env.ARCANE_CHECK_DIR)await p.screenshot({path:path.join(process.env.ARCANE_CHECK_DIR,name+'.png'),fullPage:true})};
    const tick=async()=>Number(await p.inputValue('#seek'));
    const stage=async j=>p.locator('.step').nth(j).click();
    assert.deepEqual(errors,[]);
    for(const i of [0,1]){
      await p.click(i?'#g2':'#g1');
      const g=require('./results/game-'+(i+1)+'.json');
      assert.equal(await p.locator('.step').count(),11);
      assert.equal(await p.locator('.op').count(),g.events.length);
      assert.deepEqual(await p.evaluate(()=>g.frames),g.frames);
      assert.match(await p.innerText('#blue'),i?/Astra/:/Neon/);
      assert.equal(await tick(),0);
      await stage(1);assert.equal(await tick(),122);
      await p.keyboard.press('ArrowRight');assert.equal(await tick(),123);
      await p.click('#prev');assert.equal(await tick(),122);
      await p.click('#next');assert.equal(await tick(),123);
      await p.keyboard.press('Shift+ArrowRight');assert.equal(await tick(),183);
      await p.click('#plot');assert.ok(Math.abs(await tick()-720)<3);
      await p.click('summary');await p.locator('.op').first().click();assert.equal(await tick(),23);
      await p.click('summary');
      await stage(4);await shot('fire-'+i);
      await stage(7);assert.equal(await tick(),i?1137:1135);await shot('turn-'+i);
      await p.selectOption('#speed','0.25');await p.click('#play');
      await p.waitForFunction(()=>+document.getElementById('seek').value>1148);
      await p.click('#play');assert.ok(await tick()<1190);
      await stage(9);await p.selectOption('#speed','2');await p.click('#play');
      await p.waitForFunction(()=>document.getElementById('play').textContent==='重播');
      assert.equal(await tick(),1440);
      assert.equal(await p.innerText('#score'),'0 ∶ '+(i+1));
      assert.match(await p.innerText('#ratio'),i?/99.23%/:/98.84%/);
      assert.match(await p.innerText('#why'),i?/回血 29/:/回血 30/);
      await shot('finish-'+i);
      await p.click('#play');await p.waitForFunction(()=>+document.getElementById('seek').value<100);
      await p.click('#play');
    }
    await p.click('#other');await p.waitForFunction(()=>+document.getElementById('seek').value>10);
    await p.click('#play');assert.match(await p.innerText('#blue'),/Neon/);
    for(const width of [1280,1024,840,768,390,350,320]){
      await p.setViewportSize({width,height:870});
      for(let i=0;i<2;i++){
        await p.click(i?'#g2':'#g1');
        await stage(7);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
        if(i===1&&width===390)await shot('mobile');
        await stage(10);await p.click('summary');
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'log overflow '+width);
        await p.click('summary');
      }
    }
    assert.deepEqual(errors,[]);
    console.log('离线验收通过 · 两局 2882 幅快照与裁判完全一致，时间轴、慢放、逐帧、跳转、终场和换边均通过，320–1440px 无横向溢出。');
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
