// The architecture and its floor reflection are baked once. Only the actors,
// atmospheric light, gemstones and the foreground effects change each frame.
export function gallery(canvas){
  const plate=document.createElement('canvas'),out=canvas.getContext('2d');
  const W=1600,H=900,centres=[350,800,1250],colors=['#ff628b','#ffd67c','#51ffe2'];
  let c,seed=931;
  const {sin,cos,PI}=Math,tau=2*PI,rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const gold=['#643241','#dd934e','#ffe798','#b46c37','#482336'];
  const bronze=['#21152d','#64405c','#3d2949','#201a36','#100e26'];
  function gradient(g,stops){stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color));return g;}
  const linear=(y,h,...stops)=>gradient(c.createLinearGradient(0,y,0,y+h),stops);
  const metal=(x,w,stops=gold)=>gradient(c.createLinearGradient(x,0,x+w,0),stops);
  function rect(x,y,w,h,f){c.fillStyle=f;c.fillRect(x,y,w,h);}
  function oval(x,y,rx,ry,f){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.fillStyle=f;c.fill();
  }
  function glow(x,y,r,color){
    const f=c.createRadialGradient(x,y,0,x,y,r);
    f.addColorStop(0,color);f.addColorStop(1,color.slice(0,7)+'00');
    rect(x-r,y-r,2*r,2*r,f);
  }
  function path(coords,f,line,width=1){
    c.beginPath();c.moveTo(coords[0],coords[1]);
    for(let i=2;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
    if(f){c.closePath();c.fillStyle=f;c.fill();}
    if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke();}
  }
  function arc(x,y,r,a,b,f,w){
    c.beginPath();c.arc(x,y,r,a,b);c.lineWidth=w;c.strokeStyle=f;c.stroke();
  }
  function jewel(x,y,w,h,col,edge){
    path([x-w,y,x,y-h,x+w,y,x,y+h],col,edge,2);
  }
  function star(x,y,r,col){
    const k=.18*r;
    path([x-r,y,x-k,y-k,x,y-r*1.35,x+k,y-k,x+r,y,x+k,y+k,x,y+r*1.35,x-k,y+k],col);
  }
  function band(x,y,w,h){
    rect(x-w/2,y,w,h,metal(x-w/2,w));rect(x-w/2,y,w,1.8,'#ffe9ab');
  }
  function bake(){
    seed=931;plate.width=2240;plate.height=1260;c=plate.getContext('2d');c.scale(1.4,1.4);
    rect(0,0,W,H,linear(0,590,'#080e27','#253465','#5183ad','#c699a7'));
    for(let i=0;i<800;i++){
      const x=rnd()*W,y=rnd()*390;
      oval(x,y,rnd()*1.4+.15,1,'#e0f5ff99');
      if(i%52===0)star(x,y,4,'#ffffff');
    }
    glow(843,203,257,'#baeaffba');oval(843,203,73,73,'#e6fbff');
    for(let i=0;i<36;i++){
      const t=rnd()*tau,r=rnd()*58;
      oval(843+r*cos(t),203+r*sin(t),rnd()*10,4+rnd()*10,'#abdcea49');
    }
    for(let i=0;i<42;i++){
      const x=rnd()*W,y=175+rnd()*170;
      oval(x,y,48+rnd()*175,1+rnd()*6,'#e2e0fc24');
    }
    for(let k=0;k<3;k++){
      for(let x=0;x<W;){
        const w=32+rnd()*52,y=320+rnd()*78+46*k,f=['#4a669d','#284071','#1b274b'][k];
        rect(x,y,w,600-y,f);const top=y-18-rnd()*70;
        path([x-4,y,x+w*.46,top,x+w+4,y],f);
        if(rnd()<.5){rect(x+w*.46,top-20,2,23,f);oval(x+w*.46+1,top-21,2,2,'#ffcf8d');}
        for(let a=x+9;a<x+w-6;a+=14)for(let b=y+10;b<490;b+=22){
          rect(a,b,5,10,rnd()<.29?'#ffda90b6':'#15204359');
        }
        x+=w;
      }
    }
    const glass=c.getImageData(0,0,plate.width,Math.floor(580*1.4));
    const city=document.createElement('canvas');city.width=plate.width;city.height=glass.height;
    city.getContext('2d').putImageData(glass,0,0);
    rect(0,0,W,590,linear(0,565,'#120f2a','#463352','#281d35'));
    for(let i=0;i<3;i++){
      const x=centres[i],y=298,r=169;
      c.save();c.beginPath();c.arc(x,y,r,PI,tau);c.lineTo(x+r,519);c.lineTo(x-r,519);c.clip();
      c.drawImage(city,0,0,W,glass.height/1.4);
      for(let j=-2;j<=2;j++)if(j!==0)rect(x+j*62-3,102,6,402,'#151832');
      rect(x-r,292,r*2,7,'#101833');rect(x-r,299,r*2,2,'#9b7692');
      rect(x-r,428,r*2,6,'#151832');
      for(let j=0;j<5;j++)arc(x-155+j*62,y,31,PI,tau,'#263357',5);
      c.restore();
      for(const [rad,w,col] of [[202,34,'#090d24'],[205,5,'#b98060'],[196,1,'#ffe5a8'],[187,10,'#563852'],[177,10,'#17192f'],[171,3,'#efb878']]){
        arc(x,y,rad,PI,tau,col,w);
        for(const sign of [-1,1])rect(x+rad*sign-w/2,y,w,223,col);
      }
      for(let j=0;j<=32;j++){
        const t=j*PI/32;
        jewel(x+184*cos(t),y-184*sin(t),j%4===0?5:1.8,j%4===0?9:3,'#e6ac68');
      }
      jewel(x,99,25,40,'#21152f','#b38154');jewel(x,99,14,26,colors[i],'#ffe3a8');
      rect(x-211,493,422,86,linear(490,90,'#5b3952','#17152f','#281b35'));
      band(x,492,423,8);band(x,561,430,6);
      for(let j=-3;j<=3;j++){
        jewel(x+j*55,532,21,21,'#24172e','#a77054');jewel(x+j*55,532,5,5,'#ae784e');
      }
      // A pool of moonlight behind each sculpture.
      path([x-113,131,x+134,250,x+60,555,x-213,555],linear(150,392,'#caefff13','#d5fbff34','#85a7ee00'));
    }
    for(const x of [123,575,1025,1477]){
      rect(x-39,0,78,578,metal(x-39,78,bronze));
      for(let i=-2;i<=2;i++){
        const a=x+i*12-4;rect(a,94,8,400,metal(a,8,['#10132d','#65445b','#382238']));
      }
      for(const y of [81,94,105,476,490,503,568])band(x,y,y===568?112:94,8);
      rect(x-49,517,98,51,metal(x-49,98,bronze));
      jewel(x,543,16,21,'#442746','#d59a58');
      for(const s of [-1,1]){
        const a=x+s*36;
        path([x,337,a,312,a,275],null,'#da994e',5);
        oval(a,273,12,7,'#fbb457');oval(a,250,8,24,'#fff1b5');
        glow(a,249,62,'#ff934fad');
      }
      glow(x,255,147,'#ef76463d');
    }
    for(const x of [350,800,1250]){
      for(let i=0;i<5;i++){
        c.beginPath();c.moveTo(x-230,-42);c.bezierCurveTo(x-147,90-i*21,x+154,90-i*21,x+230,-42);
        c.fillStyle=i%2?'#4a1838':'#762038';c.fill();c.strokeStyle='#dc8f48';c.lineWidth=3;c.stroke();
      }
      for(let j=0;j<15;j++){
        const a=(j-7)/7;
        oval(x+a*160,67-46*a*a,2.3,5,'#efb663');
      }
    }
    // Marble tile grid in perspective.
    rect(0,576,W,324,'#101330');
    const rows=[576,601,636,687,762,869,1036];
    for(let j=0;j<rows.length-1;j++){
      const a=rows[j],b=rows[j+1],pa=(a-390)*.55,pb=(b-390)*.55;
      for(let i=-9;i<9;i++)path([800+i*pa,a,800+(i+1)*pa,a,800+(i+1)*pb,b,800+i*pb,b],
        (i+j)%2?'#131531':'#363353','#876375a8',1.5);
    }
    c.save();c.translate(0,1152);c.scale(1,-1);c.globalAlpha=.29;c.drawImage(plate,0,0,W,H);c.restore();
    rect(0,576,W,324,linear(576,324,'#9bacf00d','#19223b2a','#07081aaf'));
    for(let i=0;i<3;i++){
      const x=centres[i];
      oval(x,585,178,33,'#09092599');
      for(const [y,w,h,stops] of [[558,124,29,bronze],[551,116,8,gold],[487,93,65,bronze],[472,111,16,gold],[465,105,7,bronze]]){
        rect(x-w,y,2*w,h,metal(x-w,w*2,stops));oval(x,y+h,w,11,metal(x-w,w*2,stops));
      }
      oval(x,465,106,16,'#d9a874');oval(x,465,96,12,'#231832');
      for(const s of [-1,1])rect(x+s*64,496,2,56,'#cc9860');
      glow(x,448,136,colors[i]+'43');oval(x,465,60,7,colors[i]+'66');
    }
    for(const side of [1,-1]){
      c.save();if(side<0){c.translate(W,0);c.scale(-1,1);}
      for(let i=7;i>=0;i--){
        const a=37*i;
        c.beginPath();c.moveTo(-10,-30);c.lineTo(a+52,-30);
        c.bezierCurveTo(a+25,103,121,350,58,421);
        c.bezierCurveTo(100,505,85,647,108,725);c.lineTo(-5,783);c.closePath();
        c.fillStyle=linear(-30,750,'#2f0926',i%2?'#982742':'#641732','#370e29','#6f1836','#1b0e29');
        c.fill();c.strokeStyle=i===7?'#ffc067':'#411332';c.lineWidth=i===7?6:2;c.stroke();
      }
      band(27,412,85,18);jewel(78,461,10,54,'#b56e36','#ffcf70');c.restore();
    }
    // Fine grain in polished stone.
    for(let i=0;i<16000;i++)rect(rnd()*W,rnd()*H,1.4,.8,i%2?'#11052335':'#ede0ff21');
  }
  function exhibit(x,y,i,t,on){
    c.save();c.translate(x,y+sin(t*1.85+i)*6);c.scale(1+.09*on,1+.09*on);
    const col=colors[i];glow(0,0,132,col+(on?'aa':'6b'));
    if(i===0){
      const p=[-71,-23,-48,-52,-12,-52,0,-39,14,-52,47,-52,71,-23,0,56];
      path(p,linear(-52,109,'#ffa095','#ff164e','#790342'),'#ffe2bc',3);
      path([-71,-23,-36,-19,0,56], '#b20553');
      path([-36,-19,0,-39,-12,-52], '#ffc2b3');
      path([0,-39,38,-19,0,56], '#ff4778');
      path([-36,-19,0,-39,0,56], '#fc1147');
      path([38,-19,47,-52,71,-23], '#ffb187');
      path([-71,-23,-36,-19,0,-39,38,-19,71,-23],null,'#fff4bfad',2);
      star(-37,-30,13,'#fffaee');
    }else if(i===1){
      for(let j=-2;j<=2;j++){
        const px=j*32,py=-57+Math.abs(j)*9;
        path([j*20-21,28,px,py,j*20+21,28],linear(py,97,'#fff1b0','#ffc352','#c66b25','#ffe899'),'#93411c',2);
        oval(px,py,7,7,'#fff0ad');
      }
      band(0,24,121,18);band(0,45,122,5);
      jewel(0,6,16,25,'#c8304a','#fff6bc');jewel(0,3,9,16,'#ff7e52');
      for(const a of [-44,-22,22,44])oval(a,32,4,5,'#fff4be');
      star(0,-55,15,'#fffbca');
    }else{
      path([0,-81,46,-8,41,28,0,62,-41,28,-46,-8],linear(-80,144,'#dbffda','#17eac5','#057495'),'#caffed',3);
      path([0,-81,0,62,-22,2],'#86ffe7');path([0,-81,0,62,21,2],'#2dbbbd');
      path([-46,-8,-22,2,0,62,-41,28],'#02a6a5');
      path([46,-8,21,2,0,62,41,28],'#085790');
      path([-46,-8,-22,2,21,2,46,-8],null,'#fcfffbc4',2);
      c.save();c.rotate(-.35);c.beginPath();c.ellipse(0,10,74,23,0,0,tau);c.strokeStyle='#ffde87';c.lineWidth=4;c.stroke();c.restore();
      star(-22,-9,10,'#ffffff');
    }
    for(let j=0;j<5;j++)star(78*cos(j*4.2+i),64*sin(j*4.2+i),2+3*(1+sin(t*2+j*3)),col);
    c.restore();
  }
  function actor(x,y,cat,t,run,size){
    const ink='#101329',light='#fff2ca',trim='#ffc36b';
    c.save();c.translate(x,y);c.scale(size,size);
    const stride=sin(t*15)*run,breath=sin(t*2.6+(cat?0:1)),coat=cat?'#1b1c38':'#254873';
    oval(0,1,66,10,'#09061c77');
    if(cat){
      c.beginPath();c.moveTo(-34,-35);c.bezierCurveTo(-126,-11,-98,-96,-132,-70+breath*10);
      c.strokeStyle=ink;c.lineWidth=14;c.lineCap='round';c.stroke();
    }
    for(const f of [-1,1]){
      const a=f*(21+stride*10);
      oval(a,-17-f*stride*10,14,17,ink);oval(a+f*5,-7-f*stride*10,20,9,cat?'#25233a':'#b46f3d');
    }
    c.translate(0,breath*3-Math.abs(stride)*7);
    if(cat){
      path([-25,-92,-82,-99-breath*12,-143,-80+breath*16,-115,-78,-121,-64+breath*12,-37,-74],'#dd2948','#ff7556',2);
    }
    for(const f of [-1,1]){
      oval(f*46,-60+stride*f*10,16,30,coat);
      oval(f*49,-42+stride*f*10,14,15,cat?'#ffecdd':'#ced8df');
    }
    oval(0,-59,47,51,ink);oval(0,-60,44,47,coat);
    path([-32,-95,0,-52,33,-95],cat?'#e03254':light);
    for(let j=0;j<3;j++)oval(0,-57+13*j,3.6,3.6,trim);
    if(!cat)star(23,-48,11,trim);
    c.save();c.translate(0,-125);c.rotate(breath*.028+stride*.055);
    for(const f of [-1,1])if(cat){
      path([f*62,-5,f*59,-80,f*15,-38],ink,'#615278',2);
      path([f*53,-26,f*52,-62,f*30,-34],'#db6778');
    }
    oval(0,0,67,54,ink);oval(0,-2,64,52,cat?'#292840':'#bbc6ce');
    if(cat){
      oval(0,26,29,17,'#ffe6cb');
      path([-65,-15,-8,-9,0,-5,12,-10,65,-15,55,14,16,25,0,14,-18,25,-55,14],'#16162b','#a88660',2);
      for(const f of [-1,1]){
        const a=f*26;oval(a,4,16,12,'#ffe8a2');oval(a+3,3,6,11,ink);oval(a+7,0,3,3,'#ffffff');
        path([f*43,26,f*79,20],null,'#ffe7b2',2);path([f*42,29,f*77,34],null,'#ffe7b2',2);
      }
      path([-7,20,7,20,0,27],'#7e3444');arc(0,26,8,.12,PI-.12,ink,2);
      c.rotate(-.12);rect(-41,-98,82,62,metal(-41,82,['#0e101f','#48364c','#171126']));
      oval(0,-97,41,9,'#473550');rect(-41,-56,82,16,'#bd2142');oval(0,-39,60,10,ink);jewel(25,-52,7,11,trim);
    }else{
      for(const f of [-1,1]){
        const a=f*27;
        oval(a,5,29,33,light);oval(a,5,21,23,'#c58740');oval(a-3,4,15,18,ink);oval(a+3,-1,5,5,'#ffffff');
        path([f*5,-10,f*46,-23],null,'#6d4d45',5);
      }
      jewel(0,18,10,14,'#ed9a38');
      oval(0,-49,69,25,'#15263a');oval(0,-54,68,24,coat);
      band(0,-45,118,8);oval(0,-31,60,10,ink);star(0,-54,14,trim);
    }
    c.restore();c.restore();
  }
  bake();
  return function draw(t,{menu,selected=-1,extra=-1,outcome=null,progress=0}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2,2304/w);
    if(!(w*h))return;
    const pw=Math.round(w*dpr),ph=Math.round(h*dpr);
    if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
    c=out;c.setTransform(pw/W,0,0,ph/H,0,0);
    c.save();
    if(menu){c.translate(-95,-53);c.scale(1.22,1.22);}
    c.drawImage(plate,0,0,W,H);
    for(let i=0;i<3;i++){
      const x=centres[i],marked=i===selected||i===extra;
      if(marked){
        c.save();c.globalCompositeOperation='lighter';
        path([x-33,89,x+33,89,x+165,585,x-165,585],linear(84,496,'#fff5bc0d',colors[i]+'49'));
        oval(x,581,145,17,colors[i]+'63');c.restore();
      }
      exhibit(x,370,i,t,+marked);
    }
    for(let i=0;i<104;i++){
      const x=(i*83.7+t*3)%W,y=530-((i*729.6+t*(5+i%3))%510);
      c.globalAlpha=.4+.36*sin(i+t*1.4);
      oval(x+12*sin(t+i),y,1.8,1.8,'#ffe8bf');
    }
    c.globalAlpha=1;c.restore();
    if(menu){
      actor(1353,769,false,t,0,1.37);actor(1032,826,true,t,0,1.85);
    }else{
      const s=Math.min(1,progress/.68),f=s*s*(3-2*s);
      const left=outcome?centres[outcome.a.hall]-83:140;
      const right=outcome?centres[outcome.b.hall]+83:1460;
      const run=s>0&&s<1?1:0;
      const a=140+(left-140)*f,b=1460+(right-1460)*f;
      actor(a,710,true,t,run,.85);actor(b,712,false,t,run,.93);
      if(outcome&&s>=1){
        const x=outcome.blocked?b:a;
        for(let i=0;i<30;i++){
          const r=52+(i%6)*15+sin(i+t*2)*16;
          star(x+r*cos(i*4.6+t*.52),539+r*sin(i*4.6+t*.52),3+i%5,'#ffdf89');
        }
      }
    }
  };
}
