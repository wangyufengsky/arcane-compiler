// 资源键与选手身份分开。正式赛的登记代号优先，练习时可在 bot.cjs 声明 ai。
'use strict';
const list=[
  ['astra','Astra','GPT','#45edbf',['星弦','晷羽','GPT Astra','GPT-6.2 Astra','GPT-6.3 Astra','GPT','OpenAI']],
  ['opus','Opus','Claude','#ff922f',['烬羽','星棘','Claude Opus','Claude Opus 5.5','Claude Opus 5.6','Claude']],
  ['gemini','Neon','Gemini','#ff69ce',['折跃星陨','Carbon','Gemini 4 Neon','Gemini 4 Carbon','大 Gemini']],
  ['deepseek','DSF','DeepSeek','#4aa9ff',['潮汐折跃师','DeepSeek DSF','DeepSeek V4.1 Flash']],
  ['sol','Sol','GPT','#a4f5cf',['日珥','GPT Sol','GPT-6.2 Sol']],
  ['gemini_s','氢','Gemini','#bbb0ff',['氢曜','Hydrogen','Gemini 4 Hydrogen','Gemini 4 氢','小 Gemini','Gemini 小']],
  ['fable','Fable','Claude','#e55749',['Claude Fable','Claude Fable 5.2']],
  ['grok','Grok','xAI','#ffd053',['xAI','Grok 4.7']],
  ['glm','GLM','智谱','#8eb4ed',['智谱','智谱清言','GLM 5.3']],
  ['kimi','Kimi','月之暗面','#b3caff',['月之暗面','Kimi K3.1 Pro']],
  ['qwen','千问','Qwen','#ad84ff',['通义千问','Qwen4-Max','千问 Qwen4-Max']],
  ['mimo','MiMo','小米','#ffab46',['小米','小米 MiMo','MiMo V2.6 Pro']],
  ['doubao','豆包','字节跳动','#ff7478',['Doubao Seed Evolving','豆包 Seed-Evolving']]
];
const norm=s=>typeof s==='string'&&s.length<=80?s.normalize('NFKC').toLowerCase().replace(/[\s._·-]/g,''):'';
const keys=new Map();
const cast=list.map(([id,name,family,gem,aliases],tile)=>{
  for(const alias of [id,name,...aliases])keys.set(norm(alias),id);
  return {id,ai:id,name,family,gem,tile};
});
const byId=new Map(cast.map(h=>[h.id,h]));
const previous=['星弦','烬羽','晷羽','折跃星陨','日珥','潮汐折跃师','氢曜','星棘'];
const identify=value=>keys.get(norm(value));
const declared=entry=>identify(Object.getOwnPropertyDescriptor(entry,'ai')?.value);
function resolve(player){
  return identify(player?.label)||identify(player?.ai)||identify(player?.name);
}
function pick(player,seat){
  return byId.get(resolve(player))||{...cast[seat],ai:undefined};
}
function saved(id,seat,report=false){
  const old=Number.isInteger(id)&&previous[id];
  const h=byId.get(identify(old||id))||cast[seat];
  return old&&report?{...h,name:old,legacy:id}:h;
}
module.exports={cast,identify,declared,resolve,pick,saved};
