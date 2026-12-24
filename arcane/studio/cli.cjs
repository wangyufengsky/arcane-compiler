'use strict';
const fs=require('node:fs'),path=require('node:path');
const {ticket,produce,safeId}=require('./producer.cjs');
const {entrants,hash}=require('./contest.cjs');
const home=__dirname;
const read=file=>{
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||!stat.size||stat.size>2*1024*1024)throw Error('请提供 2 MiB 以内的非空普通 Bot 文件');
  return fs.readFileSync(file,'utf8');
};
function submissions(folder,age=3000,league=false){
  const entries=fs.readdirSync(folder,{withFileTypes:true});
  const files=new Map();
  for(const item of entries){
    const leaf=item.name.toLowerCase(),full=path.join(folder,item.name);
    const tag=leaf.replace(/\.cjs$/,'');
    if(!entrants.has(tag)&&tag!=='a'&&tag!=='b')continue;
    if(item.isSymbolicLink())throw Error('收件目录不接受符号链接');
    const target=item.isDirectory()&&!leaf.endsWith('.cjs')?path.join(full,'bot.cjs'):
      item.isFile()&&leaf.endsWith('.cjs')?full:null;
    if(!target||!fs.existsSync(target))continue;
    if(files.has(tag))throw Error('同一选手存在多份交卷');
    files.set(tag,target);
  }
  const teams=[...entrants.keys()].filter(k=>files.has(k));
  const official=teams.length>0;
  const order=official?teams:['a','b'];
  const count=league?entrants.size:2;
  if(files.size>count||[...files.keys()].some(k=>league?!entrants.has(k):!order.includes(k)))throw Error('请勿混合不同组的交卷');
  if(files.size!==count)return null;
  const paths=order.map(k=>files.get(k));
  const before=paths.map(p=>fs.lstatSync(p));
  // macOS 文件时间的精度高于 Date.now()。age=0 明确跳过等待。
  if(age>0&&before.some(s=>Date.now()-s.mtimeMs<age))return null;
  const sources=paths.map(read);
  if(paths.some((p,i)=>fs.lstatSync(p).ctimeMs!==before[i].ctimeMs))return null;
  return {sources,official,teams:official?teams:undefined};
}
function collect(folder,age){
  const players=submissions(folder,age);
  return players&&ticket({id:path.basename(folder),...players});
}
function roundRobin(folder,age){
  const players=submissions(folder,age,true);
  if(!players)return [];
  const {teams,sources}=players,jobs=[];
  // 把整轮所有交卷纳入每一对的摘要，防止中途换稿后与已完成的对局混算。
  const lineup=hash(JSON.stringify(sources.map(hash)));
  for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++){
    const pair=[teams[i],teams[j]];
    const id=path.basename(folder)+'-'+pair.map(k=>entrants.get(k).tag).join('-');
    jobs.push(ticket({id,official:true,teams:pair,sources:[sources[i],sources[j]],lineup}));
  }
  return jobs;
}
function scan({inbox=path.join(home,'inbox'),age,...options}){
  fs.mkdirSync(inbox,{recursive:true});
  const results=[];
  for(const item of fs.readdirSync(inbox,{withFileTypes:true})){
    if(!item.isDirectory()||item.name.startsWith('.'))continue;
    const id=item.name;
    try{
      safeId(id);
      const folder=path.join(inbox,id);
      // 仅显式选择循环赛的文件夹会展开赛程。普通双人目录仍拒绝第三份交卷。
      const jobs=id.endsWith('-循环赛')?roundRobin(folder,age):[collect(folder,age)].filter(Boolean);
      if(!jobs.length)results.push({id,status:'waiting'});
      for(const job of jobs){
        const result=produce(job,options);
        results.push(result);
        if(result.status==='blocked'||result.status==='busy')break;
      }
    }catch(err){results.push({id,status:'error',error:err.message})}
  }
  return results;
}
function main(args){
  const flags=args.filter(s=>s.startsWith('--')),paths=args.filter(s=>!s.startsWith('--'));
  const demo=flags.includes('--demo'),watch=flags.includes('--watch'),official=flags.includes('--rematch');
  if(flags.some(s=>!['--demo','--rematch','--watch','--retry'].includes(s))||
    (paths.length&&paths.length!==2)||(watch&&(demo||paths.length))||(demo&&(official||paths.length))||
    (official&&!paths.length))throw Error('用法 npm run studio -- [--rematch] [甲.cjs 乙.cjs] 或 npm run studio:watch / studio:demo');
  const options={out:path.join(home,'output'),retry:flags.includes('--retry')};
  if(demo||paths.length){
    const sources=demo?['starweaver','phoenix'].map(n=>read(path.join(home,'../workspace/examples',n+'.cjs'))):paths.map(read);
    const result=produce(ticket({sources,official,demo}),options);
    if(result.status==='blocked')throw Error(result.error+' · 修复后加 --retry');
    console.log(JSON.stringify(result));return;
  }
  const previous=new Map();
  function check(){
    const results=scan(options);
    for(const result of results){
      const text=JSON.stringify(result);
      if(previous.get(result.id)!==text)console.log(text);
      previous.set(result.id,text);
    }
    if(!watch&&results.some(r=>['error','blocked'].includes(r.status)))process.exitCode=1;
    options.retry=false;
  }
  check();
  if(watch)setInterval(check,3000);
}
if(require.main===module){
  try{main(process.argv.slice(2))}catch(err){console.error(err.message);process.exitCode=1}
}
module.exports={read,collect,scan,roundRobin};
