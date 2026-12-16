import {hazards,jelly,floor,stations,status,clamp,radius,lockTime} from './dive.js';

export function painter(canvas){
  const main=canvas.getContext('2d',{alpha:false});
  const {sin,cos,PI,atan2}=Math, tau=2*PI;
  let c,seed=39,t=0;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  function gradient(g,p){p.forEach((f,i)=>g.addColorStop(i/(p.length-1),f));return g;}
  const grad=(x,y,u,v,...p)=>gradient(c.createLinearGradient(x,y,u,v),p);
  const rad=(x,y,r,...p)=>gradient(c.createRadialGradient(x,y,0,x,y,r),p);
  function fill(f,s,w=1){
    if(f){c.fillStyle=f;c.fill();}
    if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke();}
  }
  function path(a,f,s,w){
    c.beginPath();
    for(let i=0;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);
    if(f)c.closePath();
    fill(f,s,w);
  }
  function line(a,s,w=1){path(a,null,s,w);}
  function oval(x,y,r,f,h=r,s,w=1,a=0){
    c.beginPath();c.ellipse(x,y,r,h,a,0,tau);fill(f,s,w);
  }
  function rect(x,y,u,v,f,r=0,s,w){
    if(!r&&!s){c.fillStyle=f;c.fillRect(x,y,u,v);return;}
    c.beginPath();c.roundRect(x,y,u,v,r);fill(f,s,w);
  }
  function halo(x,y,r,f,h=r){
    c.save();c.translate(x,y);c.scale(1,h/r);
    rect(-r,-r,2*r,2*r,rad(0,0,r,f,f.slice(0,7)+'00'));c.restore();
  }
  function local(x,y,k=1,a=0){
    c.save();c.translate(x,y);c.rotate(a);c.scale(k,k);
  }
  function make(w,h,f){
    const img=document.createElement('canvas');img.width=w;img.height=h;
    c=img.getContext('2d');f();return img;
  }
  const ocean=make(1600,900,()=>{
    rect(0,0,1600,900,grad(0,0,0,900,'#008e9f','#02557b','#053a62','#052440','#041529','#050f22'));
    halo(883,-29,1080,'#24f2e591',555);
    halo(944,-23,476,'#c1ffe1d5',201);
    for(let i=0;i<680;i++){
      const x=rand()*1600,y=rand()**2*145,r=4+rand()*84;
      oval(x,y,r,grad(x-r,0,x+r,0,'#4ddbee00',rand()<.65?'#7dffff38':'#0359883a','#8bfaf000'),.5+rand()*4,null,1,(rand()-.5)*.11);
    }
    for(let k=0;k<3;k++){
      const p=[];
      for(let x=-20;x<=1650;x+=7)p.push(x,430+k*105+72*cos(x*.013+k*4)+74*sin(x*.005+k*11)+38*rand()+40*sin(x*.036));
      path([...p,1660,900,-20,900],grad(0,260,0,900,'#05335960','#052342'),'#39a7ca23',2);
    }
    for(let i=0;i<1800;i++)oval(rand()*1600,rand()*900,rand()**3*1.6+.2,'#bbfff72b');
  });
  const noise=make(161,161,()=>{
    const im=c.createImageData(161,161);
    for(let i=0;i<im.data.length;i+=4){
      im.data[i]=im.data[i+1]=im.data[i+2]=rand()*255;
      im.data[i+3]=10;
    }
    c.putImageData(im,0,0);
  });
  const grain=main.createPattern(noise,'repeat');
  function branch(x,y,a,r,n,f,light){
    const u=x+sin(a)*r,v=y-cos(a)*r;
    line([x,y,u,v],f,n*1.36);
    if(n>1){
      branch(u,v,a+rand()*.9,r*.77,n-1,f,light);
      branch(u,v,a-rand()*.9,r*.75,n-1,f,light);
    }else{
      halo(u,v,6,light+'68');
      oval(u,v,1.4,light);
    }
  }
  function rock(x,y,r){
    const u=x+r/3;
    path([x-r,y+r,x-r*.57,y-r*.62,u,y-r,x+r,y+r],'#031325');
    path([x-r,y+r,x-r*.57,y-r*.62,u,y-r,x-r*.25,y-r*.26],
      grad(x,y-r,x,y+r,'#127481','#072841','#041225'));
    path([u,y-r,x+r,y+r,x+r*.47,y+.14*r],grad(x,y-r,x,y+r,'#09475a','#031025'));
  }
  // A bent mast, broken bulkheads and darkened portholes on the lost vessel.
  function wreck(){
    local(1735,665,1.32,-.18);
    const hull=grad(0,-238,0,92,'#0f7782','#093b51','#051831');
    for(const x of [-145,162]){
      line([x,-293,x,6],hull,9);line([x-36,-242,x+49,-242],hull,6);
      for(let i=0;i<3;i++)line([x,-290+i*26,x+111-i*18,-71],'#155066',2);
    }
    line([-145,-260,-12,-188,162,-265],'#124354',3);
    rect(-110,-178,214,140,hull);
    rect(-121,-191,243,24,hull);
    for(let i=0;i<8;i++)rect(-92+25*i,-151,15,21,'#061f32');
    path([-358,-94,-190,-55,49,-51,289,-136,273,-27,212,59,-246,64],hull,'#23677a',3);
    for(let i=0;i<21;i++){
      const x=i*26-278;oval(x,-17-Math.max(0,x*.28),8,'#021425',8,'#124156',3);
      line([x-13,-23,x-10,65],'#102a38',2);
    }
    for(let i=0;i<40;i++)rect(rand()*490-254,rand()*66-12,rand()*8,rand()*50,'#03192b99');
    c.restore();
  }
  const bed=make(7600,900,()=>{
    c.translate(800,0);
    for(let x=-800;x<6800;x+=67)rock(x,floor(x)+rand()*120,42+rand()*96);
    wreck();
    for(let j=-3;j<=3;j++){
      let x=5440+j*117,h=218+215*cos(j*.85);
      const g=grad(x-42,0,x+40,0,'#147081','#0b435b','#04213b');
      rect(x-28,680-h,56,h+72,g);
      for(let z=0;z<5;z++)rect(x-26+11*z,690-h,4,h,'#00152c63');
      rect(x-41,672-h,82,24,g);
      rect(x-50,668-h,100,9,'#0e6373');
      path([x-44,667-h,x,638-h,x+44,667-h],g);
      oval(x,670-h,4,'#39e8e8');halo(x,670-h,28,'#23f6ffc6');
    }
    for(let j=0;j<9;j++){
      let x=3110+j*65,h=90+rand()*114;
      rect(x-17,floor(x)-h,34,h+35,grad(x-17,0,x+21,0,'#176876','#041923'));
      oval(x,floor(x)-h,18,'#51ced4',6);
      halo(x,floor(x)-h,60,'#6adad676',240);
    }
    let p=[];
    for(let x=-800;x<=6800;x+=5)p.push(x,floor(x)+rand()*9-4);
    path([...p,6800,900,-800,900],'#021326','#16637a',3);
    for(let x=-800;x<=6800;x+=9){
      let y=floor(x);
      rock(x,y+rand()*80,5+rand()*43);
      if(rand()<.11)branch(x,y+.5,rand()-.5,rand()*19+8,5,'#0a7081','#3bd6d0');
      if(rand()<.4){
        for(let j=0;j<7;j++){
          let a=x+rand()*22,b=y-rand()*29;
          line([x,y+10,a,b],'#217689',2);oval(a,b,2.5,'#55f2e0',4);
        }
      }
    }
    for(let i=0;i<15;i++){
      let x=rand()*7300-750;
      rock(x,920,105+rand()*44);
      branch(x,890,rand()-.5,44,6,'#792864','#ff8f95');
    }
    // Launch elevator
    local(452,472);
    for(let x of [-155,155]){
      rect(x,-540,6,568,'#133a50');rect(x,-540,1,566,'#43b6bc');
      rect(x-17,-97,40,134,grad(x-16,0,x+18,0,'#11778a','#082844','#031332'),9);
      for(let y=-80;y<=22;y+=22)rect(x-4,y,12,6,'#60f4e0');
    }
    rect(-188,22,385,56,'#031427',8,'#16718a',3);
    for(let i=0;i<20;i++)rect(i*18-167,45,9,12,i%2?'#23344a':'#faac41');
    c.restore();
  });
  const coral=make(1800,900,()=>{
    for(let x=0;x<=1800;x+=16){
      let h=47+52*sin(x*.008)**2+48*sin(x*.019);
      for(let i=0;i<5;i++){
        let r=rand()*h,z=x+rand()*46-23;
        path([x-9,910,z-9,881-r*.6,z+sin(r)*27,890-r,z+5,886-r*.54,x+10,910],
          grad(x,900,z,899-r,'#02081a','#07284b','#156279'));
      }
      if(rand()<.08)branch(x,921,rand()-.5,25+rand()*27,5,'#4f245a','#f893b5');
    }
  });
  function whale(x,y,k){
    local(x,y,k,-.14);
    const a=sin(t*.58)*35;
    c.fillStyle=grad(0,-115,0,128,'#196083','#0c4365','#052842','#034363');
    c.beginPath();c.moveTo(379,-26);
    c.bezierCurveTo(318,-137,22,-124,-180,-56);
    c.bezierCurveTo(-276,-24,-338,a-5,-431,a-14);
    c.bezierCurveTo(-463,a-66,-527,a-81,-587,a-81);
    c.bezierCurveTo(-545,a-58,-527,a-13,-470,a);
    c.bezierCurveTo(-534,a+13,-543,a+52,-595,a+71);
    c.bezierCurveTo(-546,a+81,-452,a+60,-426,a+12);
    c.bezierCurveTo(-199,8,-75,114,162,91);
    c.bezierCurveTo(319,75,421,51,379,-26);
    c.fill();
    path([-80,-68,-216,-120,-189,-51],'#155a7b');
    for(let i=0;i<11;i++){
      let p=[];
      for(let j=0;j<=20;j++)p.push(108+j*13,23+i*6-j*j*.155+9*sin(j*.15));
      line(p,'#3076974d',1.8);
    }
    path([90,39,-112,161+sin(t)*10,-4,58],'#073753');
    for(let i=0;i<116;i++){
      const f=i/116;
      oval(322-f*635,-46+cos(f*8)*8+f**3*62+sin(i*48)*8,1+2*(1-f),'#7dfff972');
    }
    halo(257,7,28,'#76f6fc');oval(257,7,5,'#b5ffff');
    c.restore();
  }
  function medusa(x,y,k,calm){
    local(x,y,k);
    const color=calm?'#56fff0':'#ff73bb';
    const a=t*3+x;
    halo(0,0,151,color+'52');
    for(let i=0;i<=9;i++){
      let p=[];
      for(let j=0;j<=13;j++)p.push((i-4.5)*(10-.36*j)+sin(a+i+j*.61)*j*1.46,j*9+16*sin(i));
      line(p,grad(0,0,0,142,color,color+'00'),i%3?1.7:4);
    }
    c.scale(1+.09*sin(a),1-.08*sin(a));
    c.beginPath();c.moveTo(-69,11);
    c.bezierCurveTo(-67,-94,67,-94,69,11);
    c.lineTo(-69,11);
    fill(grad(0,-71,0,13,color,'#6c438684',color+'9a'),color,2);
    for(let j=-3;j<=3;j++){
      c.beginPath();c.moveTo(0,-66);c.quadraticCurveTo(j*19,-48,j*21,11);fill(null,color+'88',1.5);
    }
    oval(0,11,69,'#59246163',9,color,3);halo(0,7,63,color,21);
    for(let i=-3;i<=3;i++)oval(i*19,sin(i)*2+10,2,'#fffff7');
    c.restore();
  }
  function fish(x,y,k){
    local(x,y,k);
    const f='#032d49';
    path([-12,0,-2,-6,11,-4,16,0,9,4,0,5,-12,0,-20,6,-18,-6],f);
    line([-7,-3,2,-5,11,-4],'#48bfcc',.8);
    c.restore();
  }
  function craft(x,y,k,dir,tilt,boost){
    local(x,y,k,tilt);c.scale(dir,1);
    const light='#9cffff',ink='#051120';
    c.globalCompositeOperation='lighter';
    path([84,-4,566,-171,590,152,84,11],grad(83,0,567,0,'#6de9fa85','#25cbf83d','#2acbff00'));
    path([65,17,394,106,425,183,65,26],grad(65,0,420,0,'#acfff68f','#57def400'));
    for(let i=0;i<18;i++){
      const d=((i*27+t*(boost?210:82))%133);
      oval(-103-d,sin(i*54+d*.06)*8-d*.2,1.3+sin(i*75),null,2,light,1);
    }
    halo(-101,0,boost?167:82,'#12dfff99',boost?31:15);
    c.globalCompositeOperation='source-over';
    const copper=grad(0,-45,0,44,'#fff3ad','#ffb82f','#ce5c14','#572016','#15121a');
    const dark=grad(0,-48,0,51,'#4987a0','#182f44','#071528','#020814');
    const rim=grad(12,-28,69,26,'#b6efff','#304c58','#081223','#4c6d77');
    path([-42,-26,-28,-58,-3,-58,12,-25],dark,ink,2);
    rect(-41,-60,42,6,copper,2);line([-22,-60,-22,-81,-8,-81],ink,4);
    oval(-8,-81,2,'#ffc569');
    rect(-25,-52,14,6,light);
    path([-61,10,-101,-46,-83,-46,-31,-3],copper,ink,2);
    rect(-98,-14,51,28,dark,3,ink,2);
    oval(-99,0,5,ink,32,'#395877',2);
    oval(-101,0,2,'#b9faff',8+18*Math.abs(sin(t*26)));
    oval(-3,0,88,copper,40,ink,2.5);
    for(let j=-2;j<=2;j++){
      let u=j*14-36;
      line([u,-29,u-5,-11,u-5,18,u,32],'#491e22a4',2);
    }
    rect(-64,-4,54,11,dark,4);
    for(let j=0;j<5;j++)rect(-61+10*j,-1,5,3,'#fed279');
    rect(-51,25,56,19,dark,8,ink,2);
    rect(-66,41,126,7,rim,3);
    oval(38,-3,44,rim,43,ink,2);
    oval(38,-3,36,ink);
    oval(38,-3,31,rad(24,-21,60,'#fbffff','#2adefa','#074778','#02091d'),31,light,1.4);
    oval(25,-19,12,'#f4ffff94',6,null,1,-.63);
    for(let i=0;i<16;i++)oval(38+39*cos(i*PI/8),-3+38*sin(i*PI/8),1.62,'#98bdc8');
    rect(74,-4,14,14,ink,4);
    for(let [u,v] of [[87,4],[65,19],[-56,-21]]){
      halo(u,v,38,'#77faffc0');oval(u,v,3.3,'#f3ffff');
    }
    halo(-29,-61,16,'#ff7647b6');oval(-29,-61,3,'#ffdf85');
    c.restore();
  }

  return function draw(s,seconds){
    t=seconds;
    const title=!s;
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2,2048/w);
    const W=Math.round(w*dpr),H=Math.round(h*dpr);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
    const wide=clamp(w/h*900,1020,2300);
    const cam=title?1380-wide*.605:clamp(s.x-wide*.5,74-wide*.2,5960-wide*.78);
    const {goal,distance,pulse,boost,shock,inZone}=title?{}:status(s);
    c=main;
    c.setTransform(W/1600,0,0,H/900,0,0);
    c.drawImage(ocean,0,0);
    for(let i=0;i<36;i++){
      const x=920+sin(i*12.35)*701+cos(i+t*.42)*18;
      const u=x+(x-1462)*.51;
      path([x,0,x+18+sin(i*3)*13,0,u+44,777,u-77,777],grad(x,0,u,708,'#9dffff16','#61f6fe03','#61f6fe00'));
    }
    c.setTransform(W/wide,0,0,H/900,0,0);
    whale(wide*(.61+.16*sin(t*.062))-(cam-320)*.05,264+sin(t*.3)*34,wide/1700);
    for(let i=0;i<77;i++){
      let x=(t*54+i*82-cam*.17+wide*6)%(wide+250)-125;
      let y=301+71*sin(i*88)+45*cos(x*.006)+123*(i%2);
      fish(x,y,.39+.22*cos(i*7)+.43*(i%2));
    }
    for(let j=0;j<8;j++)medusa(((452+j*707+wide*3-cam*.31)%wide),429+sin(j*14+t*.34)*162,.24+.16*cos(j*9),true);
    if(!title){
      rect(0,0,wide,900,'rgba(6,1,38,'+s.x/17000+')');
    }
    local(-cam,0);
    c.drawImage(bed,-800,0);
    for(const x of hazards)if(x>=cam-150&&x<cam+wide+150)medusa(x,jelly(x,t),1,boost||pulse<2);
    if(title){
      medusa(cam+wide*.86,381+sin(t)*13,1.36,false);
      medusa(cam+wide*.47,573+sin(t*.53)*16,.68,true);
      craft(cam+wide*.638,481+sin(t*.91)*17,wide/893,1,-.09+.035*sin(t),false);
    }else{
      const {x,y,dir}=s;
      if(s.found||pulse<4){
        const u=goal.x,v=goal.y;
        local(u,v);
        c.setLineDash([13,7]);
        oval(0,0,radius,'#ffd6680a',radius,'#ffdc81a2',2);c.setLineDash([]);
        halo(0,0,103,'#f9b33d99');
        local(0,6*sin(t*2),1,PI/4);
        rect(-20,-20,40,40,'#2f2637',6,'#ffe0a4',3);
        rect(-11,-11,22,22,'#ffce69',3);c.restore();c.restore();
        if(!inZone){
          const a=atan2(v-y,u-x);
          local(x,y,1,a);
          path([124,-13,155,0,124,13,130,0],'#ffe5a5','#5a2b18',1.5);
          c.restore();
        }
        if(s.work>0){
          const arm=[x,y+34,(x+u)/2-23,(y+v)/2+58,u,v];
          line(arm,'#03111a',15);line(arm,'#d79932',8);line(arm,'#ffe68a',2);
          for(let i=0;i<3;i++)oval(arm[2*i],arm[2*i+1],10,'#0d2c45',10,'#ffe39c',4);
          c.beginPath();c.arc(u,v,48,-PI/2,tau*s.work/lockTime-PI/2);fill(null,'#fff5a4',6);
        }
      }
      if(pulse<2.6){
        c.globalAlpha=1-pulse/2.6;
        for(let i=0;i<2;i++)oval(x,y,29+435*pulse+i*26,null,29+435*pulse+i*26,'#80fff6',2);
        c.globalAlpha=1;
      }
      craft(x,y+3*sin(t*2),1,dir,dir*s.vy*.00069,boost);
      if(boost)oval(x,y,124,'#7bfaff13',80,'#5ff7fbba',3);
      if(shock)halo(x,y,319,'#ff4b92ba');
    }
    c.restore();
    const offset=(cam*1.43%1800+1800)%1800;
    for(let u=-offset;u<wide;u+=1800)c.drawImage(coral,u,0);
    for(let i=0;i<257;i++){
      let x=((i*719.13+wide*13-cam*1.27+t*11)%wide+wide)%wide;
      let y=(i*97.88+900-(t*(11+i%14))%900)%900;
      let r=1.4+sin(i*1.85);
      if(i%13===0)halo(x,y,r*7,'#7cfaff92');
      oval(x,y,r,'#dffeff72');
    }
    c.setTransform(W/1600,0,0,H/900,0,0);
    rect(0,0,1600,900,rad(800,440,960,'#00012000','#00012000','#02071f98'));
    rect(0,682,1600,218,grad(0,682,0,900,'#00031a00','#00051b79'));
    c.resetTransform();rect(0,0,W,H,grain);
  };
}
