// Original pixel characters and shared drawing helpers. Everything is generated locally.
globalThis.ArcaneArt = (() => {
  'use strict';
  const TAU = Math.PI * 2, X = 72, Y = 58, S = 50, W = 1200, H = 500;
  const palette = ['#63e5ff', '#ffac62'];
  function rect(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function line(c, points, color, width = 1, close = false) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    if (close) c.closePath();
    c.lineWidth = width; c.strokeStyle = color; c.stroke();
  }
  function poly(c, points, color) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath(); c.fillStyle = color; c.fill();
  }
  function circle(c, x, y, r, color, width = 0, a = 0, b = TAU) {
    c.beginPath(); c.arc(x, y, r, a, b);
    if (width) { c.lineWidth = width; c.strokeStyle = color; c.stroke(); }
    else { c.fillStyle = color; c.fill(); }
  }
  function glow(c, x, y, size, color, alpha = 1) {
    const g = c.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, color); g.addColorStop(1, color.slice(0,7) + '00');
    c.save(); c.globalAlpha *= alpha;
    rect(c, x-size, y-size, 2*size, 2*size, g);
    c.restore();
  }
  function star(c, x, y, size, color, inner = 0.28) {
    poly(c, Array.from({length:8}, (_, i) => {
      const a = i * TAU / 8, r = i%2 ? size*inner : size;
      return [x + r*Math.cos(a), y + r*Math.sin(a)];
    }), color);
  }
  function rune(c, kind, color) {
    const symbols = [
      [[-3,4],[0,-5],[3,4],[0,1],[-3,4]],
      [[-3,-3],[0,0],[3,-3],[0,0],[0,5]],
      [[0,5],[0,-5],[-3,-2],[3,2],[0,5]],
      [[-3,0],[0,-5],[3,0],[0,5],[-3,0],[3,0]],
      [[-3,-4],[3,4],[3,-4],[-3,4]],
      [[0,-5],[3,-1],[-3,1],[0,5],[0,-5]],
      [[-3,4],[3,-4],[3,0],[-3,0],[-3,-4]],
      [[0,-5],[0,5],[-3,2],[3,2]]
    ];
    line(c,symbols[kind%8],color,1.35);
  }
  // Shared tournament silhouette. The two palettes and removable crests
  // are cosmetic only. The origin is the physics center, in sprite pixels.
  const hood = [
    '      ####              ',
    '     #bbbb####          ',
    '     #bdddeeed###       ',
    '     #bdeeefeeeed#      ',
    '    #bdeffeehfeeedd#    ',
    '   #bdeefeeghgeeeedd#   ',
    '   #beeffeehghddeeef#   ',
    '  #bdeefedgbbbbgdeef#   ',
    '  #bdeedggbaaaabggdef#  ',
    '  #bdeegha......ahgef#  ',
    '  #bddgb...ii....ii.g#  ',
    '  #bcdbg...iw....iw.g#  ',
    '   #bccg...ii....ii.g#  ',
    '    #bcdbg........ag#   ',
    '     ##bddggggggggd#    ',
    '      #deeffffffed#     ',
    '     #bbddegheeddc#     ',
    '    #bdccbgwgbccdcb#    ',
    '    #ebbdbghgbddbeb#    ',
    '   #gc##dbdgbdbb#gg#    ',
    '   ###bdbbdgbdbbc##     ',
    '     #bdcbgbbgdbbc#     ',
    '    #begggb##bgggec#    ',
    '    ######    ######    '
  ];
  const shades = [
    { b:'#182857',c:'#26418b',d:'#3169ca',e:'#46ace9',f:'#9befff',i:'#51efff' },
    { b:'#562039',c:'#8d3540',d:'#cc4930',e:'#f47638',f:'#ffbf73',i:'#ffb247' }
  ];
  function sprite(c, id, tick, moving, portrait=false) {
    const colors = { '#':'#080e20','.':'#0d1226',a:'#151c37',g:'#dea856',h:'#ffdf85',w:'#ffffef', ...shades[id] };
    c.save();
    c.scale(id?-1:1,1);
    c.translate(-12,-15);
    const cycle=tick*.33;
    if (!portrait) {
      const stride=moving?Math.sin(cycle):0;
      for(const [x,s] of [[7,stride],[14,-stride]]){
        const step=x+1.4*s;
        rect(c,step,23,4,3+s,colors['#']);rect(c,step+1,23,2,2+s,colors.c);
        rect(c,step+1,24+s,3,1,colors.g);
      }
    }
    const tail = Math.round(Math.sin(tick/9)*1.6);
    for(let i=0;i<12;i++){
      const y=14+Math.round(1.6*Math.sin(i*.54-tick*.16)+i*0.25)+tail;
      rect(c,8-i,y,1,4,colors.b);rect(c,8-i,y,1,2,colors.e);
      if(i===10)rect(c,8-i,y,1,3,colors.h);
    }
    hood.forEach((row,j)=>{
      for(let i=0;i<row.length;i++) if(row[i]!==' ') rect(c,i,j,1,1,colors[row[i]]);
    });
    if(id){
      for(let k=0;k<4;k++){
        rect(c,4+k,6+k,2,2,colors.g);
        rect(c,2+k,3+k,2,4,colors.h);
        rect(c,2+k,3+k,1,2,colors.w);
      }
    } else {
      rect(c,5,1,1,5,colors.g);rect(c,3,4,4,1,colors.h);
      rect(c,4,3,2,3,colors.h);rect(c,5,4,1,1,colors.w);
    }
    c.restore();
  }
  function portrait(canvas,id) {
    const c=canvas.getContext('2d');
    c.translate(72,101);c.scale(6,6);sprite(c,id,0,false,true);
  }
  return { X,Y,W,H,S,TAU,palette,rect,line,circle,poly,star,glow,rune,portrait,sprite };
})();
