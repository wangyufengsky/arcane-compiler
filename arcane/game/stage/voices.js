// 一条事件时间线供画面、出招音效、配音和录像共用。跳转时只重画，不补播历史声音。
function makeVoices(){
  const bank=/* voicebank */null,live=new Set();
  const {selectSounds}=require('./effects.cjs');
  let context,ready,buffers,enabled=false,last=null,previous=-1,limits={};
  function has(hero,title){
    return hero.ai==='astra'&&Object.hasOwn(bank[1].clips,title);
  }
  function stop(){
    for(const source of live)source.stop();
    live.clear();limits={};
  }
  async function enable(on,audio){
    if(!on){enabled=false;stop();return}
    context??=audio||new AudioContext();
    await context.resume();
    ready??=Promise.all(bank.map(b=>{
      const bytes=Uint8Array.from(atob(b.mp3),ch=>ch.charCodeAt(0));
      return context.decodeAudioData(bytes.buffer);
    }));
    buffers=await ready;enabled=true;
  }
  function play(name,speech=true){
    const i=speech?1:0;
    if(!enabled||!Object.hasOwn(bank[i].clips,name))return;
    const src=context.createBufferSource(),gain=context.createGain();
    src.buffer=buffers[i];gain.gain.value=speech ? .82 : .34;
    src.connect(gain);gain.connect(context.destination);
    src.onended=()=>{src.disconnect();gain.disconnect();live.delete(src)};
    live.add(src);
    const [start,length]=bank[i].clips[name];
    src.start(0,start,length);
  }
  function sync(cast,plan,t,playing){
    if(last!==plan||t<previous){previous=-1;last=plan;limits={}}
    const from=Math.max(previous,t-12);previous=t;
    if(!playing||!enabled)return;
    for(const e of selectSounds(plan.sounds(from,t,cast),bank,limits))play(e.sample,!!e.speech);
  }
  function dispose(){
    enabled=false;stop();
    if(context&&context.state!=='closed')context.close();
  }
  return {enable,has,sync,stop,play,dispose};
}
