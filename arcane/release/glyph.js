function glyph(canvas,name){
  const c=canvas.getContext('2d'), ink='#294547';
  const rect=(x,y,w,h,k)=>{c.fillStyle=k;c.fillRect(Math.round(x),Math.round(y),w,h)};
  function diamond(x,y,r,k){for(let i=-r;i<=r;i++)rect(x-r+Math.abs(i),y+i,2*(r-Math.abs(i))+1,1,k)}
  function spark(x,y,r=2){rect(x-r,y,2*r+1,1,'#d37811');rect(x,y-r,1,2*r+1,'#d37811');diamond(x,y,1,'#ffed87')}
  function flame(x,y,s=1,cold=false){
    const pal=cold?[ink,'#1676be','#33bef4','#91eeff','#faffff']:[ink,'#c73624','#fa6429','#ffbc29','#fff599'];
    c.save();c.translate(x,y);c.scale(s,s);
    const pattern=['      0    ','     010   ','     0120  ','   001220  ','   012220  ','  012322010',' 0123322210',' 0123323210','01233333210','01233443210','01234443310','01234444310',' 0123443210','  01122210 ','   000000  '];
    pattern.forEach((row,j)=>[...row].forEach((a,i)=>{if(a!==' ')rect(i-5,j-7,1,1,pal[a])}));
    c.restore();
  }
  if(name==='book'){
    for(const side of [-1,1])for(let i=0;i<14;i++){
      let x=side===1?16+i:15-i,y=14-Math.min(3,Math.floor(i/3));
      rect(x,y,1,15,ink);rect(x,y+2,1,11,'#1c8875');
      if(i<12){rect(x,y-1,1,12,ink);rect(x,y+1,1,9,'#e2a851');rect(x,y,1,8,'#fff4bd');rect(x,y+1,1,2,'#ffffee')}
      if(i>2 && i<10)rect(x,y+5,1,1,'#c79954');
    }
    diamond(15,8,7,ink);diamond(15,8,6,'#e29523');diamond(15,8,4,'#ffe868');
    rect(14,4,2,9,'#fffdd8');rect(11,8,9,1,'#fffdd8');spark(5,6);spark(26,5);
    rect(18,22,3,8,'#b95538');rect(18,22,1,7,'#fe9952');return;
  }
  if(name==='stone'){
    for(let i=0;i<20;i++){
      const edge=Math.max(0,6-i,i-16);
      rect(3+edge,6+i,26-edge*2,2,ink);
      rect(5+edge,6+i,22-edge*2,1,i<5?'#b5c4cd':i<14?'#88929e':'#756675');
      if(i<14)rect(6+edge,6+i,4,1,'#d9e1d7');
    }
    rect(9,6,12,3,'#5b9953');rect(10,5,7,2,'#bcdb5d');
    rect(13,11,3,5,ink);rect(15,15,5,2,ink);rect(17,17,2,4,ink);return;
  }
  if(name==='dash'){
    for(const x of [4,14])for(let y=-10;y<=10;y++){
      const u=x+10-Math.abs(y);
      rect(u,16+y,7,1,ink);if(Math.abs(y)<9)rect(u+1,16+y,4,1,x===4?'#70dbdc':'#ffca54');
    }
    rect(1,13,7,2,ink);rect(2,18,6,2,ink);return;
  }
  if(name==='ring'){
    for(let i=0;i<90;i++){
      const a=i*Math.PI/45;
      rect(15+Math.cos(a)*12,18+Math.sin(a)*8,2,3,ink);
      rect(15+Math.cos(a)*12,17+Math.sin(a)*8,2,2,'#ff8318');
    }
    flame(16,9,1);flame(5,18,.75);flame(26,18,.75);flame(16,25,.8);
  }
  if(name==='chain'){for(let i=0;i<5;i++)flame(5+i*5,23-i*3,.79);spark(6,11);spark(25,22)}
  if(name==='road'||name==='slide'){
    const cold=name==='slide';
    for(let i=0;i<12;i++){
      const x=2+i*1.4,y=25-i;
      rect(x,y,11,3,ink);rect(x+1,y,9,2,cold?'#41c7e6':'#f37524');rect(x+1,y,4,1,cold?'#d0ffff':'#ffdb46');
    }
    if(cold){
      for(let i=0;i<3;i++){
        const x=12+i*6,y=i===1?9:13;
        diamond(x,y,6,ink);diamond(x,y,5,'#389edd');diamond(x-1,y-1,3,'#a3f6ff');rect(x-1,y-4,1,5,'#fff');
      }
    }else{flame(20,11,1.3);flame(9,18,.85)}
  }
  if(name==='mine'){
    rect(4,20,24,6,ink);rect(6,19,20,4,'#a66b41');rect(8,23,15,2,'#694532');rect(9,16,14,5,ink);
    flame(16,13,1);rect(12,23,8,1,'#ffda57');spark(5,9);spark(27,14);
  }
  if(name==='blast'){flame(16,16,1.85);spark(5,10);spark(26,21);spark(7,26,1)}
  if(name==='share'){flame(19,12,1.4);flame(10,20,1.2);spark(23,25);spark(8,7)}
  if(name==='clash'){flame(9,15,1.35);flame(22,17,1.35,true);spark(16,9);spark(15,24)}
}

