'use strict';
// 场地平面使用斜俯视正交投影。演员和粒子另有竖直方向的高度。
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const mix=(a,b,k)=>a+(b-a)*k;
const sample=(a,b,k)=>b&&k?{...a,x:mix(a.x,b.x,k),y:mix(a.y,b.y,k)}:a;
function stateAt(game,index,alpha){
  const a=game.frames[index],b=game.frames[index+1];
  if(!alpha||!b)return a;
  const interpolate=key=>a[key].map(p=>sample(p,b[key].find(q=>q.visualId===p.visualId),alpha));
  return {...a,actors:a.actors.map((p,i)=>sample(p,b.actors[i],alpha)),tick:index+alpha,
    orbs:interpolate('orbs'),rocks:interpolate('rocks')};
}
function camera(game,f,W,H,follow=true,sampleShot=false){
  const ratio=W/H,tilt=clamp(1.3/ratio,.61,.94);
  const fit=Math.min(W/78,H/(80*tilt));
  let x=38,y=38,scale=Math.min(W/82,H/(76*tilt+13));
  if(sampleShot){
    scale=Math.min(W/45,H/19);
    y=36.2;
  }else if(follow){
    // 用已结算的轨迹求构图，不保存镜头速度。倒放、拖动和逐帧录像均可直接定位。
    let sx=0,sy=0,weight=0,size=0;
    const index=Math.floor(f.tick),blend=f.tick-index;
    for(let i=0;i<=48;i+=4){
      const prev=game.frames[Math.max(0,index-i)];
      const next=game.frames[Math.max(0,index-i+1)]||prev;
      const [a,b]=i?prev.actors.map((p,j)=>sample(p,next.actors[j],index>=i?blend:0)):f.actors;
      const k=1-i/52,d=Math.hypot(a.x-b.x,a.y-b.y);
      const radius=mix(34,prev.stage.radius,clamp(prev.tick/100,0,1));
      const move=clamp(1.03-radius/74-d*.006,.23,.84);
      sx+=mix(38,(a.x+b.x)/2,move)*k;
      sy+=mix(38,(a.y+b.y)/2,move)*k;
      size+=clamp(27+radius*.75+d*.44,31,71)*k;weight+=k;
    }
    x=sx/weight;y=sy/weight;
    const limitX=Math.max(...f.actors.map(p=>Math.abs(p.x-x)));
    const limitY=Math.max(...f.actors.map(p=>Math.abs(p.y-y)));
    scale=Math.min(fit*80/(size/weight),W*.48/(limitX+5.1),H*.435/(tilt*limitY+8.5),fit*2.55);
  }
  const dx=W/2-x*scale,dy=(follow||sampleShot?H*.535:H/2+3*scale)-y*scale*tilt;
  const project=(p,z=0)=>({x:dx+p.x*scale,y:dy+p.y*scale*tilt-z*scale});
  const world=(u,v)=>({x:(u-dx)/scale,y:(v-dy)/(scale*tilt)});
  return {W,H,scale,tilt,dx,dy,project,world,zoom:scale/fit};
}
module.exports={camera,stateAt};
