'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const {createCanvas}=require('@napi-rs/canvas');
const {cast,identify,resolve,declared,saved,pick}=require('./stage/identities.cjs');
const assets=require('./stage/assets.cjs');
const {combine}=require('../renderer/season.cjs');
const roster=require('../tournament/direct/roster.json');
const sha=b=>createHash('sha256').update(b).digest('hex');

test('登记代号优先于自报 AI 和昵称，六人换边与战术变更不换形象',()=>{
  const ids=['gemini','astra','deepseek','sol','gemini_s','opus'];
  for(const [i,{tag,display}] of roster.entries()){
    const p={label:tag,name:'日珥',ai:'Kimi'};
    assert.equal(identify(display),ids[i]);
    assert.equal(pick(p,0).id,ids[i]);
    assert.equal(pick({...p,name:'改名',ai:'Opus'},1).id,ids[i]);
  }
  assert.equal(resolve({label:'练习 A',ai:'千问',name:'晷羽'}),'qwen');
  assert.equal(identify('Ｇｅｍｉｎｉ_Ｓ'),'gemini_s');
  assert.equal(identify('Claude Opus 5.5'),'opus');
  assert.equal(identify('Gemini 4 Hydrogen'),'gemini_s');
  assert.deepEqual(['Claude Fable 5.2','Grok 4.7','GLM 5.3','Kimi K3.1 Pro','千问 Qwen4-Max',
    'MiMo V2.6 Pro','豆包 Seed-Evolving'].map(identify),cast.slice(6).map(h=>h.id));
  assert.equal(identify('Solomon'),undefined);
  assert.equal(declared({get ai(){throw Error('不应触发访问器')}}),undefined);
  assert.equal(declared(Object.create({ai:'groK'})),undefined);
  assert.equal(declared({ai:{toString(){throw Error('不应执行')}}}),undefined);
  assert.equal(declared({ai:'</script>'}),undefined);
  for(const hero of cast){
    for(const alias of [hero.id,hero.name])assert.equal(declared({ai:alias}),hero.id);
  }
});

test('数字皮肤迁移到 AI，新对局显示 AI 名，复盘保留登记旧名',()=>{
  const names=['星弦','烬羽','晷羽','折跃星陨','日珥','潮汐折跃师','氢曜','星棘'];
  const ids=['astra','opus','astra','gemini','sol','deepseek','gemini_s','opus'];
  for(const [n,name] of names.entries()){
    const h=saved(n,1,true);
    assert.equal(h.id,ids[n]);assert.equal(h.name,name);assert.equal(h.legacy,n);
    assert.equal(saved(n,1).id,h.id);assert.equal(saved(h.id,1).name,saved(n,1).name);
    assert.equal(pick({name},1).id,h.id);
  }
  assert.equal(saved(999,0).id,'astra');assert.equal(saved(null,1).id,'opus');
  assert.equal(pick({name:'未登记'},0).ai,undefined);
});

test('模型、头像、署名和离线资源来自同一份清单',async()=>{
  const dir=path.resolve(__dirname,'../../characters/boomerang');
  const index=require('../../characters/boomerang/sources.json');
  assert.equal(cast.length,13);
  assert.equal(Object.keys(index).length,13);
  assert.match(assets.credits,/Copyright \(c\) 2026 meow-ai-arena contributors/);
  assert.match(assets.credits,/github\.com\/chen-006\/meow-ai-arena/);
  const [sheet]=await assets.images();
  assert.equal(sheet.width,2048);assert.equal(sheet.height,2880);
  const face=createCanvas(512,720).getContext('2d'),tiles=new Set();
  for(const {id,tile} of cast){
    const model=fs.readFileSync(path.join(dir,id+'.json'));
    assert.equal(sha(model),index[id].modelSha256);
    assert.equal(index[id].tile,tile);
    face.clearRect(0,0,512,720);
    face.drawImage(sheet,tile%4*512,Math.floor(tile/4)*720,512,720,0,0,512,720);
    const pixels=face.getImageData(0,0,512,720).data;
    tiles.add(sha(pixels));
    for(const x of [208,304]){
      const eye=face.getImageData(x-24,248,48,48).data;
      let light=0,dark=255;
      for(let j=0;j<eye.length;j+=4){
        const lum=(eye[j]+eye[j+1]+eye[j+2])/3;
        light=Math.max(light,lum);dark=Math.min(dark,lum);
      }
      assert.ok(light-dark>70,id+' 的眼部取景对比度不足');
    }
  }
  assert.equal(tiles.size,13);
});

test('13 人实绘可辨，实时关节动作、倒地和杖尖投影可重复定位',()=>{
  const src=fs.readFileSync(path.join(__dirname,'stage/mages.js'),'utf8');
  const Mages=vm.runInNewContext(assets.characters(src)+'\nMages',{
    require:()=>require('./stage/identities.cjs'),document:{createElement:()=>createCanvas(1,1)}
  });
  const sprite=Mages.sprite(),c=createCanvas(216,216).getContext('2d');
  const p={x:0,y:0,hp:70,vx:0,vy:0},other={...p,x:24};
  const identities=new Set();
  for(const hero of cast){
    function show(actor=p,pose={}){
      c.setTransform(1,0,0,1,108,174);c.clearRect(-108,-174,216,216);
      const tip=sprite(c,hero,0,10,actor,other,pose,8);
      assert.ok(Math.abs(tip.x)<108&&tip.y>-174&&tip.y<42,hero.id+' 的杖尖超出画面');
      const data=c.getImageData(0,0,216,216).data;
      let n=0;
      for(let k=3;k<data.length;k+=4)if(data[k])n++;
      assert.ok(n>3000,hero.id+' 模型不完整');
      return sha(data);
    }
    const idle=show();identities.add(idle);
    const frames=[idle,show({...p,hp:0}),show({...p,vx:12}),show(p,{hit:6})];
    for(const type of ['seal','wings','halo','fracture'])frames.push(show(p,{cast:{tick:0,fx:{cast:type}}}));
    assert.equal(new Set(frames).size,frames.length,hero.id);
    assert.equal(show(),idle);
  }
  assert.equal(identities.size,13);
});

test('放映厅按同一选手合并场次，拒绝同一标签中途替换 AI',()=>{
  const pair=(a,b)=>({meta:{players:{a,b},version:'0.1.9',wins:{a:1,b:0}},games:[{tick:1},{tick:3}]});
  const a={label:'甲',name:'一',ai:'glm'},b={label:'乙',name:'二',ai:'doubao'},c={label:'丙',name:'三',ai:'fable'};
  const data=combine([pair(a,b),pair(c,a),pair(b,c)]);
  assert.deepEqual(data.players.map(p=>p.ai),['glm','doubao','fable']);
  assert.throws(()=>combine([pair(a,b),pair(c,{...a,ai:'sol'}),pair(b,c)]),/角色信息/);
});
