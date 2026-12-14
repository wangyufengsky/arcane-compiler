// 小型、确定性的招式程序。渲染只读逐步结算结果，不决定命中或费用。
'use strict';
const {role,createOrb}=require('../analysis/magic-tools.cjs');
const {fly}=require('../analysis/flight.cjs');
const {terrain,heat,coverage}=require('../analysis/terrain.cjs');
const {programs,stepTogether}=require('../analysis/programs.cjs');
const {shareOf,fused}=require('../analysis/shares.cjs');
const {HZ,DT,motion}=ArcaneWorld;
const spells=[
  {id:'ring',name:'焰环牢笼',amount:5,gap:21,focus:264,info:'火球绕行一周，沿途点燃地面。试着缩短间隔，让火焰在合围前耗尽。'},
  {id:'chain',name:'五连焰爆',amount:10,gap:42,focus:195,info:'火球匀速穿过庭院，连续释放五次。增大间隔，火区就会离得更远。'},
  {id:'road',name:'火焰之路',amount:1,gap:6,focus:265,info:'每次只释放一点能量，铺出一条火路。烬羽离开火区后会立即停止掉血。'},
  {id:'slide',name:'冰雪滑道',amount:1,gap:6,focus:268,info:'冰球铺出低摩擦的路。烬羽松开方向后还会滑行，白色影子标出普通路面的刹停位置。'},
  {id:'mine',name:'感应地雷',amount:50,gap:12,focus:248,info:'火球到达庭院中央后用反向推力刹停，等烬羽靠近才释放。'},
  {id:'blast',name:'炎爆术',amount:50,gap:9,focus:200,info:'抵达目标再释放。减少单次用量，同一颗球就能在后方继续铺火。'},
  {id:'clash',name:'冰火消融',amount:50,gap:90,focus:221,info:'地火先落地，冰面随后覆盖。在交叠处按剩余能量抵消，未重叠的部分继续生效。'},
  {id:'share',name:'双星争焰',amount:30,gap:99,focus:225,info:'星弦投入 30，烬羽投入 20。两球融合后星弦先释放，余下的球保持速度，烬羽再释放自己的 20 点。'}
];
const TRIGGER=12, Y=13.6;
const aim=(host,source,velocity,self)=>{
  const dx=velocity[0]-self.vx,dy=velocity[1]-self.vy;
  const impulse=Math.round(Math.hypot(dx,dy)*self.mass);
  return impulse?{target:host,source,direction:[dx,dy],impulse}:null;
};
function simulate(id,amount,gap){
  const preset=spells.find(s=>s.id===id);
  if(!preset) throw Error('未知招式');
  amount=amount??preset.amount;
  gap=gap??preset.gap;
  if(!Number.isSafeInteger(amount) || amount<1 || amount>(id==='share'?30:50) ||
     !Number.isSafeInteger(gap) || gap<3 || gap>150 || gap%3) throw Error('释放参数无效');
  const share=id==='share', clash=id==='clash', road=id==='road'||id==='slide';
  const actor=x=>Object.assign(role(),{x,y:Y,hp:100,energy:400});
  const a=actor(11), b=actor(share||clash?49:id==='ring'?37:id==='mine'||road?44:40);
  const orb=createOrb(id==='slide'?'ice':'fire',a,share?30:50);
  const other=share||clash?createOrb(share?'fire':'ice',b,share?20:50):null;
  const left={a,orb},right=other?{b,other}:{b};
  const p=programs(left,right),q=programs(right,left);
  let balls=other?[orb,other]:[orb],fields=[],zones=[],events=[],frames=[],burned=0,cancelled=0;
  let baseline={...b};
  const maxTick=road?480:420;
  // 两侧各自运行 20 Hz，自主程序只看本步的公开状态和自己的记忆。
  function program(side){
    return ({tick,world,self,host,local,myShares})=>{
      const t=tick-TRIGGER, requests=[];
      const steer=(vx,vy=0)=>{
        const req=aim(host,side,[vx,vy],self);
        if(req) requests.push(req);
      };
      const emit=n=>{
        const available=myShares[host]??self.energy;
        if(available>0) requests.push({type:'release',target:host,amount:Math.min(n,available)});
      };
      if(t<0) return;
      if(share){
        if(!t) steer(side==='a'?12:-8);
        if(tick===(side==='a'?159:159+gap)) emit(side==='a'?amount:20);
      } else if(clash){
        const elapsed=t-(side==='b'?gap:0);
        if(elapsed===0) steer(side==='a'?10:-10);
        if(elapsed===(side==='a'?114:108)) emit(amount);
      } else {
        if(!t) steer(id==='ring'?15:road?7:10);
        if(id==='ring' && tick>=93){
          const theta=(tick-93+3)*Math.PI*2/210;
          // 每三步预瞄下一个圆周点。转向也必须用角色 MP 支付冲量和传输损耗。
          steer((37-5.75*Math.cos(theta)-self.x)*20,(Y-5.75*Math.sin(theta)-self.y)*20);
        }
        if(id==='mine' && t===120) steer(0);
        if(id==='mine' && t>=120 && Math.hypot(world.b.x-self.x,world.b.y-self.y)<=2.6) local.triggered=true;
        const first=id==='ring'?93:road?33:id==='chain'?60:id==='blast'?186:Infinity;
        if(tick>=first || local.triggered){
          if(local.next==null || tick>=local.next){
            emit(amount);
            local.next=tick+gap;
          }
        }
        if(id!=='ring' && self.x>=51 && self.vx>0) steer(0);
      }
      return requests;
    };
  }
  p.attach('orb',program('a'),20);
  if(other) q.attach('other',program('b'),20);
  function input(tick){
    if(road && tick>=72 && tick<240) return {x:-1,y:0};
    if(id==='mine' && tick>=60 && tick<275) return {x:-1,y:0};
    if(id==='ring' && tick>=294 && tick<407) return {x:1,y:0};
    if(id==='chain' && tick>=189 && tick<270) return {x:-1,y:0};
    return {x:0,y:0};
  }
  for(let tick=0;tick<=maxTick;tick++){
    const actions=stepTogether(p,q);
    for(const [side,log] of actions.entries()) for(const event of log){
      if(event.error) throw Error(id+' @ '+tick+' '+event.error);
      if(!event.field) continue;
      fields.push(event.field);
      events.push({tick,side,kind:event.field.kind,amount:event.field.energy});
      burned+=event.field.energy;
      // 混合试验仅有一火一冰，同类多点按独立能量与寿命计。
      zones=clash?[terrain(...fields)]:fields.map(f=>terrain(f));
    }
    const move=input(tick);
    const ice=zones.some(z=>coverage(b,b,tick,z.ice,z.fire)>0);
    const under=ice?[{kind:'inertia',x:b.x,y:b.y,r:1,power:4},{kind:'friction',x:b.x,y:b.y,r:1,power:0.25}]:[];
    const next=motion(b,under,move,4);
    const damage=zones.reduce((sum,z)=>sum+heat(b,next,tick,z),0);
    const live=balls.filter(o=>o.energy>0);
    frames.push({
      tick,actors:[{...a},{...b}],ice,damage,baseline:baseline.x,
      orbs:live.map(o=>({...o,merged:fused(o),portion:share?[shareOf(o,'a'),shareOf(o,'b')]:null})),
      zones,energy:live.reduce((s,o)=>s+o.energy,0),released:burned,cancelled,
      count:events.length,spent:400-a.energy
    });
    Object.assign(b,next);
    b.hp=Math.max(0,b.hp-damage);
    baseline=motion(baseline,[],move,4);
    const {contacts,survivors}=fly(live,DT);
    for(const e of contacts) if(e.type==='cancel') cancelled+=2*e.each;
    balls=survivors;
  }
  return {frames,events,maxTick,initial:clash?100:50};
}
module.exports={spells,simulate};
