// 贴图只在入口加载。名字和技能名只走 Canvas 的文本接口。
async function stageArt(){
  const data=/* stills */[];
  return Promise.all(data.map(async url=>{
    const image=new Image();
    image.src=url;
    await image.decode();
    return image;
  }));
}
function makeCinema(images,terrain){
  const {path,gradient,seed,glow}=terrain;
  const team=['#4edfff','#ff9652'];
  function portrait(c,hero,x,y,w,h,flip=false,zoom=1,angle=0){
    const image=images[hero.id>>2],id=hero.id%4,tw=image.width/2,th=image.height/2;
    const sw=Math.min(tw-6,(th-6)*w/h)/zoom,sh=sw*h/w;
    const u=tw*(id%2)+Math.max(3,Math.min(tw-3-sw,tw*(.586+angle)-sw/2));
    const v=th*Math.floor(id/2)+Math.max(3,Math.min(th-3-sh,th*.397-sh/2));
    c.save();
    if(flip){c.translate(x+w,y);c.scale(-1,1);x=y=0}
    c.drawImage(image,u,v,sw,sh,x,y,w,h);
    c.restore();
  }
  const serif='"STKaiti","Kaiti SC","Songti SC","STSong","Noto Serif CJK SC","Microsoft Yahei",serif';
  const sans='"PingFang SC","Hiragino Sans GB","Microsoft Yahei",system-ui,sans-serif';
  function letter(c,s,x,y,size,fill,max,align='left',font=sans,weight=700){
    c.font=weight+' '+size+'px '+font;
    c.fillStyle=fill;c.textBaseline='middle';c.textAlign=align;
    c.fillText(s,x,y,max);
  }
  function cutin(c,hero,q,t,x,y,w,reduced=false,opacity=1){
    const age=t-q.tick,k=age/63;
    if(k<0||k>=1)return;
    const {side,fx}=q,sign=side?-1:1;
    const enter=1-Math.pow(1-Math.min(1,(age+1)/9),4),out=Math.pow(Math.max(0,(age-50)/13),3);
    const tint=team[side],gold='#ffe2a6';
    c.save();c.translate(x,y);c.scale(sign*w/440,w/440);
    c.globalAlpha*=opacity*Math.min(1,(age+2)/4,(63-age)/9);
    if(!reduced)c.translate(-418*(1-enter+out),4*(1-enter));
    // 独立的金边、人物、速度线和题字。镜像立绘时保持汉字正向。
    const frame=[[-12,18],[432,0],[358,107],[-12,124]];
    path(c,[[-12,9],[451,-3],[373,110],[-12,137]],'#080918ab');
    path(c,[[-12,12],[445,-4],[367,112],[-12,130]],gradient(c,0,0,440,0,[tint,'#fdf5cf',tint,'#ffedba']));
    path(c,frame,'#101125');
    c.save();c.clip();
    portrait(c,hero,0,-6,278,146,false,reduced?1.15:1.19-.13*k,.033);
    c.fillStyle=gradient(c,172,0,390,0,['#07091600','#070e21e6','#090e20','#161225']);
    c.fillRect(115,-3,356,146);
    for(let i=0;i<35;i++){
      const px=((seed(i)*660+(reduced?0:age*8))%660)-133;
      const py=seed(i+80)*154-8,l=seed(i+51)*113+55;
      if(py>33&&py<96&&px<173)continue;
      path(c,[[px-l,py+7],[px+9,py],[px-l*.36,py+1.9+seed(i)*2]],i%3?fx.color+'99':tint+'95');
    }
    if(!reduced&&age<19){
      const d=age*32;
      path(c,[[d-106,130],[d-33,-10],[d+64,-10],[d-8,130]],'#ffffff47');
    }
    c.restore();
    path(c,[[-5,124],[292,110],[373,106],[153,123]],'#ffedb7');
    path(c,[[381,105],[445,8],[397,103]],tint);
    path(c,[[406,93],[457,13],[418,78]],'#ffd99a');
    path(c,[[195,102],[393,86],[315,105],[223,109]],'#040b18d9');
    const txt=fx.title,len=Array.from(txt).length;
    c.translate(304+(reduced?0:28*(1-enter)-8*k),66);
    c.rotate(-.054);c.scale(sign,1);c.transform(1,0,-.18,1,0,0);
    c.shadowColor='#02040e';c.shadowBlur=4;c.shadowOffsetY=3;
    letter(c,hero.name+'  ◇',0,-34,16,tint,124,'center',sans);
    const size=len<4?55:len<=6?40:29;
    const limit=len<=4?179:209;
    c.font='900 '+size+'px '+serif;
    c.strokeStyle='#120c1a';c.lineWidth=5.8;c.lineJoin='round';c.strokeText(txt,0,5,limit);
    c.shadowBlur=0;c.shadowOffsetY=0;
    c.strokeStyle=fx.color;c.lineWidth=2;c.strokeText(txt,0,6,limit);
    letter(c,txt,0,4,size,gradient(c,0,-20,0,30,['#ffffff','#fffce8',gold]),limit,'center',serif,900);
    c.restore();
  }
  function popup(c,e,t,cam){
    const a=(t-e.tick)/39;
    if(a<0||a>=1||!e.loss)return;
    const p=cam.project(e.point,2),z=Math.min(cam.W/1040,cam.H/490);
    const size=Math.max(15,(e.loss>19?35:26)*z)*(1+Math.sin(Math.min(1,a*4)*Math.PI)*.32);
    const s='−'+Number(e.loss.toFixed(1));
    c.save();
    c.translate(Math.max(size,Math.min(cam.W-size,p.x+(e.side?1:-1)*size)),p.y-size*(.48+1.54*Math.sqrt(a)));
    c.transform(1,0,-.17,1,0,0);
    c.globalAlpha=Math.min(1,(1-a)*3);c.lineJoin='round';
    c.font='900 '+size+'px Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.strokeStyle='#1c101c';c.lineWidth=size*.19;c.strokeText(s,0,0);
    c.fillStyle=e.kind==='ice'?'#bfffff':'#ffe281';c.fillText(s,0,0);
    c.restore();
  }
  const plates=new WeakMap();
  function background(c,W,H){
    const key=c.canvas;
    const plate=plates.get(key);
    if(plate&&plate.W===W&&plate.H===H)return plate;
    const pad=Math.ceil(.045*Math.max(W,H)),cv=document.createElement('canvas');
    cv.width=W+2*pad;cv.height=H+2*pad;
    const ctx=cv.getContext('2d',{alpha:false});
    const image=images[2],w=Math.max(cv.width,cv.height*image.width/image.height),h=w*image.height/image.width;
    ctx.drawImage(image,(cv.width-w)/2,(cv.height-h)/2,w,h);
    ctx.fillStyle='#120d2683';ctx.fillRect(0,0,cv.width,cv.height);
    ctx.fillStyle=gradient(ctx,0,pad,0,H+pad,['#090c20b8','#090c2000','#090c2000','#080918af']);
    ctx.fillRect(0,0,cv.width,cv.height);
    const next={W,H,cv,pad};
    plates.set(key,next);
    return next;
  }
  function backdrop(c,cam,t){
    const {W,H}=cam;
    const {cv,pad}=background(c,W,H);
    const p=cam.project({x:38,y:38});
    const shift=d=>Math.max(-pad,Math.min(pad,Math.round(d*.05)))-pad;
    c.drawImage(cv,shift(p.x-W/2),shift(p.y-H/2));
    for(let i=0;i<57;i++){
      const k=seed(i),d=(t/(91+k*70)+seed(i+27))%1;
      const x=(seed(i+92)+.018*Math.cos(i+d*6))*W,y=(1.02-d*.46-seed(i+4)*.62)*H;
      const r=(.002+k*.0015)*H;
      c.fillStyle='#ffb155';c.globalAlpha=Math.sin(d*Math.PI);
      c.fillRect(x,y,r,r*.85);if(k>.6)glow(c,x,y,r*4,'#f65b27aa');
    }
    c.globalAlpha=1;
  }
  return {cutin,letter,portrait,popup,backdrop,team,serif,sans};
}
