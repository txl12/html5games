// The observatory is composed in a 1600 × 900 design space. Bake the landscape,
// woodwork, instruments and grain together; only clockwork and lights move.
export function createScene(canvas) {
  const out = canvas.getContext('2d', {alpha:false});
  const plate = document.createElement('canvas');
  let c, night, seed, W, H, lastWidth, lastHeight, lastDpr;
  const tau = Math.PI * 2, { sin, cos } = Math;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function blend(g, stops) {
    stops.forEach((v,i) => g.addColorStop(i/(stops.length-1), v));
    return g;
  }
  const grad = (x,y,u,v,...a) => blend(c.createLinearGradient(x,y,u,v),a);
  const wash = (x,y,r,...a) => blend(c.createRadialGradient(x,y,0,x,y,r),a);
  function style(fill,s,w) {
    if (fill) { c.fillStyle=fill; c.fill() }
    if (s) { c.strokeStyle=s; c.lineWidth=w; c.stroke() }
  }
  function poly(a,f,s,w=1) {
    c.beginPath();
    for(let i=0;i<a.length;i+=2) c.lineTo(a[i],a[i+1]);
    if(f) c.closePath();
    style(f,s,w);
  }
  function box(x,y,u,v,f,r=0,s,w=1) {
    if (!s && !r) { c.fillStyle=f; c.fillRect(x,y,u,v); return }
    c.beginPath(); c.roundRect(x,y,u,v,r); style(f,s,w);
  }
  function oval(x,y,r,f,s,w=1,h=r,a=0) {
    c.beginPath(); c.ellipse(x,y,r,h,a,0,tau); style(f,s,w);
  }
  function arc(x,y,r,a,b,s,w=1) {
    c.beginPath(); c.arc(x,y,r,a,b); style(null,s,w);
  }
  function glow(x,y,r,f,h=r) {
    c.save(); c.translate(x,y); c.scale(1,h/r);
    box(-r,-r,2*r,2*r,wash(0,0,r,f,f.slice(0,7)+'00')); c.restore();
  }
  function star(x,y,r,f) {
    poly([x,y-r*1.55,x+r*.17,y-r*.22,x+r,y,x+r*.17,y+r*.22,x,y+r*1.55,x-r*.17,y+r*.22,x-r,y,x-r*.17,y-r*.22],f);
  }
  const gold = '#f8cb80', light = '#fff0b2', ink = '#130f1a';
  const metal = (x,y,u,v) => grad(x,y,u,v,'#713522','#ffdd8a','#a25e2c','#4c2523','#c68b46','#704120','#22121a');
  const brass = (x,y,w,h,r=0) => {
    box(x,y,w,h,metal(x,y,x+w,y),r,ink,2);
    box(x+r,y+1,w-2*r,1.4,'#fdd88baa');
    box(x+r,y+h-3,w-2*r,2,'#1e0e15aa');
  };
  function sphere(x,y,r,hi='#ffcc77',lo='#723527') {
    oval(x,y+1,r+1,ink);
    oval(x,y,r,wash(x-r*.42,y-r*.43,r*1.35,light,hi,lo,ink));
    arc(x,y,r*.92,.5,1.9,hi,Math.min(1,r/7));
  }
  function skyline() {
    const n = night, x = 547, y = n?216:360;
    box(0,0,1600,900,n?grad(0,0,0,670,'#081035','#243779','#1c85ae','#9ce7d1','#128394'):
      grad(0,0,0,640,'#49284b','#bb5553','#ff9957','#ffdc90','#ffeea3'));
    glow(x,y,620,n?'#0084ceaa':'#ffeb80de',510);
    if(n) {
      for(let i=0;i<5;i++) {
        const p=[0,0];
        for(let j=0;j<=1600;j+=8) p.push(j,215+i*18+63*sin(j*.006+i*.09)+22*cos(j*.011));
        poly([...p,1600,0],grad(0,90,0,350,'#20ebd800','#39ffd414','#68fff735'));
      }
      for(let i=0;i<1100;i++) {
        let X=rand()*1600,Y=rand()*400;
        oval(X,Y,rand()**3*1.3+.25,'#f5feffaa');
        if (rand()<.024) star(X,Y,rand()*5+2, '#ccffff');
      }
    }
    glow(x,y,222,n?'#56dff788':'#fff379ad');
    for(const r of [64,88,92,152]) oval(x,y,r,null,n?'#bffffe55':'#fff6bc73');
    glow(x,y,92,n?'#abfeff':'#ffffc8');
    oval(x,y,45,n?'#e1fff9':'#fffedd');
    if (n) {
      c.save(); c.beginPath(); c.arc(x,y,45,0,tau); c.clip();
      for(let i=0;i<44;i++) oval(x+rand()*90-45,y+rand()*90-45,rand()*9,'#629abe16');
      c.restore();
    }
    // A sea of wind-blown clouds with lit crests.
    for(let i=0;i<78;i++) {
      const X=rand()*1690-70, Y=90+rand()*362, R=rand()*145+35;
      let p=[];
      for(let j=-1;j<=1;j+=.04){
        const h=(.6+.18*sin(j*15)+.12*sin(j*28)+.56*cos(4*j))*Math.max(0,1-j*j);
        p.push(X+R*j,Y-R*.118*(h+rand()*.09));
      }
      poly([...p,X+R,Y+3,X-R,Y+5],grad(0,Y-R*.18,0,Y+5,n?'#95ecff48':'#ffefa78a',n?'#526acc13':'#ffb77c08'));
    }
    if(!n) for(let i=0;i<9;i++) {
      let X=620+rand()*125,Y=230+rand()*60,a=rand()*5+3;
      poly([X-a,Y-a/3,X,Y,X+a,Y-a*.7,X,Y+2],'#522532');
    }
    const ranges=n?['#5889ab','#306492','#193f63','#0d2945']:['#dd7954','#b25548','#7d3544','#4b2438'];
    for(let k=0;k<4;k++) {
      let base=380+k*61, p=[];
      for(let i=0;i<=1600;i+=4) {
        const r=sin(i*.019+k)+.31*cos(i*.052+k*8)+.13*sin(i*.11)+rand()*.08;
        const z=base+56*cos((i-516)/205)+r*21;
        p.push(i,z);
      }
      poly([...p,1600,700,0,700],grad(0,base-52,0,base+82,ranges[k],n?'#98dfdf':'#ffcb87'),n?'#95e6eb':'#ffd581',1);
      for(let i=0;i<105;i++) {
        let a=rand()*399|0;
        poly([p[a*2],p[a*2+1],p[a*2]-18,p[a*2+1]+75,p[a*2]+32,p[a*2+1]+56],
          grad(0,p[a*2+1],0,p[a*2+1]+53,'#fff3b41a','#fff3b400'));
      }
      if(k<2) continue;
      for(let i=0;i<110;i++) {
        let a=rand()*399|0;
        let X=p[a*2],Y=p[a*2+1]+35, w=rand()*16+3,h=20+rand()*55;
        if(i%13===0) h+=68;
        const f=ranges[k];
        box(X-w,Y-h,w*2,h+55,f);
        if(!n||rand()<.48) {
          if(i%3) poly([X-w*1.5,Y-h,X,Y-h-w*3.7,X+w*1.5,Y-h],f);
          else oval(X,Y-h,w,f);
          box(X,Y-h-w*5,1,w*5,f);
          box(X-w,Y-h+7,w*2,1,n?'#67ddee':'#ffc385');
        }
        for(let j=0;j<h/11;j++) if(rand()<.58) box(X-w*.66,Y-h+11+j*11,2.5,4.5,n?'#80ecff':'#ffda75');
      }
      box(0,base-75,1600,215,grad(0,base-75,0,base+132,'#ffebbc00',n?'#39b7c560':'#fc9d588f'));
    }
  }
  function windowFrame() {
    let edge=night?'#0e1d32':'#40202b';
    for(const [r,w,s] of [[940,285,ink],[807,57,edge],[791,18,metal(0,0,1510,620)],[760,3,gold],[754,1,gold],[727,6,edge]])
      arc(800,766,r,Math.PI,tau,s,w);
    for(let i=-6;i<=6;i++) {
      if(night&&(i===3||i===-1)) continue;
      c.save(); c.translate(800,766); c.rotate(i*.236);
      box(-8,-810,16,185,edge);
      box(-4,-803,2,175,gold);
      poly([-20,-722,0,-669,20,-722,0,-775],edge,gold);
      star(0,-722,12,gold);
      sphere(0,-634,9);
      poly([0,-631,-4,-618,0,-603,4,-618],gold);
      c.restore();
    }
    for(let i=-6;i<6;i++) {
      if(night&&[-2,-1,2,3].includes(i)) continue;
      arc(800,766,642,-Math.PI/2+i*.236,-Math.PI/2+(i+1)*.236,edge,5);
      arc(800,766,640,-Math.PI/2+i*.236,-Math.PI/2+(i+1)*.236,gold);
      let a=(i+.5)*.236;
      star(800+sin(a)*640,766-cos(a)*640,5,light);
    }
    for(let x of [97,1484]){
      for(let y=0;y<=603;y+=104) {
        box(x-84,y,168,103,grad(x-60,0,x+60,0,ink,edge,ink),2,ink,4);
        poly([x-79,y+7,x+70,y+7,x+83,y+102], '#080b1730');
      }
      for(let j=-1;j<=1;j++){
        let a=x+j*62;
        box(a-19,0,38,651,grad(a-22,0,a+18,0,'#bd8946',edge,ink,edge,'#9e5d36'));
        for(let y of [212,234,523,574]) brass(a-24,y,48,12);
      }
      poly([x-65,244,x,319,x+65,244,x,498],edge,'#cc874d',3);
      star(x,359,34,'#cb8c47');
    }
    for(let x=210;x<1460;x+=60) {
      if(night&&x>550&&x<781) continue;
      box(x-9,556,18,116,edge);
      oval(x,589,14,edge);
      if(x%3===0) box(x+8,556,1,104,gold);
      box(x-30,551,61,13,edge);
      box(x-30,551,61,2,gold);
    }
    if(!night){
      for(let i=0;i<9;i++) {
        let X=335+rand()*396;
        poly([X,52,X+rand()*93+5,52,X+495,753,X+278,753],
          grad(0,105,0,753,'#ffda6910','#ffef9e35','#ffdf9300'));
      }
    }
  }
  function table() {
    for(let i=0;i<8;i++) {
      let y=632+i*38;
      box(0,y,1600,37,grad(0,y,1530,y,ink,'#753e2e','#bf7442','#4e2826',ink));
      box(0,y,1600,2,'#eda05e8a');
      for(let j=0;j<38;j++) box(rand()*1600,y+rand()*35,rand()*320,rand()*2,rand()>.5?'#ffbe6419':'#190c1a32');
    }
    for(let i=0;i<9;i++) {
      c.save(); c.translate(52+i%2*1510,718-i*25); c.rotate((rand()-.5)*.17);
      box(-213,-48,392,59,i%3?'#512129':'#182634',7,ink,3);
      box(-180,-41,346,46,grad(-180,0,184,0,'#663e2e','#c9905a','#805232'));
      for(let k=0;k<15;k++) box(-175,-40+k*3,rand()*330,1,'#21142588');
      for(let a of [-181,-156,111,159]) brass(a,-46,10,55);
      c.restore();
    }
    c.save(); c.translate(608,764); c.transform(1,.08,-.65,.59,0,0);
    box(-205,-147,444,318,'#452529');
    box(-211,-153,444,318,grad(-134,55,182,75,'#a5683d','#e6b564','#855533'));
    box(-201,-143,424,298,null,2,'#68452b',3);
    for(let r of [46,78,102,123,130]) oval(0,0,r,null,'#75462e',1.5);
    for(let i=0;i<24;i++){
      c.rotate(tau/24); poly([0,0,-5,92,0,130,5,92],null,'#754426');
      star(0,65,rand()*5+4,'#794826');
    }
    c.restore();
  }
  function telegraph() {
    c.save(); c.translate(331,581);
    glow(0,95,223,'#190b14',85);
    for(let x of [-92,92]) {
      box(x-13,-69,26,120,metal(x-15,0,x+11,0),6,ink,4);
      sphere(x,-78,23);
    }
    brass(-138,-108,276,37,13);
    brass(-82,-141,164,95,32);
    box(-71,-137,142,90,grad(0,-137,0,-57,'#ad642c','#ffe3a0','#dd9552','#603327'),14,ink,2);
    for(let i=0;i<24;i++) box(i*5-59,-108,i%3?2:4,5,'#401e20');
    box(-51,-82,105,69,'#eac485',3,ink,1);
    for(let j=0;j<5;j++) for(let i=0;i<16;i++) if(rand()<.45) box(i*6-47,-75+j*9,4,3,ink);
    for(let j of [-1,1]) {
      const x=107*j;
      for(let y=-21;y<34;y+=6) brass(x-30,y,60,6,2);
      sphere(x,-37,13,'#d67e35');
      brass(x-34,-26,68,10);
    }
    box(-153,37,306,66,grad(0,37,0,103,'#d08748','#673022','#371824'),9,ink,5);
    brass(-158,88,316,14,6);
    brass(-146,26,292,45,6);
    box(-95,0,190,43,'#261820',7,'#bd753a',4);
    for(let i=-4;i<=4;i++) for(let j=0;j<2;j++) {
      const x=i*27+j*5,y=40+j*25;
      oval(x,y+3,11,ink,ink,2,8);
      oval(x,y-1,10,j?'#4f3633':'#fee2a5',gold,1.8,7);
      box(x-3,y-2,6,2,j?gold:ink);
    }
    for(let x of [-128,128]) sphere(x,71,7);
    c.restore();
  }
  function clockFace() {
    c.save(); c.translate(990,370);
    const rim=metal(-182,-189,178,172);
    glow(0,341,287,'#130d16',78);
    for(let j of [-1,1]) {
      c.save(); c.scale(j,1);
      poly([175,121,202,116,153,285,212,321,83,320,125,282],rim,ink,6);
      poly([162,228,151,293,188,316,133,316],ink,gold);
      sphere(151,277,15); c.restore();
    }
    brass(-78,159,156,165,10);
    for(let x=-56;x<60;x+=16) brass(x,241,15,73,4);
    for(let j=0;j<3;j++) brass(-170-j*23,301+j*17,340+j*46,20,8);
    for(let x of [-180,180]) sphere(x,330,9);
    oval(0,7,243,ink,ink,6);
    oval(0,0,243,rim,ink,3);
    oval(0,0,230,'#241825',gold,2);
    for(let r of [240,234,225,211,194,187,181]) oval(0,0,r,null,rim,r===187?9:2);
    for(let j=0;j<120;j++) {
      c.rotate(tau/120);
      box(-1,-224,2,j%5?7:12,j%5?'#dda35c':light);
      if(j%5===0) star(0,-202,5,gold);
      if(j%10===0) sphere(0,-235,5);
    }
    // Midnight enamel sky with inset constellations.
    oval(0,0,179,wash(-77,-91,267,'#267084','#143c58','#0f1f34','#291927'));
    for(let i=0;i<217;i++){
      const r=Math.sqrt(rand())*175,a=rand()*tau;
      oval(r*cos(a),r*sin(a),rand()*1.25,'#ffecafff');
    }
    for(let j=0;j<12;j++) {
      c.rotate(tau/12); let p=[];
      for(let i=0;i<6;i++) {
        let x=i*11-28,y=-124-rand()*40;
        p.push(x,y); oval(x,y,1+rand()*1.5,light);
      }
      poly(p,null,'#ffe4a8a1');
      poly([0,0,-47,-174,47,-174,0,0],null,'#b69c6266');
    }
    for(let r of [171,120,115,85,81,56]) oval(0,0,r,null,gold,r===120?3:1);
    for(let j=0;j<24;j++) {
      c.rotate(tau/24);
      poly([-5,-39,0,j%2?-71:-102,6,-39],rim,gold,1);
      if(!(j%3)) star(0,-99,9,gold);
    }
    for(let j=0;j<4;j++) {
      c.rotate(tau/4);
      poly([0,-286,-22,-247,0,-186,22,-247],rim,ink,3);
      poly([0,-264,-13,-245,0,-209,13,-245],ink,gold);
      sphere(0,-241,9,'#61efff','#155472');
    }
    sphere(0,0,50);
    oval(0,0,37,ink,gold,3);
    sphere(0,0,30,'#75eaf8','#275770');
    c.restore();
  }
  function beacon() {
    c.save(); c.translate(1320,669);
    glow(0,87,151,'#0e0915',47);
    for(let i=0;i<3;i++) {
      let r=99-i*11;
      brass(-r,72-i*16,2*r,21,10);
      oval(0,66-i*15,r-4,'#46262a',gold,2,13);
    }
    for(let j of [-1,1]) {
      brass(57*j-9,-126,18,158,6);
      sphere(j*57,29,13);
      sphere(j*57,-126,13);
    }
    brass(-72,-147,144,19,8);
    poly([-59,-147,0,-189,59,-147],metal(-58,0,56,0),ink,3);
    sphere(0,-187,12);
    glow(0,-41,124,'#24dcffa9');
    poly([0,-126,42,-53,0,27,-42,-53],grad(-27,-102,51,9,'#fafff4','#54eaee','#186aa4','#282667'),'#d4ffff',2);
    poly([-42,-53,0,-126,0,-36],'#f6ffffab');
    poly([0,-36,42,-53,0,27],'#1c325093');
    star(-12,-67,12,light);
    c.restore();
  }
  function ivy(x,y,len,dir,width) {
    let a=0;
    for(let i=0;i<len;i++) {
      let u=x+dir*10+sin(a)*6,v=y+9*rand()+sin(a)*7;
      poly([x,y,u,v],null,'#173139',4);
      c.save(); c.translate(x,y); c.rotate((i%2?2.6:-.36)+rand()*1.03);
      const r=width*(.21+rand());
      poly([0,0,r*.37,-r*.3,r,-r*.26,.54*r,r*.15],grad(0,0,r,0,'#0a1d27','#257268','#6ea36c'));
      poly([0,0,r,-r*.26,.54*r,r*.15],'#051a2677');
      if(rand()<.11) {
        glow(0,0,21,'#59ffde88');
        star(0,0,4,'#96fff7');
      }
      c.restore(); x=u; y=v; a+=.18;
    }
  }
  function bake() {
    plate.width=W; plate.height=H; seed=174;
    c=plate.getContext('2d',{alpha:false});
    c.setTransform(W/1600,0,0,H/900,0,0);
    skyline(); windowFrame(); table();
    poly([220,667,417,669,285,873,0,899,0,780],grad(0,660,0,860,'#160d23b0','#160d2300'));
    poly([814,679,1154,660,1600,880,1097,877],grad(0,660,0,853,'#120f24b0','#120f2400'));
    telegraph(); clockFace(); beacon();
    if(night) {
      for(let x of [0,45,90,163,1430,1550,1610,1282,1190,353]) ivy(x,-35,rand()*67+12,rand()*.5-.25,38);
      for(let i=0;i<11;i++) ivy(i%2?1550:50,495+i*39,30+rand()*27,i%2?-1:1,44);
      ivy(800,217,30,-.21,26); ivy(818,187,25,.34,16);
      ivy(131,462,16,1,28);
      // Chipped enamel, tarnish, and fine fractures in the glass.
      for(let i=0;i<2500;i++) {
        let x=270+rand()*1100,y=100+rand()*685;
        if((x-990)**2+(y-370)**2<240**2||y>660) oval(x,y,rand()*2.4,'#00162750');
      }
      poly([1112,235,1088,297,1129,349,1123,376,1156,421],null,'#d6fff990',1.6);
      poly([1088,297,1047,250,1011,245],null,'#d6fff970',1);
      box(0,0,1600,900,'#03355752');
    } else {
      c.globalCompositeOperation='lighter';
      glow(548,365,158,'#ffac401d');
      glow(547,360,68,'#ffbf5477');
      glow(805,206,68,'#ffae584a');
      glow(805,206,62,'#ffe19599',2.8);
      star(805,206,7,light);
      c.globalCompositeOperation='source-over';
    }
    // Soft edge falloff and a little paper texture to unify the illustration.
    box(0,0,1600,900,wash(800,378,915,'#06061500','#06061507','#06061580'));
    box(0,620,1600,280,grad(0,620,0,900,'#10091a00','#0f091998'));
    const grain=document.createElement('canvas'); grain.width=grain.height=180;
    const gc=grain.getContext('2d'), image=gc.createImageData(180,180);
    for(let i=0;i<image.data.length;i+=4) {
      let n=rand()*255;
      image.data[i]=image.data[i+1]=image.data[i+2]=n; image.data[i+3]=13;
    }
    gc.putImageData(image,0,0);
    c.resetTransform();
    box(0,0,W,H,c.createPattern(grain,'repeat'));
  }
  function animate(t,stage,pulse) {
    c.save(); c.translate(990,370);
    for(let i=0;i<3;i++) {
      let r=[83,117,170][i], a=t*(i+1)*.029*(i===1?-1:1)+i*2.3+.3;
      arc(0,0,r,a-.9,a,'#fff0bacc',2.5);
      sphere(cos(a)*r,sin(a)*r,8+i*3,i===1?'#7deffa':gold,i===1?'#075169':'#793930');
    }
    c.restore();
    c.globalCompositeOperation='lighter';
    if (night) {
      let q=(t%13)-2;
      if(q>0&&q<1.4) {
        let x=852-q*327,y=70+q*161;
        poly([x,y,x+152,y-74,x,y+3],grad(x,y,x+152,y-74,'#bbfafaee','#79edff00'));
        glow(x,y,9,'#8deafb');
      }
    }
    for(let i=0;i<72;i++) {
      let x=(59.597*i+sin(t*.29+i*21)*29)%1530;
      let y=(99*i+1800-(t*(7+i%7))%900)%900;
      let a=.49+.42*sin(t*1.2+i);
      c.globalAlpha=a;
      if(i%4===0) glow(x,y,9,night?'#48fce36b':'#ffc2537d');
      oval(x,y,1+(i%4===0),night?'#8adfdc':'#ffcf79');
    }
    for(let i=0;i<3;i++) {
      const [x,y]=[[330,599],[990,370],[1320,618]][i];
      let active=stage>i;
      c.globalAlpha=(active?.75:.17)+.094*sin(t*2+i);
      const f=i===0?'#ffa84e':'#59eaff';
      glow(x,y,active?149:86,f+'8f');
      if(active) {
        glow(x,y,118,f,3.2); star(x,y,12,light);
        if(i===0) for(let j=-3;j<=3;j++) oval(x+22*j,y,3,light);
        if(i===1) {
          arc(x,y,189,0,tau,'#7fffea',2);
          for(let j=0;j<8;j++) {
            let a=t*.15+j*tau/8;
            star(x+cos(a)*189,y+sin(a)*189,6,light);
          }
        }
        if(i===2) {
          poly([x-15,y,x-82,0,x+82,0,x+15,y],grad(x,0,x,y,'#36dfff00','#9df6ff99'));
          glow(x,y,54,'#56fafe');
        }
      }
    }
    c.globalAlpha=1;
    if(pulse>0) {c.globalAlpha=Math.min(1,pulse); glow(990,370,895,night?'#86eaff':'#fff1a8')}
    c.globalCompositeOperation='source-over'; c.globalAlpha=1;
  }
  return function draw(era,t,stage,pulse=0) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) return;
    const dpr=Math.min(devicePixelRatio||1,2,2400/w);
    if(w!==lastWidth||h!==lastHeight||dpr!==lastDpr||night!==!!era) {
      lastWidth=w; lastHeight=h; lastDpr=dpr; night=!!era;
      W=canvas.width=Math.round(w*dpr);
      H=canvas.height=Math.round(h*dpr);
      bake();
    }
    c=out;
    c.resetTransform(); c.drawImage(plate,0,0);
    c.setTransform(W/1600,0,0,H/900,0,0);
    animate(t,stage,pulse);
  };
}
