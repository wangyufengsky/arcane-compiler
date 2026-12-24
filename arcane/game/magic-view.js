function fieldMagic(terrain){
  const {width}=require('./map.cjs');
  const {disk,glow,path,gradient,polar,seed,T}=terrain;
  function glint(c,x,y,r,color){
    path(c,[[x,y-r],[x+.15*r,y-.13*r],[x+.72*r,y],[x+.15*r,y+.13*r],
      [x,y+r],[x-.15*r,y+.13*r],[x-.72*r,y],[x-.15*r,y-.13*r]],color);
  }
  function flame(c,x,y,w,h,f){
    c.save();c.translate(x,y);c.scale(w,h);
    c.fillStyle=gradient(c,0,-1,0,.16,['#ff391886','#ff7116','#ffd949','#fffadd']);
    c.beginPath();c.moveTo(-.8,0);c.bezierCurveTo(-1.5,-.6,.01,-.42,f,-1);
    c.bezierCurveTo(f+.03,-.48,1.55,-.25,.6,.04);c.quadraticCurveTo(0,.26,-.8,0);c.fill();
    c.restore();
  }
  function zone(c,z,t){
    if(t>=z.until || t<z.start)return;
    c.save();
    if(z.cuts.length){
      c.beginPath();c.rect(0,0,width,width);
      const removed=new Set();
      for(const q of z.cuts){
        const k=q.y*512+q.x;
        if(t<q.end||removed.has(k))continue;
        removed.add(k);c.rect(q.x/4,q.y/4,.25,.25);
      }
      c.clip('evenodd');
    }
    c.globalAlpha=Math.min(1,(z.until-t)/17);
    c.translate(z.x,z.y);
    const r=z.r,ice=z.kind==='ice',age=t-z.start;
    glow(c,0,0,r*1.85,ice?'#50caffaa':'#ff4817bf');
    disk(c,0,0,r,gradient(c,-r,-r,r,r,ice?['#e0fffc','#72e5ffdb','#307adfcc','#92e5ff']:
      ['#ffb126b5','#aa2314e3','#ff661bcc']),ice?'#b7fcff':'#ffbd58',.09);
    if(ice){
      c.save();c.rotate((z.start+z.x)*.41);
      for(let i=0;i<6;i++){
        c.rotate(T/6);
        path(c,[[0,0],[0,r*.93]],null,'#ebffffda',.071);
        for(const sign of [-1,1]){
          path(c,[[0,.36*r],[sign*.23*r,.62*r],[sign*.33*r,.61*r]],null,'#d4faff',.068);
          path(c,[[0,.83*r],[sign*.32*r,.56*r],[sign*.16*r,.21*r]],i%2?'#f2ffff30':'#10429732');
        }
        const d=.5+.5*Math.sin(t/10+5*i);
        glint(c,.13*r,.83*r,d*.28,'#fff');
      }
      c.restore();
    }else{
      for(let i=0;i<10;i++){
        const a=i*2.4,d=r*seed(i+19)*.9,x=d*Math.cos(a),y=d*Math.sin(a);
        const n=(age/22+seed(i))%1;
        flame(c,x,y,.22*r,(.46+.64*seed(i))*r*(1-.45*n),Math.sin(t*.18+a)*1.3);
        disk(c,x+.24*Math.cos(a+t*.075),y-1.6*r*n,.087*(1-n),'#fff09a');
      }
    }
    if(age<14)disk(c,0,0,r*(.2+.8*age/14),null,'#ffffffbd',.16*(1-age/14));
    c.restore();
  }
  return {width,zone,glint,flame};
}
// 所有效果都由模拟帧和实际轨迹驱动，逐帧后退与直接跳转得到同一帧。
function magicView(terrain){
  const {disk,glow,path,polar,seed,T}=terrain;
  const {width,zone,glint,flame}=fieldMagic(terrain);
  const warm=['#ff4815','#ffa322','#fff3b1'],cold=['#289dff','#47faff','#edffff'];
  // 追踪同一视觉 ID。遇到出生、合并或消失就截断尾迹。
  function trail(c,o,frames,t,layer,ice,rock){
    const pts=[o],f=Math.floor(t);
    if(Math.hypot(o.vx,o.vy)<.5)return;
    for(let i=f-1;i>=Math.max(0,f-16);i-=2){
      const p=frames[i][layer].find(b=>b.visualId===o.visualId);
      if(!p)break;pts.push(p);
    }
    const colors=rock?['#a59696','#c7bfc9','#d9e4ff']:ice?cold:warm;
    const r=rock?o.r:o.radius;
    c.save();c.lineCap='round';
    for(let j=pts.length-1;j>0;j--){
      const a=pts[j],b=pts[j-1],v=1-j/pts.length;
      for(const [k,w] of [[0,2.1],[1,.94],[2,.34]]){
        c.globalAlpha=(rock?.33:.85)*v;
        path(c,[[a.x,a.y],[b.x,b.y]],null,colors[k],Math.max(.035,r*w*v));
      }
      c.globalAlpha=.95*v;
      const dx=Math.sin(j*21+t*.24)*(.38+r),dy=Math.cos(j*5.2+t*.15)*(.34+r);
      if(ice)glint(c,a.x+dx,a.y+dy,.28,colors[2]);
      else disk(c,a.x+dx,a.y+dy,.06+v*.105,colors[j%3]);
    }
    c.restore();
  }
  function orb(c,o,t){
    const ice=o.kind==='ice',colors=ice?cold:warm,r=Math.max(.33,o.radius);
    c.save();c.translate(o.x,o.y);c.rotate(Math.atan2(o.vy,o.vx));c.scale(r,r);
    glow(c,0,0,3.15,ice?'#32d6ffcb':'#ff6115df');
    if(ice){
      path(c,[[1.58,0],[.04,-.94],[-1.35,-.57],[-1.82,0],[-1.35,.57],[.04,.94]],'#2b98ee','#affaff',.1);
      path(c,[[1.58,0],[.04,-.94],[-.65,-.07]],'#f3ffff');
      path(c,[[1.58,0],[0,.84],[-.65,-.07]],'#6efbff');
      path(c,[[-1.3,.5],[-.62,-.09],[-1.31,-.55]],'#9ffffd');
      glint(c,.38,-.24,.8,'white');
    }else{
      c.save();c.rotate(-T/4);
      for(let i=0;i<5;i++)flame(c,(i-2)*.33,.25,.49,1.8+1.05*Math.sin(t*.28+i*3),Math.cos(t*.17+i));
      c.restore();
      const g=c.createRadialGradient(.24,-.1,.03,0,0,1.14);
      ['#ffffff','#fffed1','#ffe569','#ff8c1c','#fc3411'].forEach((v,i)=>g.addColorStop(i/4,v));
      disk(c,0,0,1.07,g,'#ffd364',.085);
      glint(c,.5,-.24,.73,'#fff');
    }
    if(o.merged)disk(c,0,0,1.29,null,colors[1],.065);
    if(o.merged||o.visual==='焰环'||o.visual==='地雷'){
      c.rotate(t*.09);c.setLineDash([.94,.44]);disk(c,0,0,1.55,null,colors[2],.094);
    }
    c.restore();
  }
  function burst(c,e,t){
    const age=t-e.tick;
    if(!e.point||age<0||age>=21)return;
    const k=age/21;
    c.save();c.translate(e.point.x,e.point.y);c.globalAlpha=1-k;
    if(e.type==='push'){
      c.rotate(e.angle);c.translate(k*3,0);
      for(let j=0;j<3;j++){
        const r=1.6+2*k+j*.54;
        c.beginPath();c.arc(-1,0,r,-1.12,1.12);c.strokeStyle=j===1?'#f2fffd':'#56efdb';
        c.lineWidth=.22-.11*k;c.stroke();
      }
      for(let i=-2;i<=2;i++){
        const x=.3*Math.sin(i*5)-2*k;
        path(c,[[x-2,i*.57],[x+1,i*.57]],null,'#b5fff6',.13);
      }
    }else if(e.type==='damage'){
      const ice=e.kind==='ice',colors=ice?cold:warm;
      const r=(1.4+Math.min(2.6,Math.sqrt(e.loss)*.38))*(.55+Math.sqrt(k));
      glow(c,0,0,r,colors[0]+'ae');
      disk(c,0,0,r*.78,null,colors[2],.17*(1-k));
      for(let i=0;i<(ice?6:10);i++){
        const a=i*T/(ice?6:10),tip=r*(ice?1.24:.8+.5*seed(i));
        path(c,[polar(a,r*.3),polar(a-.12,r*.64),polar(a,tip),polar(a+.12,r*.64)],colors[i%3]);
      }
      glint(c,0,0,r*.72*(1-k),'white');
      c.font='bold 1.85px sans-serif';
      c.lineWidth=.34;c.lineJoin='round';c.textAlign='center';
      c.strokeStyle='#101b32';c.fillStyle=colors[2];
      const text='−'+Number(e.loss.toFixed(1));
      c.strokeText(text,0,3.8+k);c.fillText(text,0,3.8+k);
    }else{
      const colors=e.type==='cancel'||e.type==='merge'?cold:warm;
      glow(c,0,0,3.4,colors[1]+'aa');
      for(let i=0;i<12;i++){
        const a=i*2.39,r=1+(1+seed(i)*2)*k;
        path(c,[polar(a,r*.55),polar(a,r)],null,colors[i%3],.16*(1-k));
      }
      glint(c,0,0,2.2*(1-k),'#fff');
    }
    c.restore();
  }
  function mage(c,p,i,t,flip,events){
    const moving=Math.hypot(p.vx,p.vy)>.15,team=i?'#ffb05f':'#6adfff';
    c.save();c.translate(p.x,p.y);
    glow(c,-.23,.56,2.34,'#03060ee6');
    disk(c,0,.77,1.58,'#071124aa',team,.134,.81);
    if(p.hit)glow(c,0,0,2.93,'#ff612fdd');
    const event=events.find(e=>e.side===i&&t-e.tick<19&&['exchange','create'].includes(e.type));
    if(event){
      const k=(t-event.tick)/19,color=event.type==='exchange'?'#ff6699':team;
      c.save();c.globalAlpha=1-k;
      c.setLineDash([.7,.23]);c.lineDashOffset=-k*2;
      disk(c,0,.6,1.71+k*1.81,null,color,.18,.94+k*.87);c.restore();
    }
    if(p.ice)for(let j=0;j<4;j++)glint(c,Math.cos(1.9*j+t*.06)*1.7,.83+Math.sin(4*j+t*.05)*.85,.26,'#befeff');
    c.translate(0,-.38+(moving?-.17*Math.abs(Math.cos(t*.33)):.079*Math.sin(t*.12+i)));
    c.scale(flip?-.141:.141,.141);
    ArcaneArt.sprite(c,i,t,moving);
    c.restore();
  }
  return (canvas,game,f,recent,zoom)=>{
    const c=canvas.getContext('2d'),t=f.tick,s=canvas.width/width*zoom;
    const origin=(canvas.width-width*s)*.5;
    c.setTransform(s,0,0,s,origin,origin);
    terrain.paint(c,f);
    for(const z of f.zones)zone(c,z.ice||z.fire,t);
    for(const o of f.rocks){
      trail(c,o,game.frames,t,'rocks',false,true);
      terrain.stone(c,o);
    }
    for(const o of f.orbs)trail(c,o,game.frames,t,'orbs',o.kind==='ice',false);
    f.actors.forEach((a,i)=>mage(c,a,i,t,f.actors[0].x>f.actors[1].x,recent));
    for(const o of f.orbs)orb(c,o,t);
    for(const e of recent)burst(c,e,t);
  };
}
