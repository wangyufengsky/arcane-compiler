// 对分发文件执行离线交互。用实际画布和 Web Audio 播放调用验证编辑后的效果。
'use strict';
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const webkit=process.argv.includes('--webkit');
const engine=require('playwright-core')[webkit?'webkit':'chromium'];
const {clips}=require('./stage/assets.cjs').sounds[1];
const {html,preview}=require('../workspace/training/preview.cjs');
async function check(){
  const b=await engine.launch();
  const tmp=fs.mkdtempDisposableSync(path.join(require('node:os').tmpdir(),'arcane-workshop-'));
  try{
    const p=await b.newPage({offline:true,viewport:{width:1440,height:900}});
    p.setDefaultTimeout(6500);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    await p.addInitScript(()=>{
      window.heard=[];
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.botCode=value}}});
      const play=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        window.heard.push(args.slice(1));
        return play.apply(this,args);
      };
    });
    const url=pathToFileURL(path.join(__dirname,'../../index.html')).href+'?frame=44';
    const click=s=>p.locator(s).click();
    const change=(s,v)=>p.locator(s).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))},v);
    const capture=async name=>{
      if(process.env.ARCANE_CHECK_DIR)await p.screenshot({path:path.join(process.env.ARCANE_CHECK_DIR,name+'.png')});
    };
    const readFrame=async(selector='#screen')=>{
      const png=await p.locator(selector).evaluate(canvas=>canvas.toDataURL());
      const image=await loadImage(Buffer.from(png.split(',')[1],'base64'));
      const {width,height}=image,c=createCanvas(width,height).getContext('2d');
      c.drawImage(image,0,0);
      return {selector,width,height,data:c.getImageData(0,0,width,height).data};
    };
    // 比较全画面。WebKit 的渐变合成偶有一个色阶的舍入差，只容许极少量通道出现这种差异。
    async function compare(ref,same=true){
      const frame=await readFrame(ref.selector);
      assert.deepEqual([frame.width,frame.height],[ref.width,ref.height]);
      let changes=0,max=0;
      for(let i=0;i<frame.data.length;i++){
        const delta=Math.abs(frame.data[i]-ref.data[i]);
        if(delta){changes++;max=Math.max(max,delta)}
      }
      const equal=changes===0||(webkit&&max===1&&changes<=64);
      assert.equal(equal,same,ref.selector+' 不同通道数 '+changes+'，最大色差 '+max);
      return frame;
    }
    const download=async s=>{
      const [d]=await Promise.all([p.waitForEvent('download'),click(s)]);
      return JSON.parse(fs.readFileSync(await d.path(),'utf8'));
    };
    const seek=n=>change('#time',n);
    await p.goto(url);await p.waitForSelector('#hp0');
    assert.equal(await p.inputValue('#time'),'44');
    const original=await readFrame();
    await seek(60);await capture('preview');await seek(44);
    await click('#cutin');await compare(original,false);
    await click('#cutin');await seek(1584);await capture('collapse');
    await seek(44);await compare(original);
    assert.deepEqual(await p.evaluate(()=>window.heard),[]);
    await click('#workshop');
    await p.selectOption('#fx-label','焰环');await change('#fx-scrub',53);
    await click('#fx-listen');
    await p.waitForFunction(()=>window.heard.length>0);
    assert.deepEqual(await p.evaluate(()=>window.heard[0]),clips['焰环']);
    await change('#fx-title','紫电千环');assert.ok(await p.isDisabled('#fx-listen'));
    await p.check('#fx-signature');
    await p.selectOption('#fx-sound','wind');await click('#fx-audition');
    await change('#fx-color','#512bff');await change('#fx-scale',1.4);
    await p.selectOption('#fx-trail','arc');await click('#addLayer');
    await p.locator('.layer').last().getByLabel('触发阶段').selectOption('impact');
    await change('#fx-tint-1','#fc2792');await change('#fx-count-1',32);
    await p.locator('.lanes button').last().click();
    assert.equal(await p.inputValue('#fx-scrub'),'98');
    const impact=await readFrame('.studioScene canvas');
    // 命中样片里两人均未离开出生点。检查头发颜色，防止复用临时画布把两人绘成同一角色。
    const hair=(cx,match)=>{
      let n=0;
      for(let y=165;y<252;y++)for(let x=cx-60;x<cx+60;x++){
        const i=(y*impact.width+x)*4,d=impact.data;
        if(match(d[i],d[i+1],d[i+2]))n++;
      }
      return n;
    };
    assert.ok(hair(190,(r,g,b)=>r>155&&b>200&&b-r>15&&g>160)>1000,'左侧应为银发星弦');
    assert.ok(hair(810,(r,g,b)=>r>140&&g<80&&r-b>35)>500,'右侧应为红发烬羽');
    await change('#fx-scrub',47);await compare(impact,false);
    await change('#fx-scrub',98);await compare(impact);
    await p.locator('.palette').evaluate(e=>e.scrollTop=0);
    await change('#fx-scrub',43);await capture('workshop');
    await click('details summary');
    const book=await download('details a, details button:has-text("导出 JSON")');
    await click('#copyFx');
    assert.equal(await p.evaluate(()=>window.botCode),'module.exports.effects = '+JSON.stringify(book,null,2)+';');
    assert.equal(book['焰环'].title,'紫电千环');
    assert.equal(book['焰环'].signature,true);
    assert.equal(book['焰环'].layers[1].count,16);
    assert.equal(book['焰环'].layers[1].color,'#fc2792');
    await p.fill('#fx-json','window.injected = true');await click('#importFx');
    assert.match(await p.textContent('.studioStatus'),/保留原设置/);
    assert.equal(await p.evaluate(()=>window.injected),undefined);
    await p.fill('#fx-json',JSON.stringify(book));await click('#importFx');
    await click('#saveFx');
    assert.equal(await p.inputValue('#time'),'44');
    const edited=await compare(original,false);
    const report=await download('#export');
    assert.deepEqual(report.appearance.books[0],book);
    await p.reload();await p.waitForSelector('#hp0');await compare(edited);
    await click('#workshop');await p.selectOption('#fx-label','焰环');await click('#resetFx');await click('#saveFx');
    await compare(original);
    await p.setInputFiles('#file',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(report))});
    await p.waitForFunction(()=>document.querySelector('#playText').textContent==='暂停');
    await seek(44);await compare(edited);
    await click('#workshop');
    await p.getByLabel('自定义技能名').fill('月轮');await click('#addSkill');
    await p.selectOption('#fx-kind','ice');await change('#fx-scrub',50);
    for(let i=0;i<4;i++)await click('#addLayer');
    assert.ok(await p.isDisabled('#addLayer'));
    await p.locator('.layer').last().getByText('移除').click();
    assert.equal(await p.locator('.layer').count(),3);
    for(const label of ['燃血','推开对手','疾行','滚岩','凝冰','造岩']){
      await p.selectOption('#fx-label',label);
      await change('#fx-scrub',19);await change('#fx-scrub',88);
    }
    await p.selectOption('#fx-label','月轮');
    await p.selectOption('#fx-kind','blood');await change('#fx-scrub',20);
    const blood=await readFrame('.studioScene canvas');
    await change('#fx-title','月华燃血');await compare(blood,false);
    await change('#fx-accent','#aabbcc');
    assert.equal(await p.inputValue('#fx-tint-0'),'#aabbcc');
    await click('details summary');
    const full=Object.fromEntries(Array.from({length:48},(_,i)=>['弦'+i,{title:'星'+i}]));
    await p.fill('#fx-json',JSON.stringify(full));await click('#importFx');
    await p.selectOption('#fx-label','焰环');assert.ok(await p.isDisabled('#fx-title'));
    assert.deepEqual(await download('details button:has-text("导出 JSON")'),full);
    await p.selectOption('#fx-label','弦1');await click('#resetFx');
    await p.selectOption('#fx-label','焰环');assert.ok(await p.isEnabled('#fx-title'));
    await change('#fx-title','新焰环');
    const updated=await download('details button:has-text("导出 JSON")');
    assert.equal(Object.keys(updated).length,48);
    assert.equal(updated['焰环'].title,'新焰环');
    assert.equal(updated['弦1'],undefined);
    await click('#close');
    await compare(edited);
    await click('#setup');await p.selectOption('#skin0','5');await p.selectOption('#skin1','2');
    await click('.confirm');await seek(44);
    assert.match(await p.textContent('#left .name'),/潮汐折跃师/);
    assert.equal(await p.textContent('#tag1 .who'),'晷羽');
    for(const [width,height] of [[320,760],[390,844],[768,1024],[844,390],[1024,768]]){
      await p.setViewportSize({width,height});await click('#workshop');await change('#fx-scrub',52);
      await click('#addLayer');
      const overflow=await p.evaluate(()=>['#arcane-sun','#modal','.atelier','.palette','.studioHead','.sampleMarks'].filter(s=>{
        const el=document.querySelector(s);return el.scrollWidth>el.clientWidth+1;
      }));
      assert.deepEqual(overflow,[],'工坊横向溢出 '+width+' '+overflow);
      await click('#close');
    }
    await p.setViewportSize({width:1280,height:820});
    const file=path.join(tmp.path,'sample.html');
    fs.writeFileSync(file,html(preview({a:require('../workspace/examples/starweaver.cjs'),b:require('../workspace/examples/phoenix.cjs')})));
    await p.goto(pathToFileURL(file).href+'?tick=44');
    await p.waitForFunction(()=>document.querySelector('#seek').value==='44');
    const shown=await readFrame('canvas');
    await click('#cuts');await compare(shown,false);
    await click('#cuts');await compare(shown);
    await click('#voice');
    await p.waitForSelector('#voice[aria-pressed=true]');
    await change('#seek',4);await click('#play');
    await p.waitForFunction(()=>Number(document.querySelector('#seek').value)>9);
    await click('#play');
    assert.ok(!(await p.evaluate(()=>window.heard)).some(([n])=>n===clips['星弦回月'][0]));
    await p.evaluate(()=>window.heard=[]);
    await click('#second');await click('#play');
    await p.waitForFunction(()=>window.heard.length>=2);
    await click('#play');
    assert.ok((await p.evaluate(()=>window.heard)).some(([n])=>n===clips['星弦回月'][0]));
    assert.deepEqual(errors,[]);
    console.log('工坊通过 · 特写、拖动、时间条、导入导出、声画、换边、战报、外观与窄屏');
  }finally{tmp.remove();await b.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
