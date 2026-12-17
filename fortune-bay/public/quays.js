// Place the original landmark groups in clear interior rectangles. A rectangle
// can straddle any number of empty cells, but never a deed or a house plot.
import * as T from './three.js';
import {lamp,blooms,palm,umbrella,hotel,cruiser} from './city.js';
import {riverGarden,tramway} from './river.js';
import {america,korea,hanok,spire} from './ports.js';

const {min,max,sin,cos,abs,floor,PI}=Math;
const brass=0xffbf50,sand=0xf5dcad,ivory=0xfff3df,ink=0x1d3953,cedar=0x964024;
const red=0xce432c,teal=0x156666,slate=0x435267,rose=0xf24f7d;

function site(m,side){
 const {region,X,Z,blocks,px,pitch}=m;
 const china=region==='cn',compact=region==='kr';
 const limit=china?6:compact?8:13;
 const cells=new Set(blocks.filter(q=>!side||(q.i-px)*side>=2).map(q=>q.i+96*q.j));
 const ratio=china?11.7/27:1;
 let winner=null,score=-Infinity;
 for(const q of blocks){
  let cols=limit;
  for(let rows=1;rows<=13;rows++){
   const start=q.i+96*(q.j+rows-1);
   let run=0;
   while(run<cols&&cells.has(start+run))run++;
   if(!run)break;
   cols=run;
   for(let w=1;w<=cols;w++){
    const x=X(q.i+(w-1)/2),z=Z(q.j+(rows-1)/2);
    // Reward contiguous floor area, with a substantial penalty for stretching
    // circular islands and stadiums into narrow slivers on the smaller boards.
    const fit=min(w/ratio,rows),skew=abs(w/ratio-rows);
    const rating=fit*3+min(skew,fit*.3)-max(0,skew-fit*.3)*1.45
     -(abs(x)+abs(z))*.055-(china&&q.clearance===0?.86:0);
    if(rating<=score)continue;
    score=rating;
    winner={x,z,width:w*pitch,depth:rows*pitch,
     contains:(i,j)=>i>=q.i&&i<q.i+w&&j>=q.j&&j<q.j+rows};
   }
  }
 }
 return winner;
}

export function planDistrict(m){
 const {region,land,blocks,px}=m;
 m.sites=region==='cn'?[-1,1].map(side=>site(m,side)):[site(m,0)];
 const harbor=region==='cn'?null:m.sites[0];
 m.channelAt=(i,j)=>region==='cn'?abs(i-px)<=1:!!harbor?.contains(i,j);
 for(const q of blocks)if(harbor?.contains(q.i,q.j))land.delete(q.i+q.j*96);
 m.blocks=blocks.filter(q=>!m.sites.some(s=>s?.contains(q.i,q.j)));
}

// Transform the vertices before the height map and the lights are baked.
// Moving trams, taxis and vessels share the same transform, not the mesh.
function placeSite(b,scene,site,region,side,draw){
 const {x,z,width,depth}=site,river=region==='cn';
 const sx=width/(river?11.58:20.58),sz=depth/(river?27:20.52);
 const sy=river?min(1.35,sz*1.03,sx*1.2):min(sz*1.1,1.52,Math.sqrt(sx*sz));
 const y=river?.48*(1-sy):0;
 const moving=new T.Group();
 moving.scale.set(sx,sy,sz);moving.position.set(x,y,z);scene.add(moving);
 const start=b.points.length,n=b.normals.length;
 draw(moving);
 for(let i=start;i<b.points.length;i+=3){
  b.points[i]=x+sx*(b.points[i]-(river?side*18.9:0));
  b.points[i+1]=y+b.points[i+1]*sy;
  b.points[i+2]=z+b.points[i+2]*sz;
 }
 // Smooth tree and figure normals are stored separately from flat faces.
 for(let i=n;i<b.normals.length;i+=4){
  const X=b.normals[i+1]/sx,Y=b.normals[i+2]/sy,Z=b.normals[i+3]/sz;
  const length=Math.hypot(X,Y,Z)||1;
  b.normals[i+1]=X/length;b.normals[i+2]=Y/length;b.normals[i+3]=Z/length;
 }
}

function lanterns(b,x,y,z,width,redCord){
 const count=max(3,Math.round(width/.63));
 const point=u=>[x+(u-.5)*width,y-.38*sin(PI*u),z];
 for(const side of [-1,1]){
  b.box(x+side*width*.5,(y+.46)/2,z,.076,y-.46,.076,cedar);
  b.oval(x+side*width*.5,y+.028,z,.087,.111,.087,brass,.82);
 }
 for(let i=0;i<count;i++){
  const pos=point((i+.5)/count);
  b.rod(point(i/count),point((i+1)/count),.029,redCord?red:ink);
  b.rod(pos,[pos[0],pos[1]-.119,z],.024,ink);
  b.oval(pos[0],pos[1]-.178,z,.119,.156,.117,redCord?red:i%2?rose:brass,.81);
  b.oval(pos[0],pos[1]-.315,z,.052,.041,.052,brass,1.2);
 }
}

function garden(b,side,rand){
 riverGarden(b,side,rand,true);
 const x=side*18.9;
 for(const sign of [-1,1]){
  const z=sign*3.29;
  // Curved guardrails over each reflecting canal and carved stone end posts.
  for(const flank of [-1,1]){
   const X=x+flank*.407;
   const arch=t=>[X,1.19+.239*sin(PI*t),z-1.232+2.464*t];
   for(let i=0;i<8;i++){
    const a=arch(i/8),c=arch((i+1)/8);
    b.rod(a,c,.068,side<0?red:ink);
    if(!(i%2))b.rod([X,.884,a[2]],a,.047,ivory);
   }
   for(const end of [-1,1]){
    const Z=z+end*1.242;
    b.box(X,.981,Z,.13,.572,.13,sand);
    b.oval(X,1.306,Z,.115,.146,.115,brass,1.1);
   }
  }
  for(let j=-4;j<=4;j++){
   if(!j)continue;
   const X=x+j*1.09;
   b.oval(X,.782,z-.83*sign,.051,.034,.079,ivory,.79);
  }
 }
 if(side<0)lanterns(b,x,2.15,.967,9.13,true);
 else{
  for(let j=-3;j<=3;j++)b.box(x+j*1.426,.558,.951,1.092,.046,.12,sand);
 }
}

function seaport(b,region,moving,mat,ticks){
 const kr=region==='kr';
 const port=kr?korea(b,moving,mat):america(b,moving,mat,true);
 ticks.push(...port.ticks);
 if(kr){
  lanterns(b,0,1.747,-2.353,7.827,false);
  for(const side of [-1,1]){
   for(let i=0;i<5;i++)lamp(b,side*(1.14+i*1.29),.512,-2.073-.193*sin(i));
  }
 }else{
  // Ballpark floodlights, pennants and marker buoys along the pier.
  for(const side of [-1,1]){
   const x=-6.68+2.68*side;
   b.box(x,1.662,1.38,.072,2.089,.072,ink);
   for(let j=-1;j<=1;j++)b.box(x+j*.137,2.685,1.38,.125,.169,.103,ivory,1.3);
  }
  for(let i=0;i<5;i++){
   const x=-2.017+1.838*i;
   b.lathe(x,.025,1.17,[[0,.104],[.121,.108,red],[.207,.091,ivory],[.336,0,red]],8);
   b.oval(x,.337,1.17,.042,.054,.042,brass,1.26);
  }
 }
 ticks.push(cruiser(moving,mat,kr?.929:.865,kr?rose:teal,!kr,
  [[-1.766,2.261],[2.16,2.043],[5.563,2.517],[3.221,3.915],[-.792,3.868]],.025,.161));
}

export function landmarks(b,m,scene,mat,ticks){
 let state=13937+m.w*387+m.d*11;
 const rand=()=> (state=state*16807%2147483647)/2147483647;
 for(const [n,site] of m.sites.entries()){
  if(!site)continue;
  const side=n===0?-1:1;
  placeSite(b,scene,site,m.region,side,moving=>{
   if(m.region==='cn')garden(b,side,rand);
   else seaport(b,m.region,moving,mat,ticks);
  });
 }
}
// A planted waterfront follows the bridge abutments. The timber decks occupy
// just the outer metre of the river, well clear of the ferry's turning circle.
function bund(b,m,shrub){
 const {px,pitch,X,Z,positions,reserved}=m;
 const center=X(px),ends=positions.filter(p=>p.x===center).sort((a,c)=>a.z-c.z);
 for(const side of [-1,1]){
  const x=center+side*1.5*pitch;
  for(let j=0;j<=m.d;j++){
   const z=Z(j);
   if(z-ends[0].z<6||ends[1].z-z<6||reserved.has(px+side+96*j))continue;
   const radius=1.042+.175*sin(j*1.921+side);
   const edge=x-side*radius;
   b.box(x-.5*radius*side,.238,z,radius,.532,pitch,0xc59c76);
   b.box(x-.5*radius*side,.506,z,radius,.122,pitch,0xffdfa6);
   b.box(edge,.66,z,.052,.05,pitch,ink);
   for(let k=-1;k<=1;k++){
    const Z=z+1.151*k;
    b.box(edge,.51,Z,.063,.45,.067,ink);
    b.oval(edge,.773,Z,.064,.083,.064,brass,.93);
    b.rock(edge-side*(.126+.08*cos(j)),.045,Z+.21,.276,.204,.474,k?0x9b9c84:0x6f9388);
   }
   const X=x-.491*side;
   if(side===1&&j%2) palm(b,X,.561,z,1.23,j);
   else shrub(b,X,.562,z,1.066+cos(j)*.203,side<0&&j%3);
   if(j%2)lamp(b,X,.583,z+1.057);
   else blooms(b,X,.585,z+1.052,.742,side<0?rose:0xf8bd32);
  }
 }
}

// A tiny lit harbour, not a repeating pad on every unbuilt square.
function kiosk(b,x,z,style){
 const trim=[teal,red,0x3d6494][style%3];
 b.rounded(x,.514,z,2.947,.071,2.768,.366,0xf6c485);
 b.box(x,.814,z-.337,1.95,.519,.848,cedar);
 b.box(x,1.104,z-.337,2.112,.115,.982,ivory);
 for(const side of [-1,1])b.box(x+side*.862,1.419,z-.522,.062,1.472,.055,ink);
 for(let i=-4;i<=4;i++){
  const X=x+i*.257;
  b.rod([X,1.847,z-.972],[X,1.715,z+.221],.25,i%2?trim:ivory);
  b.box(X,1.683,z+.223,.257,.143,.068,i%2?trim:ivory);
  b.oval(X,1.234,z-.111,.109,.098,.109,i%2?0xc12919:brass);
 }
 for(const side of [-1,1]){
  b.oval(x+side*.893,1.469,z+.192,.117,.15,.116,0xff944b,1.01);
  b.box(x+side*.799,.724,z+.987,.611,.283,.417,cedar);
  b.box(x+side*.799,.891,z+.987,.711,.083,.543,trim);
 }
}

function walk(b,m,row,shrub,train){
 const q=row[0],region=m.region,kr=region==='kr';
 const x=(q.x+row.at(-1).x)/2,z=q.z;
 const length=m.pitch*row.length-.491;
 const flower=kr?rose:region==='us'?0xffdc38:red;
 for(const side of [-1,1]){
  const line=z+side*1.021;
  b.rounded(x,.526,line,length,.11,1.041,.287,ivory);
  b.rounded(x,.615,line,length-.169,.126,.967,.232,side===1?0x83b353:0x6ba043);
  const n=Math.max(2,floor(length/1.283));
  for(let j=0;j<n;j++){
   const X=x+length*((j+.5)/n-.5);
   const k=j+q.i+q.j+side;
   if(k%4===0)lamp(b,X,.702,line);
   else if((k+side+1)%3===0)blooms(b,X,.681,line,.877,flower);
   else if(!kr&&k%5===1)palm(b,X,.653,line,.808,k);
   else shrub(b,X,.634,line,.72+.187*sin(k*.818),kr?k%3!==2:region==='cn'&&x<0&&k%3===1);
  }
 }
 if(train)return;
 for(let j=0;j<floor(length/.628);j++){
  b.box(x-length*.5+.389+j*.628,.515,z,.582,.066,.687,j%2?0xffe9c5:0xf2bd83);
 }
 if(kr&&row.length>=2)lanterns(b,x,2.06,z,length-.492,false);
}

function headlands(b,m,shrub){
 const {halfX,halfZ,region}=m;
 const scale=region==='kr'?.732:1;
 // Clusters of wooded islets beyond the purchasable quays. Keep the
 // southern ship lane and both ends of the central channel unobstructed.
 for(let side of [-1,1])for(let j=-1;j<2;j++){
  const k=side*3+j+.433;
  const x=side*(halfX+(6.348+1.06*cos(k*2.9))*scale),z=(j*.603+.113*sin(k*3.16))*halfZ;
  b.place(x,0,z,k*2.43,scale*(.929+.167*sin(k)),()=>{
   for(let n=0;n<3;n++){
    const X=n===0?0:n-1.327,Z=n===0?0:n===1?-2.926:3.154;
    const r=n?.982+.348*cos(k+n):1.826+.564*sin(k);
    b.oval(X,-.097,Z,r*1.33,r*.388,r*1.117,0xcebc81,0,.158,true);
    b.oval(X,.217,Z,r*1.051,r*.464,r,0x60835b,0,.161,true);
    for(let i=0;i<7;i++){
     const a=i*.9,offset=i%2?.45:.73;
     shrub(b,X+r*offset*cos(a),r*.421,Z+r*offset*sin(a),.824+.193*r+.263*sin(i+k),region==='kr'&&i===1);
    }
   }
   for(let i=0;i<7;i++)b.rock(cos(i*1.1)*2.693,.084,sin(i*1.1)*2.691,.549,.438,.522,0x7e9c99);
   if(!j&&side===1){
    b.lathe(0,1.072,0,[[0,.732],[.367,.621,ink],[1.012,.537,ivory],[1.577,.492,red],[2.117,.438,ivory],
     [2.197,.661,ink],[2.339,.659,red],[2.415,.421,ink],[3.147,.42,0xfff286,1.397],[3.216,.578,ink],[3.689,0,red]],14);
    b.oval(0,4.852,0,.099,.163,.099,brass,1.43);
   }
  });
 }
}

export function streets(b,m,scene,mat,ticks,shrub){
 const {region,blocks}=m,kr=region==='kr',us=region==='us',cn=region==='cn';
 // Runs end at every road, house foundation or landmark. This also keeps
 // a moving tram entirely on land when the coastline has a deep inlet.
 const cells=new Map(blocks.map(q=>[q.i+96*q.j,q])),rows=[];
 for(const [key] of cells){
  if(cells.has(key-1))continue;
  const row=[];
  for(let t=key;cells.has(t);t++)row.push(cells.get(t));
  rows.push(row);
 }
 const rail=cn?rows.filter(r=>r.length>=3).sort((a,c)=>c.length-a.length||c[0].j-a[0].j)[0]:null;
 for(const row of rows){
  const start=row[0],middle=(start.x+row.at(-1).x)*.5;
  const rear=row.every(q=>q.clearance===0),coast=row.every(q=>m.road.has(q.i+(q.j+1)*96));
  if(row===rail||rear||coast&&row.length>2){
   walk(b,m,row,shrub,row===rail);
   if(row===rail)ticks.push(tramway(scene,mat,b,middle>0?1:-1,middle,start.z,row.length*m.pitch-.86));
   continue;
  }
  for(const q of row){
   const {x,z,i,j,clearance}=q;
   const k=floor(abs(sin(i*161.7+j*37.926)*91671));
   const angle=.142*sin(k),west=cn&&i<m.px;
   if(!clearance||k%6===0){
    walk(b,m,[q],shrub,false);
   }else if(k%4===0){
    kiosk(b,x,z,k);
   }else if(kr||west){
    hanok(b,x,.496,z,2.086+.126*cos(k),angle,k%2?teal:slate);
    shrub(b,x-1.158,.526,z+1.078,1.042,true);
    lamp(b,x+1.246,.5,z+.934);
   }else if(us&&clearance>1&&k%4===1){
    spire(b,x,z-1.055,2.247,8+k%4,k%3?0xb35832:0x32748e,k%2===0);
    lamp(b,x+1.253,.5,z+.967);
   }else{
    const roof=[0x9d3525,0xc74c32,slate,teal][k%4];
    hotel(b,x,.491,z-.286,2.155,1.584+(k%3)*.472,1.908,angle,k%3?ivory:sand,roof,true);
    if(k%2)palm(b,x+1.042,.492,z+1.019,.963,k);
    else umbrella(b,x-.711,.502,z+1.017,teal);
    lamp(b,x-1.262,.486,z+.885);
   }
  }
 }
 if(cn)bund(b,m,shrub);
 headlands(b,m,shrub);
}
