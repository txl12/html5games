// Pure presentation. Server events retain sole authority over health, costs and effects.
import {roster} from './art-lab/roster.js';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const quiet = () => document.documentElement.dataset.fx === 'off' || reduced.matches;
const bounded = t => Math.min(1, Math.max(0, t));
const ease = t => 1 - (1 - bounded(t)) ** 3;
const tau = 2 * Math.PI;
const defaultContact = .46;

// Anchors in facing-right, 100-unit sprite space: hair tie, weapon tip, cloth + edge.
const anchors = {
  vanguard: [42,14,94,11,'#e64e29','#ffba78'],
  scholar: [38,27,86,27,'#303852','#b9ddf7'],
  ranger: [31,23,91,35,'#5a4034','#a4e7a3'],
  machao: [44.06,11.88,94.75,3.45,'#b52f27','#ffde7a'],
  guanyu: [37,17,89,9,'#397852','#ffdf86'],
  zhaoyun: [30,19,94,14,'#3067ab','#98eaff'],
  yueying: [22,26,94,40,'#754166','#ffd277'],
  brute: [43,21,95,45,'#efa72b','#ffe583'],
  mystic: [47,22,87,15,'#ef9a2c','#ffea98'],
  vanguard_m: [52,10,76,67,'#c93d2d','#ffd777'],
  vanguard_f: [50,12,91,63,'#bb312f','#ffd777'],
  scholar_m: [43,12,84,17,'#366a6d','#ffefbb'],
  scholar_f: [42,12,87,20,'#2f8c7f','#9effdb'],
  ranger_m: [51,10,90,11,'#6e45ad','#f1b1ff'],
  ranger_f: [45,11,86,15,'#6e45ad','#ebb0ff'],
  silver: [32,14,95,5,'#284f9a','#98efff'],
  bronze: [28,13,86,19,'#945431','#ffdc75']
};

export function fxIdle(field, units) {
  if (!field) return;
  const models = new Map(units.map(u => [u.id, u]));
  const enabled = !quiet();
  field.querySelectorAll('.unit').forEach((node, i) => {
    const model = models.get(node.dataset.value);
    const piece = node.querySelector('.piece');
    if (!piece) return;
    piece.querySelector('.fx-breath')?.remove();
    node.classList.toggle('fx-ward', !!model?.effects?.some(e => e.source === 'unique'));
    if (!enabled || !model?.hp || node.classList.contains('dead')) return;
    const captain = piece.querySelector('.captain');
    let key = model.kind;
    if (captain) key += captain.style.getPropertyValue('--y') === '100%' ? '_f' : '_m';
    if (piece.querySelector('.illustration.zhaoyun')) key = 'silver';
    if (piece.querySelector('.illustration.yueying')) key = 'bronze';
    const [x,y,tipX,tipY,cloth,edge] = roster[key]?.anchors || anchors[key] || anchors.vanguard;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'fx-breath' + (node.classList.contains('foe') ? ' fx-west' : ''));
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('viewBox','0 0 100 100');
    svg.style.setProperty('--fx-delay', -(i+.5)*.79 + 's');
    // Only fixed geometry and the local anchor constants enter this SVG.
    svg.innerHTML = `
      <g class="fx-ring" fill="none" stroke="#ffcf72" stroke-width="1.35">
        <ellipse cx="50" cy="90" rx="43" ry="8"/>
        <ellipse cx="50" cy="90" rx="37" ry="6" stroke-dasharray="7 2 1 2"/>
        <path d="M8 89l4 -6 4 6 -4 5Z M84 89l4 -6 4 6 -4 5Z" fill="#fff3a1"/>
      </g>
      <g transform="translate(${x} ${y})">
        <g class="fx-silk" fill="${cloth}">
          <path d="M0 0C-9 7 -12 -3 -24 7Q-19 0 -11 1Q-6 2 0 0"/>
          <path d="M0 1Q-4 7 -11 6T-22 11Q-19 5 -14 5T0 1" fill="${edge}"/>
        </g>
      </g>
      <path class="fx-chest" d="M28 46Q42 51 55 40Q43 54 28 46" fill="${edge}" fill-opacity=".55"/>
      <g transform="translate(${tipX} ${tipY})">
        <path class="fx-light" fill="#fffbd4" d="M0 -7L1 -1 6 0 1 1 0 7 -1 1 -6 0 -1 -1Z"/>
      </g>
      <circle class="fx-mote" cx="13" cy="86" r=".96" fill="${edge}"/>
      <circle class="fx-mote" cx="86" cy="74" r=".83" fill="#ffe4a2"/>`;
    piece.append(svg);
  });
}

function styleFor(e, actor, action) {
  const unique = e.action === 'unique', status = e.action === 'uniqueStatus';
  const ordinary = e.action === 'attack', skill = e.action === 'skill';
  const medicine = e.action === 'medicine';
  const tick = e.action === 'poison';
  const id = tick ? 'poison' : e.action === 'control' ? 'confuse' :
    skill ? e.techniqueId || action?.techniqueId || actor?.skill?.techniqueId : '';
  const mp = medicine && e.item === 'mp';
  const release = id === 'rescue';
  const ward = id === 'bastion';
  const control = ['confuse','seal','snare'].includes(id);
  const restore = medicine || ['qi','step','shell'].includes(id) || !!e.heal || action?.type === 'heal' || action?.target === 'friend';
  const miss = e.miss ?? e.evaded ?? (skill && !e.damage &&
    (/闪避。?$/.test(e.text || '') || !(restore || ward || control)));
  // Legacy logs carry no differentiated "expired" field.
  const expires = status && (e.expired || /(?:到期|解除)。?$/.test(e.text || ''));
  const magic = !ordinary && (action?.type === 'mag' || control || ward || release ||
    ['thunder','poison','blaze','rain'].includes(id) ||
    (!id && ['scholar','ranger','mystic'].includes(actor?.kind)));
  const bind = control || magic && (actor?.job === 'ranger' && !id || action?.effect === '迟缓');
  const lancer=actor?.kind === 'machao';
  const spear = lancer || actor?.kind === 'zhaoyun', bolt = actor?.kind === 'yueying';
  const colors = {poison:'#8ce636', thunder:'#87b7ff', blaze:'#ff693a', rain:'#50beff',
    confuse:'#ed7bdf', seal:'#d4a5ff', snare:'#8fccff', bastion:'#ffd56d',
    sacrifice:'#ff735b', surge:'#4be2e5', cleave:'#fcb54f', rescue:'#71efde'};
  const tint = colors[id] || (unique || status ? '#ffce54' : mp ? '#42cfff' : restore ? '#49ffbe' :
    lancer ? '#ffb04d' : spear ? '#57dbff' : ordinary ? '#ffdf99' : bind ? '#b48eff' :
    magic ? '#ff7129' : actor?.kind === 'guanyu' ? '#59f3be' : '#ff9848');
  const active = ordinary || skill || unique;
  return {signature:active && roster[actor?.kind], tint,active,unique,status,ordinary,restore,mp,miss,expires,magic,bind,spear,bolt,lancer,
    id, control, ward, release, tick, draw:active || status || tick || control || (medicine && e.restored > 0)};
}


// Local gallery labels. A study never selects a skill or changes the server's
// permissions. Only battle events decide which animation actually plays.
export const fxStudies = [
  {id:'qi',name:'气冲斗牛',desc:'升攻示意 · 角宿星芒上升'},
  {id:'ruin',name:'毁天灭地',desc:'主爆后向周围溅射'},
  {id:'shell',name:'金蝉脱壳',desc:'概率解控示意 · 破锁脱身'},
  {id:'step',name:'凌波微步',desc:'加速示意 · 水纹逐步缩短'}
];
const moves = {
  // contact fraction, forward travel in sprite widths, vertical arc, renderer
  cleave:    [.52,.54,.19, cleave],
  surge:     [.38,.31,-.07,surge],
  sacrifice: [.62,.76,.07, sacrifice],
  bastion:   [.44,.03,.04, bastion],
  confuse:   [.54,.06,.09, confuse],
  seal:      [.57,.10,.01, seal],
  snare:     [.35,.16,-.04,snare],
  rescue:    [.49,.11,.10, rescue],
  thunder:   [.47,.04,.12, thunder],
  poison:    [.55,.18,.03, poison],
  rain:      [.32,.04,.07, rain],
  blaze:     [.59,.14,.09, blaze]
};
const studies = {
  qi:    [.58,.08,.15, qi,    '#ffce4e'],
  ruin:  [.63,.14,.10, ruin,  '#ff6836'],
  shell: [.43,.03,.08, shell, '#ffdc79'],
  step:  [.51,.34,.17, step,  '#5debff']
};

const white = '#fffac9';
const low = () => document.documentElement.dataset.fx === 'low';
const radial = (a,r) => [Math.cos(a)*r, Math.sin(a)*r];

// All paths here are in target radii; X faces the recipient, Y points down.
// Local frames keep overhead attacks vertical even between portrait ranks.
function paint(c,x,y,rotation,scale,draw) {
  c.save();
  c.translate(x,y);
  c.rotate(rotation);
  c.scale(scale,scale);
  draw();
  c.restore();
}
function ink(c,points,color,width,alpha=1,fill=false) {
  if(!points.length || alpha<=0) return;
  c.globalAlpha=bounded(alpha);
  c.beginPath();
  c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++) c.lineTo(...points[i]);
  if(fill) {
    c.closePath();
    c.fillStyle=color;
    c.fill();
  } else {
    c.strokeStyle=color;
    c.lineWidth=width;
    c.stroke();
  }
}
function beam(c,points,hue,w=.07,a=1) {
  if(!low()) ink(c,points,hue,w*2.6,a*.23);
  ink(c,points,hue,w,a);
  ink(c,points,white,w*.35,a*.98);
}
function curve(steps,at) {
  return Array.from({length:steps+1},(_,i)=>at(i/steps));
}
function orbit(c,x,y,w,h,hue,a=1,tilt=0) {
  if(a<=0) return;
  c.beginPath();
  c.ellipse(x,y,Math.abs(w),Math.abs(h),tilt,0,tau);
  c.globalAlpha=bounded(a);
  c.strokeStyle=hue;
  c.lineWidth=.031;
  c.stroke();
}
function glint(c,x,y,size,hue,a=1) {
  paint(c,x,y,0,size,()=>{
    ink(c,[[0,-1],[.16,-.14],[.8,0],[.17,.15],[0,1],[-.17,.15],[-.8,0],[-.16,-.14]],hue,0,a,true);
  });
}
function flare(c,x,y,size,hue,a=1) {
  if(a<=0) return;
  paint(c,x,y,0,1,()=>light(c,size,hue,bounded(a)));
}
function tail(c,at,t,length,hue,width,alpha) {
  const points=curve(12,u=>at(bounded(t-(1-u)*length)));
  beam(c,points,hue,width,alpha);
  const [x,y]=points[points.length-1];
  flare(c,x,y,width*3,hue,alpha);
}
function burst(c,q,hue,n=12,axis=0) {
  for(let i=0;i<(low()?4:n);i++) {
    const start=i*2.39996+axis, r=.12+ease(q)*(.45+i%5*.22);
    ink(c,[radial(start,r),radial(start,r+.23*(1-q))],i%3?hue:white,.026,1-q);
  }
}

function cleave({c,p,q,a,hue,x,y,hit}) {
  // Raised sabre, then a single diagonal cut continuing into the earth.
  const sweep = u=>[x*(1-u)-.43*Math.sin(Math.PI*u), y*(1-u)-1.25*Math.sin(Math.PI*u)];
  tail(c,sweep,p,.36,hue,.085,a*(1-q*2));
  if(!hit)return;
  const r=ease(q);
  paint(c,0,0,-.59+.17*r,1,()=>{
    const path=curve(20,i=>[-.42*Math.sin(i*Math.PI),-1.19+i*(1.48+r*.90)]);
    const edge=curve(20,i=>[-.18*Math.sin(i*Math.PI),-1.19+i*(1.48+r*.90)]);
    ink(c,path.concat(edge.reverse()),'#ff8820',0,a,true);
    beam(c,path,hue,.085,a);
  });
  burst(c,q,hue,11,.4);
}
function surge({c,p,q,a,hue,x,y,hit}) {
  // A low water front rolls forward; two smaller crests catch up behind it.
  for(let i=0;i<3;i++) {
    const u=bounded(p-i*.15+q*1.4);
    const dx=x*(1-u)+q*(1.04-i*.21),dy=y*(1-u)+.17+i*.12;
    const crest=curve(24,t=>[dx+(1-t)*Math.cos(2.44+t*6.1)*.72,
                                dy+(1-t)*Math.sin(2.44+t*6.1)*.71]);
    ink(c,[...crest,[dx-.65,dy+.36]],'#1294bf',0,.48*a,true);
    beam(c,crest,i===0?hue:'#98feed',.066,a);
  }
  if(hit)for(let i=0;i<10;i++) {
    const u=i*.15;
    glint(c,u-.53+q*u,.44-Math.sin(q*3.1)*(1+i%4*.29),.08,hue,a);
  }
}
function sacrifice({c,p,q,a,hue,x,y,hit}) {
  const charge=bounded((p-.66)/.34);
  const cx=x*(1-charge), cy=y*(1-charge);
  for(let i=0;i<6;i++) {
    const ang=i*tau/6+p, r=.21+.66*(1-p);
    ink(c,[[cx,cy], [cx+Math.cos(ang)*r,cy+Math.sin(ang)*r]],hue,.054,a*(1-q*3));
  }
  flare(c,cx,cy,.38+.56*p,hue,a);
  if(charge>0)beam(c,[[x,y],[cx,cy]],hue,.13,a*(1-q*3));
  if(!hit)return;
  for(const sign of [-1,1]) {
    const l=.6+.62*ease(q);
    ink(c,[[-l,sign*l],[-.16,0],[l,-sign*l],[.16,0]],'#dc3022',0,a,true);
    beam(c,[[-l,sign*l],[l,-sign*l]],hue,.07,a);
  }
  orbit(c,0,.68,.26+q*1.3,.24*q,hue,a);
  burst(c,q,'#ff9366',18);
}
function bastion({c,p,q,a,hue,x,y}) {
  if(Math.hypot(x,y)>.2)
    tail(c,t=>[x*(1-t),y*(1-t)+.8*Math.sin(t*Math.PI)],p,.32,hue,.039,a*(1-3*q));
  const raise=ease((p-.36)/.64);
  paint(c,0,.86*(1-raise),0,.1+raise*.84+q*.07,()=>{
    const shield=[[0,-.95],[.78,-.62],[.65,.43],[0,.97],[-.65,.43],[-.78,-.62],[0,-.95]];
    ink(c,shield,'#6d3a14',0,a*.26,true);
    beam(c,shield,hue,.057,a);
    for(let j=0;j<2;j++) {
      const y=-.39+j*.44;
      ink(c,[[-.45,y],[0,y+.24],[.45,y]],white,.05,a);
    }
    glint(c,0,-.49,.26,hue,a);
  });
  orbit(c,0,.77,raise,.18,hue,a);
}
function confuse({c,p,q,a,hue,x,y}) {
  for(const sign of [-1,1]) {
    const spin=t=>[x*(1-t),y*(1-t)+sign*.49*Math.sin(t*tau)];
    tail(c,spin,p,.4,hue,.052,a*(1-3*q));
    const loop=curve(23,i=>{
      const ang=tau*(.76*i+p*.4+q);
      const r=.22+.38*i;
      return [sign*(.24+Math.cos(ang)*r),-.43+Math.sin(ang)*r*.69];
    });
    beam(c,loop,hue,.044,a*bounded((p-.57)/.43));
    glint(c,...loop[0],.16,white,a);
  }
}
function seal({c,p,q,a,hue,x,y}) {
  // Four red seal corners close together around a hand-drawn talisman.
  const size=.48+.70*(1-ease((p-.19)/.81))+.05*Math.sin(q*tau);
  for(let i=0;i<4;i++) paint(c,x*(1-p),y*(1-p),i*tau/4+(1-p)*1.4,size,()=>{
    ink(c,[[-.84,-.2],[-.84,-.89],[-.2,-.89]],'#bb264c',.25,a);
    beam(c,[[-.84,-.2],[-.84,-.89],[-.2,-.89]],hue,.068,a);
  });
  const stamp=a*bounded((p-.55)/.45);
  ink(c,[[-.28,-.67],[.28,-.67],[.28,.66],[-.28,.66]],'#9b1634',0,stamp,true);
  ink(c,[[-.28,-.67],[.28,-.67],[.28,.66],[-.28,.66],[-.28,-.67]],white,.034,stamp);
  ink(c,[[0,-.54],[.14,-.39],[-.14,-.29],[.14,-.09],[-.15,.09],[.13,.29],[0,.52]],white,.043,stamp);
  glint(c,0,-.68,.19,hue,stamp);
}
function snare({c,p,q,a,hue,x,y}) {
  const rise=ease((p-.55)*1.6+q*.85), r=.88-q*.21;
  const ox=x*(1-p),oy=y*(1-p)+.69;
  orbit(c,ox,oy,r,.22,hue,a);
  orbit(c,ox,oy,r*.82,.16,white,a);
  for(let i=-3;i<=3;i++) {
    const xx=ox+i*r/3, yy=oy+.2*Math.sqrt(1-i*i/9);
    const top=yy-rise*(1.44-.05*Math.abs(i));
    beam(c,[[xx,yy],[xx,top]],hue,.031,a*.8);
    glint(c,xx,top,.13,white,a);
  }
  if(p===1)for(const s of [-1,1])for(let j=-5;j<=5;j++) {
    orbit(c,j*.139,j*s*.098,.095,.055,j%2?white:hue,a,s*.61);
  }
}
function rescue({c,p,q,a,hue,x,y}) {
  const arch=t=>[x*(1-t), y*(1-t)-.74*Math.sin(Math.PI*t)];
  const [cx,cy]=arch(p);
  const wing=.3-.37*Math.cos(p*tau*2)-q*.91;
  for(const s of [-1,1]){
    tail(c,t=>{const [u,v]=arch(t);return [u,v+s*.15*Math.sin(t*Math.PI)]},p,.4,hue,.039,a*(1-2*q));
    const w=s*(.72+.4*ease(q));
    ink(c,[[cx,cy],[cx+w*.53,cy+wing-.23],[cx+w,cy+wing-.25],[cx+w*.62,cy+wing],[cx,cy+.15]],hue,0,a,true);
    beam(c,[[cx,cy],[cx+w*.53,cy+wing-.23],[cx+w,cy+wing-.25]],white,.03,a);
    if(p===1)for(let i=0;i<4;i++)
      orbit(c,s*(.11+i*.14+.56*ease(q)),i*.14-.3+q*.53,.1,.053,hue,a,s*(.68+q*4));
  }
}

function thunder({c,p,q,a,hue}) {
  // Five branches converge from above. The first reaches the target at impact.
  for(let i=-2;i<=2;i++) {
    const fall=bounded((p-.35)/.65+q*1.64-Math.abs(i)*.14);
    const line=curve(10,j=>{
      const t=j*fall;
      return [i*.51*(1-t)+.16*Math.sin(j*51+i*16)*Math.sin(Math.PI*t), -1.56*(1-t)];
    });
    const power=a*(i ? .82 : 1);
    beam(c,line,i?'#a895ff':hue,i ? .045 : .115,power);
    flare(c,i*.51,-1.56,.28,hue,power);
    if(fall>=1)flare(c,0,0,.71,hue,power*.49);
  }
  if(p>=1){
    orbit(c,0,.71,.26+ease(q)*.93,.17,hue,a);
    burst(c,q,hue,10,.35);
  }
}
function poison({c,p,q,a,hue,x,y}) {
  const path=t=>[x*(1-t),y*(1-t)-.64*Math.sin(t*Math.PI)+.19*Math.sin(3*tau*t)];
  tail(c,path,p,.27,hue,.077,a*(1-3*q));
  const [cx,cy]=path(p);
  for(let j=0;j<(low()?5:12);j++) {
    const ang=j*2.4+p*2, r=.16+(j%4)*.051+ease(q)*.54;
    const xx=cx+Math.cos(ang)*r, yy=cy+.14+Math.sin(ang)*r-q*q*.83;
    const size=.063+j%4*.028;
    flare(c,xx,yy,size*2.15,'#5db202',.41*a);
    orbit(c,xx,yy,size,size,hue,a);
    glint(c,xx-size*.3,yy-size*.4,.039,white,a);
  }
}
function rain({c,p,q,a,hue}) {
  // Each target gets an independent oblique shower and ground ripples.
  for(let j=0;j<(low()?8:21);j++) {
    const t=(j*.618+p*.48+q*1.29)%1;
    const x=((j*11)%19)*.105-1.14+t*.76;
    const y=t*2.29-1.52;
    ink(c,[[x-.18,y-.54],[x,y]],j%4?hue:'#e4ffff',j%3 ? .024 : .047,a*t);
    if(t>.85)orbit(c,x,.7,(t-.85)*1.24,(t-.85)*.40,white,a);
  }
  for(let i=0;i<3;i++) {
    const base=i*.41-.58;
    const winds=curve(18,j=>{
      const angle=(j-.25)*4.2+p+q*3;
      return [.94*Math.cos(angle),base+.2*Math.sin(angle)+j*.31];
    });
    beam(c,winds,hue,.025,a*.8);
  }
}
function blaze({c,p,q,a,hue,x,y}) {
  // Orbiting embers travel in a high arc before a fire column climbs upwards.
  const route=t=>[x*(1-t),y*(1-t)-Math.sin(t*Math.PI)*.84];
  for(let i=0;i<3;i++) {
    const ember=t=>{
      const [X,Y]=route(t), phase=i*tau/3+t*5, r=.39*(1-.65*t);
      return [X+r*Math.cos(phase),Y+r*Math.sin(phase)];
    };
    tail(c,ember,p,.32,i?'#ff7426':'#ffcf61',.097,a*(1-2*q));
  }
  if(p<1)return;
  const burn=.59+.65*ease(q);
  for(let i=-3;i<=3;i++) {
    const root=i*.18, h=(1.56-Math.abs(i)*.25)*burn, bend=.46*Math.sin(7*q+i);
    const tongue=curve(12,u=>[root+bend*u*u+.17*Math.sin(7*u-5*q+i),.63-h*u]);
    ink(c,tongue.concat(tongue.slice().reverse().map(([X,Y],j)=>[X+.016*j,Y])),i%2?hue:'#ed390f',0,a,true);
    beam(c,tongue.slice(0,9),'#ffc333',.048,a);
    glint(c,root+bend,.33-2*q-(i*i%4)*.21,.08,white,a);
  }
  flare(c,0,.28,.76,'#ff842e',a);
}

// The gallery shows the entire gesture. In combat ruin is split into two
// independent server-directed phases, with no browser countdown or hit join.
function qi({c,p,q,a,hue}) {
  for (const side of [-1,1]) {
    const horn=u=>[side*(.12+.74*Math.sin(u*1.75)),.63-1.64*u*u];
    tail(c,horn,p,.84,hue,.089,a);
    const stars=curve(4,u=>[side*(.18+u*.78),-.6-u*.54+.08*Math.cos(u*12.6)-q*.35]);
    ink(c,stars,hue,.017,a*p);
    for(const [x,y] of stars)glint(c,x,y,.11,hue,a*p);
  }
  flare(c,0,.66-1.62*(p*.67+q*.33),.54,hue,a);
  if(p===1)for(let i=0;i<3;i++) {
    const y=.5-.32*i-q*1.13;
    beam(c,[[-.3,y],[0,y-.22],[.3,y]],hue,.057,a);
  }
}
function charge({c,p,q,a,hue}) {
  const rise=ease(p), y=.29-.91*rise-.13*q;
  for(let i=0;i<3;i++) {
    const t=p*.67+q*.33, size=.73-.32*rise+.11*i;
    orbit(c,0,y,size,size*.34,hue,a,i*tau/3+1.4*t);
    const phase=i*tau/3+t*6;
    glint(c,Math.cos(phase)*size,y+.41*Math.sin(phase),.12,white,a);
  }
  flare(c,0,y,.26+.39*rise,hue,a);
  orbit(c,0,.67,.91-.5*rise,.14,hue,a);
}
const charging = [.66,.02,.06,charge,'#ff973f'];
function ruin({c,p,q,a,hue}) {
  const rock=t=>[-1.05*(1-t),-1.65*(1-t)];
  tail(c,rock,p,.62,hue,.26,a*(1-q*2));
  paint(c,...rock(p),4*p,.31*(1-q),()=>{
    const shape=curve(6,t=>radial(t*tau,1+.13*Math.sin(t*21)));
    ink(c,shape,'#783137',0,a,true);
    beam(c,shape,hue,.15,a);
  });
  if(p<1)return;
  for(let j=0;j<8;j++) {
    const points=curve(5,t=>radial(j*tau/8+.11*Math.sin(t*22),t*(.34+ease(q))));
    beam(c,points,hue,.056,a);
  }
  flare(c,0,0,.48+ease(q)*.73,hue,a);
  burst(c,q,white,19);
  if(q>.25)for(let j=0;j<6;j++) {
    const t=bounded((q-.25)/.75);
    const [u,v]=radial(j*tau/6+.15,1.04*ease(t));
    flare(c,u,v,.19+ease(t)*.24,'#ffb22e',a);
    orbit(c,u,v,.39*t,.27*t,white,a);
  }
}
function shell({c,p,q,a,hue}) {
  for(let j=-4;j<=4;j++){
    const d=Math.sign(j-.01);
    orbit(c,j*.17+d*ease(q)*.74,.31+q*q*.67,.12,.062,j%2?hue:white,a*(1-q),.56*d+p);
  }
  const opening=.09+.69*ease(q), lift=.46*(p+q);
  for(const s of [-1,1]){
    const wing=[[0,-.31],[s*.49,-.42],[s*.62,.34],[s*.25,.82],[0,-.31]];
    paint(c,s*opening,.17-lift,-s*(.51+q*.72),.84,()=>{
      ink(c,wing,hue,0,a*.31,true);
      beam(c,wing,hue,.036,a);
      ink(c,[[s*.25,.82],[s*.27,-.02],[s*.49,-.42]],white,.023,a);
    });
  }
  for(let i=0;i<6;i++)orbit(c,0,i*.13-lift,.2-.017*i,.086,hue,a*(1-q));
  flare(c,0,.16-lift,.55,hue,a);
}
function step({c,p,q,a,hue,x,y}) {
  const dist=Math.hypot(x,y);
  for(let i=0;i<5;i++){
    const life=p+q-Math.sqrt(i/4)*.94;
    if(life<=0 || life>=1.08)continue;
    const xx=dist>.2?x*(1-i/4):i*.41-.82, yy=y*(1-i/4)+(i%2 ? .29 : .61);
    for(let j=1;j<4;j++)
      orbit(c,xx,yy,(.08+.18*life)*j,(.039+.066*life)*j,hue,a*(1-life*.89));
    glint(c,xx,yy-.33*life,.19,white,a);
  }
}

function techniqueFrame(c,move,fx,from,to,radius,dir,p,q,a,hit) {
  c.save();
  c.translate(to.x,to.y);
  c.scale(dir*radius,radius);
  c.lineCap='round';
  c.lineJoin='round';
  const x=(from.x-to.x)/(dir*radius), y=(from.y-to.y)/radius;
  // Opaque edges stay legible against the pale mountain sky. Glows use local
  // gradients instead of full-canvas filters or extra composited surfaces.
  move[3]({c,p,q,a:a*(1-q*.64),hue:fx.tint,x,y,hit});
  c.restore();
}

const previews = new WeakMap();
export async function fxPreview({id,source,dest,ms=1300,signal}) {
  const field=source?.closest('.field');
  if(!field || signal?.aborted || field.querySelector('.fx-trace') || previews.has(field)
     || (!Object.hasOwn(moves,id) && !Object.hasOwn(studies,id))) return;
  const self=['bastion','qi','shell'].includes(id);
  const controller=new AbortController();
  const halt=()=>controller.abort();
  previews.set(field,controller);
  signal?.addEventListener('abort',halt,{once:true});
  try {
    await playFx({event:{action:'skill',techniqueId:id,miss:false}, source,
                  dest:self ? source : dest, ms, signal:controller.signal},true);
  } finally {
    previews.delete(field);
    signal?.removeEventListener('abort',halt);
  }
}

// Character-specific wind-up. The technique renderer owns impact at its server target.
function signature(c, actor, from, radius, dir, p, q, opacity) {
  if(q>=.46)return;
  const [, , , , hue, rim]=actor.anchors;
  const alpha=opacity*(1-q/.46), u=ease(p);
  c.save();
  c.translate(from.x,from.y);
  c.scale(dir*radius,radius);
  c.globalCompositeOperation='lighter';
  c.lineCap='round';
  const stroke=(points,w=.038,a=1)=>beam(c,points,rim,w,a*alpha);
  const sparks=(n,each)=>{for(let i=0;i<(low()?Math.min(4,n):n);i++)each(i,i*tau/n)};
  const arc=(x,y,r,a,b)=>stroke(curve(12,t=>[x+r*Math.cos(a+(b-a)*t),y+r*Math.sin(a+(b-a)*t)]));
  switch(actor.sigil) {
    case 'lotus':
      sparks(7,(i,a)=>paint(c,.6,-.25,a+u*.77,.47*u,()=>{
        ink(c,[[0,0],[.3,-.19],[1.2,0],[.3,.19]],hue,0,.45*alpha,true);
        stroke([[0,0],[.5,.17],[1.2,0],[.5,-.17],[0,0]],.025,.85);
      })); break;
    case 'horns':
      for(const sign of [-1,1])stroke(curve(14,t=>[-.15+sign*(.3+.62*t*t),-.31-u*t*(1.4-.27*t)]),.078);
      stroke([[-1,.62],[1.4*u,-.94]],.06);break;
    case 'peak':
      stroke([[-1,.71],[-.62,.71-.9*u],[-.43,.3],[0,.45-1.88*u],[.42,.31],[.73,.71-1.1*u],[1,.71]],.065);break;
    case 'banner':
      for(let i=0;i<3;i++)stroke(curve(12,t=>[-.87+2*u*t,-.6+.35*i+.22*Math.sin(7*t+5*p)]),.04+i*.016);break;
    case 'arrow':
      for(let i=-1;i<2;i++)paint(c,-.5+1.35*u,-.6+i*.34,-.3,1,()=>{
        stroke([[-1.3,0],[.4,0]]);stroke([[.14,-.11],[.4,0],[.14,.11]],.055);
      }); break;
    case 'feather':
      sparks(6,(i,a)=>paint(c,...radial(a-u,1.2-u*.45),a-u+.9,.56,()=>{
        stroke([[0,0],[.33,-.09],[.87,0],[.28,.14],[0,0]],.03);
      }));break;
    case 'fan':
      sparks(9,i=>stroke([[.35,-.31],[.35+1.02*Math.cos(-1.7+.27*i*u),-.31+1.02*Math.sin(-1.7+.27*i*u)]],.045));break;
    case 'eclipse':
      arc(0,-.47,.8,-1,4.71*u);arc(-.25,-.59,.71,2,2-5*u);break;
    case 'wave':
      for(let i=0;i<3;i++)arc(.7*u-i*.19,.11,.7+i*.15,-1.46,-1.46+2.7*u);break;
    case 'roar':
      for(let i=0;i<3;i++)arc(.26,-.21,.12+.92*((p+i/3)%1),-.87,.87);break;
    case 'scale':
      sparks(6,(i,a)=>paint(c,...radial(a,.65*u),a,.45,()=>stroke([[0,-.66],[.5,-.48],[.9,0],[.5,.48],[0,.66]],.07)));break;
    case 'fork':
      for(const d of [-1,1])stroke([[.1,-1.51],[.59*d,-.92],[.32*d,-.78],[d*(.49+.65*u),.19]],.049);break;
    case 'cross':
      for(const d of [-1,1])stroke([[-.96,d*.93],[u*1.7-.6,d*(.93-u*1.9)]],.081);break;
    case 'ribbon':
      stroke(curve(28,t=>[1.29*Math.sin(t*tau*u),-.29+.46*Math.sin(t*tau*u*2)]),.048);break;
    case 'tide':
      for(let i=1;i<=3;i++)orbit(c,0,.67-.16*i*u,1.4*u*i/3,.35*u*i/3,rim,alpha,-.15);break;
    case 'thorn':
      sparks(8,(i,a)=>paint(c,0,0,a-p,.92*u,()=>stroke([[.65,0],[1.38,-.2],[.92,.03]],.039)));break;
  }
  c.restore();
}

// Render one ephemeral canvas per event. Geometry follows the actual .piece centres
// rather than hard-coded slot indices, including portrait ranks and PvP mirrors.
function scene(field, a, b, fx, move, contact) {
  const bounds = field.getBoundingClientRect();
  const read = piece => {
    const r = piece.getBoundingClientRect();
    return {x:r.left-bounds.left + r.width*.5, y:r.top-bounds.top + r.height*.5, w:r.width};
  };
  const start = read(a), end = read(b);
  const previousA = a.style.translate, previousB = b.style.translate;
  const canvas = document.createElement('canvas');
  const mobile = bounds.width<=720 || bounds.height<=380;
  const budget = low() ? 135000 : mobile ? 230000 : 850000;
  const scale = Math.min(devicePixelRatio || 1, mobile?1:1.5, Math.sqrt(budget/Math.max(1,bounds.width*bounds.height)));
  canvas.width = Math.max(1,Math.floor(bounds.width*scale));
  canvas.height = Math.max(1,Math.floor(bounds.height*scale));
  canvas.className = 'fx-trace';
  if(fx.signature) canvas.dataset.sigil=fx.signature.sigil;
  if(move){
    canvas.dataset.technique=fx.id;
    canvas.dataset.contact=contact;
    if(fx.phase)canvas.dataset.phase=fx.phase;
  }
  canvas.setAttribute('aria-hidden','true');
  const c = canvas.getContext('2d');
  if (!c) return;
  c.scale(scale,scale);
  // HUDs can sit above or below the sprite. Cut ports around their live
  // rectangles once per event, without repeated layout reads during playback.
  for(const hud of field.querySelectorAll('.unit .hud')){
    const rect=hud.getBoundingClientRect();
    if(!rect.width || !rect.height)continue;
    c.beginPath();
    c.rect(0,0,bounds.width+2,bounds.height+2);
    c.rect(rect.left-bounds.left-1,rect.top-bounds.top-1,rect.width+2,rect.height+2);
    c.clip('evenodd');
  }
  field.append(canvas);
  const dx=end.x-start.x, dy=end.y-start.y, dist=Math.hypot(dx,dy);
  const angle=Math.atan2(dy,dx);
  const home = a === b || dist < 1;
  const radius = Math.min(135,Math.max(42,end.w*.57));
  const dir = Math.abs(dx) < 1 ? (a.closest('.foe') ? -1 : 1) : Math.sign(dx);
  const thrust = home ? 0 : move ? Math.min(start.w*move[1],dist*.38) : Math.min(start.w*.36,dist*.25) *
    (fx.restore || fx.magic || fx.bolt ? .24 : 1);
  const shift = (piece,x,y) => { piece.style.translate = x+'px '+y+'px'; };
  function draw(t,ko) {
    const p=bounded(t/contact), q=bounded((t-contact)/(1-contact));
    const alpha=Math.min(1,t*10,(1-t)*3.4);
    const coil=fx.id==='sacrifice' ? .65 : .23;
    const drive=(ease((p-coil)/(1-coil)) - Math.sin(p*Math.PI)*.17)*(1-q*q*(3-2*q));
    const x=thrust*drive*Math.cos(angle), y=thrust*drive*Math.sin(angle)
      - (move?.[2] || 0)*start.w*Math.sin(p*Math.PI);
    const from={x:start.x+x, y:start.y+y};
    if (!home && !low()) {
      shift(a,x,y);
      const recoil=fx.miss ? Math.sin(Math.PI*bounded((t-.22)/.68))*.44 :
        ko ? ease(q)*.12 : Math.sin(Math.PI*ease(q))*.15;
      if (!(fx.restore || fx.control || fx.ward || fx.preview) || fx.miss) {
        shift(b, (fx.miss ? dir : Math.cos(angle))*recoil*radius,
              (ko ? .34*q*q : (Math.sin(angle)-.32)*recoil)*radius);
      }
    }
    c.clearRect(0,0,bounds.width+2,bounds.height+2);
    if(fx.signature) signature(c,fx.signature,from,radius,dir,p,q,alpha);
    if(fx.lancer && fx.active && t>=contact*.44 && t<.81){
      // The attack pose's lance ends at (98.28, 48.41) in 100-unit sprite space.
      const sign=a.closest('.foe') ? -1 : 1;
      const tipX=from.x+sign*.4828*start.w, tipY=from.y-.0159*start.w;
      flare(c,tipX,tipY,.22*start.w,fx.tint,alpha);
      glint(c,tipX,tipY,.13*start.w,white,alpha);
    }
    if (move && !fx.miss) {
      techniqueFrame(c,move,fx,from,end,radius,dir,p,q,alpha,t>=contact);
      return;
    }
    c.save();
    c.globalCompositeOperation='lighter';
    c.translate(start.x+x,start.y+y);
    const warm=1-ease(q);
    if (!fx.ordinary && !fx.tick && warm>0) {
      light(c,radius*(.38+.47*p),fx.tint,alpha*warm*.31);
      crest(c,radius*(.47+p*.33),fx.tint,t*2.4,alpha*warm*.78,fx.unique || fx.status);
    }
    // A tapered trail with curved falloff and four offset filaments.
    if (!home && q < .53) {
      const reach= Math.max(0,dist-thrust*drive);
      c.save();
      c.rotate(angle);
      const head=reach*bounded((p-.18)/.82);
      const tail=Math.min(head,reach*bounded(p-.65+q*1.4));
      c.translate(head,0);
      trail(c,head-tail,radius,fx,alpha*(1-q/.53));
      c.restore();
    }
    c.restore();
    if (t < contact || fx.miss) return;
    c.save();
    c.translate(end.x,end.y);
    c.globalCompositeOperation='lighter';
    c.scale(radius,radius);
    strike(c,q,fx,ko);
    c.restore();
  }
  return { draw, dispose() {
    canvas.remove();
    a.style.translate=previousA;
    b.style.translate=previousB;
  }};
}

function light(c,r,color,power) {
  if (r <= 0) return;
  const glow=c.createRadialGradient(0,0,0,0,0,r);
  glow.addColorStop(0,'#fff5c9');
  glow.addColorStop(.24,color);
  glow.addColorStop(1,color+'00');
  c.globalAlpha=power;
  c.fillStyle=glow;
  c.fillRect(-r,-r,2*r,2*r);
}

function crest(c,r,color,t,alpha,ornate) {
  c.save();
  c.scale(r,r*.54);
  c.rotate(t);
  c.lineWidth=.035;
  c.strokeStyle=color;
  c.globalAlpha=alpha;
  c.beginPath();
  c.arc(0,0,1,0,tau);
  c.stroke();
  if (ornate) {
    for(let j=0;j<8;j++){
      c.rotate(tau/8);
      c.beginPath();
      c.moveTo(.76,-.27);
      c.lineTo(1.09,0);
      c.lineTo(.76,.27);
      c.stroke();
      c.fillStyle='#fff0af';
      c.fillRect(.63,-.044,.09,.09);
    }
  }
  c.restore();
}

function trail(c,length,r,f,alpha) {
  if (length < 2) return;
  c.save();
  const hue = c.createLinearGradient(-length,0,0,0);
  hue.addColorStop(0,f.tint+'00');
  hue.addColorStop(.72,f.tint);
  hue.addColorStop(1,'#fffce0');
  c.fillStyle=hue;
  const bend = r*(f.restore ? -.75 : f.magic ? .52 : .16);
  for(let i=0;i<4;i++){
    const offset=(i-1.5)*bend;
    c.globalAlpha=alpha*(i===1 ? .88 : .52);
    c.beginPath();
    c.moveTo(0,0);
    c.quadraticCurveTo(-length*.45,offset,-length,offset*.47);
    c.quadraticCurveTo(-length*.36,offset-r*(i===1 ? .26:.08),0,0);
    c.fill();
  }
  light(c,r*(f.ordinary ? .26:.48),f.tint,alpha);
  c.restore();
}

function strike(c,q,f,ko) {
  const fade=(1-q)**1.2, speed=ease(q);
  const hue=f.expires ? '#f5e7bc' : f.tint;
  const big=f.unique || f.status;
  light(c,.44+speed*(big?1.25:.71),hue,fade*(f.expires ? .24:.72));
  if (f.restore || f.bind || f.ward || big) {
    c.save();
    c.translate(0,.52-.48*speed);
    crest(c,f.expires ? 1-.78*speed : .6+speed*.48,hue,q*2,fade,big||f.bind);
    c.translate(0,-.34);
    crest(c,.56+speed*.45,hue,-q*3,fade*.74,false);
    c.restore();
  }
  if(f.control || f.ward) {
    // Diamond lattice or protective enclosure, with no damage flash or recoil.
    c.save();
    c.strokeStyle=hue;
    c.lineWidth=.037;
    c.globalAlpha=fade;
    c.rotate(f.ward ? 0 : Math.PI/4);
    const extent=f.ward ? .4+.53*speed : .98-.46*speed;
    for(let i=0;i<4;i++) {
      c.rotate(tau/4);
      c.beginPath();
      c.moveTo(-extent,-extent);
      c.lineTo(0,-extent*1.23);
      c.lineTo(extent,-extent);
      c.moveTo(-extent*.66,-extent*.71);
      c.lineTo(-extent*.66,-extent*.36);
      c.lineTo(-extent*.36,-extent*.36);
      c.stroke();
    }
    c.restore();
  } else if(f.id === 'poison'){
    c.save();
    c.globalAlpha=.83*fade;
    c.lineWidth=.023;
    c.strokeStyle=hue;
    for(let i=0;i<7;i++){
      c.beginPath();
      c.arc(.53*Math.cos(i*3.8),.53-q*.78-(i%4)*.13,.062+(i%3)*.044,0,tau);
      c.stroke();
    }
    c.restore();
  } else if (!f.restore && !f.status) {
    // Sharpen a steel crescent, or spiral upward in multiple elemental tongues.
    const count = f.magic ? 5 : big ? 3 : f.ordinary ? 1 : 2;
    for (let i=0;i<count;i++) {
      c.save();
      c.rotate((f.spear?-.97:-.54)+i*tau/(count+.45)+speed*(f.magic?1.35:.34));
      c.scale(.47+.74*speed,f.magic ? .72:1);
      c.globalAlpha=fade*(i ? .78:.98);
      c.fillStyle=i ? hue : '#fff9de';
      c.beginPath();
      c.moveTo(-1,.32);
      c.quadraticCurveTo(-.12,-.45,1.1,-.22);
      c.quadraticCurveTo(-.03,-.12,-1,.32);
      c.fill();
      c.restore();
    }
  }
  const n=c.canvas.width<=720?(big?14:f.ordinary?6:10):(big?22:f.ordinary?8:14);
  for(let i=0;i<n;i++){
    const a=i*2.39996, v=.38+.67*((i*7)%13)/13;
    const x=Math.cos(a)*v, y=Math.sin(a)*v;
    c.save();
    c.translate(x*(.29+speed),f.restore ? .7+y*.37-q*(1.25+v*.55) :
      y*(.2+speed)+(ko ? .7:.24)*q*q);
    c.globalAlpha=fade;
    c.fillStyle=i%3?hue:'#ffffe8';
    if(f.restore && !f.release){
      c.rotate(f.mp ? Math.PI/4 : 0);
      c.fillRect(-.058,-.014,.116,.028);
      c.fillRect(-.014,-.058,.028,.116);
    }else{
      c.rotate(a);
      c.beginPath();
      c.moveTo(0,-.023);
      c.lineTo(.24*fade,0);
      c.lineTo(0,.023);
      c.fill();
    }
    c.restore();
  }
}

// A skipped event still applies its numerical transition exactly once. Neither
// reduced motion nor losing the battlefield can strand the replay controller.
export async function fxEvent(options) {
  const pending=previews.get((options.source||options.dest)?.closest('.field'));
  if(pending){
    pending.abort();
    await Promise.resolve();
  }
  return playFx(options,false);
}
async function playFx({event, source, dest, actor, target, action, ms, impact, signal}, preview) {
  if (event.action === 'poison' && !source) source=dest;
  const field=source?.closest('.field');
  const fx=styleFor(event,actor,action);
  const chargingNow=fx.id==='ruin' && event.phase==='charge';
  const move=chargingNow ? charging : event.action!=='skill' ? null :
    Object.hasOwn(moves,fx.id) ? moves[fx.id] :
    Object.hasOwn(studies,fx.id) ? studies[fx.id] : null;
  if(move?.[4])fx.tint=move[4];
  if(fx.id==='ruin')fx.phase=event.phase || 'demo';
  if (preview) {
    fx.preview=true;
    fx.lancer=!!source?.querySelector('.illustration.machao');
  }
  const contact=move?.[0] ?? defaultContact;
  const first=source?.querySelector('.piece');
  const recipient=fx.status || chargingNow ? source : dest;
  const second=recipient?.querySelector('.piece');
  const pose=fx.active && first?.querySelector('.illustration.idle');
  let applied=false, ko=false, view;
  const hit=()=>{
    if(applied) return;
    applied=true;
    impact?.();
    if(fx.status) source?.classList.toggle('fx-ward',!fx.expires);
    ko=!!event.damage && (target?.hp===0 || dest?.classList.contains('dead'));
    if(ko) dest?.classList.remove('fx-ward');
  };
  if(!Number.isFinite(ms) || ms<=0 || signal?.aborted || quiet() || !field?.isConnected || !first || !second || !field.contains(second)){
    hit();
    return;
  }
  if(fx.draw) view=scene(field,first,second,fx,move,contact);
  const start=performance.now();
  let timer, frame, stop, done=false, last=-100;
  try {
    await new Promise((resolve,reject)=>{
      stop=()=>{
        if(done) return;
        done=true;
        try { hit(); resolve(); } catch(error) { reject(error); }
      };
      const tick=now=>{
        if(done) return;
        try {
          if(!field.isConnected || !first.isConnected || !second.isConnected || quiet() || now-start>=ms) { stop(); return; }
          const t=bounded((now-start)/ms);
          if(t>=contact*.44 && t<.81 && pose) pose.classList.replace('idle','strike');
          if(t>=.81 && pose) pose.classList.replace('strike','idle');
          if(t>=contact) hit();
          if(view && (now-last>(low()?48:21) || t>=contact && (last-start)/ms<contact)){
            last=now;
            view.draw(t,ko);
          }
          frame=requestAnimationFrame(tick);
        } catch(error) { reject(error); }
      };
      if(view) source.classList.add('fx-acting');
      signal?.addEventListener('abort',stop,{once:true});
      timer=setTimeout(stop,ms);
      frame=requestAnimationFrame(tick);
    });
  } finally {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    signal?.removeEventListener('abort',stop);
    if(pose) pose.classList.replace('strike','idle');
    source.classList.remove('fx-acting');
    view?.dispose();
  }
}
