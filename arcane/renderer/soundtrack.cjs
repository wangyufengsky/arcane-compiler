// 把游戏中已有的录音按切入时间剪接到 MP4。没有声音事件的录像仍为静音。
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {sounds}=require('../game/stage/assets.cjs');
const {direction,selectSounds}=require('../game/stage/effects.cjs');
const sampleRate=24000;

function editList(data,fps){
  const tracks=[];
  let frames=2*fps;
  for(const [i,game] of data.games.entries()){
    const cast=data.meta.games[i].order.map(key=>data.meta.players[key]);
    const plan=direction(game,cast.map(p=>p.effects||{}));
    const events=selectSounds(plan.sounds(-1,game.tick,cast),sounds);
    for(const e of events){
      const n=e.speech?1:0,[from,len]=sounds[n].clips[e.sample];
      const frame=frames+Math.ceil(e.tick*fps/60);
      tracks.push({n,offset:Math.round(frame*sampleRate/fps),from:Math.round(from*sampleRate),
        count:Math.round(len*sampleRate),gain:n?.82:.34});
    }
    frames+=Math.ceil(game.tick*fps/60)+(i?5:4)*fps;
  }
  return {tracks,samples:Math.round(frames*sampleRate/fps)};
}
function soundtrack(data,fps,dir){
  const {tracks,samples}=editList(data,fps);
  if(!tracks.length)return null;
  const source=sounds.map(({file})=>execFileSync(process.env.ARCANE_FFMPEG||'ffmpeg',
    ['-nostdin','-loglevel','error','-i',file,'-ac','1','-ar',String(sampleRate),'-f','s16le','pipe:1'],
    {maxBuffer:4*1024*1024}));
  const out=Buffer.alloc(samples*2);
  for(const {n,offset,from,count,gain} of tracks){
    for(let j=0;j<count&&j+offset<samples;j++){
      const at=(offset+j)*2,level=out.readInt16LE(at)+Math.round(source[n].readInt16LE((from+j)*2)*gain);
      out.writeInt16LE(Math.max(-32768,Math.min(32767,level)),at);
    }
  }
  const file=path.join(dir,'calls.pcm');
  fs.writeFileSync(file,out);
  return ['-f','s16le','-ar',String(sampleRate),'-ac','1','-i',file,'-c:a','aac','-b:a','96k'];
}
module.exports={soundtrack,editList};
