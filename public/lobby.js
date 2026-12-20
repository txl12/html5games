const $=id=>document.getElementById(id);
export function lobby({title,roles,localLabel,subtitle,english,guide,render,localStart,localReset,scene,style}) {
  const sky=style==='sky';
  document.body.insertAdjacentHTML('beforeend',`
    <main id="home">
    <div class="edition"><i></i> ${english} <i></i></div>
    <h1>${title}</h1>
    <div class="chapter">${subtitle}</div>
    <div class="actions"><button id="create" class="primary">创建双人房间 <span>→</span></button>
    <button id="join">输入房间码</button><button id="local">${localLabel}</button></div>
    <button id="guide">玩法说明</button></main>
    <div id="toolbar">
    <button id="note" hidden title="发送消息">✉</button>
    <button id="sound" title="音乐与音效">♫</button><button id="full" title="全屏切换" aria-label="全屏"><svg width="56%" height="56%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M3 8V3H8 M16 3H21V8 M21 16V21H16 M8 21H3V16"/></svg></button>
    <button id="pause" title="暂停" hidden>Ⅱ</button></div>
    <div id="modal" hidden><section id="panel"></section></div>
    <div id="toast" role="status" hidden></div>
    <div id="rotate">请横过手机体验完整画面<br><small>ROTATE TO LANDSCAPE</small></div>`);
  let socket,code,token,seat=0,mode='home',paused=false,playing=false,won=false;
  let reconnect,tries=0,page,toastTimer,audio,track=0,beat=0;
  let muted=localStorage.getItem('mute-'+style)==='1';
  const scale=sky?[0,4,7,12,14,16,19,21]:[0,3,7,10,12,14,15,19];
  function tone(note=0,length=.32,volume=.09,delay=0){
    if(!audio||muted)return;
    const at=audio.currentTime+delay;
    for(const mult of [1,2]){
      const osc=audio.createOscillator(),gain=audio.createGain();
      osc.frequency.value=220*Math.pow(2,note/12)*mult;
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(mult===1?volume:volume*.15,at+Math.min(.04,length/4));
      gain.gain.exponentialRampToValueAtTime(.0001,at+length);
      osc.connect(gain).connect(audio.destination);osc.start(at);osc.stop(at+length+.05);
    }
  }
  // A drifting, breathy whale call. Pitch glides underneath the music.
  function call(delay=0){
    if(!audio||muted)return;
    const t=audio.currentTime+delay;
    for(const [overtone,volume] of [[1,.066],[2.012,.024],[3.05,.008]]){
      const voice=audio.createOscillator(),g=audio.createGain();
      for(const [dt,hz] of [[0,91],[.43,151],[.72,133],[1.36,164],[2.18,92],[3.72,60]])
        voice.frequency.exponentialRampToValueAtTime(hz*overtone,t+dt);
      g.gain.setValueAtTime(.0001,t);
      g.gain.exponentialRampToValueAtTime(volume,t+.7);
      g.gain.exponentialRampToValueAtTime(.0001,t+3.8);
      voice.connect(g).connect(audio.destination);voice.start(t);voice.stop(t+3.9);
    }
  }
  function startAudio(){
    if(!window.AudioContext)return;
    if(!audio){
      audio=new AudioContext();
      track=setInterval(()=>{
        if(muted||document.hidden||paused)return;
        const chord=[0,-5,-9,-7][(beat>>3)%4];
        if(beat%8===0){tone(chord-24,6,.065);tone(chord-5,3,.025);}
        if(beat%32===5)call();
        const n=[0,2,4,2,6,5,3,2,1,2,4,5,7,4,2,1][beat%16];
        if(beat%8!==7)tone(scale[n]+(beat%4===0?0:12),sky?1.4:2.8,.022);
        beat++;
      },sky?365:710);
    }
    audio.resume().catch(()=>{});
  }
  function icon(){$('sound').textContent=muted?'♩':'♫';$('sound').style.opacity=muted?.58:1;}
  icon();
  document.addEventListener('pointerdown',()=>startAudio(),{once:true});
  document.addEventListener('click',e=>{if(e.target.closest('button'))tone(12,.16,.04);});
  $('sound').onclick=()=>{startAudio();muted=!muted;localStorage.setItem('mute-'+style,muted?'1':'0');icon();toast(muted?'声音已关闭':'声音已开启');};
  $('full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{toast('请使用浏览器的全屏功能');}
  };
  function toast(s,ms=2700){
    clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;
    toastTimer=setTimeout(()=>$('toast').hidden=true,ms);
  }
  function panel(name,headline,body,buttons){
    page=name;$('modal').hidden=false;
    $('panel').innerHTML='<div class="ornament">✦</div><h2>'+headline+'</h2>'+body+'<div class="stack"></div>';
    for(const [label,fn] of buttons){
      let b=document.createElement('button');b.textContent=label;b.onclick=fn;
      $('panel').lastElementChild.append(b);
    }
  }
  function close(){page='';$('modal').hidden=true;}
  function send(type,value){if(socket?.readyState===1)socket.send(JSON.stringify({type,value}));}
  function leave(){
    clearTimeout(reconnect);send('leave');const old=socket;socket=null;old?.close();
    mode='home';playing=false;paused=false;won=false;code=token=null;tries=0;seat=0;
    $('home').hidden=false;$('pause').hidden=$('note').hidden=true;close();scene(false);
    history.replaceState(null,'',location.pathname);
  }
  function guidePage(back){
    panel('guide','玩法说明','<div class="guide">'+guide+'</div>',[['知道了',back]]);
  }
  function pausePage(){
    panel('pause','旅程暂停',mode==='online'?'<p>房间 '+code+' · 双方已同步暂停</p>':'',
      [['继续游戏',()=>pause(false)],['玩法说明',()=>guidePage(pausePage)],['返回标题',leave]]);
  }
  function pause(value){
    if(won)return;
    if(mode==='online')send('pause',value);
    else{paused=value;value?pausePage():close();}
  }
  function join(prefill=''){
    panel('join','加入双人房间','<input id="code" autocomplete="off" inputmode="numeric" pattern="[0-9]{4}" placeholder="四位数字房间码" maxlength="4">',[
      ['加入房间',()=>{const s=$('code').value.trim();if(!/^[0-9]{4}$/.test(s))return toast('请输入四位数字房间码');connect(s);}],
      ['返回',leave]]);
    $('code').oninput=e=>{e.target.value=e.target.value.replace(/[^0-9]/g,'');};
    $('code').value=prefill;$('code').focus();
    $('code').onkeydown=e=>{if(e.key==='Enter')$('panel').querySelector('button').click();};
  }
  function waiting(){
    const url=new URL(location.pathname,location.href);url.searchParams.set('room',code);
    panel('waiting',playing?'等待搭档回来':'邀请你的搭档','<p>房间码</p><strong class="digits">'+code+'</strong><p>搭档加入后自动开始 · 你是'+roles[seat]+'</p>',
      [['复制邀请链接',async()=>{
        try{await navigator.clipboard.writeText(url.href);toast('邀请链接已复制');}
        catch{
          const input=document.createElement('input');input.value=url.href;input.className='link';$('panel').append(input);
          input.select();if(document.execCommand('copy')){toast('邀请链接已复制');input.remove();}else toast('长按选中的链接即可复制');
        }
      }],['退出房间',leave]]);
  }
  function connect(invite,resume=false){
    mode='online';paused=true;$('home').hidden=true;
    panel('connect',resume?'正在重新连接':'正在连接','',[['返回标题',leave]]);
    const url=new URL('ws',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const ws=socket=new WebSocket(url);
    const timeout=setTimeout(()=>{if(ws.readyState===0)ws.close();},6500);
    ws.onopen=()=>{
      clearTimeout(timeout);
      if(invite)token=token||sessionStorage.getItem(style+'-'+invite);
      ws.send(JSON.stringify(invite?{type:'join',code:invite,token}:{type:'create'}));
    };
    ws.onclose=e=>{
      clearTimeout(timeout);if(socket!==ws)return;
      if(!code||tries>=20||e.code===4001){leave();return toast(e.code===4001?'已在其他页面接入':'连接中断，请重新加入房间');}
      paused=true;tries++;panel('connect','正在重新连接','<p>房间 '+code+'</p>',[['返回标题',leave]]);
      reconnect=setTimeout(()=>connect(code,true),Math.min(3000,tries*800));
    };
    ws.onmessage=e=>{
      if(socket!==ws)return;
      const m=JSON.parse(e.data);
      if(m.type==='error'){leave();return toast(m.message);}
      if(m.type==='note'){tone(19);return toast('搭档 · '+m.value,5000);}
      if(m.type==='room'){
        tries=0;code=m.code;token=m.token;seat=m.seat;
        sessionStorage.setItem(style+'-'+code,token);
        history.replaceState(null,'','?room='+code);
        if(!m.online.every(Boolean)){paused=true;return waiting();}
        if(!playing){playing=true;scene(true);}
        paused=m.paused;won=false;$('pause').hidden=$('note').hidden=false;
        paused?pausePage():close();
      }
      if(m.state&&playing)render(m.state,seat);
    };
  }
  function finish(heading,html){
    if(won)return;won=true;paused=false;$('pause').hidden=$('note').hidden=true;
    call(1.25);call(4.8);
    [0,4,7,12,16,19].forEach((n,i)=>tone(n,1.5,.09,i*.14));
    panel('win',heading,html,[['再玩一局',()=>{
      if(mode==='online')return send('again');
      won=false;$('pause').hidden=false;close();localReset();
    }],['返回标题',leave]]);
  }
  $('guide').onclick=()=>guidePage(close);
  $('create').onclick=()=>connect();
  $('join').onclick=()=>join();
  $('local').onclick=()=>{
    mode='local';playing=true;$('home').hidden=true;$('pause').hidden=false;
    scene(true);localStart();
  };
  $('pause').onclick=()=>pause(true);
  $('note').onclick=()=>{
    panel('note','发给搭档','<input id="message" maxlength="48" placeholder="输入线索或行动计划">',[
      ['发送',()=>{send('note',$('message').value);close();}],['取消',close]]);
    $('message').focus();$('message').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('panel').querySelector('button').click();};
  };
  window.addEventListener('keydown',e=>{
    if(e.code!=='Escape'||e.repeat)return;
    if(page==='guide')return paused?pausePage():close();
    if(page==='note')return close();
    if(!playing||won||page&&page!=='pause')return;
    pause(!paused);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing&&!paused&&!won)pause(true);});
  const invitation=new URLSearchParams(location.search).get('room');
  if(invitation)join(/^[0-9]{4}$/.test(invitation)?invitation:'');
  return {toast,tone,finish,action:v=>send('action',v),get seat(){return seat;},get local(){return mode==='local';},
    get playing(){return playing;},get active(){return playing&&!paused&&!won&&!page;},get won(){return won;}};
}
