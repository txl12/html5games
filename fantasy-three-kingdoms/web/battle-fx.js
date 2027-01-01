// Pure presentation. Server events retain sole authority over health, costs and effects.
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const quiet = () => document.documentElement.dataset.fx === 'off' || reduced.matches;
const bounded = t => Math.min(1, Math.max(0, t));
const ease = t => 1 - (1 - bounded(t)) ** 3;
const tau = 2 * Math.PI;
const contact = .46;

// Anchors in facing-right, 100-unit sprite space: hair tie, weapon tip, cloth + edge.
const anchors = {
  vanguard: [42,14,94,11,'#e64e29','#ffba78'],
  scholar: [38,27,86,27,'#303852','#b9ddf7'],
  ranger: [31,23,91,35,'#5a4034','#a4e7a3'],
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
    const [x,y,tipX,tipY,cloth,edge] = anchors[key] || anchors.vanguard;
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
    skill ? action?.techniqueId || actor?.skill?.techniqueId : '';
  const mp = medicine && e.item === 'mp';
  const release = id === 'rescue';
  const ward = id === 'bastion';
  const control = ['confuse','seal','snare'].includes(id);
  const restore = medicine || !!e.heal || action?.type === 'heal' || action?.target === 'friend';
  const miss = !!e.miss || !!e.evaded || (skill && !e.damage &&
    (/闪避。?$/.test(e.text || '') || !(restore || ward || control)));
  // Legacy logs carry no differentiated "expired" field.
  const expires = status && (e.expired || /(?:到期|解除)。?$/.test(e.text || ''));
  const magic = !ordinary && (action?.type === 'mag' || control || ward || release ||
    ['thunder','poison','blaze','rain'].includes(id) ||
    (!id && ['scholar','ranger','mystic'].includes(actor?.kind)));
  const bind = control || magic && (actor?.job === 'ranger' && !id || action?.effect === '迟缓');
  const spear = actor?.kind === 'zhaoyun', bolt = actor?.kind === 'yueying';
  const colors = {poison:'#8ce636', thunder:'#87b7ff', blaze:'#ff693a', rain:'#50beff',
    confuse:'#ed7bdf', seal:'#d4a5ff', snare:'#8fccff', bastion:'#ffd56d',
    sacrifice:'#ff735b', surge:'#4be2e5', cleave:'#fcb54f', rescue:'#71efde'};
  const tint = colors[id] || (unique || status ? '#ffce54' : mp ? '#42cfff' : restore ? '#49ffbe' :
    spear ? '#57dbff' : ordinary ? '#ffdf99' : bind ? '#b48eff' :
    magic ? '#ff7129' : actor?.kind === 'guanyu' ? '#59f3be' : '#ff9848');
  const active = ordinary || skill || unique;
  return {tint,active,unique,status,ordinary,restore,mp,miss,expires,magic,bind,spear,bolt,
    id, control, ward, release, tick, draw:active || status || tick || control || (medicine && e.restored > 0)};
}

// Render one ephemeral canvas per event. Geometry follows the actual .piece centres
// rather than hard-coded slot indices, including portrait ranks and PvP mirrors.
function scene(field, a, b, fx) {
  const bounds = field.getBoundingClientRect();
  const read = piece => {
    const r = piece.getBoundingClientRect();
    return {x:r.left-bounds.left + r.width*.5, y:r.top-bounds.top + r.height*.5, w:r.width};
  };
  const start = read(a), end = read(b);
  const previousA = a.style.translate, previousB = b.style.translate;
  const canvas = document.createElement('canvas');
  const mobile = bounds.width<=720 || bounds.height<=380;
  const budget = mobile ? 230000 : 850000;
  const scale = Math.min(devicePixelRatio || 1, mobile?1:1.5, Math.sqrt(budget/Math.max(1,bounds.width*bounds.height)));
  canvas.width = Math.max(1,Math.floor(bounds.width*scale));
  canvas.height = Math.max(1,Math.floor(bounds.height*scale));
  canvas.className = 'fx-trace';
  canvas.setAttribute('aria-hidden','true');
  const c = canvas.getContext('2d');
  if (!c) return;
  c.scale(scale,scale);
  field.append(canvas);
  const dx=end.x-start.x, dy=end.y-start.y, dist=Math.hypot(dx,dy);
  const angle=Math.atan2(dy,dx);
  const home = a === b || dist < 1;
  const radius = Math.min(135,Math.max(42,end.w*.57));
  const dir = Math.sign(dx) || 1;
  const thrust = home ? 0 : Math.min(start.w*.36,dist*.25) *
    (fx.restore || fx.magic || fx.bolt ? .24 : 1);
  const shift = (piece,x,y) => { piece.style.translate = x+'px '+y+'px'; };
  function draw(t,ko) {
    const p=bounded(t/contact), q=bounded((t-contact)/(1-contact));
    const alpha=Math.min(1,t*10,(1-t)*3.4);
    const drive=(ease((p-.23)/.77) - Math.sin(p*Math.PI)*.17)*(1-q*q*(3-2*q));
    const x=thrust*drive*Math.cos(angle), y=thrust*drive*Math.sin(angle);
    if (!home) {
      shift(a,x,y);
      const recoil=fx.miss ? Math.sin(Math.PI*bounded((t-.22)/.68))*.44 :
        ko ? ease(q)*.12 : Math.sin(Math.PI*ease(q))*.15;
      if (!(fx.restore || fx.control || fx.ward) || fx.miss) shift(b,dir*recoil*radius, (ko ? .34*q*q : -.45*recoil)*radius);
    }
    c.clearRect(0,0,bounds.width+2,bounds.height+2);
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
  } else if(f.id === 'thunder' || f.id === 'rain') {
    c.save();
    c.globalAlpha=fade;
    if(f.id==='thunder') {
      c.lineJoin='round';
      // A forked spine, first a broad translucent corona, then a fine hot core.
      for (const width of [.115,.051,.018]) {
        c.lineWidth=width;
        c.globalAlpha=fade*(width>.1 ? .27:.92);
        c.strokeStyle=width<.03 ? '#faffff' : hue;
        c.beginPath();
        c.moveTo(.23,-1.18);
        c.lineTo(-.05,-.82);
        c.lineTo(.12,-.86);
        c.lineTo(-.18,-.41);
        c.lineTo(.03,-.48);
        c.lineTo(-.09,.18);
        c.stroke();
        c.lineWidth=width*.49;
        c.beginPath();
        c.moveTo(-.61,-.86);
        c.lineTo(-.38,-.66);
        c.lineTo(-.49,-.62);
        c.lineTo(-.18,-.41);
        c.moveTo(.03,-.48);
        c.lineTo(.39,-.59);
        c.lineTo(.35,-.72);
        c.lineTo(.71,-.86);
        c.stroke();
      }
    } else {
      for(let i=-3;i<=3;i++) {
        const x=i*.23, y=(i*i%5)*.14;
        c.lineWidth=i%2 ? .018 : .039;
        c.strokeStyle=i%2 ? '#dbffff' : hue;
        c.beginPath();
        c.moveTo(x+.26,-1.16+y);
        c.lineTo(x-.16,-.36+y+speed*.35);
        c.stroke();
      }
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
export async function fxEvent({event, source, dest, actor, target, action, ms, impact, signal}) {
  if (event.action === 'poison' && !source) source=dest;
  const field=source?.closest('.field');
  const fx=styleFor(event,actor,action);
  const first=source?.querySelector('.piece');
  const recipient=fx.status ? source : dest;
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
  if(!Number.isFinite(ms) || ms<=0 || signal?.aborted || quiet() || !field?.isConnected || !first || !second){
    hit();
    return;
  }
  if(fx.draw) view=scene(field,first,second,fx);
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
          if(!field.isConnected || quiet() || now-start>=ms) { stop(); return; }
          const t=bounded((now-start)/ms);
          if(t>=.2 && t<.81 && pose) pose.classList.replace('idle','strike');
          if(t>=.81 && pose) pose.classList.replace('strike','idle');
          if(t>=contact) hit();
          if(view && (now-last>21 || t>=contact && (last-start)/ms<contact)){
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
