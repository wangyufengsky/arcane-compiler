'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const results=JSON.parse(read('results/results.json'));
assert.equal(results.games.length,2);
const rounds=results.games.map(({digest,victor},i)=>{
  const raw=read('results/game-'+(i+1)+'.json');
  assert.equal(hash(raw),digest);
  const game=JSON.parse(raw);
  assert.equal(game.tick,1440);
  assert.equal(game.frames.length,game.tick+1);
  assert.equal(game.order[game.winner],victor);
  assert.equal(victor,'astra');
  const last=game.frames.at(-1);
  const rates=last.actors.map(p=>p.hp/p.maxHP);
  assert.ok(rates[game.winner]>rates[1-game.winner]);
  // 同一组岩石或地形常连续存在几百帧。仅复用完全相同的对象，保留原始精度。
  const table=[],indices=new Map();
  const pack=value=>{
    const key=JSON.stringify(value);
    if(!indices.has(key)){indices.set(key,table.length);table.push(value)}
    return indices.get(key);
  };
  for(const f of game.frames){
    f.rocks=pack(f.rocks); f.zones=pack(f.zones);
    f.casting=f.casting.map(pack);
  }
  return {...game,table};
});
const data=JSON.stringify(rounds).replace(/</g,'\\u003c');
const js=[read('../../web-play/art.js'),read('../../release/courtyard.js'),read('../../game/view.js'),'const rounds='+data+';',read('viewer/replay.js')].join('\n');
const output=read('viewer/page.html').replace('/* css */',()=>read('viewer/style.css')+'\n'+read('../../game/view.css')).replace('/* js */',()=>js);
fs.writeFileSync(path.join(__dirname,'replay.html'),output);
