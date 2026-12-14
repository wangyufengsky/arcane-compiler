// 晴空庭院瞬发价格，金额均以 0.1 MP 为单位。先算距离损耗，再统一调价。
'use strict';
const {quote}=require('../analysis/magic-tools.cjs');
const {manaMultiplier}=require('./balance.cjs');
function price(payer,caster,local){
  const base=quote(payer,caster,local);
  return {total:Math.ceil(base.total*manaMultiplier),loss:Math.ceil(base.loss*manaMultiplier)};
}
module.exports={price};
