// 只给 0.1.2 的计价单元测试使用。没有接入比赛或选手包。
'use strict';
const {pay}=require('./magic-tools.cjs');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function teleport(target, to, source, caster=source, owner) {
  const charge=pay(source,caster,target,Math.ceil(target.mass * distance(target,to)),owner);
  target.x = to.x;
  target.y = to.y;
  return charge;
}

module.exports={teleport};
