// 世界坐标与绘图共用这张地图。向外扩张，保持开局双方相距 38 格。
'use strict';
const width=76,height=76,center=Object.freeze({x:width/2,y:height/2});
const bounds={left:0,right:width,top:0,bottom:height};
const spawns=[-19,19].map(dx=>({x:center.x+dx,y:center.y}));
const outcrops=[];
for(const sign of [-1,1]){
  for(const dx of [-14,14])outcrops.push({x:center.x+dx,y:center.y+sign*7,energy:50});
  outcrops.push({x:center.x,y:center.y+sign*10,energy:40});
}
// 外圈双柱互为掩体，中间和左右出生走廊保持畅通。
for(const sx of [-1,1])for(const sy of [-1,1]){
  for(const [dx,dy] of [[20,16],[16,19]])
    outcrops.push({x:center.x+sx*dx,y:center.y+sy*dy,energy:60});
}
function clampPoint(x,y,r=1.1){
  return {x:Math.max(bounds.left+r,Math.min(bounds.right-r,x)),
    y:Math.max(bounds.top+r,Math.min(bounds.bottom-r,y))};
}
// 点按移动时看前方第一块挡路的岩石，沿它的切线绕行。
// 每次决策都从当前场面估算方向，碎石、被推走的岩石不用另外更新寻路图。
function steer(self,to,rocks){
  const dx=to.x-self.x,dy=to.y-self.y,d=Math.hypot(dx,dy);
  const closing=(dx*self.vx+dy*self.vy)/(d||1);
  if(d<.4 || d<closing/5+.2)return null;
  const ux=dx/d,uy=dy/d;
  let nearest=d,way={x:ux,y:uy};
  for(const o of rocks){
    if(o.bridge)continue;
    const x=o.x-self.x,y=o.y-self.y;
    const ahead=x*ux+y*uy,across=ux*y-uy*x;
    const radius=o.r+self.r+.22;
    if(ahead<=0||Math.abs(across)>=radius)continue;
    const enter=ahead-Math.sqrt(radius**2-across**2);
    if(enter>=nearest)continue;
    nearest=enter;
    const side=across>0?-1:1;
    const angle=Math.atan2(y,x)+side*Math.asin(Math.min(1,radius/Math.hypot(x,y)));
    way={x:Math.cos(angle),y:Math.sin(angle)};
  }
  return way;
}
module.exports={steer,width,height,center,bounds:Object.freeze(bounds),spawns,outcrops,clampPoint};
