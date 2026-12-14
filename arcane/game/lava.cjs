// 圆心距离是裁判、预警和绘图共用的唯一落地判据。世界边界始终是正方形。
'use strict';
const {bounds,center}=require('./map.cjs');
const lead=180, damage=.4, residual=.15;
const rings=Object.freeze([34,29,24,19,14,9].map((radius,stage)=>Object.freeze({
  at:stage?360+(stage-1)*300:0,stage,radius,center,
  safe:Object.freeze({...center,r:radius})
})));
const within=(circle,x,y)=>!!circle && Math.hypot(x-circle.x,y-circle.y)<=circle.r;
function phase(tick){
  const current=rings.findLast(r=>tick>=r.at);
  const next=rings[current.stage+1]??null;
  const notice=next && next.at-tick<=lead?Object.freeze({...next,remaining:next.at-tick}):null;
  // 最新沉没的环带可以临时铺路。更外侧是深浆。最终保留内庭，最后沉没的一圈也能架桥。
  const deepRadius=current.stage?rings[current.stage-1].radius:Infinity;
  return Object.freeze({...current,deepRadius,next,notice});
}
const molten=(stage,x,y)=>!within(stage.safe,x,y);
// 石心落入岩浆后变成可站立的石台，仍能与球、别的岩石接触。
function setBridge(stone,stage){
  stone.bridge=molten(stage,stone.x,stone.y);
  stone.bridgeRadius=stone.bridge?stone.r+.5:0;
}
function erode(stone){
  if(stone.bridge)stone.hp=Math.max(0,Math.round(stone.hp*10)-1)/10;
}
function surface(stage,x,y,ice,rocks){
  if(!(x>=bounds.left&&x<=bounds.right&&y>=bounds.top&&y<=bounds.bottom))
    return {kind:'outside',damage:0,deep:false};
  const flooded=molten(stage,x,y);
  const deep=Math.hypot(x-center.x,y-center.y)>stage.deepRadius;
  const bridge=flooded && rocks.some(o=>o.bridge && o.hp>0 && Math.hypot(o.x-x,o.y-y)<=o.bridgeRadius);
  const kind=bridge?'rock':ice?'ice':flooded?'lava':'land';
  return {kind,deep,damage:kind==='lava'?damage:deep?residual:0};
}
function observeMap(stage,rocks,ice){
  // 不把可变实体暴露给选手，保留旧的 at 也只能读到该帧的地表。
  const supports=rocks.filter(r=>r.bridge && r.hp>0).map(r=>({...r}));
  return Object.freeze({...stage,bounds,at:(x,y)=>surface(stage,x,y,ice(x,y),supports)});
}
module.exports={lead,damage,residual,rings,within,phase,molten,setBridge,erode,surface,observeMap};
