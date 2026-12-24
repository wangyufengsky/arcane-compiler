// 屏幕正对的法术在此绘制。位置来自相机投影，尺寸以世界格计；地表和空中光轨分开。
function spellPainter(ground){
  const {glint,zone}=fieldMagic(ground);
  const {disk,glow,path,seed,T,polar,gradient}=ground;
  const {min,max,cos,sin,sqrt}=Math;
  const white='#fffdf2';
  function bevel(c,x,y,len,width,col){
    path(c,[[x-len,y],[x,y-width],[x+len*.36,y],[x,y+width]],col);
    path(c,[[x-len,y],[x,y-width],[x+len*.36,y]],'#ffffffad');
  }
  function arc(c,r,a,b,w,col){
    c.beginPath();c.arc(0,0,r,a,b);c.lineWidth=w;c.strokeStyle=col;c.stroke();
  }
  function blade(c,r,a,span,fat,col){
    c.beginPath();c.arc(0,0,r,a,a+span);
    c.quadraticCurveTo(...polar(a+span*.56,r*(1+span*.14)-fat),...polar(a,r));
    c.fillStyle=col;c.fill();
  }
  function layers(c,fx,phase,age){
    for(const q of fx.layers){
      if(q.phase!==phase)continue;
      const k=((phase==='flight'?age%(q.duration+q.delay):age)-q.delay)/q.duration;
      if(k<0||k>=1)continue;
      const r=q.radius*(phase==='flight'?.88+.12*sin(k*T):.16+.84*sqrt(k)),col=q.color||fx.accent;
      c.save();
      c.rotate(k*T*q.spin);
      c.globalAlpha*=phase==='flight'?sin(k*Math.PI):min(1,(1-k)*2);
      for(let j=0;j<q.count;j++){
        c.rotate(T/q.count);
        if(q.shape==='star')glint(c,r,0,.52*(1-.45*k),col);
        else if(q.shape==='shard')bevel(c,r,0,1.28,.22,col);
        else if(q.shape==='spark')path(c,[[r*.5,0],[r,.035],[r*1.42,0],[r,-.08]],col);
        else if(q.shape==='ring')disk(c,r,0,.25+k*.31,null,col,.086);
        else blade(c,r,0,min(1.88,T*.85/q.count),.27,col);
      }
      c.restore();
    }
  }
  function seal(c,fx,age,tilt){
    const k=min(1,age/33),r=fx.scale*(2.13+2.75*sqrt(k)),col=fx.color,light=fx.accent;
    c.save();c.scale(1,tilt);
    layers(c,fx,'cast',age);
    if(k<1){
      c.globalAlpha=(1-k)**.73;
      glow(c,0,0,r*1.74,col+'cf');
      c.rotate(.044*age);
      disk(c,0,0,r,col+'39',col,.32);
      disk(c,0,0,r,null,white,.092);
      disk(c,0,0,r*.86,null,light,.094);
      if(fx.cast==='seal'){
        for(let i=0;i<2;i++){
          c.rotate(T/6);const corners=[0,1,2,3].map(j=>polar(j*T/3,r*.84));
          path(c,corners,null,light,.13);
        }
        disk(c,0,0,r*.43,null,white,.096);
      }
      for(let i=0;i<24;i++){
        c.rotate(T/24);
        if(fx.cast==='fracture'){
          const d=r*(.76+.71*seed(i));
          path(c,[[r*.46,0],[r,.19],[d,0],[r,-.22]],i%2?light:white);
        }else{
          path(c,[[r*.88,0],[r*.98,0]],null,white,.09);
          if(i%4===0)glint(c,r,0,.68,white);
          if(fx.cast==='halo')bevel(c,r*1.25,0,r*.45,i%2?.09:.19,light);
        }
      }
      c.rotate(-age*.082);
      for(let i=0;i<3;i++){c.rotate(T/3);blade(c,r*1.17,0,1.43,.53,light)}
    }
    c.restore();
  }
  function casting(c,fx,age,dir,tip){
    if(age<0||age>=23)return;
    const k=age/23,d=fx.scale;
    c.save();c.globalAlpha=1-k;
    if(fx.cast==='wings'){
      c.save();c.translate(0,-2.1);c.scale(dir*d,d);
      for(let j=0;j<6;j++){
        const x=-2-3.6*sqrt(k),y=-.4-j*.55;
        path(c,[[-.5,1.5],[x+.6,y+2.1],[x-.18*j,y-1.75],[x+1.4,y+.38]],fx.color+'de',fx.accent,.09);
      }
      c.restore();
    }
    c.translate(tip.x,tip.y);c.scale(dir*d,d);c.rotate(k*.96-.49);
    if(fx.cast==='halo'){
      for(let j=0;j<7;j++){c.rotate(T/7);bevel(c,1.52+.8*k,0,1,.106,fx.accent)}
    }
    if(fx.cast==='seal')blade(c,1.45+k,k*2,2.1,.5,fx.accent);
    glow(c,0,0,4,fx.color+'c0');
    for(let j=0;j<12;j++){
      const a=seed(j)*2.6-1.3,r=(.45+seed(j+17))*k*5.5;
      const [x,y]=polar(a,r);
      glint(c,x,y,.15+.37*seed(j*3),j%2?fx.accent:white);
    }
    glint(c,0,0,2.16*(1-k),white);
    c.restore();
  }
  function ribbon(c,pts,col,w){
    const sides=[[],[]];
    for(let i=0;i<pts.length;i++){
      const p=pts[i],a=pts[max(i-1,0)],b=pts[min(i+1,pts.length-1)];
      const v=1-i/(pts.length-.4),scale=v*w/(Math.hypot(b.x-a.x,b.y-a.y)||1);
      const dx=(b.y-a.y)*scale,dy=(a.x-b.x)*scale;
      sides[0].push([p.x+dx,p.y+dy]);sides[1].push([p.x-dx,p.y-dy]);
    }
    path(c,sides[0].concat(sides[1].reverse()),col);
  }
  function trail(c,o,fx,game,t,tilt,rock=false){
    const r=max(.7,o.radius||o.r)*fx.scale;
    const pts=[{x:0,y:0}],key=rock?'rocks':'orbs';
    for(let i=Math.floor(t)-1;i>=0&&t-i<=fx.length;i--){
      const p=game.frames[i][key].find(q=>q.visualId===o.visualId);
      if(!p)break;
      pts.push({x:p.x-o.x,y:(p.y-o.y)*tilt});
    }
    if(pts.length<2)return;
    const col=fx.color,light=fx.accent;
    c.save();
    if(rock)c.globalAlpha=.65;
    ribbon(c,pts,col+'43',1.52*r);
    ribbon(c,pts,col+'e9',r*.81);
    ribbon(c,pts,light,r*.44);
    ribbon(c,pts,'#fffdeb',r*.16);
    if(fx.trail==='fork'||fx.trail==='arc'){
      for(const sign of [-1,1]){
        const branch=pts.map((p,i)=>{
          const a=pts[max(0,i-1)],b=pts[min(i+1,pts.length-1)];
          const d=sign*r*(fx.trail==='arc'?.68+seed(43*i+Math.floor(t/3))*1.43:1.26*sin(i*.37+.14*t))
            /(Math.hypot(a.x-b.x,a.y-b.y)||1);
          return {x:p.x+(a.y-b.y)*d,y:p.y+(b.x-a.x)*d};
        });
        ribbon(c,branch,light,.163);ribbon(c,branch,'#ffffff',.064);
      }
    }
    for(let i=1;i<pts.length;i+=fx.trail==='dust'?1:2){
      const q=pts[i],size=seed(21*i),a=i*3.7+t*.079;
      const x=q.x+sin(a)*r*(1+size),y=q.y+cos(a)*r*(1+size);
      const k=1-i/(pts.length+1);
      c.globalAlpha=k;
      if(fx.trail==='dust'||size>.74)glint(c,x,y,.46*k+.12,light);
      else disk(c,x,y,.06+size*.19,i%3?light:'white');
    }
    c.restore();
  }
  function projectile(c,o,fx,t,age){
    const col=fx.color,hi=fx.accent,r=max(.76,o.radius)*fx.scale;
    c.save();
    layers(c,fx,'flight',age);
    c.rotate(Math.atan2(o.vy*.7,o.vx));
    c.scale(r,r);
    glow(c,0,0,3.13,col+'c4');
    if(fx.core==='spear'||fx.core==='bolt'){
      const bolt=fx.core==='bolt';
      if(bolt){
        for(let i=0;i<3;i++){
          const y=sin(t*.23+i*2)*.94;
          path(c,[[-2.6,y],[-1.2,.65*y],[-.4,y*1.25],[.1,y*.5],[1.9,0]],null,hi,.17);
        }
      }
      path(c,[[1.96,0],[-.25,-.92],[-1.73,0],[-.25,.92]],col,hi,.17);
      path(c,[[1.96,0],[-.25,-.92],[-1.73,0],[-.06,.08]],hi);
      path(c,[[1.96,0],[-.25,-.92],[-.06,.08]],white);
      bevel(c,-.17,0,1.19,.21,white);
    }else{
      if(fx.core==='comet')for(let i=0;i<5;i++){
        const a=-.92+i*.46,q=sin(t*.29+i)*.39;
        path(c,[[.42,0],[-.3,a],[-1.52,a+q],[-2.77-q*1.8,a+q*.37],[-.57,a*.38]],i%2?col:hi);
      }
      const hot=fx.core==='nova',size=hot?1.21:.98;
      const g=c.createRadialGradient(.24,-.17,.02,0,0,size);
      [white,'#ffffff',hi,col].forEach((v,i)=>g.addColorStop(i/3,v));
      disk(c,0,0,size,g,hi,.1);
      c.rotate(t*.17);
      if(hot||fx.core==='wheel'){
        for(let k=0;k<(hot?8:4);k++){
          c.rotate(T/(hot?8:4));
          if(hot)bevel(c,1.38+sin(t*.4+k)*.24,0,.81,.23,hi);
          else{
            blade(c,1.92,0,1.26,.9,col);
            arc(c,1.92,0,1.17,.12,white);
          }
        }
      }
      glint(c,.38,-.29,.8,white);
    }
    if(o.merged){
      c.rotate(t*.074);
      disk(c,0,0,1.67,null,'#ffdda1',.087);
      for(let i=0;i<3;i++){c.rotate(T/3);arc(c,1.9,0,.96,.15,'#f6ffff')}
    }
    c.restore();
  }
  function burst(c,q,age){
    const {fx,type}=q;
    const k=min(1,age/28),col=fx?.color||'#ff9137',hi=fx?.accent||'#fff2aa';
    if(fx)layers(c,fx,'impact',age);
    if(k>=1)return;
    c.save();c.globalAlpha=Math.pow(1-k,1.33);
    if(type==='push'){
      c.rotate(q.angle||0);c.translate(k*4,0);
      for(let j=0;j<3;j++)arc(c,1.52+k*1.74+.56*j,-1,1,j===0?.24:.12,j===1?white:hi);
    }else if(type==='exchange'){
      // 从脚下聚回胸口的血晶。
      for(let i=0;i<10;i++){
        const x=cos(T*i/10)*(1-k)*3.4,y=.6*sin(T*i/10)-k*4;
        glow(c,x,y,.82,col+'bb');glint(c,x,y,.61,hi);
      }
    }else{
      const style=fx?.impact||(type==='merge'?'wave':'shatter');
      const power=type==='damage'?min(7.5,3.43+sqrt(q.loss)*.56):type==='field'?2.16:3.12;
      const r=(fx?.scale||1)*power*(.34+.84*sqrt(k));
      glow(c,0,0,r*1.5,col+'ef');
      disk(c,0,0,r*.8,null,hi,.066+.2*(1-k));
      if(style==='wave')disk(c,0,0,r*.58,null,white,.17);
      if(style==='slash'){
        for(let i=0;i<2;i++){
          c.rotate(i?1.2:-.51);
          path(c,[[-r*1.72,0],[0,-.63],[r*1.67,0],[0,.63]],hi);
          path(c,[[-r*1.63,0],[0,-.31],[r*1.61,0],[0,.31]],white);
        }
      }
      const count=style==='shatter'?13:19;
      for(let i=0;i<count;i++){
        c.rotate(T/count);
        const tip=r*(.54+.99*seed(i)),w=.06+.22*seed(i+13);
        if(style==='shatter')bevel(c,tip,0,.72+.37*seed(i),.24,i%2?hi:col);
        else path(c,[[.17*tip,0],[tip*.52,w],[tip,0],[tip*.47,-w]],i%3?hi:white);
        if(style==='bloom')disk(c,tip,0,w*1.3,hi);
        if(i%4===1)glint(c,tip*1.14,.26,.42,white);
      }
      glint(c,0,0,r*(1-k)*.85,'#ffffff');
    }
    c.restore();
  }
  return {zone,layers,seal,casting,trail,projectile,burst};
}
