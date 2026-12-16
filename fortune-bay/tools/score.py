"""Three original charts for Fortune Bay. Run with python -B tools/score.py."""
from quintet import Band, pitch
import sys

# Upright root and harmony voicing in ascending order. Avoid doubling the
# low fundamental in the keyboard part. Most chords include a 6th or 9th.
CHART = {
    'F':'F2 A3 C4 D4 G4',   'A7':'A1 G3 B3 C#4 E4',  'Dm':'D2 F3 A3 C4 E4',
    'G7':'G1 F3 A3 B3 E4',  'Gm':'G1 F3 A3 Bb3 D4',  'C7':'C2 E3 A3 Bb3 D4',
    'C':'C2 E3 G3 A3 D4',   'D7':'D2 F#3 A3 C4 E4',  'Bb':'Bb1 F3 A3 C4 D4',
    'Bbm':'Bb1 F3 G3 Bb3 Db4', 'Am':'A1 G3 B3 C4 E4','E7':'E2 G#3 B3 D4 F4',
    'Em':'E2 G3 B3 D4 F#4','F#o':'F#2 A3 C4 Eb4 F#4','Eb':'Eb2 G3 Bb3 C4 F4',
    'Ab':'Ab1 G3 Bb3 C4 Eb4', 'Fm':'F2 Ab3 C4 D4 F4','Cm':'C2 G3 Bb3 D4 Eb4',
    'Bb7':'Bb1 F3 Ab3 C4 D4','Gm6':'G1 E3 G3 Bb3 D4','Am7b5':'A1 G3 A3 C4 Eb4',
    'Ab7':'Ab1 Gb3 Bb3 C4 Eb4', 'G7b':'G1 F3 Ab3 B3 D4', 'A7b':'A1 G3 Bb3 C#4 E4'
}
VOICING = {c:list(map(pitch, notes.split())) for c,notes in CHART.items()}


def comp(b, j, player, keys, pulses, vol):
    for off, hold, accent in pulses:
        for k, key in enumerate(keys):
            b.at(j,off,player,key,hold,vol*accent*(.83 if k in (1,2) else 1),
                 late=k*(.008 if player=='nylon' else .0025))


def groove(b, chord, j, full):
    theme = b.name
    name = chord[j]
    root,*keys = VOICING[name]
    nxt = VOICING[chord[(j+1)%b.bars]][0]
    third = root+(keys[-1]-root)%12
    fifth = root+(6 if name in ('F#o','Am7b5') else 7)
    bass5 = fifth-12 if fifth>45 else fifth
    approach = nxt + (-1 if nxt>root else 1)
    if approach<28:
        approach += 12

    def hit(voice, start, strength, beats=1.5):
        b.at(j,start,voice,0,beats,strength*(1 if full else .77))

    def bass(start,key,hold,level):
        b.at(j,start,'upright',key,hold,level)

    if theme=='title':
        bass(0,root,1.61,1.2)
        bass(4,bass5,1.68,1.03)
        if full:
            bass(2,third,1.48,.82)
            bass(6,approach,1.51,.88)
        elif j%2:
            bass(7,approach,.58,.55)
        fig = [[(2,.92,.9),(5,.6,.72),(6,1,.8)],
               [(1,.62,.74),(2,.9,.92),(6,1.1,.77)],
               [(0,1.4,.89),(3,.7,.81),(6,1.08,.96)],
               [(2,1.1,.88),(5,.67,.8)]][j%4]
        comp(b,j,'piano',keys,fig,.335)
        if full:
            comp(b,j,'nylon',keys,[(u,.79,.83 if u%4 else .7) for u in range(0,8,2)],.146)
        for off in [0,4]:
            hit('kick',off,.42)
            hit('ride',off,.128,4)
        for off in [2,6]:
            hit('hat',off,.164)
            hit('brush',off,.172)
            if full or j%2:
                hit('ride',off+1,.086,3)
        if j%8==7:
            hit('brush',4,.23)
            hit('rim',5,.14)
            hit('brush',7,.15)
    elif theme=='day':
        bass(0,root,2.34,1.16)
        bass(4,bass5,2.39,1.01)
        if j%4!=2:
            bass(3,root,.62,.56)
        if j%2:
            bass(7,approach,.64,.76)
        rhythm = [[0,3,6],[1,4,6],[0,3,5,7],[1,4,6]][j%4]
        comp(b,j,'nylon',keys,[(off,1.26 if off in (0,4) else .94,
                                 1 if off%2 else .86) for off in rhythm],.397)
        if full:
            comp(b,j,'piano',keys,[(0,2.47,.84),(5,1.45,.71)] if j%2 else
                 [(1,1.68,.81),(4,2.1,.78)],.209)
        for off in range(8):
            hit('sand',off,[.065,.072,.107,.07][off%4],1)
        for off in (0,4):
            hit('kick',off,.36)
            hit('kick',off+3,.197)
        for off in ([0,3,6] if j%2==0 else [2,5]):
            hit('rim',off,.137)
        if full:
            for off in (2,6):
                hit('brush',off,.129)
                hit('hat',off,.097)
        if j%4==3:
            hit('ride',7,.118,3)
    else:
        bass(0,root,3.69,1.12)
        bass(4,bass5,2.5,1)
        if full or j%4==3:
            bass(7,approach,.68,.65)
        comp(b,j,'electric',keys,[(0,2.64,1),(5,1.91,.88)] if j%2==0 else
             [(1,3.07,.94),(6,1.53,.79)],.337)
        if full:
            comp(b,j,'nylon',keys[1:],[(2,1.05,.81),(5,.84,.79)],.235)
        for off in [0,4]:
            hit('kick',off,.345)
            hit('ride',off,.098,4)
        for off in [2,6]:
            hit('brush',off,.201)
            hit('hat',off,.111)
            if full:
                hit('ride',off+1,.072,3)
        if j%8==7:
            hit('brush',5,.13)
            hit('brush',7,.116)


def foundation(b, progressions, strong):
    chart = ' '.join(progressions).split()
    assert len(chart)==b.bars
    for j in range(b.bars):
        groove(b,chart,j,j//8 in strong)
        if j%8 in (3,7) and (j//8 in strong or b.name!='title'):
            _,*keys = VOICING[chart[j]]
            # Counter-figure on the right at the end of a phrase.
            for idx,key in enumerate(keys[::-1]):
                b.at(j,4+idx,'vibes' if b.name!='night' else 'piano',
                     key+(12 if b.name=='day' else 0),.75,.21-.021*idx,.35)
        if j%8==0:
            b.at(j,0,'ride',0,5,.182)


def title():
    b = Band('title',128,56,.281,.225,1.25)
    verse = 'F A7 Dm G7 Gm C7 F C7'
    bridge = 'Bb Bbm F D7 Gm C7 Am C7'
    turnaround = 'Dm G7 Gm C7 F D7 Gm C7'
    foundation(b,[verse,verse,bridge,verse,turnaround,bridge,verse],{1,2,4,5,6})
    a = """
      . C4 F4 A4! _ G4 F4 _ | E4 _ C#4 E4 G4 _ B4 _
    | A4 _ _ . . C5 A4 F4 | G4 _ B4 _ A4 G4 E4 .
    | . D4 G4 Bb4! _ A4 G4 _ | E4 _ . D4 C4 _ Bb3 _
    | A3 C4! _ F4 _ G4 A4 _ | G4 _ _ . . Bb3 C4 E4
    """
    v = """
      F4 _ . G4 A4 _ C5 _ | B4 C#5 _ B4 G4 _ E4 .
    | . F4 A4 _ C5 D5! _ C5 | B4 _ G4 _ . A4 G4 E4
    | D4 _ . F4 G4 _ Bb4 _ | A4 G4 E4 _ . D4 C4 _
    | . A3 C4 D4 F4 _ A4 _ | G4 _ E4 _ D4 . C4 .
    """
    mid = """
      D5 _ _ C5 Bb4 _ A4 F4 | G4 _ Db5 _ _ Bb4 G4 .
    | A4 _ _ G4 F4 _ C4 D4 | F#4 _ A4 C5 _ _ . A4
    | Bb4 _ _ A4 G4 _ . D4 | E4 G4 Bb4 D5! _ C5 Bb4 G4
    | A4 _ . G4 E4 _ C4 _ | D4 E4 G4 _ . D4 E4 .
    """
    solo = """
      F4 A4 C5 E5! _ D5 C5 A4 | B4 _ _ A4 G4 E4 D4 B3
    | Bb3 D4 F4 A4 _ Bb4 _ F4 | E4 _ . G4 Bb4 C5 D5 E5
    | F5! _ C5 A4 F4 _ . E4 | F#4 A4 _ D5 C5 A4 F#4 D4
    | G4 _ Bb4 _ D5 _ F5 _ | E5 C5 Bb4 G4 E4 _ . C4
    """
    b.line(0,'cornet',a,.676,gate=.81)
    b.line(8,'clarinet',v,.729,gate=.88)
    b.line(8,'trombone',a,.245,shift=-12,gate=.61)
    b.line(16,'piano',mid,.683)
    b.line(16,'cornet',mid,.368,shift=-12,gate=.73,pan=.13)
    b.line(24,'vibes',v,.62)
    b.line(24,'nylon',a,.264,gate=.72,pan=-.31)
    b.line(32,'clarinet',solo,.642,gate=.91)
    b.line(40,'sax',mid,.672,gate=.91)
    b.line(48,'cornet',a,.626,gate=.83)
    b.line(48,'clarinet',a,.301,shift=12,gate=.72,pan=.21)
    b.line(48,'trombone',a,.259,shift=-12,gate=.67)
    b.master('海风开市 · Opening Bell')


def day():
    b = Band('day',114,64,0,.246,1.69)
    a = 'C C Em A7 Dm G7 C G7'
    d = 'F Fm Em A7 Dm G7 C C7'
    c = 'Am D7 Gm C7 F Fm Dm G7'
    foundation(b,[a,a,d,c,a,d,c,a],{1,2,3,5,6})
    first = """
      . . E4 _ G4 A4 _ B4 | _ A4 G4 _ . D4 E4 _
    | G4 _ _ . F#4 G4 B4 _ | _ . C#5! _ B4 _ A4 .
    | . F4 _ A4 _ C5 A4 _ | B4 A4 _ G4 _ D4 F4 _
    | E4 _ _ D4 C4 _ _ . | . B3 D4 _ . G4 F4 .
    """
    second = """
      G4 _ . E4 A4 _ _ C5 | . B4 _ G4 E4 D4 _ C4
    | . B3 E4 G4 _ B4 _ _ | C#5 _ . E5 _ _ C#5 .
    | D5 _ . C5 A4 _ F4 A4 | _ B4 _ G4 F4 D4 _ .
    | E4 _ _ G4 _ A4 G4 . | D4 _ . G4 _ F4 E4 D4
    """
    middle = """
      A4 _ _ G4 _ F4 . C4 | Ab4 _ . F4 _ D4 C4 _
    | . E4 G4 _ B4 _ _ F#4 | G4 E4 _ C#4 _ E4 _ .
    | F4 _ A4 _ C5 _ . D5 | B4 _ _ A4 . G4 F4 _
    | E4 _ G4 _ A4 _ . G4 | Bb4 _ G4 _ _ E4 C4 _
    """
    lift = """
      . A4 C5 _ _ B4 A4 _ | . F#4 A4 _ C5 A4 _ D4
    | . G4 Bb4 _ _ A4 G4 _ | . E4 G4 _ Bb4 G4 _ C4
    | F4 _ . A4 C5 _ _ E5 | D5 _ _ C5 Ab4 _ F4 .
    | E4 _ F4 _ A4 _ C5 A4 | B4 _ G4 _ _ . D4 .
    """
    b.line(0,'nylon',first,.787,gate=.963,pan=-.12)
    b.line(0,'vibes',first,.204,pan=-.14)
    b.line(8,'cornet',second,.646,gate=.946)
    b.line(16,'vibes',middle,.679)
    b.line(16,'sax',middle,.304,shift=-12,gate=.92)
    b.line(24,'piano',lift,.708,pan=.084)
    b.line(24,'nylon',lift,.247,shift=12,pan=.14)
    b.line(32,'clarinet',first,.646)
    b.line(40,'nylon',middle,.688,pan=.069)
    b.line(40,'piano',middle,.319,pan=-.025)
    b.line(48,'cornet',lift,.607)
    b.line(48,'trombone',lift,.229,shift=-12,gate=.73)
    b.line(56,'vibes',second,.591)
    b.line(56,'electric',second,.247,pan=-.139)
    b.master('白帆和青柠 · Lime on the Quay')


def night():
    b = Band('night',86,48,.189,.299,1.98)
    a = 'Eb Cm Fm Bb7 Gm C7 Fm Bb7'
    mid = 'Ab Ab7 Gm C7 Fm Bb7 Eb G7b'
    v = 'Cm G7b Cm Fm Am7b5 D7 Gm Bb7'
    foundation(b,[a,a,mid,v,mid,a],{1,2,4})
    tune = """
      . G4 _ Bb4 _ F4 Eb4 _ | D4 _ Eb4 _ _ . G4 .
    | Ab4 _ _ C5 _ Ab4 G4 _ | F4 _ _ D4 _ . . Bb3
    | D4 _ _ F4 _ G4 Bb4 _ | A4 _ G4 _ . E4 _ C4
    | F4 _ _ Ab4 _ G4 F4 _ | D4 _ _ _ . Bb3 D4 _
    """
    answer = """
      Eb4 _ _ G4 _ Bb4 C5 _ | Bb4 _ . G4 Eb4 _ . D4
    | C4 _ Eb4 F4 Ab4 _ . C5 | D5 _ _ C5 Ab4 _ _ .
    | . Bb4 _ G4 _ F4 D4 _ | C4 _ . E4 _ G4 Bb4 _
    | Ab4 _ _ G4 F4 _ D4 _ | Bb3 _ . D4 F4 _ _ G4
    """
    bridge = """
      C5 _ _ Eb5 _ C5 Bb4 Ab4 | Gb4 _ _ Eb4 _ C4 . Eb4
    | G4 _ _ Bb4 _ A4 G4 . | E4 _ _ C4 . D4 E4 _
    | F4 _ _ G4 Ab4 _ _ C5 | Bb4 _ D5 _ _ C5 Ab4 _
    | G4 _ _ F4 _ Eb4 G4 . | Ab4 _ _ G4 F4 _ B3 _
    """
    close = """
      C4 _ . Eb4 _ G4 Bb4 _ | B4! _ _ Ab4 _ F4 D4 _
    | Eb4 _ _ G4 _ C5 D5 _ | C5 _ _ Ab4 _ F4 . Eb4
    | A4 _ G4 _ Eb4 _ C4 _ | D4 _ F#4 _ _ A4 C5 _
    | Bb4 _ _ D5 _ A4 G4 . | F4 _ _ D4 _ . Bb3 D4
    """
    b.line(0,'electric',tune,.761,pan=.04)
    b.line(0,'vibes',tune,.17,shift=12,pan=.24)
    b.line(8,'sax',answer,.659,gate=.973)
    b.line(16,'piano',bridge,.706,pan=.035)
    b.line(16,'vibes',bridge,.232)
    b.line(24,'clarinet',close,.657,gate=.952)
    b.line(32,'sax',bridge,.589,gate=.959)
    b.line(32,'cornet',bridge,.201,shift=-12,gate=.891)
    b.line(40,'vibes',tune,.571)
    b.line(40,'nylon',tune,.298,pan=.101)
    b.master('午夜的橱窗 · After Hours')


if __name__ == '__main__':
    for name in sys.argv[1:] or ('title','day','night'):
        {'title':title,'day':day,'night':night}[name]()
