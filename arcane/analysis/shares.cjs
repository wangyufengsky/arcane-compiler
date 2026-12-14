// 只在裁判侧保存归属。金额内部以 0.1 为一单位，球的 energy 仍是唯一的总量。
'use strict';
const owners=new WeakMap();
const weights=new WeakMap();
const fused=orb=>weights.has(orb);

function setOwner(orb,owner){
  if(fused(orb)) return;
  if(owners.has(orb) && owners.get(orb)!==owner) throw Error('初始球归属冲突');
  owners.set(orb,owner);
}

// 相消和撞石只减少总量。沿用上次融合或主动付款后的比例，避免多次小额损耗累积舍入误差。
function balances(orb){
  const total=Math.round(orb.energy*10);
  if(!fused(orb)) return new Map([[owners.get(orb)??null,total]]);
  const parts=weights.get(orb);
  if(!total) return new Map();
  const base=[...parts.values()].reduce((n,v)=>n+v,0);
  if(base===total) return new Map(parts);
  const rows=[...parts].map(([id,value])=>({
    id,amount:Math.floor(value*total/base),remainder:value*total%base
  }));
  // 先取整数，再按最大余数分配余下的十分位。同余数用固定的选手 ID 顺序。
  rows.sort((a,b)=>{
    if(a.remainder!==b.remainder) return b.remainder-a.remainder;
    const x=a.id??'', y=b.id??'';
    return x<y?-1:x>y?1:0;
  });
  const extra=total-rows.reduce((n,row)=>n+row.amount,0);
  return new Map(rows.map(({id,amount},i)=>[id,amount+(i<extra?1:0)]));
}

function mergeShares(out,a,b){
  const parts=balances(a);
  for(const [id,value] of balances(b)) parts.set(id,(parts.get(id)??0)+value);
  weights.set(out,parts);
}

function shareOf(orb,owner){
  return (balances(orb).get(owner)??0)/10;
}

function debit(source,tenths,owner){
  if(!Number.isSafeInteger(tenths) || tenths<0) throw Error('无效费用');
  if(owner!=null && owners.has(source) && owners.get(source)!==owner) throw Error('不能扣取对手的能量');
  const total=Math.round(source.energy*10);
  if(fused(source)){
    const parts=balances(source);
    const available=parts.get(owner)??0;
    if(owner==null || tenths>available) throw Error('己方份额不足');
    parts.set(owner,available-tenths);
    weights.set(source,parts);
  } else if(tenths>total) throw Error('余额不足');
  source.energy=(total-tenths)/10;
}

module.exports={setOwner,fused,mergeShares,shareOf,debit};
