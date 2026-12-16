// Fortune Bay. Music is streamed on first interaction. A pair of media
// channels keeps the decoded audio footprint small on mobile devices.
const tunes = ['title','day','night'];
const melodies = {
  click: [[0,800,.055,.033]],
  land:  [[0,262,.18,.052],[.044,392,.21,.032]],
  buy:   [[0,659,.18,.048],[.064,880,.17,.047],[.129,1109,.34,.04]],
  rent:  [[0,494,.16,.043],[.077,370,.15,.047],[.15,247,.245,.048]],
  build: [[0,196,.086,.045],[.105,294,.109,.045],[.235,587,.29,.044],[.3,880,.39,.036]],
  card:  [[.051,523,.16,.028],[.103,659,.21,.033],[.18,784,.29,.028]],
  turn:  [[0,392,.18,.044],[.101,523,.32,.048]],
  join:  [[0,587,.21,.038],[.093,784,.32,.04]],
  trade: [[0,440,.19,.046],[.079,659,.22,.039],[.154,554,.16,.039],[.215,880,.31,.037]],
  tradeBuy: [[0,349,.123,.044],[.062,523,.148,.042],[.132,698,.23,.038],[.204,880,.38,.033]],
  tradeSell: [[0,784,.151,.041],[.055,659,.144,.039],[.126,523,.224,.036],[.202,392,.39,.044]],
  news: [[0,784,.38,.042],[.159,523,.38,.04],[.302,659,.497,.037]],
  win:   [[0,349,.28,.057],[.112,440,.19,.052],[.232,523,.21,.054],
          [.35,698,.32,.061],[.58,784,.15,.049],[.69,880,.62,.062],
          [.7,523,.69,.041],[.73,349,.78,.052],[.81,1047,.85,.034]],
  lose:  [[0,392,.32,.046],[.21,311,.3,.042],[.427,262,.7,.053],[.51,196,.61,.035]],
};

export function createSound() {
  let ctx, main, music, fx, dust, muted=false, active=null, next=null, selected='title';
  let serial=0, retry=0, brass, tooth=0;
  const channels=[], offsets={}, last={};
  function gain(output,value) {
    const node=ctx.createGain();
    node.gain.value=value;node.connect(output);
    return node;
  }
  function slide(param,value,length) {
    const now=ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value,now);
    param.linearRampToValueAtTime(value,now+length);
  }
  function init() {
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
    if (!Context) return;
    ctx=new Context();
    main=gain(ctx.destination,muted?0:.87);
    music=gain(main,.39);
    fx=gain(main,.84);
    dust=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.31),ctx.sampleRate);
    const data=dust.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i]=2*Math.random()-1;
    // Prime both elements on the original touch, including the idle one.
    for (let i=0;i<2;i++) {
      const audio=new Audio(), volume=gain(music,0);
      audio.loop=true;audio.preload='none';audio.playsInline=true;
      ctx.createMediaElementSource(audio).connect(volume);
      const track={audio,volume,id:'',pause:0};
      channels.push(track);
      // A local, silent 20 ms WAV unlocks the second element on iOS.
      if (i===1) {
        const bytes=new Uint8Array(204).fill(128);
        bytes.set([82,73,70,70,196,0,0,0,87,65,86,69,102,109,116,32,16,0,0,0,
                   1,0,1,0,64,31,0,0,64,31,0,0,1,0,8,0,100,97,116,97,160,0,0,0]);
        const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
        audio.src=url;
        audio.play().catch(()=>{}).finally(()=>{
          if (!track.id) audio.pause();
          URL.revokeObjectURL(url);
        });
      }
    }
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) {
        for (const c of channels) c.audio.pause();
        next=null;serial++;
      } else if (!muted) unlock();
    });
  }
  function select() {
    if (!ctx || muted || document.hidden || selected===next?.id) return;
    if (selected===active?.id) {
      if (next) { serial++;next.audio.pause();next=null; }
      if (active.audio.paused) active.audio.play().catch(()=>{});
      return;
    }
    if (Date.now()<retry) return;
    const request=++serial;
    const c=next=channels.find(channel=>channel!==active);
    clearTimeout(c.pause);
    c.volume.gain.cancelScheduledValues(ctx.currentTime);
    c.volume.gain.value=0;
    if (c.id!==selected) {
      if (c.id) offsets[c.id]=c.audio.currentTime;
      c.id=selected;
      c.audio.src=new URL(selected+'.mp3',import.meta.url).href;
      if (offsets[c.id]) c.audio.currentTime=offsets[c.id];
    }
    c.audio.play().then(()=>{
      if (request!==serial) return;
      const old=active;
      active=c;next=null;
      if (old) {
        slide(old.volume.gain,0,.64);
        old.pause=setTimeout(()=>old.audio.pause(),690);
      }
      slide(c.volume.gain,1,old?.id ? .86 : .25);
    }).catch(()=>{
      if (request===serial) {next=null;retry=Date.now()+2400;}
    });
  }
  function unlock() {
    if (muted) return;
    try {
      if (!ctx) init();
      if (ctx && ctx.state!=='running') ctx.resume().catch(()=>{});
      select();
    } catch { /* Game controls remain usable without audio hardware. */ }
  }
  function mute(value) {
    const previouslyMuted=muted;
    muted=!!value;
    if (!ctx) {
      if (previouslyMuted&&!muted) unlock();
      return;
    }
    slide(main.gain,muted ? 0 : .87,.064);
    if (muted) {
      serial++;next=null;
      setTimeout(()=>{if(muted) for (const c of channels) c.audio.pause();},80);
    } else unlock();
  }
  function setMusic(id) {
    if (!tunes.includes(id)) return;
    if (selected!==id) retry=0;
    selected=id;select();
  }

  function envelope(at,length,amp) {
    const node=gain(fx,0);
    node.gain.setValueAtTime(.00001,at);
    node.gain.exponentialRampToValueAtTime(amp,at+Math.min(.005,length*.12));
    node.gain.exponentialRampToValueAtTime(.00001,at+length);
    return node;
  }
  function tone(at,hz,length,amp,type='sine') {
    const osc=ctx.createOscillator();
    osc.type=type;osc.frequency.value=hz;
    osc.connect(envelope(at,length,amp));
    osc.start(at);osc.stop(at+length+.005);
  }
  function noise(at,hz,length,amp) {
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
    source.buffer=dust;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.8;
    source.connect(filter).connect(envelope(at,length,amp));
    source.start(at,Math.random()*.041);source.stop(at+length+.005);
  }
  function flourish(t) {
    // Cup-muted trumpets, a lower trombone harmony, snare pickup and bell run.
    brass??=ctx.createPeriodicWave(new Float32Array(10),
      new Float32Array([0,1,.56,.41,.22,.14,.082,.051,.028,.016]));
    for (const [dt,hz,length] of [[0,349,.132],[.136,440,.118],[.266,523,.195],
      [.514,698,.124],[.647,784,.109],[.779,880,.614]]) {
      const start=t+dt;
      for (const [ratio,amp,lag] of [[1,.038,0],[1.003,.018,.009],[.5,.029,.015]]) {
        const osc=ctx.createOscillator(),env=gain(fx,0);
        const at=start+lag,f=hz*ratio;
        osc.setPeriodicWave(brass);
        osc.frequency.setValueAtTime(f*.972,at);
        osc.frequency.exponentialRampToValueAtTime(f,at+.025);
        env.gain.setValueAtTime(0,at);
        env.gain.linearRampToValueAtTime(amp,at+.019);
        env.gain.linearRampToValueAtTime(amp*.72,at+length*.69);
        env.gain.exponentialRampToValueAtTime(.0001,at+length+.081);
        osc.connect(env);osc.start(at);osc.stop(at+length+.094);
      }
      tone(start+.012,hz*2,.372,.023);
    }
    for (let k=0;k<8;k++) noise(t+.452+k*.04,1900,.071,.04+k*.006);
    for (let j=0;j<4;j++) noise(t+.779+j*.131,6500,.263,.069/(j+1));
    for (const [j,hz] of [523,698,880,1047,1397].entries()) tone(t+.792+j*.057,hz,.61,.031);
  }
  function play(id) {
    if (!ctx || muted || document.hidden || !fx) return;
    const now=ctx.currentTime+.003;
    if (now-(last[id]??-1)<(id==='roll'?.27:id==='step'?.049:id==='tick'?.026:id==='prize'?.94:.061)) return;
    last[id]=now;
    if (id==='tick') {
      const hz=[918,864,891,866][tooth++%4];
      noise(now,2750,.032,.111);
      tone(now,hz,.046,.047,'triangle');
      tone(now+.009,hz*.52,.058,.031);
    } else if (id==='prize') {
      flourish(now);
    } else if (id==='roll') {
      // Two distinct ivory dice, with increasing impact rate as they settle.
      for (const [start,hz] of [[0,512],[.048,642]]) {
        for (const [i,t] of [0,.146,.253,.339,.408,.459,.5,.532].entries()) {
          const at=now+start+t+Math.random()*.014,amp=.088-i*.0082;
          noise(at,1730+Math.random()*1400,.052,amp*1.72);
          tone(at,hz*(.9+Math.random()*.3),.054,amp,'triangle');
          tone(at,137+Math.random()*32,.09,amp*.68);
        }
      }
    } else if (id==='step') {
      tone(now,292+Math.random()*63,.087,.05,'triangle');
      noise(now,950,.051,.045);
    } else {
      if (id==='news') noise(now,3010,.193,.036);
      if (id==='tradeBuy'||id==='tradeSell') {
        noise(now,1370,.053,.101);
        noise(now+.055,2170,.071,.059);
        tone(now+.021,252,.08,.042,'triangle');
      }
      if (id==='card') noise(now,3200,.225,.064);
      if (id==='build') for (const dt of [0,.105]) noise(now+dt,512,.101,.28);
      if (id==='click') noise(now,2300,.054,.054);
      for (const [dt,hz,duration,level] of melodies[id]||[]) {
        tone(now+dt,hz,duration,level);
        tone(now+dt,hz*2.01,duration*.36,level*.24);
        tone(now+dt,hz*3.98,duration*.19,level*.092);
      }
    }
  }
  return {unlock,mute,setMusic,play};
}
