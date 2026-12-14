// 按裁判物体 ID 而非同名技能统计命中。同一石块可以连续接触，造物数与接触次数分别统计。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const summary=require('./results/results.json');
const report=summary.games.map(({order,official,tick},idx)=>{
 const n=idx+1,game=require('./results/game-'+n+'.json'),trace=require('./results/trace-'+n+'.json');
 const {impacts}=require('./results/contacts-'+n+'.json');
 const casts=trace.filter(e=>e.request.type==='create');
 const byID=Object.fromEntries(casts.map(e=>[e.result.createdId,e]));
 const side=e=>e.side==='blue'?0:1;
 const round=x=>+x.toFixed(6),sum=(rows,key)=>round(rows.reduce((s,x)=>s+x[key],0));
 const {frames}=game;
 assert(!trace.some(e=>e.request.type==='exchange'||e.error));
 assert.equal(frames.length,tick+1);
 const sides=order.map((id,s)=>{
   const me=frames.at(-1).stats[s];
   const hits=impacts.filter(h=>h.side===s),dmg=sum(hits,'loss');
   const time=frames.slice(1);
   const attacks=casts.filter(e=>side(e)===s&&['双蚀','折跃瞬陨'].includes(e.request.label));
   const stones=attacks.map(e=>{
     const id=e.result.createdId,at=e.tick+1,host=byID[e.host];
     const hits=impacts.filter(h=>h.id===id&&h.side!==s);
     const thrust=trace.find(t=>t.tick===e.tick&&t.request.type==='push'&&
       (t.host===id||t.host===e.host&&t.request.target===e.request.as)&&side(t)===s);
     assert(thrust);
     const b=frames[e.tick].actors[1-s],r=1.25*Math.sqrt(e.request.energy/20);
     const gap=round(Math.hypot(b.x-thrust.target[0],b.y-thrust.target[1])-b.r-r);
     return {id,at,host:host?.request.label||e.host,delay:host?e.tick-host.tick:null,gap,
       energy:e.request.energy,hit:hits[0]?.tick??null,damage:sum(hits,'loss')};
   });
   const contacts=hits.filter(h=>side(byID[h.id])===s).map(h=>{
     const birth=byID[h.id].tick+1;
     const pushed=trace.filter(e=>e.tick+1>=birth&&e.tick+1<=h.tick&&side(e)!==s&&e.request.type==='push'&&e.request.target===h.id);
     return {id:h.id,label:h.label,birth,end:h.tick,loss:h.loss,push:pushed.map(e=>e.tick+1)};
   });
   const successful=stones.filter(x=>x.hit!==null);
   const gap=stones.length?[Math.min(...stones.map(x=>x.gap)),Math.max(...stones.map(x=>x.gap))]:null;
   return {id,atEnd:frames.at(-1).actors[s].hp,mp:frames.at(-1).actors[s].energy,
      spent:round(me.mpSpent),failed:me.failed,peak:Math.max(...time.map(f=>f.stats[s].used)),
      full:time.filter(f=>f.actors[s].energy===f.actors[s].maxMP).length,
      lost:{rock:dmg,fire:round(me.received-me.lava-dmg),lava:me.lava},
      stone:{created:stones.length,connect:successful.length,immediate:stones.filter(x=>x.at===x.hit).length,
        contacts:impacts.filter(h=>h.side!==s&&stones.some(x=>x.id===h.id)).length,gap,
        damage:sum(stones,'damage'),hosts:Object.fromEntries(Object.entries(Object.groupBy(stones,x=>x.host)).map(([k,l])=>[k,l.length]))},
      contacts,stones};
 });
 return {n,official,tick,seconds:round(tick/60),radius:frames.at(-1).stage.radius,sides};
});
for(const r of report){
 console.log(r.n,...r.sides.map(s=>[s.id,s.stone.created,s.stone.connect,s.stone.immediate,s.stone.damage,(s.stone.gap||[]).join('..'),s.lost.fire,s.full].join('/')));
}
fs.writeFileSync(__dirname+'/results/stats.json',JSON.stringify(report,null,2)+'\n');
