import * as T from './three.js';
import {locations,islands} from './atlas.js';
import {worldPos,clamp} from './voyage.js';

const {sin,cos,abs,hypot,PI,random}=Math;
const tau=PI*2;
const aqua=0x77faff,blue=0x629fff,white=0xfffce6,gold=0xffcb60,pink=0xff98bc;
const min1=x=>clamp(x,0,1);
const ease=x=>x*x*(3-2*x);

// One dynamic buffer for all ribbons, another for the camera-facing flecks.
// The colours below are display-space tints against the sRGB canvas. Partial
// additive blending keeps the cores coloured even against the daylight sky.
function batch(scene,capacity,sparks){
  const geo=new T.BufferGeometry(),material=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec4 rgba;
      attribute vec3 offset;
      varying vec2 coords;
      varying vec4 tint;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        coords=offset.xy;
        tint=rgba;
        float d=-eye.z;
        tint.a*=smoothstep(.38,1.74,d)*(1.-smoothstep(175.,620.,d));
        ${sparks?'eye.xy+=offset.xy*offset.z;':''}
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 coords;
      varying vec4 tint;
      void main(){
        ${sparks?`
          vec2 p=abs(coords);
          float r=length(p);
          float a=pow(max(0.,1.-r),3.);
          float spike=pow(max(0.,1.-min(p.x,p.y)*12.),2.)*max(0.,1.-r);
          float power=a*.91+spike*.54;
          float core=1.-smoothstep(.04,.31,r);`
        :`
          float edge=abs(coords.y);
          float power=pow(max(0.,1.-edge),2.);
          float core=1.-smoothstep(0.,.18,edge);`}
        float alpha=min(1.,power*tint.a);
        gl_FragColor=vec4(mix(tint.rgb,vec3(1.),core*.35)*alpha,alpha*.88);
      }`
  });
  const data=new T.InterleavedBuffer(new Float32Array(capacity*4*10),10);
  data.setUsage(T.DynamicDrawUsage);
  for(const [k,size,offset] of [['position',3,0],['rgba',4,3],['offset',3,7]])
    geo.setAttribute(k,new T.InterleavedBufferAttribute(data,size,offset));
  const index=new Uint16Array(6*capacity);
  for(let i=0;i<capacity;i++){
    const j=i*4;
    index.set([j,j+1,j+2,j+1,j+3,j+2],i*6);
  }
  geo.setIndex(new T.BufferAttribute(index,1));
  const mesh=new T.Mesh(geo,material);mesh.visible=false;mesh.frustumCulled=false;
  mesh.renderOrder=sparks?52:51;scene.add(mesh);
  let ptr=0;
  function vertex(x,y,z,c,a,u,v,size){
    if(ptr>=data.array.length)return;
    const q=data.array;
    q[ptr++]=x;q[ptr++]=y;q[ptr++]=z;
    q[ptr++]=(c>>16&255)/255;q[ptr++]=(c>>8&255)/255;
    q[ptr++]=(c&255)/255;q[ptr++]=a;
    q[ptr++]=u;q[ptr++]=v;q[ptr++]=size;
  }
  function flush(){
    mesh.visible=ptr>0;
    if(ptr){
      data.clearUpdateRanges();data.addUpdateRange(0,ptr);data.needsUpdate=true;
      geo.setDrawRange(0,ptr/40*6);
    }
    ptr=0;
  }
  return {vertex,flush};
}

export function makeEffects(scene,mobile=false){
  const strips=batch(scene,mobile?1220:2690,false);
  const sparks=batch(scene,mobile?295:640,true);
  let clock=0,dt=0,sun=1,camera,prevTime=-1;
  const bits=[],pulses=[],waves=[];
  const markers=locations.filter(o=>o.kind==='tower'||o.kind==='gate');
  const previous=[{},{}],known=new Set();
  const lastWake=Array.from({length:6},()=>[]);
  const head=new T.Vector3(),tail=new T.Vector3(),side=new T.Vector3();
  const tan=new T.Vector3(),sight=new T.Vector3();
  let stepAlpha=1,hasPoint=false;
  function start(){hasPoint=false;}
  function to(x,y,z,width,tint,alpha){
    head.set(x,y,z);
    if(hasPoint){
      tan.subVectors(head,tail);
      sight.subVectors(camera.position,head);
      side.crossVectors(tan,sight).normalize().multiplyScalar(width);
      if(tan.lengthSq()>.000001){
        for(let j=0;j<2;j++){
          const p=j?head:tail;
          for(const i of [-1,1]){
            strips.vertex(p.x+side.x*i,p.y+side.y*i,p.z+side.z*i,tint,
              (j?alpha:stepAlpha)*sun,0,i,0);
          }
        }
      }
    }
    tail.copy(head);stepAlpha=alpha;hasPoint=true;
  }
  function flash(x,y,z,r,c,a){
    if(a<=0||r<=0)return;
    for(let u=-1;u<=1;u+=2)for(let v=-1;v<=1;v+=2)
      sparks.vertex(x,y,z,c,a*sun,u,v,r);
  }
  function ring(x,y,z,r,w,c,a,tilt=0,axis=0){
    const n=mobile?35:59;
    start();
    for(let i=0;i<=n;i++){
      const q=tau*i/n,u=r*sin(q),v=r*cos(q)*cos(tilt);
      to(x+u*cos(axis)-v*sin(axis),y+r*cos(q)*sin(tilt),z+v*cos(axis)+u*sin(axis),w,c,a);
    }
  }
  function pulse(p,w,c,life=.68){
    if(pulses.length>=6)pulses.shift();
    pulses.push({x:p.x,y:p.y+.09,z:p.z,t:clock,w,c,life});
  }
  function emit(x,y,z,vx,vy,vz,sz,c,life,gravity=3){
    if(bits.length<(mobile?164:395))bits.push({x,y,z,vx,vy,vz,sz,c,life,t:clock,gravity});
  }
  function burst(p,n,scale,up,c){
    n=Math.ceil(n*(mobile?.58:1));
    for(let j=0;j<n;j++){
      const a=j*2.39996,u=(.8+random()*2.7)*scale;
      emit(p.x,p.y,p.z,u*cos(a),(.8+random()*4.6)*scale+up,u*sin(a),
        (.14+random()*.26)*Math.sqrt(scale),j%4===0?white:c,.49+random()*.83,6.4*scale);
    }
  }
  function updateParticles(){
    for(let j=bits.length-1;j>=0;j--){
      const p=bits[j],t=clock-p.t,u=t/p.life;
      if(u>=1){bits[j]=bits[bits.length-1];bits.pop();continue;}
      const damped=t*(1-u*.28);
      const x=p.x+p.vx*damped,y=p.y+p.vy*t-p.gravity*t*t*.5,z=p.z+p.vz*damped;
      flash(x,y,z,p.sz*(.95+.35*sin(j+t*14)),p.c,1.32*(1-u*u));
      if(!mobile&&p.gravity>8&&j%5===0){
        start();to(x-p.vx*.035,y-(p.vy-p.gravity*t)*.035,z-p.vz*.035,.09,p.c,0);
        to(x,y,z,.096,p.c,.86*(1-u));
      }
    }
    for(let j=pulses.length-1;j>=0;j--){
      const p=pulses[j],u=(clock-p.t)/p.life;
      if(u>=1){pulses.splice(j,1);continue;}
      ring(p.x,p.y+.21*u,p.z,p.w*(1-(1-u)**3),.049+.115*u,p.c,(1-u)**2*.92);
    }
  }
  // Trail control points live in world space. Corners and changes in altitude
  // leave a curved wake instead of turning the whole trail with the ship.
  function trail(index,x,y,z,visible,life,size,tint,intensity){
    const h=lastWake[index],tail=h[h.length-1];
    if(!visible){
      h.length=0;return;
    }
    if(tail&&hypot(x-tail.x,y-tail.y,z-tail.z)>11)h.length=0;
    if(!tail||!h.length||clock-tail.t>.021)h.push({x,y,z,t:clock});
    while(h.length&&(clock-h[0].t)>life)h.shift();
    start();to(x,y,z,size,tint,intensity);
    for(let j=h.length-1;j>=0;j--){
      const p=h[j],u=(clock-p.t)/life;
      to(p.x,p.y+.26*u*u,p.z,size*(1+u*1.1),tint,intensity*(1-u)**1.72);
    }
  }
  function flight(s,seat,focus){
    const b=s.ship,d=hypot(focus.x-b.x,focus.z-b.z),v=Math.max(0,b.v);
    const gain=ease(min1((v-5)/34)),cockpit=focus.distanceTo(camera.position)<15;
    for(let j=0;j<2;j++){
      const sign=j?1:-1,dx=sign*4.184;
      const x=b.x+dx*cos(b.h)+7.61*sin(b.h);
      const z=b.z-dx*sin(b.h)+7.61*cos(b.h);
      const y=b.y-1.22+sin(b.bank)*dx+.07*sin(clock*1.73)+.08*sin(clock*.64);
      const c=s.level===3?gold:aqua;
      const active=d<235&&v>5;
      trail(j,x,y,z,active,.66,.46,c,.85*gain);
      if(!active)continue;
      flash(x,y,z,1.82,c,.91*gain);
      for(let k=0;k<(mobile?1:2);k++){
        start();
        for(let m=0;m<=18;m++){
          const a=m/18,spin=sign*(1.44*clock+a*8)+PI*k;
          const u=cos(spin)*(1.52+.7*a),ahead=(4+v*.17)*a;
          to(x+u*cos(b.h)+sin(b.h)*ahead,y+sin(spin)*(1.52+.7*a),z-u*sin(b.h)+cos(b.h)*ahead,
            .144,c,gain*.61*sin(PI*a)*(1-a));
        }
      }
      if(random()<dt*17*gain)emit(x+random()-.5,y+random()-.5,z,sign*2,1.2,.5,.27,c,.5,2);
    }
    if(cockpit||v<28||d>44)return;
    // Parallel, tapering wind filaments slide by the camera in a broad shell.
    const force=ease(min1((v-28)/43));
    for(let j=0;j<(mobile?12:26);j++){
      const a=j*2.4,r=14+9*cos(j*73)**2,u=r*cos(a),h=r*sin(a)+8;
      const q=(clock*(.29+v*.011)+j*.39)%1,l=force*5+1.4;
      start();
      for(let k=-1;k<2;k++){
        const w=q*80-51+l*k;
        to(b.x+sin(b.h)*w+cos(b.h)*u,b.y+h,b.z+cos(b.h)*w-sin(b.h)*u,
          .082,white,k===0?.51*force*sin(PI*q):0);
      }
    }
  }
  function crew(s,seat,init){
    let shared='';
    for(const i of [seat,1-seat]){
      const p=s.players[i],prev=previous[i],pos=worldPos(s,i);
      const live=s.online[i],changed=live&&prev.live&&!init;

      const land=p.land>=0;
      const c=i===0?gold:aqua;
      if(changed&&p.land===prev.land){
        if(p.air!==prev.air){
          pulse(pos,p.air?1.87:1.32,white,.48);
          burst(pos,13,.44,.43,white);
        }
        if(p.serial!==prev.serial){
          const fx=p.fx,mark=fx+p.tip;
          if(fx==='glide'&&p.glide)burst({...pos,y:pos.y+1.9},22,.82,.073,c);
          if(['build','fish','bell','quest','pickup','land'].includes(fx)&&mark!==shared){
            shared=mark;
            // Shared notifications may be delivered to both players. Gather
            // sparks originate on the actual patch of harvested ground.
            const source={...pos,y:pos.y+1};
            const color=fx==='fish'?aqua:fx==='pickup'?0xffdfa4:gold;
            if(fx==='pickup'){
              let nearest=null;
              for(const key of Object.keys(s.harvest)){
                if(s.harvest[key]>s.time+64&&(nearest===null||s.harvest[key]>s.harvest[nearest]))nearest=key;
              }
              if(nearest!==null){
                const item=locations[nearest];
                source.x=item.x;source.y=item.y+.6;source.z=item.z;
              }
            }
            burst(source,fx==='quest'?48:29,.97,.2,color);
            pulse(source,1.37,color);
          }
        }
        if(p.doing>=0&&p.tune.length>prev.notes){
          const o=locations[p.doing];
          const f={x:o.x,y:o.y+2.72,z:o.z};
          pulse(f,3.36,[gold,aqua,pink][p.tune.at(-1)]);burst(f,20,.65,.61,white);
        }
      }
      for(let j=0;j<2;j++){
        const side=(j?1:-1)*2.46;
        const x=pos.x+side*cos(pos.face)+.15*sin(pos.face);
        const z=pos.z-side*sin(pos.face)+.15*cos(pos.face);
        trail(2+i*2+j,x,pos.y+2.48,z,live&&p.glide,.49,.076,c,.8);
        if(live&&p.glide&&random()<dt*12)emit(x,pos.y+2.4,z,0,.15,0,.17,white,.57,1);
      }
      if(live&&land&&!p.air&&!p.pose&&p.speed>5&&random()<dt*11){
        emit(pos.x+random()*.45-.225,pos.y+.09,pos.z,0,.52,0,.145,
          p.boost>s.time?gold:0xffebc4,.27,1.96);
      }
      Object.assign(prev,{land:p.land,serial:p.serial,live,air:p.air,notes:p.tune.length});
    }
  }
  function ceremony(o,age,end){
    const k=end?1.5:1,life=end?6.7:4.3;
    const c=end?gold:aqua,x=o.x,z=o.z,y=o.y+2.8*k;
    const e=min1(age/life),weight=min1((1-e)*2.5);
    flash(x,y,z,(3+1.55*sin(e*PI))*k,c,weight*(1.25+.24*cos(age*8)));
    // Two outward tides and concentric, precessing orbital rings.
    for(let j=0;j<2;j++){
      const u=(age-.28*j)/(2.4+.5*j);
      if(u<0||u>1)continue;
      const r=k*(1.5+28*(1-(1-u)**2));
      ring(x,o.y+1.1+u*.82,z,r,.18+u*.8,j===0?c:white,(1-u)**2);
    }
    for(let j=0;j<3;j++){
      const u=min1(age/1.33);
      const r=k*(.42+u*(1.65+j*.32)+.51*sin(age*2.1+j*1.8));
      ring(x,y+.71*e,z,r,.064*k,j===1?gold:c,weight,.55+j*.82,age*(j%2?.83:-.61)+j*1.27);
    }
    // Towers release several narrow rising petals instead of a screen flash.
    const count=mobile?6:10;
    for(let j=0;j<count;j++){
      const t=age*.45-.029*(j%3),base=j*tau/count;
      if(t<=0||t>=1.7)continue;
      const color=j%3===0?gold:c;
      start();
      for(let m=0;m<=22;m++){
        const u=m/22,f=t-u*.68;
        if(f<0||f>=1)continue;
        const a=base+f*1.62,r=k*(.37+6.95*sin(PI*f));
        const X=x+r*cos(a),Y=y+k*(4.8*f+6.38*f*f),Z=z+r*sin(a);
        to(X,Y,Z,.124*k,color,.81*weight*(1-u));
        if(!m)flash(X,Y,Z,.57*k,color,1.2);
      }
    }
    for(let j=0;j<(mobile?66:132);j++){
      const u=(e*.96+j*.719)%1,a=j*2.399+u*4.6;
      const r=k*(1.2+sin(j+u)*.7+2.11*sin(PI*u));
      flash(x+r*cos(a),y+k*(19*u-1),z+r*sin(a),
        k*(.11+.29*sin(j*31.1)**2),j%2?white:c,weight*(.8+.6*sin(j+age*6)));
    }
  }
  function skies(s,focus){
    const age=s.whale>0?s.time-s.whale:s.time;
    if(age>55||age<=0)return;
    const o=s.whale>0?islands[s.finished?3:s.lit.at(-1)??0]:islands[0];
    const x=o.x+age*8.5-134,y=o.y+85+17*sin(clock*.25),z=o.z+22+54*sin(clock*.08);
    if(hypot(focus.x-x,focus.y-y,focus.z-z)>470)return;
    const light=min1((55-age)/7)*min1(age/3);
    for(let i=0;i<(mobile?39:88);i++){
      const a=(i*.349+clock*.104)%1,b=i*73.988+clock*.56;
      const v=sin(clock*.98+a*7);
      flash(x-28-69*a,y+cos(b)*11*a+v*5,z+sin(b)*(6+a*11),
        .64+1.18*cos(i*19)**2,i%3?0x9bfaff:gold,light*sin(a*PI)*(.78+.63*sin(i*3+clock*3)));
    }
  }
  return function update(s,seat,focus,t,night,cam){
    const init=prevTime<0||s.time<prevTime-.3||s.time-prevTime>4||t<clock;
    dt=clamp(t-clock,0,.12);clock=t;prevTime=s.time;camera=cam;
    sun=1-.27*night;
    if(init){
      known.clear();waves.length=pulses.length=bits.length=0;
      for(const a of lastWake)a.length=0;
    }
    for(const o of markers){
      const ending=o.kind==='gate',lit=ending?s.finished:s.lit.includes(o.island);
      if(!lit||known.has(o.id))continue;
      known.add(o.id);
      if(init)continue;
      if(hypot(o.x-focus.x,o.z-focus.z)>380)continue;
      const source={x:o.x,y:o.y+(ending?4.48:2.8),z:o.z};
      waves.push({o,t,ending});
      burst(source,ending?174:112,ending?3.12:2.33,2.35,ending?gold:aqua);
    }
    crew(s,seat,init);
    for(let j=waves.length-1;j>=0;j--){
      const w=waves[j],age=clock-w.t;
      if(age>(w.ending?6.7:4.3))waves.splice(j,1);
      else ceremony(w.o,age,w.ending);
    }
    flight(s,seat,focus);
    skies(s,focus);
    updateParticles();
    strips.flush();sparks.flush();
  };
}
