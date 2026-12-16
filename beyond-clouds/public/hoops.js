import * as T from './three.js';
import {courses,assistBonus} from './regatta.js';
const turn=Math.PI*2;
const V=(...xyz)=>new T.Vector3(...xyz);
const polar=(r,a,z=0)=>V(r*Math.cos(a),r*Math.sin(a),z);
const solid=color=>new T.MeshBasicMaterial({color,fog:false});
function mesh(root,g,m){
  const object=new T.Mesh(g,m);
  root.add(object);
  return object;
}
function coronet(n){
  // Vertex colours on the octahedral fins give crisp edges at long range.
  const geometry=new T.OctahedronGeometry(1);
  const material=new T.MeshBasicMaterial({fog:false});
  const fins=new T.InstancedMesh(geometry,material,n),tmp=new T.Object3D();
  for(let j=0;j<n;j++){
    const a=j*turn/n,major=j%(n/4)===0;
    tmp.position.copy(polar(major?1.098:1.064,a));
    tmp.rotation.set(0,0,a);tmp.scale.set(major?.155:.049,major?.073:.024,.052);
    tmp.updateMatrix();fins.setMatrixAt(j,tmp.matrix);
    fins.setColorAt(j,new T.Color(major?0xfff4b7:j%2?0xff9325:0xffcf50));
  }
  return fins;
}

function buildGate(root,mobile,primary){
  const ring=new T.Group();
  root.add(ring);
  const glint=mesh(ring,new T.TorusGeometry(1,primary?.036:.021,7,mobile?56:96),new T.ShaderMaterial({
    uniforms:{t:{value:0},tint:{value:new T.Color()},lit:{value:primary?1:0}},
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 vUv;
      uniform float t,lit;
      uniform vec3 tint;
      void main(){
        float q=vUv.x*6.2831853;
        float band=sin(6.2831853*vUv.y);
        float beam=pow(max(0.,cos(q*4.-t*2.1)),5.);
        float edge=smoothstep(.3,.9,abs(band));
        vec3 body=mix(vec3(.116,.043,.016),tint,.06+edge*.92);
        vec3 col=mix(body,vec3(1.,.97,.75),lit*(.47*beam+.58*smoothstep(.93,1.,abs(band))));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  if(!primary)return {ring,glint};
  // The three-dimensional glow stays visible when the pilot banks.
  const halo=mesh(ring,new T.TorusGeometry(1,.12,8,64),
    new T.MeshBasicMaterial({transparent:true,opacity:.105,color:0xffbb35,depthWrite:false,blending:T.AdditiveBlending}));
  mesh(ring,new T.TorusGeometry(1.064,.008,5,72),solid(0x643823));
  mesh(ring,new T.TorusGeometry(.933,.008,5,72),solid(0xffed94));
  const fins=coronet(mobile?24:40);
  ring.add(fins);
  const inlay=mesh(ring,new T.RingGeometry(.66,1,80),new T.ShaderMaterial({
    uniforms:{t:{value:0},tint:{value:new T.Color()}},
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 plane;
      void main(){
        plane=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 plane;
      uniform float t;
      uniform vec3 tint;
      void main(){
        float r=length(plane),a=atan(plane.y,plane.x);
        float ray=pow(max(cos(a*24.+.4*t),0.),7.);
        float pulse=fract(t*.56);
        float edge=exp(-abs(r-(.996-pulse*.28))*102.);
        float alpha=.38*edge*(1.-pulse)+pow(r,12.)*(.34+.39*ray);
        gl_FragColor=vec4(tint,alpha);
        #include <colorspace_fragment>
      }`
  }));
  return {ring,halo,fins,glint,inlay};
}

function orient(obj,g){
  obj.position.set(g.x,g.y,g.z);
  obj.rotation.set(0,Math.atan2(g.nx,g.nz),0);
}
export function makeHoops(scene,mobile){
  const root=new T.Group();
  scene.add(root);
  const frames=[buildGate(root,mobile,true),buildGate(root,mobile,false),buildGate(root,mobile,false)];
  const n=mobile?42:94,tmp=new T.Object3D();
  const chips=new T.InstancedMesh(new T.OctahedronGeometry(1),solid(0xffffff),n);
  chips.frustumCulled=false;
  for(let i=0;i<n;i++)chips.setColorAt(i,new T.Color([0xff9723,0xfffce0,0x7ffaff,0xffd660][i%4]));
  root.add(chips);
  const burst=new T.Group();
  root.add(burst);
  const flash=mesh(burst,new T.TorusGeometry(1,.024,6,80),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,color:0xffdf80,fog:false
  }));
  let prior=null,hit=null;
  root.visible=false;
  return (s,focus,t)=>{
    const r=s.race,b=s.ship;
    // Use the authoritative gate index, never speculate from interpolated position.
    if(prior&&((r?.id===prior.id&&r.next===prior.next+1)||
       (!r&&prior.next===courses[prior.id].gates.length-1))){
      const course=courses[prior.id],g=course.gates[prior.next];
      if(Math.hypot(b.x-g.x,b.y-g.y,b.z-g.z)<course.radius+24){
        hit={g,start:t,radius:course.radius+(prior.wide?assistBonus:0)};
        orient(burst,g);
      }
    }
    prior=r?{id:r.id,next:r.next,wide:r.wide}:null;
    if(hit&&t-hit.start>1.32)hit=null;
    root.visible=!!(r||hit);
    if(!root.visible)return;
    const c=r&&courses[r.id];
    const primary=frames[0];
    for(let i=0;i<frames.length;i++){
      const {ring,glint}=frames[i],g=r&&c.gates[r.next+i];
      ring.visible=!!g&&Math.hypot(g.x-focus.x,g.z-focus.z)<(i?760:1650);
      if(!ring.visible)continue;
      orient(ring,g);
      const boosted=!i&&r.wide;
      ring.scale.setScalar(c.radius+(boosted?assistBonus:0));
      glint.material.uniforms.tint.value.setHex(i?c.color:boosted?0x4dffd6:0xffa014);
      glint.material.uniforms.t.value=t;
      if(i)continue;
      primary.fins.rotation.z=t*.14;
      primary.halo.material.opacity=.11+.043*Math.sin(4*t);
      primary.halo.material.color.setHex(boosted?0x54ffe9:0xffb636);
      primary.inlay.material.uniforms.t.value=t;
      primary.inlay.material.uniforms.tint.value.copy(glint.material.uniforms.tint.value);
    }
    burst.visible=!!hit;
    let index=0;
    function chip(x,y,z,a,r){
      tmp.position.set(x,y,z);tmp.rotation.set(a*.5,-a,a);
      tmp.scale.set(r*.58,r*1.46,r*.58);tmp.updateMatrix();
      chips.setMatrixAt(index++,tmp.matrix);
    }
    if(hit){
      const {g,start,radius}=hit,age=(t-start)/1.32;
      burst.scale.setScalar(radius*(1+.34*Math.sqrt(age)));
      flash.material.opacity=(1-age)**2;
      for(let i=0;i<n*.74;i++){
        const a=i*2.39996+age*.34;
        const dist=radius*(.46+.45*(i%6)/5)+age*(14+i%14);
        const u=dist*Math.cos(a),w=((i%11)-5)*age*3;
        chip(g.x+g.nz*u+g.nx*w,g.y+Math.sin(a)*dist-age*age*12,
             g.z-g.nx*u+g.nz*w,a+age*6,(1-age)*(1.3+i%5*.37));
      }
    }
    if(primary.ring.visible){
      const g=c.gates[r.next],next=c.gates[r.next+1];
      const count=n-index;
      for(let i=0;i<count;i++){
        const a=i*2.39996+t*.51;
        const phase=(i/count+t*.27)%1;
        if(next&&i%3===0){
          const f=phase*.83+.07;
          chip(g.x+(next.x-g.x)*f,g.y+(next.y-g.y)*f-4,g.z+(next.z-g.z)*f,a,.79);
        }else{
          const u=Math.cos(a)*c.radius*.87,w=(phase-.5)*18;
          chip(g.x+g.nz*u+g.nx*w,g.y+Math.sin(a)*c.radius*.87,g.z-g.nx*u+g.nz*w,a,
            Math.sin(phase*Math.PI)*.66);
        }
      }
    }
    chips.count=index;chips.instanceMatrix.needsUpdate=true;
  };
}
