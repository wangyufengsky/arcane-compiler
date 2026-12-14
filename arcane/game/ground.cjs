// 一格按 4×4 个小块处理部分交叠。每片地形单位面积能量相同，
// 按剩余能量相消。每个小块记下各层何时失效，回看旧帧不会被新火覆盖。
'use strict';
const Q=4;
const key=(x,y)=>y*512+x;
function ground({hotTicks=0,hotRate=1,damageMultiplier=1}={}){
  // 以平稳期每步的消耗为单位。冰火共享曲线，处在不同阶段时不能直接减时长。
  const left=(row,t)=>row.end-t+(hotRate-1)*Math.max(0,Math.min(row.end,row.z.start+hotTicks)-t);
  function until(z,t,energy){
    const early=Math.max(0,z.start+hotTicks-t);
    return t+Math.min(early,energy/hotRate)+Math.max(0,energy-early*hotRate);
  }
  const cells=new Map(), fields=[];
  // 每层保留格子引用。只在被抵消时重算实际结束时间，观察与伤害在最后一格消失时一起停止。
  const layers=new WeakMap();
  function refresh(z){
    let end=z.start;
    for(const row of layers.get(z))end=Math.max(row.end,end);
    z.until=end;
  }
  function lay(field,side){
    const z={...field,side,end:field.start+field.duration*60,cuts:[],tiles:0};
    const tick=z.start, touched=new Set([z]);
    z.units=left({z,end:z.end},tick);
    layers.set(z,[]);
    for(let y=Math.floor((z.y-z.r)*Q);y<=(z.y+z.r)*Q;y++){
      for(let x=Math.floor((z.x-z.r)*Q);x<=(z.x+z.r)*Q;x++){
        if(Math.hypot((x+.5)/Q-z.x,(y+.5)/Q-z.y)>z.r &&
          (x!==Math.floor(z.x*Q) || y!==Math.floor(z.y*Q)))continue;
        z.tiles++;
        const id=key(x,y),existing=(cells.get(id)||[]).filter(row=>row.end>tick);
        const next={z,end:z.end,id};
        layers.get(z).push(next);
        for(const row of existing){
          if(row.z.kind===z.kind || next.end<=tick)continue;
          const old=left(row,tick), fresh=left(next,tick);
          row.end=until(row.z,tick,Math.max(0,old-fresh));
          next.end=until(z,tick,Math.max(0,fresh-old));
          touched.add(row.z);
          row.z.cuts.push({x,y,end:row.end});
        }
        if(next.end!==z.end)z.cuts.push({x,y,end:next.end});
        if(next.end>tick)existing.push(next);
        cells.set(id,existing);
      }
    }
    for(const field of touched)refresh(field);
    fields.push(z);
    return z;
  }
  function rowsAt(pos,tick){
    const rows=cells.get(key(Math.floor(pos.x*Q),Math.floor(pos.y*Q)))||[];
    return rows.filter(row=>row.z.start<=tick&&row.end>tick);
  }
  function at(pos,tick){
    return rowsAt(pos,tick).map(row=>row.z);
  }
  // 同一片地火每步的损耗只结算一次。多人同时站入时均分。
  function apply(actors,tick){
    const hits=new Map();
    for(const actor of actors)for(const row of rowsAt(actor,tick)){
      const {z}=row;
      if(z.kind!=='fire')continue;
      if(!hits.has(z))hits.set(z,[]);
      hits.get(z).push({actor,end:row.end});
    }
    for(const [z,people] of hits){
      const rate=tick-z.start<hotTicks?hotRate:1;
      for(const {actor:p,end} of people){
        const amount=damageMultiplier*z.energy*rate*Math.min(1,end-tick)/(z.units*people.length);
        p.hp=Math.max(0,p.hp-amount);
        p.hit=true;
      }
    }
  }
  function iceSnapshot(tick){
    const frozen=new Set();
    for(const z of fields){
      if(z.kind!=='ice'||z.start>tick||z.until<=tick)continue;
      for(const row of layers.get(z))if(row.end>tick)frozen.add(row.id);
    }
    return (x,y)=>frozen.has(key(Math.floor(x*Q),Math.floor(y*Q)));
  }
  return {lay,apply,at,iceSnapshot,active:tick=>fields.filter(f=>f.start<=tick&&f.until>tick)};
}
module.exports={ground};
