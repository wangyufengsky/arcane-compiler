'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {version:current,refereeFor,hash,play}=require('./contest.cjs');
const {report}=require('./report.cjs');
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');
const files=['match.mp4','replay.html','preview.png','REPORT.md','post.txt','feedback/a.txt','feedback/b.txt',
  'results/results.json','results/game-1.json','results/game-2.json','entries/a.cjs','entries/b.cjs'];

function render(dir,meta){
  const env={...process.env};
  delete env.ARCANE_RENDER_TEST; // 收件流程始终出正式帧率
  execFileSync(process.execPath,[path.resolve(__dirname,'../renderer/render.cjs'),dir],
    {env,stdio:'inherit',timeout:30*60*1000,killSignal:'SIGKILL'});
  const video=JSON.parse(execFileSync(process.env.ARCANE_FFPROBE||'ffprobe',
    ['-v','error','-select_streams','v:0','-show_entries','stream=width,height,codec_name,duration,avg_frame_rate,nb_frames',
      '-of','json',path.join(dir,'match.mp4')],{encoding:'utf8'})).streams[0];
  // 片头 2 秒、两次停帧各 1 秒、换边 3 秒、片尾 4 秒。每局独立向上取整。
  const frames=11*30+meta.games.reduce((s,g)=>s+Math.ceil(g.tick/2),0);
  if(!video||video.codec_name!=='h264'||video.width<1280||video.height<720||video.width*9!==video.height*16||
    video.avg_frame_rate!=='30/1'||!(Math.abs(Number(video.duration)-frames/30)<0.001)||Number(video.nb_frames)!==frames)
    throw Error('录像格式、帧率或时长校验失败');
  execFileSync(process.env.ARCANE_FFMPEG||'ffmpeg',
    ['-nostdin','-v','error','-xerror','-i',path.join(dir,'match.mp4'),'-f','null','-'],{timeout:120000});
  return video;
}
function lock(file){
  try{
    fs.writeFileSync(file,String(process.pid),{flag:'wx'});
  }catch(e){
    if(e.code!=='EEXIST')throw e;
    const pid=Number(fs.readFileSync(file,'utf8'));
    if(pid>0){
      try{process.kill(pid,0);return false}catch(err){if(err.code!=='ESRCH')return false}
    }else if(Date.now()-fs.statSync(file).mtimeMs<60000)return false;
    fs.unlinkSync(file);
    return lock(file);
  }
  return true;
}
function safeId(id){
  if(!/^[\p{L}\p{N}_-][\p{L}\p{N} ._-]{0,79}$/u.test(id)||Buffer.byteLength(id)>144)throw Error('场次名请使用中英文、数字、空格、点、横线或下划线');
  return id.normalize('NFC');
}
function ticket({id,sources,official=false,demo=false,teams=['neon','astra'],lineup}){
  const version=/^v?(\d+\.\d+\.\d+)(?:-|$)/.exec(id||'')?.[1]??current;
  const referee=refereeFor(version);
  // 保留原 Neon / Astra 复赛和普通对战的任务摘要，旧成片不重跑。
  const pairing=official && (teams[0]!=='neon'||teams[1]!=='astra')?teams:[];
  const digest=hash(JSON.stringify([version,referee,official,demo,...pairing,...(lineup?[lineup]:[]),...sources.map(hash)]));
  return {id:safeId(id||((demo?'示例赛':official?'复赛':'对战')+'-'+version+'-'+digest.slice(0,10))),
    digest,sources,official,demo,teams,version,referee};
}
// 同一场次只允许交付一对稿件。试跑和正式交卷的摘要不同。
function produce(job,{out,retry=false,encode=render,contest=play,log=console.log}){
  const {id,digest,sources,version,referee}=job;
  fs.mkdirSync(out,{recursive:true});
  const dest=path.join(out,id);
  const key=hash(id).slice(0,20);
  const work=path.join(out,'.work-'+key+'-'+digest.slice(0,16));
  const mutex=path.join(out,'.lock-'+key);
  const failure=path.join(work,'failure.json');
  const result=(status,extra={})=>({id,status,...extra});
  if(!lock(mutex))return result('busy');
  try{
    if(fs.existsSync(dest)){
      const manifest=path.join(dest,'complete.json');
      if(!fs.existsSync(manifest)||json(manifest).digest!==digest)
        throw Error('该场次已存在，换稿请使用新的场次目录');
      if(!files.every(f=>fs.existsSync(path.join(dest,f))))throw Error('已交付的成品有文件缺失，原目录已保留');
      return result('existing',{dir:dest});
    }
    if(fs.existsSync(failure)&&!retry)return result('blocked',{error:json(failure).error});
    const results=path.join(work,'results'),summary=path.join(results,'results.json');
    fs.mkdirSync(path.join(work,'entries'),{recursive:true});
    try{
      const input=['a','b'].map((k,i)=>{
        const file=path.join(work,'entries',k+'.cjs');
        if(!fs.existsSync(file))fs.writeFileSync(file,sources[i],{flag:'wx'});
        if(hash(fs.readFileSync(file))!==hash(sources[i]))throw Error('交卷快照校验失败');
        return file;
      });
      log(id+' · '+(fs.existsSync(summary)?'恢复已复验的比赛':'训练自检、换边对战和独立复验'));
      const meta=fs.existsSync(summary)?json(summary):contest(job,results,path.join(out,'.roster'));
      if(meta.referee!==referee||meta.version!==version||input.some((file,i)=>
        hash(fs.readFileSync(file))!==meta.players[i?'b':'a'].sha256))throw Error('裁判或交卷摘要不匹配');
      report(work,meta);
      log(id+' · 生成回放、封面和视频');
      const video=encode(work,meta);
      const outputs={};
      for(const name of files){
        const file=path.join(work,name);
        if(!fs.statSync(file).size)throw Error('空文件 '+name);
        outputs[name]=hash(fs.readFileSync(file));
      }
      write(path.join(work,'complete.json'),{id,version,digest,referee,created:new Date().toISOString(),video,outputs});
      if(fs.existsSync(failure))fs.unlinkSync(failure);
      fs.renameSync(work,dest);
      return result('done',{dir:dest,wins:meta.wins,draws:meta.draws});
    }catch(err){
      write(failure,{id,digest,error:err.message,time:new Date().toISOString()});
      throw err;
    }
  }finally{fs.unlinkSync(mutex)}
}
module.exports={ticket,produce,safeId,files};
