"""Original modal, wavetable and noise instruments for Beyond Clouds. No external samples."""
import math
from functools import lru_cache
import os
import re
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from imageio_ffmpeg import get_ffmpeg_exe

SR = 44100
TAU = math.tau
OUTPUT = Path(__file__).resolve().parents[1] / 'public'
FFMPEG = get_ffmpeg_exe()
STRINGS = ('bow','choir','brass','flute','reed')
HITS = ('drum','tamb','snare','crash','rush','rim','shaker')
ORDER = ('felt','guitar','harp','pizz','box','glass') + STRINGS + HITS
PAN = dict(felt=-.06,guitar=-.28,harp=.36,pizz=.15,box=.08,glass=.13,
           bow=-.18,choir=.26,brass=.18,flute=-.09,reed=.13,drum=0,
           tamb=.38,snare=-.23,crash=.32,rush=-.28,rim=-.39,shaker=.33)


@lru_cache(None)
def midi(symbol):
    m = re.fullmatch(r'([A-G])([b#]?)([1-7])',symbol)
    if not m:
        raise ValueError(symbol)
    letter,alter,octave = m.groups()
    return 12*(1+int(octave))+'C D EF G A B'.index(letter)+{'':0,'b':-1,'#':1}[alter]


def band(y, lo=0, hi=0):
    freq = [lo,hi] if lo and hi else lo or hi
    kind = 'bandpass' if lo and hi else 'highpass' if lo else 'lowpass'
    return sosfilt(butter(2,freq,btype=kind,fs=SR,output='sos'),y).astype('f')


def noise(t,rng,lo,hi):
    a = band(rng.standard_normal(len(t),dtype='f'),lo,hi)
    return a / (np.std(a)+1e-8)


def normalize(sig):
    # Set loudness by strongest 90 ms rather than by a single transient.
    block = int(.09*SR)
    power = (sig[:len(sig)//block*block].reshape(-1,block)**2).mean(axis=1)
    return sig * (.16 / max(.001,np.sqrt(max(power))))


def modes(name,f,t,rng):
    # Decays are e-folding times. The higher modes release faster.
    stretch = .000095*(f/300)**.65
    if name=='felt':
        coeff=[1,.55,.24,.21,.13,.074,.021,.055,.054,.026,.011,.013]
        decay=1.48*(300/f)**.45
        series=[(i+1,amp,decay/(1+.24*i)) for i,amp in enumerate(coeff)]
        strike=.018
    elif name=='guitar':
        series=[(h,abs(np.sin(h*.73))*(1.28/h**1.16),.93/(1+.16*h)) for h in range(1,15)]
        strike=.078
    elif name=='pizz':
        series=[(i+1,a,.26/(1+i*.24)) for i,a in enumerate([1,.53,.43,.24,.13,.2,.09,.06])]
        strike=.12
    elif name=='harp':
        series=[(i+1,a,1.14/(1+i*.35)) for i,a in enumerate([1,.41,.31,.26,.063,.19,.082,.046,.03])]
        strike=.025
    elif name=='glass':
        series=[(1,1,2.57),(2.718,.212,1.06),(4.143,.15,.8),(6.8,.099,.76)]
        strike=.006
    else:
        series=[(1,1,1.16),(2.006,.13,.45),(3.006,.23,.19),(5.07,.132,.13),(8.1,.1,.06)]
        strike=.048
    detune=rng.uniform(.0006,.00165)
    wave=np.zeros_like(t)
    for h,amp,dec in series:
        if f*h>14900: continue
        if name in ('guitar','pizz','harp','felt'):
            h *= np.sqrt(1+stretch*(h*h-1))
        x = t*(f*h*TAU)
        phase=rng.uniform(0,TAU)
        y=np.sin(x+phase)
        if h<6 and name in ('felt','glass','harp'):
            y=.58*y+.42*np.sin(x*(1+detune)+phase+.12)
        wave+=amp*y*np.exp(-t/dec)
    wave+=noise(t,rng,320,3300)*strike*np.exp(-t/.022)
    if name in ('guitar','pizz'):
        wave+=(.2*np.sin(TAU*104*t)+.14*np.sin(TAU*216*t))*np.exp(-t/.051)
    start=.0048 if name in ('felt','glass') else .0019
    return wave*(1-np.exp(-t/start))


def sustained(name,f,t,rng):
    # Formants give each register its own acoustic colour.
    count,depth,slope,resonances,breath={
      'bow': (6,.005,1.1,[(410,112,1.85),(1390,340,1.3),(2770,540,2.05)],.039),
      'choir': (7,.004,1.4,[(655,124,2.4),(1025,190,1.9),(2300,390,.75)],.015),
      'brass': (4,.0021,1.16,[(580,260,2.8),(1260,400,.88)],.016),
      'flute': (1,.0043,2.15,[(1175,590,.93)],.044),
      'reed': (1,.002,1.46,[(1160,524,.86)],.037)
    }[name]
    table=np.zeros(4096,dtype='f')
    arg=np.arange(len(table),dtype='f')*(TAU/len(table))
    for h in range(1,min(int(13200/f),52)+1):
        scale=.23 if name=='reed' and not h%2 else 1
        gain=.8+sum(mult*math.exp(-((h*f-mid)/width)**2) for mid,width,mult in resonances)
        table+=np.sin(h*arg+rng.uniform(0,.5))*gain*scale/(h**slope)
    wave=np.zeros_like(t)
    for member in range(count):
        offset=rng.uniform(-1,1) if count>1 else 0
        pitch=f*(1+offset*.003)
        speed=TAU*rng.uniform(4.3,5.6)
        vibrato=np.cos(t*speed+rng.uniform(0,TAU))*(1-np.exp(-t/.36))*depth/speed
        drift=.00016*np.sin(t*4.15+rng.uniform(0,TAU))
        scoop=.00046*np.exp(-t/.042)
        phase=(t+vibrato+drift+scoop)*pitch+rng.random()
        sample=table[(phase*4096).astype(np.int32)&4095]
        wave+=sample*(1+.09*np.sin(t*speed+offset))*(1-np.exp(-t/(.011+.01*member)))
    wave/=np.std(wave)+1e-9
    return wave+noise(t,rng,1000,5800)*breath*(1+2*np.exp(-t/.075))


def percussion(name,t,rng):
    if name=='drum':
        wave=np.sin(TAU*(57*t-2.55*np.exp(-34*t)))*np.exp(-t/.32)
        wave+=.5*np.sin(TAU*92*t)*np.exp(-t/.198)+.4*np.sin(TAU*138*t)*np.exp(-t/.146)
        wave+=.39*noise(t,rng,60,1400)*np.exp(-t/.07)
    elif name=='rim':
        wave=(np.sin(t*TAU*774)+.66*np.sin(t*TAU*1170)+noise(t,rng,430,3000))*np.exp(-t/.027)
    elif name=='snare':
        wave=noise(t,rng,500,6700)*np.exp(-t/.105)+np.sin(t*TAU*205)*np.exp(-t/.085)
    elif name in ('tamb','shaker'):
        wave=noise(t,rng,4500,12800)*np.exp(-t/(.098 if name=='tamb' else .041))
        if name=='tamb':
            wave+=noise(t,rng,6200,11700)*np.exp(-abs(t-.078)/.047)*.75
    else:
        wave=noise(t,rng,1700,10500)*np.exp(-t/.77)
        wave+=noise(t,rng,310,3300)*np.exp(-t/1.1)*.61
        if name=='rush':wave=wave[::-1].copy()
    return wave*(1-np.exp(-t/.002))


@lru_cache(160)
def sample(name,key,variant):
    rng=np.random.default_rng(9373*ORDER.index(name)+4*key+variant)
    t=np.arange(SR*(4 if name in HITS else 8),dtype='f')/SR
    f=440*2**((key-69+rng.normal(0,.013))/12)
    if name in HITS:
        sig=percussion(name,t,rng)
    elif name in STRINGS:
        sig=sustained(name,f,t,rng)
    else:
        sig=modes(name,f,t,rng)
    return normalize(sig)


def impulse(duration,rng):
    t=np.arange(int(duration*SR),dtype='f')/SR
    # A synthetic chamber with early wall reflections and a dark late tail.
    dust=noise(t,rng,270,10300)*np.exp(-t*11.1/duration)
    dust+=noise(t,rng,150,4500)*np.exp(-t*7/duration)
    dust[:int(.034*SR)]=0
    dust/=(np.linalg.norm(dust)+1e-9)
    for dt,g in zip([.018,.027,.051,.077,.104,.139],[.39,.31,.33,.23,.13,.11]):
        dust[int((dt+rng.uniform(-.003,.003))*SR)]+=g
    return dust


class Score:
    def __init__(self,name,bpm,beats,bars,wet=.32,decay=2.7):
        self.name=name
        self.beats=beats
        self.unit=30/bpm # all time in eighth notes
        self.bars=bars
        self.duration=self.unit*beats*bars+4
        self.bus=np.zeros((int(SR*self.duration),2),dtype='f')
        self.rng=np.random.default_rng(300+bpm)
        self.wet=wet
        self.decay=decay
        self.total=0

    def play(self,bar,when,name,note,beats,velocity,pan=None):
        key=midi(note) if isinstance(note,str) else note
        if key is None or velocity<=0:return
        self.total+=1
        at=(bar*self.beats+when)*self.unit+.07+self.rng.normal(0,.009)
        hold=beats*self.unit*self.rng.uniform(.978,1.024)
        if name=='rush':at-=4;hold=4
        start=max(0,round(at*SR))
        if start>=len(self.bus):return
        dynamic=self.rng.uniform(.926,1.074)*velocity
        variant=int(self.rng.integers(0,3)) if name in HITS else 0
        data=sample(name,key,variant)
        attack,tail={
          'bow':(.095,.208),'choir':(.27,.65),'brass':(.081,.218),'reed':(.045,.11),
          'flute':(.059,.17),'felt':(.001,.3),'harp':(.001,.48),'box':(.001,.63),
          'guitar':(.001,.12),'glass':(.013,1.22),'pizz':(.001,.1)
        }.get(name,(.001,.12))
        n=min(len(data),len(self.bus)-start,int((hold+tail)*SR))
        y=data[:n].copy()
        a=max(1,min(n,int(SR*min(attack,hold*.29))))
        y[:a]*=np.sin(np.linspace(0,TAU/4,a,dtype='f'))**1.52
        d=max(1,min(n,int(SR*tail)))
        y[-d:]*=np.linspace(1,0,d,dtype='f')**1.7
        if name in STRINGS and hold>.65:
            y*=.84+.19*np.sin(np.linspace(0,3.6,n,dtype='f'))
        if name in ('felt','guitar','bow') and velocity<.45:
            y=band(y,0,max(1450,850+velocity*4900))
        if pan is None:
            pan=PAN[name]+self.rng.uniform(-.053,.053)
            if name in ('felt','bow','harp','box'):pan+=(key-60)*.011
        theta=(1+np.clip(pan,-.9,.9))*TAU/8
        self.bus[start:start+n,0]+=y*(dynamic*math.cos(theta))
        self.bus[start:start+n,1]+=y*(dynamic*math.sin(theta))

    def melody(self,bar,name,notes,gain,shift=0,legato=.91,pan=None):
        # Underscores extend notes, periods hold silence for an eighth.
        for j,line in enumerate(notes.strip().split('|')):
            cells=line.strip().split()
            assert len(cells)==self.beats,(self.name,j,line)
            for i,n in enumerate(cells):
                if n in ('_','.'):continue
                dur=1
                while i+dur<len(cells) and cells[i+dur]=='_':dur+=1
                g=gain*(1 if i%2==0 else .91)
                if n.endswith('!'):g*=1.15;n=n[:-1]
                self.play(bar+j,i,name,midi(n)+shift,dur*legato,g,pan)

    def mix(self,title):
        mono=self.bus.mean(axis=1)
        for ch in [0,1]:
            wet=fftconvolve(mono,impulse(self.decay,self.rng))[:len(mono)]
            self.bus[:,ch]=band(self.bus[:,ch]+wet*self.wet,33,15200)
        tail=int(SR*3)
        self.bus[-tail:]*=np.linspace(1,0,tail,dtype='f')[:,None]
        self.bus*=.92/max(.001,np.max(np.abs(self.bus)))
        # EBU loudness target, with enough true-peak headroom for MP3 encoding.
        cmd=[FFMPEG,'-y','-loglevel','error','-f','f32le','-ac','2','-ar',str(SR),'-i','-',
             '-af','loudnorm=I=-17:TP=-2:LRA=12','-ar',str(SR),'-codec:a','libmp3lame',
             '-q:a','3','-metadata','title='+title,'-metadata','album=云海彼端 · Beyond Clouds',
             str(OUTPUT/(self.name+'.mp3'))]
        subprocess.run(cmd,input=self.bus.tobytes(),check=True)
        print(self.name,title,round(self.duration,1),'seconds',self.total,'notes',flush=True)
