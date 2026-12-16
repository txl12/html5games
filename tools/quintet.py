"""Numerical instruments and stereo mixer for Fortune Bay. No samples needed."""
from functools import lru_cache
import math
from pathlib import Path
import subprocess
import re

import imageio_ffmpeg
import numpy as np
from scipy.signal import sosfilt, butter, fftconvolve

SR = 44100
TAU = math.tau
OUT = Path(__file__).resolve().parents[1] / 'public'
PAN = dict(upright=0, piano=-.25, electric=-.19, nylon=.31, vibes=.21,
           cornet=-.055, sax=.09, clarinet=.14, trombone=-.28,
           kick=0, brush=-.3, rim=.29, sand=.44, ride=.25, hat=-.27)
DRUMS = ('kick', 'brush', 'rim', 'sand', 'ride', 'hat')
WINDS = ('cornet', 'sax', 'clarinet', 'trombone')
FF = imageio_ffmpeg.get_ffmpeg_exe()


@lru_cache(None)
def pitch(name):
    m = re.fullmatch('([A-G])([b#]?)([1-7])', name)
    if not m:
        raise ValueError(name)
    n, accidental, octave = m.groups()
    return 12 * (int(octave) + 1) + 'C D EF G A B'.index(n) + {'':0, 'b':-1, '#':1}[accidental]


@lru_cache(None)
def filt(low, high):
    return butter(2, [low, high], btype='bandpass', fs=SR, output='sos')


def hiss(rng, t, low, high):
    w = sosfilt(filt(low, high), rng.standard_normal(len(t), dtype='f')).astype('f')
    return w / (np.std(w) + 1e-6)


def kit(t, rng, part):
    # Short brush strokes, a damped kick and an inharmonic metal cymbal.
    if part == 'kick':
        w = np.sin(TAU * (62*t - .98*np.exp(-t/.017))) * np.exp(-t/.115)
        w += .24 * np.sin(TAU * 128*t) * np.exp(-t/.083)
        w += .17 * hiss(rng, t, 110, 1600) * np.exp(-t/.011)
    elif part == 'rim':
        w = (np.sin(TAU * 524*t) + .6*np.sin(TAU * 851*t) +
             .48*np.sin(TAU * 1894*t) + .56*hiss(rng, t, 1100, 4700)) * np.exp(-t/.019)
    elif part == 'brush':
        w = hiss(rng, t, 650, 5200)*(.6*np.exp(-t/.037) + .52*np.exp(-abs(t-.067)/.071))
        w += .39*np.sin(TAU * 186*t) * np.exp(-t/.059)
    elif part == 'sand':
        w = hiss(rng, t, 3600, 10900) * np.exp(-abs(t-.021)/.018)
    elif part == 'hat':
        w = (hiss(rng, t, 7100, 13400) + .5*hiss(rng, t, 3000, 8100)) * np.exp(-t/.042)
    else:
        w = hiss(rng, t, 3950, 9100)*np.exp(-t/.265)
        w += .49*hiss(rng, t, 8100, 14300)*np.exp(-t/.56)
        w += .8*hiss(rng, t, 1500, 4400)*np.exp(-t/.02)
        for f in [2141, 2432, 2954, 4042, 4881, 5390, 7221]:
            w += .078*np.sin(TAU * f*t) * np.exp(-t/.59)
    return w * (1-np.exp(-t/.0014))


def strings(t, rng, part, f):
    x = TAU * f*t
    def body(low, high, strength, length):
        return strength * hiss(rng, t, low, high) * np.exp(-t/length)

    if part == 'vibes':
        return ((np.sin(x)*np.exp(-t/1.45) + .121*np.sin(3.995*x)*np.exp(-t/.19)
                + .099*np.sin(9.24*x)*np.exp(-t/.049)) * (1+.067*np.sin(32*t))
                + body(610, 2700, .072, .014))
    if part == 'electric':
        # Tine, pickup saturation and tremolo on a brushed electric piano.
        fm = x + (.21+.37*np.exp(-t/.109))*np.sin(x*1.004)
        w = np.tanh(1.41*(np.sin(fm) + .082*np.sin(2*x-.44))) * np.exp(-t/1.83)
        w += .095*np.sin(2.991*x)*np.exp(-t/.418)+.054*np.sin(5.976*x)*np.exp(-t/.06)
        return (w+body(310, 1300, .042, .022))*(1+.048*np.sin(27*t))
    if part == 'upright':
        amp = [1, .79, .44, .29, .12, .069, .021, .041, .022, .032, .011]
        x += .27*(1-np.exp(-t/.027))
        decay, stretch = .52, .000044
        w = body(140, 720, .31, .021) + body(620, 3100, .14, .008)
        w += .32*np.sin(104*TAU*t)*np.exp(-t/.054)
    elif part == 'nylon':
        amp = [abs(math.sin(i*.664))/i**1.21 for i in range(1, 13)]
        decay, stretch = .79, .000038
        w = body(370, 3400, .073, .014) + .085*np.sin(208*TAU*t)*np.exp(-t/.036)
    else:
        amp = [1, .51, .38, .16, .21, .103, .041, .011, .042, .025, .018, .009, .022]
        decay, stretch = 1.31*(275/f)**.32, .000107
        w = body(450, 4300, .047, .012)
    for h, strength in enumerate(amp, 1):
        if f*h >= 15000:
            continue
        point = x * (h*math.sqrt(1+stretch*(h*h-1)))
        phase = rng.uniform(0, TAU)
        s = np.sin(point+phase)
        if part == 'piano':
            s = .56*s+.44*np.sin(point*1.0014 + phase+.16)
        w += strength*s*np.exp(-t*(1+.24*(h-1))/decay)
    return w


def horn(t, rng, part, f):
    # Resident formants and a changing high-frequency envelope model the bell.
    slope, center, width, breath, bend = {
        'cornet':(1.13, 880, 470, .033, .00155),
        'sax':(1.43, 695, 285, .093, .00115),
        'clarinet':(1.34, 1290, 530, .05, .00051),
        'trombone':(1.19, 501, 398, .036, .0009)
    }[part]
    rate = rng.uniform(28.1, 35.2)
    vibrato = (1-np.exp(-t/.3))*np.sin(t*rate+rng.random())*.0053/rate
    x = TAU*f*(t+vibrato + bend*np.exp(-t/.048)+.00018*np.sin(t*4.29))
    w = np.zeros_like(x)
    color = .72+.34*np.exp(-abs(t-.082)/.092)+.058*np.sin(rate*t)
    for h in range(1, min(24, int(13500/f))):
        resonance = .84 + 2.15*math.exp(-((h*f-center)/width)**2)
        resonance += .87*math.exp(-((h*f-2120)/530)**2)
        power = resonance * h**(-slope)
        if part == 'clarinet' and not h%2:
            power *= .135
        w += np.sin(h*x+rng.uniform(-.35, .35))*power*(color if h>2 else 1)
    w /= np.std(w)+1e-6
    w += hiss(rng, t, 470, 5900)*breath*(.85+1.54*np.exp(-t/.049))
    return w*(1+.044*np.sin(rate*t))*(.73+.29*np.exp(-t/.76))


@lru_cache(128)
def note(part, key, variant):
    rng = np.random.default_rng(tuple(PAN).index(part)*3791 + key*11 + variant)
    length = 1.8 if part in DRUMS else (2.3 if part == 'upright' else 4.9)
    t = np.arange(int(SR*length), dtype='f')/SR
    f = 440 * 2**((key-69+rng.normal(0,.012))/12)
    if part in DRUMS:
        w = kit(t, rng, part)
    elif part in WINDS:
        w = horn(t, rng, part, f)
    else:
        w = strings(t, rng, part, f)
    frames = int(.091*SR)
    rms = np.sqrt(np.mean(w[:len(w)//frames*frames].reshape(-1,frames)**2, axis=1))
    return w*(.134/max(.001,max(rms)))


def room(rng, size):
    t = np.arange(int(SR*size), dtype='f')/SR
    w = hiss(rng, t, 228, 4080)*np.exp(-t*6.4/size)
    w += hiss(rng, t, 490, 11100)*np.exp(-t*11.9/size)
    w[:int(SR*.029)] = 0
    w /= np.linalg.norm(w)+1e-7
    for at, amp in [(17,.44), (28,.35), (43,.32), (65,.22), (91,.16), (115,.1)]:
        w[int(SR*(at+rng.uniform(-2,2))*.001)] += amp
    return w


class Band:
    def __init__(self, name, bpm, bars, swing, wet, size):
        self.name = name
        self.bars = bars
        self.unit = 30/bpm
        self.delay = swing
        self.wet = wet
        self.size = size
        self.rng = np.random.default_rng(472+bpm)
        self.count = 0
        self.end = round(self.unit*bars*8*SR)
        self.mix = np.zeros((self.end+6*SR,2), dtype='f')

    def at(self, bar, off, part, key, length, volume, pan=None, late=0):
        if volume <= 0:
            return
        self.count += 1
        if isinstance(key, str):
            key = pitch(key)
        drum = part in DRUMS
        late += self.rng.normal(0,.0052 if drum else .008)
        start = max(0, round(SR*((bar*8+off+(off%2)*self.delay)*self.unit+.035+late)))
        volume *= self.rng.uniform(.925,1.075)
        if part in WINDS:
            attack, release = .05, .093
        else:
            attack, release = dict(piano=(.0025,.22), nylon=(.0025,.124), upright=(.004,.11),
                                   vibes=(.003,.43), electric=(.006,.24)).get(part,(.0006,.061))
        duration = length*self.unit
        src = note(part,key,int(self.rng.integers(0,4)) if drum else 0)
        w = src[:int((duration+release)*SR)].copy()
        a = min(len(w), round(SR*min(attack,.26*duration)))
        d = min(len(w), round(release*SR))
        w[:a] *= np.sin(np.linspace(0,TAU/4,a,dtype='f'))**1.3
        w[-d:] *= np.linspace(1,0,d,dtype='f')**1.58
        if part in WINDS:
            w *= .84+.21*np.sin(np.linspace(0,3.3,len(w),dtype='f'))
        if pan is None:
            pan = PAN[part]
            if part in ('piano','electric'):
                pan += (key-60)*.013
        angle = (pan+self.rng.uniform(-.03,.03)+1)*TAU/8
        self.mix[start:start+len(w),0] += w * (math.cos(angle)*volume)
        self.mix[start:start+len(w),1] += w * (math.sin(angle)*volume)

    def line(self, bar, part, cells, gain, shift=0, gate=.92, pan=None):
        for j, row in enumerate(cells.strip().split('|')):
            seq = row.split()
            assert len(seq)==8, (self.name, bar+j, row)
            for k,n in enumerate(seq):
                if n in ('.','_'):
                    continue
                length = 1
                while length+k < 8 and seq[length+k]=='_':
                    length += 1
                duration = (length + (1-2*(k%2))*(length%2)*self.delay)*gate
                strength = gain * (1.12 if n.endswith('!') else 1) * (.937 if k%2 else 1)
                self.at(bar+j,k,part,pitch(n.strip('!'))+shift,duration,strength,pan)

    def master(self, title):
        # Mix reflections in a separate room bus. Fold the last tails into
        # bar one before encoding, so Web Audio loops on the downbeat.
        mono = self.mix.mean(axis=1)
        for i in range(2):
            rev = fftconvolve(mono, room(self.rng,self.size))[:len(mono)]
            self.mix[:,i] = sosfilt(filt(31,15150),self.mix[:,i]+rev*self.wet)
        self.mix[:6*SR] += self.mix[self.end:]
        signal = self.mix[:self.end]
        signal = np.tanh(signal * (.17/np.std(signal)))
        signal *= .794
        # Constant gain preserves the dynamic arcs of the smaller ensemble.
        raw = [FF,'-hide_banner','-nostats','-f','f32le','-ac','2','-ar',str(SR),'-i','-']
        meter = subprocess.run(raw+['-af','ebur128','-f','null','-'], input=signal.tobytes(),
                               stderr=subprocess.PIPE,check=True)
        loudness = float(re.findall(rb'I:\s+([-0-9.]+) LUFS',meter.stderr)[-1])
        gain = min(-17.5-loudness,20*math.log10(.79/np.max(np.abs(signal))))
        cmd = raw+['-y','-loglevel','error','-af',f'volume={gain:.4f}dB','-c:a','libmp3lame',
                   '-q:a','3','-metadata','title='+title,'-metadata','album=金湾商会 · Fortune Bay',
                   str(OUT/(self.name+'.mp3'))]
        subprocess.run(cmd,input=signal.tobytes(),check=True)
        print(self.name,title,self.count,'notes',round(self.end/SR,2),'seconds',
              round(loudness+gain,1),'LUFS',flush=True)
