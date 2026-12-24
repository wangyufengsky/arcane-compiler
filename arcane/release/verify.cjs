// 可选的离线浏览器验收。需要 playwright-core 和配套的 Chromium。
'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {build}=require('./build.cjs');
const {spells}=require('./scenes.cjs');
async function main(){
  const file=path.join(__dirname,'../web-play/release.html');
  assert.equal(fs.readFileSync(file,'utf8'),build());
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},offline:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(4000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    await page.goto(pathToFileURL(file).href);
    const el=id=>page.locator('[data-el='+id+']');
    const slide=(id,value)=>el(id).evaluate((input,n)=>{
      input.value=n;for(const type of ['input','change']) input.dispatchEvent(new Event(type,{bubbles:true}));
    },value);
    const get=id=>el(id).textContent();
    const click=id=>el(id).click();
    const shot=async name=>{
      if(process.env.ARCANE_CHECK_DIR) await page.screenshot({path:path.join(process.env.ARCANE_CHECK_DIR,name+'.png'),fullPage:true});
    };
    await shot('sunlight');
    await click('play');await page.waitForTimeout(220);await click('play');
    const paused=await el('time').inputValue();
    assert.ok(+paused>0&&+paused<160);await page.waitForTimeout(120);
    assert.equal(await el('time').inputValue(),paused);
    await click('speed');assert.equal(await get('speed'),'0.5×');
    await click('replay');await page.waitForTimeout(80);await click('play');
    await page.setViewportSize({width:1090,height:768});
    for(const s of spells){
      await page.locator('[data-spell='+s.id+']').click();
      assert.equal(await get('title'),s.name);
      await slide('time',s.focus);
      await shot(s.id);
      await slide('amount',3);await slide('gap',42);
      assert.equal(await get('anum'),'3 点');
      assert.equal(await get('gnum'),'0.70 s');
      await click('reset');
      assert.equal(await get('anum'),s.amount+' 点');
      await click('manual');
      assert.ok(await el('guide').isVisible());
      assert.ok(await el('log').locator('button').count());
      await el('log').locator('button').first().click();
      assert.equal(await get('count'),'已释放 1 次');
      await click('close');
    }
    await page.locator('[data-spell=share]').click();
    await slide('time',160);
    assert.equal(await get('energy'),'20 / 50');
    await slide('time',260);
    assert.equal(await get('energy'),'0 / 50');
    await slide('time',158);
    assert.equal(await get('energy'),'50 / 50');
    await page.locator('[data-spell=ring]').click();
    await click('sound');assert.equal(await el('sound').getAttribute('aria-pressed'),'true');await click('sound');
    for(const width of [1440,1024,900,768,650,440,390,320]){
      await page.setViewportSize({width,height:800});
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert.equal(overflow,0,'宽度 '+width);
      if(width===390)await shot('phone');
    }
    await page.setViewportSize({width:1280,height:800});
    await click('old');
    await page.locator('#hp0').waitFor();
    await page.locator('#manual').click();
    await page.locator('.sunLink').click();
    assert.ok(await el('canvas').isVisible());
    assert.deepEqual(errors,[]);
    console.log('离线页面通过，8 种招式、参数和回放、手册定位、音效开关、8 种宽度、双向导航。');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
