// Original score rendered by tools/score.py. Audio is created only after a gesture.
const themes=['title','village','sailing','night','ruins','storm'];
const range=(lo,hi)=>lo+(hi-lo)*Math.random();
const clamp=x=>Math.max(0,Math.min(1,Number(x)||0));

export function createSound(){
  let ctx,master,music,fx,noise,echo,muted=false;
  let selected='title',current,request,retry;
  const layers={},positions={},last={};
  let weather={};
  function gain(out,amount){
    const g=ctx.createGain();
    g.gain.value=amount;g.connect(out);return g;
  }
  function lowpass(type,hz,q){
    const node=ctx.createBiquadFilter();
    node.type=type;node.frequency.value=hz;node.Q.value=q;return node;
  }
  function pan(amount){
    if(!ctx.createStereoPanner)return ctx.createGain();
    const p=ctx.createStereoPanner();p.pan.value=amount;return p;
  }
  function hiss(){
    const source=ctx.createBufferSource();source.buffer=noise;source.loop=true;return source;
  }
  function drone(freq,wave='sine'){
    const src=ctx.createOscillator();src.frequency.value=freq;src.type=wave;return src;
  }
  function lfo(target,hz,amount){
    const source=drone(hz);
    source.connect(gain(target,amount));source.start();
  }
  function layer(name,base,source,filter,volume,side){
    const mix=layers[name]??=gain(master,0);
    const panner=pan(side);
    const amp=gain(panner,volume);
    panner.connect(mix);
    source.connect(filter).connect(amp);
    if(source.buffer)source.start(0,Math.random()*5);
    else source.start();
    lfo(amp.gain,base,volume*.31);
    return filter;
  }
  function ambience(){
    // Independently modulated bands avoid the impression of a looped weather clip.
    const wind=layer('wind',.157,hiss(),lowpass('bandpass',435,.64),.152,-.28);
    lfo(wind.frequency,.098,270);
    layer('wind',.213,hiss(),lowpass('lowpass',126,.76),.159,.28);
    layer('water',.227,hiss(),lowpass('bandpass',690,.7),.085,.4);
    layer('water',.197,hiss(),lowpass('bandpass',1330,1.2),.039,-.44);
    layer('rain',.329,hiss(),lowpass('highpass',1650,.65),.038,-.24);
    layer('rain',.157,hiss(),lowpass('bandpass',800,.77),.106,.23);
    const cricket=layer('night',.37,hiss(),lowpass('bandpass',3380,62),.045,.53);
    lfo(cricket.frequency,5.9,40);
    layer('night',.163,hiss(),lowpass('bandpass',2250,25),.034,-.37);
    layer('engine',1.9,hiss(),lowpass('bandpass',158,.8),.182,.1);
    for(const pitch of [57,115,170]){
      const src=drone(pitch);
      lfo(src.frequency,1.9,pitch*.023);
      layer('engine',5.1,src,lowpass('lowpass',300,.7),2.3/pitch,0);
    }
    ambient(weather);
  }
  function ambient(values={}){
    weather=values;
    if(!ctx||document.hidden)return;
    for(const [key,node] of Object.entries(layers))
      node.gain.setTargetAtTime(clamp(values[key])*.62,ctx.currentTime,.43);
  }

  // Decode only the active cue. Preserve positions for quick day/night toggles.
  async function switchTrack(){
    if(!ctx||muted||document.hidden)return;
    const name=selected;
    if(request?.name===name)return;
    request?.controller.abort();
    clearTimeout(retry);
    request=null;
    if(current?.name===name)return;
    const controller=new AbortController();
    request={name,controller};
    try{
      const url=new URL(name+'.mp3',import.meta.url);
      const response=await fetch(url,{signal:controller.signal});
      if(!response.ok)throw Error('Audio asset '+response.status);
      const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
      if(controller.signal.aborted)return;
      const at=ctx.currentTime;
      if(current){
        const {node,volume,started,name:old}=current;
        positions[old]=(at-started)%node.buffer.duration;
        volume.gain.cancelScheduledValues(at);
        volume.gain.setTargetAtTime(0,at,.52);
        node.stop(at+2.45);
      }
      const offset=positions[name]||0;
      const node=ctx.createBufferSource(),volume=gain(music,0);
      node.buffer=buffer;node.loop=true;node.connect(volume);
      volume.gain.setTargetAtTime(1,at,current ? .57 : .14);
      node.onended=()=>{node.disconnect();volume.disconnect();};
      node.start(at,offset);
      current={node,volume,started:at-offset,name};
    }catch(error){
      if(controller.signal.aborted)return;
      console.warn('Unable to play',name,error.message);
      retry=setTimeout(switchTrack,12000);
    }finally{
      if(request?.controller===controller)request=null;
    }
  }
  function setMusic(name){
    if(!themes.includes(name)||name===selected)return;
    selected=name;switchTrack();
  }
  function mute(value){
    muted=!!value;
    if(!ctx)return;
    master.gain.setTargetAtTime(muted?0:.86,ctx.currentTime,.035);
    if(!muted){resume();switchTrack();}
  }
  function resume(){
    if(ctx&&ctx.state!=='running'&&!document.hidden)ctx.resume().catch(()=>{});
  }
  function visibility(){
    if(!ctx)return;
    if(document.hidden)ctx.suspend().catch(()=>{});
    else{resume();ambient(weather);switchTrack();}
  }
  function unlock(){
    if(ctx){resume();return;}
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    ctx=new Audio();
    resume();
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-9;limiter.knee.value=10;limiter.ratio.value=6;
    limiter.attack.value=.004;limiter.release.value=.2;limiter.connect(ctx.destination);
    master=gain(limiter,muted?0:.86);
    fx=gain(master,.78);music=gain(master,.71);
    // A dark early reflection and a quieter diffuse repeat on game effects.
    echo=ctx.createDelay(.5);echo.delayTime.value=.136;
    const shade=lowpass('lowpass',1650,.54);
    echo.connect(shade);shade.connect(gain(fx,.184));shade.connect(gain(echo,.21));
    fx.connect(echo);
    noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*6),ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=range(-1,1);
    ambience();switchTrack();
    document.addEventListener('visibilitychange',visibility);
  }

  function voice(t,freq,target,duration,volume,attack=.008,side=0,wave='sine'){
    const v=drone(freq,wave);
    v.frequency.setValueAtTime(freq,t);
    v.frequency.exponentialRampToValueAtTime(target,t+duration*.82);
    envelope(v,v,t,duration,volume,attack,side);return v;
  }
  function noiseHit(t,hz,q,duration,volume,attack=.004,side=0){
    const v=hiss(),filter=lowpass('bandpass',hz,q);
    v.connect(filter);
    envelope(v,filter,t,duration,volume,attack,side);
  }
  function envelope(source,output,t,duration,volume,attack,side){
    const panner=pan(side),level=gain(panner,0);
    panner.connect(fx);output.connect(level);
    level.gain.setValueAtTime(.00001,t);
    level.gain.linearRampToValueAtTime(volume,t+attack);
    level.gain.exponentialRampToValueAtTime(.00001,t+duration);
    if(source.buffer)source.start(t,range(0,4));else source.start(t);
    source.stop(t+duration+.01);
  }
  function chime(t,f,volume,len=1.5,side=0){
    voice(t,f,f,len,volume,.008,side);
    voice(t,f*2.009,f*2.009,len*.6,volume*.23,.006,side);
    voice(t,f*3.07,f*3.07,len*.31,volume*.132,.004,-side);
  }
  function play(name){
    if(!ctx||muted||document.hidden)return;
    const t=ctx.currentTime+.004;
    const interval={step:.102,click:.054,whale:7,thunder:2,glide:1.2,sail:1.2,win:3,quest:.75};
    if(t-(last[name]??-100)<(interval[name]||.106))return;
    last[name]=t;
    const side=range(-.36,.36);
    switch(name){
      case 'note0':case 'note1':case 'note2':{
        const k=Number(name.at(-1)),f=[523.25,440,587.33][k];
        chime(t,f,.154,2.1,(k-1)*.23);
        voice(t,f/2,f/2,1.95,.097,.042);break;
      }
      case 'click':
        voice(t,768,411,.122,.068);
        noiseHit(t,2410,1,.055,.077);break;
      case 'step':
        noiseHit(t,range(350,680),.66,.167,.212,.004,side);
        voice(t,range(134,192),80,.113,.056,.006,side);break;
      case 'jump':
        noiseHit(t,956,.74,.51,.158,.056);
        voice(t,216,475,.311,.062,.031);break;
      case 'pickup':
        chime(t,658,.106,.54,-.16);chime(t+.085,988,.084,.82,.16);break;
      case 'build':
        for(const d of [0,.162,.39]){
          noiseHit(t+d,940,.87,.32,.362,.003,side);
          voice(t+d,range(142,183),78,.43,.193,.004,side);
          voice(t+d,374,330,.213,.071,.003,side);
        }break;
      case 'land':
        voice(t,133,51,.47,.232);
        noiseHit(t,371,.65,.47,.354);break;
      case 'quest':
      case 'win':{
        const notes=name==='quest'?[440,587,740,880]:[294,440,587,740,880,1175,1479];
        notes.forEach((f,j)=>{
          chime(t+j*.139,f,.127,2.44,j*.116-.33);
          voice(t+j*.139,f/2,f/2,2.84,.091,.102,j*.116-.33);
        });break;
      }
      case 'whale':
        for(const [ratio,g] of [[1,.157],[2,.067],[3,.029]]){
          const call=voice(t,131*ratio,86*ratio,4.4,g,.93,-.28);
          const f=call.frequency;f.cancelScheduledValues(t+.1);
          f.exponentialRampToValueAtTime(212*ratio,t+1.05);
          f.exponentialRampToValueAtTime(194*ratio,t+1.54);
          f.exponentialRampToValueAtTime(89*ratio,t+3.46);
        }
        noiseHit(t+.74,370,1.7,3.6,.169,.63,.44);break;
      case 'thunder':
        noiseHit(t,521,.45,1.38,.28);
        for(const d of [0,.192,.61,1.12]){
          noiseHit(t+d,range(68,132),.89,3.36,.96,.082,range(-.69,.69));
          voice(t+d,81,33,1.64,.137,.041);
        }break;
      case 'bell':
        chime(t,587,.141,3.22);chime(t+.43,440,.114,3.16);break;
      case 'error':
        voice(t,249,211,.19,.114);
        voice(t+.095,193,148,.239,.092);break;
      case 'fish':
        for(let j=0;j<6;j++){
          const f=range(324,770);
          voice(t+j*.053,f,f*1.61,.19,.067,.009,side);
        }
        noiseHit(t,1260,.61,.86,.262,.082);break;
      case 'glide':
      case 'sail':
        noiseHit(t,range(220,440),.52,2.31,.4,.24,-.41);
        noiseHit(t+.161,680,.72,1.75,.234,.31,.41);
        if(name==='sail')chime(t+.224,330,.097,1.25);
    }
  }
  return {unlock,setMusic,ambient,play,mute};
}
