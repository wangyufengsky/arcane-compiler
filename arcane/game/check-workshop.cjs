// 对分发文件执行离线交互。用实际画布和 Web Audio 播放调用验证编辑后的效果。
'use strict';
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const webkit=process.argv.includes('--webkit');
const engine=require('playwright-core')[webkit?'webkit':'chromium'];
const {cast}=require('./stage/identities.cjs');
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
    // WebKit 硬件加速时，缩放切入头像可能出现几个色阶的采样差。单独约束两个取景框，
    // 战斗区域仍按原标准逐通道核对。Chromium 要求整帧完全相同。
    async function compare(ref,same=true){
      const frame=await readFrame(ref.selector);
      assert.deepEqual([frame.width,frame.height],[ref.width,ref.height]);
      let changes=0,max=0,face=0,faceMax=0;
      const {width:w,height:h}=ref;
      const width=Math.min(w*(w>h*1.32?.34:.46),h*.61);
      const shot=webkit&&ref.selector==='#screen';
      for(let i=0;i<frame.data.length;i++){
        const delta=Math.abs(frame.data[i]-ref.data[i]);
        if(!delta)continue;
        const x=(i>>2)%w,y=Math.floor((i>>2)/w);
        if(shot&&Math.min(x,w-x)<width*278/440&&y>=h*.033&&y<h*.033+width*140/440){
          face++;faceMax=Math.max(faceMax,delta);
        }else{changes++;max=Math.max(max,delta)}
      }
      const equal=(!changes||webkit&&max===1&&changes<=64)&&faceMax<=3&&face<=ref.data.length*.005;
      assert.equal(equal,same,ref.selector+' 不同通道数 '+changes+'，最大色差 '+max+
        '，头像差异 '+face+'，头像最大色差 '+faceMax);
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
    assert.equal(await p.textContent('#tag0 .who'),'Astra');
    assert.equal(await p.textContent('#tag1 .who'),'Opus');
    await click('#setup');await capture('lineup');
    assert.equal(await p.locator('.candidate').count(),cast.length);
    const faces=new Set();
    for(const hero of cast){
      await click('[data-ai="'+hero.id+'"]');
      assert.equal(await p.inputValue('#skin0'),hero.id);
      assert.equal(await p.textContent('.picked .identity strong'),hero.name);
      const key=await p.locator('.picked .bust').evaluate(c=>{
        const px=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let hash=7;
        for(let i=0;i<px.length;i+=23)hash=Math.imul(hash,31)+px[i];
        return hash;
      });
      faces.add(key);
    }
    assert.equal(faces.size,13);
    await click('#close');await compare(original);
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
    await change('#fx-scrub',43);
    const flight=await compare(impact,false);
    // 在弹体尚未命中时检查发色，避免紫色爆发覆盖受击者。禁止共用缓冲把两人绘成同一角色。
    const hair=(cx,match)=>{
      let n=0;
      for(let y=150;y<252;y++)for(let x=cx-60;x<cx+60;x++){
        const i=(y*flight.width+x)*4,d=flight.data;
        if(match(d[i],d[i+1],d[i+2]))n++;
      }
      return n;
    };
    assert.ok(hair(190,(r,g,b)=>g-r>50&&g>b&&b>86)>3000,'左侧应为绿发 Astra');
    assert.ok(hair(810,(r,g,b)=>r>155&&g>65&&g<172&&b<82)>2500,'右侧应为橙发 Opus');
    await change('#fx-scrub',47);await compare(flight,false);
    await change('#fx-scrub',98);await compare(impact);
    await p.locator('.palette').evaluate(e=>e.scrollTop=0);
    await change('#fx-scrub',43);await compare(flight);await capture('workshop');
    await click('details summary');
    const book=await download('details a, details button:has-text("导出 JSON")');
    await click('#copyFx');
    assert.equal(await p.evaluate(()=>window.botCode),'module.exports.ai = "astra";\nmodule.exports.effects = '+JSON.stringify(book,null,2)+';');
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
    await click('#setup');await p.selectOption('#skin0','deepseek');
    await click('.config+.config .banner');await click('[data-ai="astra"]');
    await click('.confirm');await seek(44);
    assert.match(await p.textContent('#left .name'),/DSF/);
    assert.equal(await p.textContent('#tag1 .who'),'Astra');
    const swapped=await download('#export');
    assert.deepEqual(swapped.appearance.skins,['deepseek','astra']);
    assert.deepEqual(swapped.appearance.books,[{},book]);
    await p.reload();await p.waitForSelector('#hp0');
    assert.equal(await p.textContent('#tag1 .who'),'Astra');
    await click('#setup');await p.selectOption('#skin0','astra');await click('.confirm');await seek(44);
    assert.deepEqual((await download('#export')).appearance.books,[book,book]);
    await click('#workshop');await p.selectOption('#fx-label','焰环');
    await change('#fx-title','蓝方镜像');await click('#saveFx');
    const mirror=await download('#export');
    assert.equal(mirror.appearance.books[0]['焰环'].title,'蓝方镜像');
    assert.deepEqual(mirror.appearance.books[1],book);
    // 只换蓝方时橙方也要改回该 AI 的主配置。离场、刷新、重选镜像后应恢复各自的特效。
    const lineup=async(a,b)=>{
      await click('#setup');await p.selectOption('#skin0',a);await p.selectOption('#skin1',b);
      await click('.confirm');await seek(44);
    };
    await lineup('deepseek','astra');
    const solo=await download('#export');
    assert.deepEqual(solo.appearance.books,[{},mirror.appearance.books[0]]);
    assert.deepEqual(Object.keys(solo.appearance).sort(),['books','skins']);
    await lineup('opus','sol');
    await p.reload();await p.waitForSelector('#hp0');
    await lineup('astra','astra');
    assert.deepEqual((await download('#export')).appearance,mirror.appearance);
    await lineup('astra','kimi');
    assert.deepEqual((await download('#export')).appearance.books,[mirror.appearance.books[0],{}]);
    // 两套重新一致，之后单独修改的主配置也要带回镜像局。
    const rename=async(side,title)=>{
      await click('#workshop');await p.selectOption('#fx-side',side);await p.selectOption('#fx-label','焰环');
      await change('#fx-title',title);await click('#saveFx');
    };
    await lineup('astra','astra');await rename('1','蓝方镜像');
    await lineup('opus','astra');await rename('1','星海回声');
    await lineup('astra','astra');
    const synced=(await download('#export')).appearance.books;
    assert.equal(synced[0]['焰环'].title,'星海回声');assert.deepEqual(synced[1],synced[0]);
    // 同一套招式即便在两份 JSON 中的排列顺序不同，也应继续同步。
    await click('#workshop');await click('details summary');
    const pair={追焰:{title:'风铃'},焰环:{title:'流火'}};
    const importBook=async book=>{await p.fill('#fx-json',JSON.stringify(book));await click('#importFx')};
    await importBook(pair);await p.selectOption('#fx-side','1');
    await importBook(Object.fromEntries(Object.entries(pair).reverse()));await click('#saveFx');
    await lineup('astra','sol');await rename('0','流火双环');await lineup('astra','astra');
    const [left,right]=(await download('#export')).appearance.books;
    assert.equal(right['焰环'].title,'流火双环');assert.deepEqual(right,left);
    // 导入旧数字皮肤的战报，保留旧名和复盘结果。另开新赛为 AI 名。
    report.appearance.skins=[5,2];
    await p.setInputFiles('#file',{name:'history.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(report))});
    await p.waitForFunction(()=>document.querySelector('#tag0 .who').textContent==='潮汐折跃师');
    await seek(44);assert.equal(await p.textContent('#tag1 .who'),'晷羽');
    assert.deepEqual(await download('#export'),report);
    await click('#setup');assert.equal(await p.inputValue('#skin1'),'astra');
    await click('.confirm');await seek(44);
    assert.equal(await p.textContent('#tag1 .who'),'Astra');
    for(const [width,height] of [[320,760],[390,844],[768,1024],[844,390],[1024,768]]){
      await p.setViewportSize({width,height});await click('#setup');
      assert.deepEqual(await p.evaluate(()=>['#modal','.teams','.roster','.config'].filter(s=>{
        const el=document.querySelector(s);return el.scrollWidth>el.clientWidth+1;
      })),[],'选人横向溢出 '+width);
      await click('#close');await click('#workshop');await change('#fx-scrub',52);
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
    assert.match(await p.getAttribute('canvas','aria-label'),/Astra.*Opus/);
    assert.match(await p.textContent('.credits pre'),/meow-ai-arena contributors/);
    await click('#cuts');await compare(shown,false);
    await click('#cuts');await compare(shown);
    await click('#voice');
    await p.waitForSelector('#voice[aria-pressed=true]');
    await change('#seek',4);await click('#play');
    await p.waitForFunction(()=>Number(document.querySelector('#seek').value)>9);
    await click('#play');
    assert.ok(!(await p.evaluate(()=>window.heard)).some(([n])=>n===clips['星弦回月'][0]));
    await p.evaluate(()=>window.heard=[]);
    await click('#second');assert.match(await p.getAttribute('canvas','aria-label'),/Opus.*Astra/);await click('#play');
    await p.waitForFunction(()=>window.heard.length>=2);
    await click('#play');
    assert.ok((await p.evaluate(()=>window.heard)).some(([n])=>n===clips['星弦回月'][0]));
    assert.deepEqual(errors,[]);
    console.log('工坊通过 · 特写、拖动、时间条、导入导出、声画、换边、战报、外观与窄屏');
  }finally{tmp.remove();await b.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
