globalThis.ArcaneView = (() => {
  'use strict';
  const { X,Y,W,H,S,TAU,palette,rect,line,circle,poly,star,glow,rune,sprite } = ArcaneArt;
  const point = p => [X+p.x*S,Y+p.y*S];
  const hues = { pull:'#55dffe', push:'#ffab51', friction:'#ff936d', inertia:'#c799ff' };
  const names = { pull:'引力', push:'斥力', friction:'摩擦', inertia:'惯性' };
  // Map ornaments snap to three-pixel steps. Physics and measured paths stay continuous.
  function pixelStar(c,x,y,color,size=3) {
    x=Math.round(x); y=Math.round(y);
    const n=size*3;
    rect(c,x-n,y-1,2*n+1,3,color);
    rect(c,x-1,y-n,3,2*n+1,color);
    rect(c,x-4,y-4,9,9,color);
    rect(c,x-1,y-4,3,9,'#fffbea');
    rect(c,x-4,y-1,9,3,'#fffbea');
  }
  function fieldRim(c,r,color) {
    const radius=r/3;
    c.fillStyle=color;
    c.beginPath();
    for(let x=0;x<=Math.round(radius/Math.SQRT2);x++) {
      const y=Math.round(Math.sqrt(radius*radius-x*x));
      for(const a of [-1,1]) for(const b of [-1,1]) {
        c.rect(a*x*3-1,b*y*3-1,3,3);
        c.rect(a*y*3-1,b*x*3-1,3,3);
      }
    }
    c.fill();
  }
  function field(c, f, tick, lab) {
    const [x,y]=point(f), r=f.r*S, hue=hues[f.kind];
    const age=tick-f.start, dir=f.kind==='push'?-1:1;
    const phase=age*0.012*dir, radial=['pull','push'].includes(f.kind);
    c.save(); c.translate(x,y);
    if (tick >= f.end) {
      c.setLineDash([4,9]); circle(c,0,0,r,hue+'99',2); c.restore();return;
    }
    c.globalAlpha=lab?0.88:Math.min(1,0.35+(f.end-tick)/22,0.45+age/11);
    const fill=c.createRadialGradient(0,0,0,0,0,r);
    fill.addColorStop(0,radial?'#121232c4':hue+'25');
    fill.addColorStop(0.6,hue+'0e');fill.addColorStop(0.88,hue+'28');fill.addColorStop(1,hue+'51');
    circle(c,0,0,r,fill);
    circle(c,0,0,r,hue+'44',7);
    fieldRim(c,r,hue);
    circle(c,0,0,r-6,hue+'9c',1);
    circle(c,0,0,r+4,'#07132588',1);
    c.save();c.rotate(phase*0.6);
    for(let j=0;j<36;j++){
      c.rotate(TAU/36);
      if(j%3===0){
        const d = radial?dir:1;
        line(c,[[-5,-r+13],[0,-r+13+6*d],[5,-r+13]],hue+'c5',1.8);
      } else line(c,[[0,-r+7],[0,-r+11]],hue+'90',1.6);
      if(j%6===0){
        c.save();c.translate(0,-r);c.rotate(-phase*.6-(j+1)*TAU/36);
        pixelStar(c,0,0,hue);c.restore();
      }
    }
    c.restore();
    if(radial){
      for(let i=0;i<3;i++){
        const t=(age/78+i/3)%1;
        const rr=(dir===1?1-t:t)*r*0.92;
        circle(c,0,0,rr,hue+Math.round(28+68*Math.sin(t*Math.PI)).toString(16),1.4);
      }
      for(let i=0;i<5;i++) {
        const path=[];
        for(let j=0;j<35;j++){
          const t=j/35, a=i*TAU/5+t*2.1-phase*1.3;
          path.push([Math.cos(a)*r*t*.81,Math.sin(a)*r*t*.81]);
        }
        line(c,path,hue+'55',1.6);
      }
      glow(c,0,0,42,hue,.52);circle(c,0,0,14,hue+'a0',1.8);
      circle(c,0,0,9,dir>0?'#101033':'#ffe398');star(c,0,0,17,'#f3fcff');
    } else {
      c.save();c.beginPath();c.arc(0,0,r-16,0,TAU);c.clip();
      c.rotate(f.kind==='inertia'?0.76:-0.76);
      for(let j=-r;j<r;j+=18){
        line(c,[[j,-r],[j,r]],hue+'42',1.4);
        if(f.kind==='inertia')line(c,[[-r,j],[r,j]],hue+'42',1.4);
      }
      c.restore();
      for(let j=0;j<3;j++){
        const a=phase+j*TAU/3;
        circle(c,0,0,r*.72,hue+'91',2,a,a+0.87);
      }
      c.save();c.scale(3,3);rune(c,f.kind==='inertia'?4:6,hue);c.restore();
    }
    for (let i=0;i<25;i++){
      const t=(i*.618+age/94)%1, a=i*31.4+i-phase*0.45;
      const dist=(radial?(dir>0?1-t:t):0.5+0.4*Math.sin(a*3))*r;
      rect(c,Math.cos(a)*dist,Math.sin(a)*dist,2.5,2.5,hue);
    }
    if(lab){
      circle(c,0,0,21,'#040c22b3');circle(c,0,0,21,hue,1.5);
      for(let i=0;i<4;i++){ c.rotate(Math.PI/2);poly(c,[[0,-15],[-4,-9],[4,-9]],'#fff9e3'); }
      circle(c,0,0,4,hue);
    }
    c.restore();
  }
  function actor(c,p,tick,ghost=false) {
    const [x,y]=point(p), color=palette[p.id], moving=Math.hypot(p.vx,p.vy)>.2;
    c.save(); c.translate(Math.round(x),Math.round(y));
    if(ghost) c.globalAlpha=.34;
    c.save(); c.scale(1,.44);
    circle(c,0,28,36,'#071126aa');circle(c,0,28,32,color+'b8',2.8);
    circle(c,0,28,25,color+'77',1.3);
    c.restore();
    glow(c,0,-2,65,color,.28);
    c.save();
    const bob = Math.round((moving?2.2:1.2)*Math.sin(tick*(moving?.33:.09)));
    c.translate(0,bob-8);c.scale(3,3);
    sprite(c,p.id,tick,moving); c.restore();
    if(!ghost) {
      const yBar = p.y<1.1 ? 41 : -64;
      rect(c,-24,yBar,48,6,'#080d20');rect(c,-23,yBar+1,46*p.hp/p.maxHP,4,color);
      poly(c,[[-5,yBar-10],[5,yBar-10],[0,yBar-5]],color);
      if(p.boost>1) for(let i=0;i<3;i++) star(c,(i*18-18),32+Math.sin(tick/5+i)*6,7,'#fff3b3');
    }
    c.restore();
  }
  function trail(c,frames,tick,id,orb) {
    const n=orb?23:39, hue=palette[orb?orb.owner:id], path=[];
    for(let i=tick;i>=Math.max(0,tick-n);i--) {
      const p=orb?frames[i].orbs.find(o=>o.id===id):frames[i].players[id];
      if(!p) break;
      path.push(point(p));
    }
    if(path.length<2) return;
    c.save(); c.lineCap='round'; c.lineJoin='round';
    for(let i=1;i<path.length;i++){
      const a=1-i/path.length;
      c.globalAlpha=a*(orb?.72:.32);
      line(c,[path[i-1],path[i]],hue,(orb?11:7)*a+1.5);
      if(orb)line(c,[path[i-1],path[i]],'#ffffe7',4*a);
      if(i%6===0)star(c,...path[i],4,'#ffffff');
    }
    c.restore();
  }
  function orb(c,o,tick) {
    const [x,y]=point(o), color=palette[o.owner], r=4+Math.sqrt(o.energy)*1.35;
    glow(c,x,y,48,color,.55); glow(c,x,y,24,color,.92);
    const n=Math.round(r/3);
    for (let i=-n;i<=n;i++) {
      const half=Math.round(Math.sqrt(n*n-i*i))*3;
      rect(c,Math.round(x)-half-1,Math.round(y)+i*3-1,2*half+3,3,color);
    }
    pixelStar(c,x,y,'#fffdbf',n+(tick%24<12?2:1));
    for(let i=0;i<5;i++) {
      const t=(tick+i*7)*.1;
      rect(c,Math.round(x+Math.cos(t)*16),Math.round(y+Math.sin(t)*16),3,3,color);
    }
  }
  function bursts(c,round,frame){
    for(let i=frame.eventCount-1;i>=0;i--){
      const e=round.events[i], age=frame.tick-e.tick;
      if(age>45) break;
      if(!['hit','cancel','split','merge','exchange'].includes(e.type)) continue;
      const [x,y]=point(e.type==='exchange'?frame.players[e.owner]:e), t=age/45;
      const hue=e.type==='hit'?palette[e.owner]:'#ffedac';
      c.save();c.globalAlpha=1-t;
      if(t<.45){
        circle(c,x,y,7+110*t,hue+'c5',3);
        star(c,x,y,32*(1-t*2),'#fffddd');
        glow(c,x,y,64,hue,.7-t);
      }
      for(let j=0;j<14;j++){
        const a=TAU*j/14, r=(30+j%4*11)*Math.sqrt(t);
        rect(c,x+Math.sin(a)*r,y+Math.cos(a)*r,4,4,hue);
      }
      if(e.type==='hit'||e.type==='exchange'){
        c.font='bold 23px ui-monospace, monospace'; c.textAlign='center';c.lineWidth=5;c.strokeStyle='#11132b';c.fillStyle=hue;
        const label=e.type==='hit'?'−'+e.damage:'+'+e.credit+(e.from==='mp'?' HP':' MP');
        const ty=Math.max(31,y-55-44*t);
        c.strokeText(label,x+23,ty);c.fillText(label,x+23,ty);
      }
      c.restore();
    }
  }
  function testPaths(c,lab,tick) {
    const base=lab.reference.path.map(point), effect=lab.path.map(point);
    c.save(); c.setLineDash([9,8]);
    line(c,base,'#f4f4ffbf',3);
    c.setLineDash([3,5]);line(c,effect,'#70e6ffad',3);
    c.setLineDash([]);
    line(c,effect.slice(0,tick+1),'#7ceaff',3);
    if(lab.walk) actor(c,lab.reference.frames[tick].players[0],tick,true);
    else {
      const [x,y]=base[tick];circle(c,x,y,8,'#eaefff99');circle(c,x,y,11,'#ffffffaa',1.5);
    }
    circle(c,...base.at(-1),9,'#fffde8',2);
    circle(c,...effect.at(-1),10,'#64eaff',3);
    c.restore();
  }
  function render(canvas,round,tick,trails) {
    const c=canvas.getContext('2d'), frame=round.frames[tick], lab=!!round.reference;
    c.setTransform(canvas.width/1344,0,0,canvas.height/620,0,0);
    c.clearRect(0,0,1344,620);
    ArcaneScenery.lights(c,tick);
    c.save();c.beginPath();c.rect(X,Y,W,H);c.clip();
    if(lab) {
      field(c,{ ...round.field,start:0,end:round.field.ticks },tick,true);
      if(round.extra && tick < round.extra.ticks) {
        c.save(); c.setLineDash([12,8]);
        circle(c,...point(round.extra),round.extra.r*S-9,hues[round.extra.kind],4);
        c.restore();
      }
    }
    else for(const f of frame.fields)field(c,f,tick,false);
    if(trails && !lab) for(const p of frame.players)trail(c,round.frames,tick,p.id);
    if(trails) for(const o of frame.orbs)trail(c,round.frames,tick,o.id,o);
    c.restore();
    if(lab) testPaths(c,round,tick);
    for(const p of frame.players) if(!lab || !round.walk || !p.id) actor(c,p,tick);
    for(const o of frame.orbs) orb(c,o,tick);
    bursts(c,round,frame);
  }
  return { render, names, hues };
})();
