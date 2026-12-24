'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {spawn} = require('node:child_process');
const {promisify} = require('node:util');
const stage = require('../game/stage/assets.cjs');
const {cleanBook} = require('../game/stage/effects.cjs');
const {resolve}=require('../game/stage/identities.cjs');
const {soundtrack} = require('./soundtrack.cjs');
const {bundle} = require('../release/build.cjs');

// 优先使用显式路径或 Playwright 自带版本。Mac 上也可复用已安装的 headless shell。
function chromiumPath(chromium) {
  if (process.env.ARCANE_CHROMIUM) return process.env.ARCANE_CHROMIUM;
  if (process.platform!=='darwin' || fs.existsSync(chromium.executablePath())) return;
  const cache = path.join(require('node:os').homedir(),'Library','Caches','ms-playwright');
  if (!fs.existsSync(cache)) return;
  return fs.readdirSync(cache).filter(name=>/^chromium_headless_shell-\d+$/.test(name))
    .sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
    .map(name=>path.join(cache,name,'chrome-headless-shell-mac-'+(process.arch==='arm64'?'arm64':'x64'),'chrome-headless-shell'))
    .find(file=>fs.existsSync(file));
}

function load(directory) {
  const read = name => JSON.parse(fs.readFileSync(path.join(directory,'results',name+'.json'),'utf8'));
  const meta = read('results');
  const games = [read('game-1'),read('game-2')];
  const wins = {a:0,b:0};
  for (const [i,g] of games.entries()) {
    const r = meta.games[i];
    if (r.order.length!==2 || !r.order.every(id=>id==='a'||id==='b') || r.order[0]===r.order[1] ||
        (i && r.order[0]===meta.games[0].order[0]) ||
        !Number.isSafeInteger(g.tick) || g.tick<0 || r.tick!==g.tick ||
        g.frames.length!==g.tick+1 || ![-1,0,1].includes(g.winner) ||
        r.victor!==(g.winner===-1?null:r.order[g.winner])) throw Error('第 '+(i+1)+' 局数据不一致');
    if (r.victor) wins[r.victor]++;
  }
  if (wins.a!==meta.wins.a || wins.b!==meta.wins.b || meta.draws!==2-wins.a-wins.b)
    throw Error('总比分不一致');
  // 观众页不携带复算摘要、环境信息或选手自检输出。
  const players = {};
  for (const id of ['a','b']) {
    const {name,label} = meta.players[id];
    const ai = resolve(meta.players[id]);
    players[id] = {name,label,...(ai?{ai}:{}),effects:cleanBook(meta.players[id].effects)};
  }
  const rounds = meta.games.map(({order,victor})=>({order,victor}));
  return {meta:{players,games:rounds,wins,draws:meta.draws,version:meta.version},games};
}

function viewerCode(season=false) {
  return bundle(['../game/map.cjs','../game/lava.cjs','../game/lava-view.js','../game/magic-view.js',
    ...stage.files,...(season?['../renderer/season.js']:[]),'../renderer/viewer.js'])+'\n})();';
}

function viewerTemplate(code=viewerCode()) {
  const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');
  return read('page.html').replace('/* viewer */',()=>stage.embed(code));
}
function replay(data,code) {
  return viewerTemplate(code).replace('<!-- data -->',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
}

// 只编译仓库内的绘制模块，选手名和裁判快照始终以数据形式传入。
async function recording(data,code) {
  const {createCanvas,Path2D} = require('@napi-rs/canvas');
  const film = {data,images:await stage.images(),canvas:createCanvas(1280,720)};
  vm.runInNewContext(stage.characters(code),{arcaneRecording:film,Path2D,
    document:{createElement:()=>createCanvas(1,1)}},{filename:'arcane-viewer.js'});
  return film;
}

async function encode(film,dir,games) {
  const fps = process.env.ARCANE_RENDER_TEST==='1' ? 5 : 30;
  const track=soundtrack(film.data,fps,dir);
  const ff = spawn(process.env.ARCANE_FFMPEG || 'ffmpeg',[
    '-hide_banner','-loglevel','error','-nostdin','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','pipe:0',...(track||['-an']),'-c:v','libx264','-preset','veryfast','-crf','16',
    '-pix_fmt','yuv420p','-movflags','+faststart','-metadata','comment='+stage.credits,path.join(dir,'match.mp4')
  ],{stdio:['pipe','ignore','inherit']});
  let failure;
  ff.stdin.on('error',err=>{ failure=err; });
  ff.on('error',err=>{ failure=err; });
  const done = new Promise(resolve=>ff.on('close',resolve));
  const write = promisify(ff.stdin.write.bind(ff.stdin));
  async function shot(i,t,card='',seconds=0) {
    if (failure) throw failure;
    film.draw(i,t,card);
    const jpg = film.canvas.toBuffer('image/jpeg',94);
    for (let j=0;j<Math.max(1,seconds*fps);j++) {
      await write(jpg);
    }
  }
  try {
    await shot(0,0,'intro',2);
    for (const [i,g] of games.entries()) {
      for (let t=0;t<g.tick;t+=60/fps) await shot(i,t);
      await shot(i,g.tick,'',1);
      await shot(i,g.tick,i?'end':'interval',i?4:3);
    }
    ff.stdin.end();
    const status = await done;
    if (failure) throw failure;
    if (status!==0) throw Error('FFmpeg 编码失败');
  } finally {
    if (ff.exitCode===null) ff.kill();
    await done;
  }
}

async function render(directory) {
  const data = load(directory);
  const dir = fs.mkdtempSync(path.join(directory,'.render-'));
  try {
    const code = viewerCode();
    const html = path.join(dir,'replay.html');
    fs.writeFileSync(html,replay(data,code));
    const film = await recording(data,code);
    fs.writeFileSync(path.join(dir,'preview.png'),film.canvas.toBuffer('image/png'));
    await encode(film,dir,data.games);
    for (const file of ['replay.html','preview.png','match.mp4'])
      fs.renameSync(path.join(dir,file),path.join(directory,file));
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
module.exports = {render,chromiumPath,load,viewerTemplate,replay,recording,viewerCode};
