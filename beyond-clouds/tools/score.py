"""Six short original scores. Run with Python 3.11+, numpy, scipy, imageio-ffmpeg."""
import sys
from orchestra import Score, midi

# Bass and upper voices, arranged explicitly so the inner lines move by step.
VOICINGS={
 'D':'D2 A3 D4 F#4 A4', 'Da':'A2 A3 D4 F#4 A4', 'Df':'F#2 A3 D4 F#4 A4',
 'D7':'D2 A3 C4 F#4 A4', 'D9':'D2 A3 D4 E4 F#4', 'Dm':'D2 A3 D4 F4 A4',
 'F':'F2 A3 C4 F4 A4','Fa':'A2 A3 C4 F4 A4','F7':'F2 A3 C4 E4 A4',
 'F#':'F#2 A#3 C#4 F#4 A#4', 'F#m':'F#2 A3 C#4 F#4 A4',
 'Bb':'Bb2 Bb3 D4 F4 A4','BbF':'F2 A3 Bb3 D4 F4',
 'B':'B2 B3 D#4 F#4 B4', 'Bm':'B2 B3 D4 F#4 A4','BmA':'A2 B3 D4 F#4 A4',
 'G':'G2 B3 D4 G4 B4', 'G9':'G2 B3 D4 G4 A4','Gb':'B2 B3 D4 G4 B4',
 'Gm':'G2 Bb3 D4 F4 G4','G7':'G2 B3 D4 F4 G4',
 'Em':'E2 G3 B3 E4 G4','Em7':'E2 G3 B3 D4 G4','Es':'E2 A3 B3 E4 A4',
 'E':'E2 G#3 B3 E4 G#4','E7':'E2 G#3 B3 D4 G#4','Eg':'G#2 B3 E4 G#4 B4',
 'A':'A2 A3 C#4 E4 A4','Ac':'C#2 A3 C#4 E4 A4','Am':'A2 A3 C4 E4 A4',
 'A7':'A2 A3 C#4 E4 G4','As':'A2 A3 D4 E4 A4',
 'C':'C2 G3 C4 E4 G4','Ce':'E2 G3 C4 E4 G4','C9':'C2 G3 C4 D4 E4',
 'C7':'C2 Bb3 C4 E4 G4','Cm':'C2 G3 C4 Eb4 G4',
 'Eb':'Eb2 G3 Bb3 Eb4 G4',
}

def chords(text):
    return [list(map(midi,VOICINGS[key].split())) for key in text.split()]


def ost(s,bar,instrument,ch,order,gain,step=1,hold=1.3,shift=0,layer=0):
    for i,k in enumerate(order):
        if k=='-':continue
        pitch=ch[int(k)]+shift
        s.play(bar,layer+i*step,instrument,pitch,hold,gain*(1 if i%3==0 else .76))


def pad(s,i,notes,g,strength='bow',length=None):
    for j,n in enumerate(notes):
        s.play(i,0,strength,n,length or s.beats*.986,g*(.79 if j>0 else 1))


def hit(s,i,t,name,g):
    s.play(i,t,name,60,6 if name in ('crash','rush') else 2,g)


def title():
    # The ascending sixth first appears as a quiet piano question.
    s=Score('title',64,6,32,.41,3.55)
    harmony=chords("""
      D Ac Bm G9 Df Em7 As A
      D Ac Bm G9 Em Df G A
      Bm F#m G Df Em Bm G A7
      D Ac Bm G9 Df Em7 As D9""")
    motif=""" . . A4 D5 _ E5 | F#5 _ _ E5 C#5 _ | D5 _ A4 B4 _ F#4 | G4 _ _ _ A4 B4 |
      A4 _ D5 F#5 _ E5 | B4 _ G4 E4 _ G4 | A4 _ _ D5 _ _ | C#5 _ _ _ . A4 """
    answer=""" D5 _ A4 D5 _ E5 | F#5 _ _ E5 C#5 _ | B4 _ C#5 D5 _ F#5 | G5 _ _ _ F#5 E5 |
      B4 _ _ G4 _ E5 | D5 _ A4 F#4 _ A4 | B4 _ D5 G5 _ F#5 | E5 _ _ _ C#5 A4 """
    middle=""" B4 _ D5 F#5 _ B5 | A5 _ _ F#5 _ E5 | D5 _ B4 G4 _ B4 | A4 _ _ _ F#4 A4 |
      E5 _ _ G5 _ F#5 | D5 _ B4 F#4 _ D5 | B4 _ D5 G5 _ _ | E5 _ _ _ _ . """
    coda=""" . A4 D5 F#5 _ E5 | C#5 _ _ A4 _ C#5 | D5 _ A4 B4 _ F#4 | G4 _ _ _ A4 B4 |
      A4 _ _ D5 _ A4 | G4 _ E4 B4 _ G4 | A4 _ _ E5 _ _ | D5 _ _ _ _ _ """
    s.melody(0,'felt',motif,.81)
    s.melody(8,'flute',answer,.53)
    s.melody(16,'bow',middle,.62,legato=1.025,pan=-.14)
    s.melody(16,'felt',middle,.48,-12)
    s.melody(24,'felt',coda,.73)
    for i,h in enumerate(harmony):
        cadence=i in [7,15,23,30,31]
        f=[.83,1,1.07,.79][i//8]
        s.play(i,0,'felt',h[0],5.9,.54*f)
        if i==31:
            s.play(i,0,'felt','D3',6,.42)
            ost(s,i,'harp',h,'1234',.24,step=.31,hold=5)
            break
        pattern=['-12321','-12132','-123-2','-13212'][i%4]
        ost(s,i,'felt',h,pattern if not cadence else '-12---',.36*f,hold=2.8)
        if i%4==2 or i in (11,19,23,26):
            ost(s,i,'box',h,'---123',.124,hold=2.1,shift=12)
        if 5<=i<=28:
            pad(s,i,[h[0]+12,h[2],h[3]],.118 if i<15 or i>24 else .173)
        if 8<=i<24:
            ost(s,i,'harp',h,'--3-42' if i%2 else '---234',.193,hold=2.6)
    s.mix('01  落日投向树梢')


def strum(s,i,t,h,g):
    for j,n in enumerate(h[1:]):
        s.play(i,t+.046*j,'guitar',n,1.21,g*(1 if j==2 else .72))


def village():
    s=Score('village',85,6,40,.235,1.83)
    harmony=chords("""
      G Df Em Gb C G D7 G
      G Df Em Bm C G D7 G
      C D Bm Em Am G A D7
      G Df Em Gb C G D7 G
      C D Bm Em C G D7 G""")
    dance=""" B4 D5 G5 D5 _ B4 | A4 _ F#4 A4 D5 _ | B4 _ G4 E4 G4 B4 | D5 _ _ . B4 A4 |
      G4 E5 _ D5 C5 B4 | D5 _ B4 G4 A4 B4 | C5 A4 F#4 A4 _ D5 | B4 G4 _ _ . D4 """
    steps=""" G4 _ B4 D5 G5 _ | A5 _ _ F#5 D5 A4 | B4 G4 E4 B4 G4 E4 | F#4 _ A4 B4 _ D5 |
      E5 _ G5 E5 D5 C5 | B4 _ D5 G5 _ D5 | F#5 E5 D5 C5 A4 F#4 | G4 _ _ _ . . """
    bridge=""" E5 _ _ G5 E5 D5 | F#5 _ D5 A4 _ D5 | B4 _ D5 F#5 D5 F#5 | G5 _ _ _ E5 B4 |
      C5 _ A4 E4 E5 _ | D5 B4 _ G4 _ D5 | C#5 A4 _ E5 _ C#5 | D5 _ _ _ A4 F#4 """
    final=""" E5 G5 _ C5 E5 _ | D5 A4 F#4 A4 D5 F#5 | B4 D5 _ F#5 _ D5 | G5 _ _ _ E5 D5 |
      C5 E5 G5 E5 C5 A4 | B4 D5 G5 D5 _ B4 | A4 F#4 A4 D5 A4 F#4 | G4 _ _ _ . . """
    s.melody(0,'reed',dance,.53,legato=.78)
    s.melody(8,'flute',steps,.49,legato=.82)
    s.melody(16,'felt',bridge,.67)
    s.melody(24,'reed',dance,.54,legato=.83)
    s.melody(24,'box',dance,.103,12,.74)
    s.melody(32,'flute',final,.55)
    for i,h in enumerate(harmony):
        s.play(i,0,'pizz',h[0],1.77,.69)
        if i==39:
            strum(s,i,0,h,.42)
            s.play(i,1,'box','G5',3.2,.21)
            break
        s.play(i,3,'pizz',h[1]-12,1.48,.41)
        if 16<=i<24:
            ost(s,i,'guitar',h,'123432',.31,hold=2.7)
            pad(s,i,h[1:3],.102)
        else:
            strum(s,i,1.5,h,.247)
            strum(s,i,4,h,.22)
            if i%4==3:ost(s,i,'harp',h,'---321',.32)
        if i>=8:
            hit(s,i,0,'drum',.26)
            hit(s,i,3,'rim',.11)
            for pos in (1,2,4,5):hit(s,i,pos,'shaker',.045 if pos%2 else .065)
        if i>=24:
            hit(s,i,4.5,'tamb',.078)
            s.play(i,0,'felt',h[2],1.42,.24)
    s.mix('02  拾风集市')


def sailing():
    s=Score('sailing',98,8,40,.332,3.03)
    harmony=chords("""
      A E F#m D A E D E
      A Eg F#m D Ac Bm Es E
      F#m E D A Bm F#m D E7
      A Eg F#m D Ac Bm Es E
      D E Ac F#m D Bm E A""")
    lead=""" A4 _ _ E5 _ _ F#5 E5 | B4 _ _ _ G#4 B4 E5 _ | C#5 _ _ A4 C#5 _ E5 _ | F#5 _ _ _ _ E5 D5 _ |
      E5 _ _ C#5 A4 _ E4 _ | G#4 _ B4 E5 _ B4 G#4 _ | A4 _ D5 _ F#5 _ A5 _ | G#5 _ _ _ _ _ . . """
    flight=""" . . E4 A4 _ B4 C#5 _ | E5 _ _ B4 G#4 _ _ E4 | F#4 _ A4 C#5 _ E5 F#5 _ | D5 _ _ _ _ _ E5 F#5 |
      E5 _ C#5 A4 _ C#5 E5 _ | D5 _ _ B4 F#4 _ B4 _ | A4 _ E5 _ A5 _ _ F#5 | G#5 _ _ _ E5 _ B4 _ """
    glide=""" C#5 _ _ _ E5 _ A5 _ | G#5 _ E5 B4 _ G#4 _ B4 | A4 _ D5 _ _ F#5 E5 D5 | C#5 _ _ _ _ _ A4 C#5 |
      D5 _ _ _ B4 _ A4 F#4 | A4 _ C#5 _ F#5 _ E5 C#5 | D5 _ F#5 _ A5 _ _ _ | B5 _ _ _ G#5 _ _ _ """
    end=""" F#5 _ _ _ A5 _ F#5 _ | G#5 _ _ _ E5 _ B4 _ | C#5 _ E5 _ A5 _ _ E5 | F#5 _ _ _ _ C#5 E5 _ |
      D5 _ A4 B4 _ D5 F#5 _ | B4 _ D5 _ F#5 _ A5 _ | G#5 _ _ _ E5 _ B4 _ | A4 _ _ _ _ _ _ _ """
    s.melody(0,'brass',lead,.46,-12,.98)
    s.melody(8,'bow',flight,.62,legato=1.018)
    s.melody(8,'brass',flight,.38,-12)
    s.melody(16,'flute',glide,.49)
    s.melody(24,'bow',lead,.63,legato=1.03)
    s.melody(24,'brass',lead,.51,-12)
    s.melody(32,'bow',end,.58,legato=1.018)
    s.melody(32,'flute',end,.317)
    for i,h in enumerate(harmony):
        soft=16<=i<22
        lift=8<=i<16 or 24<=i<38
        s.play(i,0,'bow',h[0],7.89,.42 if lift else .328)
        if i==39:
            pad(s,i,h[1:4],.21,'brass')
            ost(s,i,'harp',h,'1234',.26,.42,3.82,12)
            hit(s,i,0,'crash',.092)
            break
        if soft:
            ost(s,i,'harp',h,'12342342',.263,hold=2.2)
            pad(s,i,h[1:3],.135,'choir')
            continue
        pad(s,i,h[1:4],.153 if lift else .111)
        ost(s,i,'bow',h,'01210213' if i%2==0 else '02130121',.266,hold=.79)
        ost(s,i,'harp',h,'--3--421' if lift else '---3--2-',.201,hold=2.9,shift=12)
        if i in [7,23,31,38]:hit(s,i,7.87,'rush',.123)
        if i in [8,24,32]:hit(s,i,0,'crash',.136)
        hit(s,i,0,'drum',.627 if lift else .427)
        if lift or i in [7,23]:
            hit(s,i,3,'drum',.251)
            hit(s,i,4,'drum',.349)
            hit(s,i,6,'snare',.098)
            if i%2:hit(s,i,7,'snare',.063)
    s.mix('03  越过风的脊背')

def night():
    s=Score('night',58,6,32,.52,4.23)
    harmony=chords("""
      F7 Ce Dm Fa Bb F Gm C7
      F Ce Dm Am Bb F C7 F
      Dm Bb F C Am Dm Gm C7
      F7 Ce Dm Fa Bb F C F7""")
    lullaby=""" A4 _ C5 F5 _ E5 | C5 _ _ G4 _ _ | A4 _ _ D5 E5 F5 | E5 _ C5 A4 _ _ |
      Bb4 _ D5 F5 _ C5 | A4 _ F4 A4 _ _ | G4 _ Bb4 D5 _ A4 | G4 _ _ _ . . """
    lantern=""" . . C5 A5 _ G5 | E5 _ _ C5 _ G4 | A4 _ D5 F5 _ _ | E5 _ C5 A4 _ _ |
      D5 _ C5 Bb4 _ D5 | C5 _ A4 F4 _ A4 | G4 _ Bb4 E5 _ G4 | F4 _ _ _ _ . """
    tide=""" A4 _ _ F5 _ D5 | Bb4 _ F4 D4 _ F4 | C5 A4 _ F4 _ C5 | E5 _ _ _ D5 C5 |
      A4 _ _ C5 _ E5 | F5 _ _ A5 _ G5 | D5 _ Bb4 A4 _ G4 | E4 _ _ _ . . """
    s.melody(0,'box',lullaby,.43,12,.91)
    s.melody(8,'box',lantern,.393,12,.962)
    s.melody(8,'felt',lantern,.22)
    s.melody(16,'flute',tide,.33)
    s.melody(24,'box',lantern,.371,12)
    for i,h in enumerate(harmony):
        s.play(i,0,'guitar',h[0]+12,4.3,.37)
        if i==31:
            ost(s,i,'felt',h,'1234',.19,.34,5.1)
            s.play(i,2,'box','F6',4,.156)
            break
        if i<16 or i>23:
            ost(s,i,'harp' if i%2 else 'felt',h,'--132-' if i%3 else '-1-2-3',.239,hold=2.52)
        else:
            ost(s,i,'harp',h,'-12321',.206,hold=2.7)
            s.play(i,3,'box',h[2]+24,2,.143)
        if 6<=i<27:
            pad(s,i,[h[1],h[2]],.079,'choir',6.18)
            s.play(i,0,'bow',h[0],5.73,.147)
        if i in (3,7,15,23,30):
            s.play(i,3,'glass',h[3]+12,3,.063)
    s.mix('04  灯塔睡着以后')


def ruins():
    s=Score('ruins',67,8,28,.58,5.15)
    harmony=chords("""
      Em C9 G D Em C9 Am Bm
      Em Gb C9 D Bm C Am B
      Em D C G Am C9 Es B
      Em7 D C9 Em""")
    gates=""" . . B4 _ E5 _ _ _ | G5 _ _ _ E5 _ . . | D5 _ _ B4 _ _ . . | A4 _ _ _ _ _ _ . |
      . . G4 B4 _ _ E5 _ | C5 _ _ _ G4 _ E4 _ | A4 _ _ _ B4 _ _ C5 | B4 _ _ _ _ _ . . """
    old=""" E4 _ _ _ G4 _ B4 _ | D5 _ _ _ B4 _ . . | E5 _ D5 C5 _ _ G4 _ | A4 _ D5 _ F#5 _ _ _ |
      D5 _ _ _ _ B4 _ _ | C5 _ _ E5 _ _ G4 _ | A4 _ _ _ C5 _ E5 _ | D#5 _ _ _ _ _ . . """
    letters=""" E4 _ B4 _ E5 _ _ _ | F#5 _ _ A5 _ _ D5 _ | G5 _ _ _ E5 _ D5 _ | B4 _ _ _ G4 _ . . |
      C5 _ _ A4 _ _ E4 _ | G4 _ _ B4 _ _ D5 _ | A4 _ _ _ _ B4 E5 _ | D#5 _ _ _ _ _ _ . |
      E5 _ _ _ D5 _ _ B4 | A4 _ _ _ F#4 _ _ . | E4 _ _ _ G4 _ . . | E4 _ _ _ _ _ _ _ """
    s.melody(0,'glass',gates,.275)
    s.melody(8,'flute',old,.33,legato=1)
    s.melody(16,'bow',letters,.33,-12,1)
    s.melody(16,'felt',letters,.289)
    for i,h in enumerate(harmony):
        s.play(i,0,'bow',h[0],7.95,.229)
        pad(s,i,h[1:3],.102,'choir',8.05)
        if i>=26:continue
        s.play(i,0,'felt',h[0]+12,7.7,.249)
        if i%2:ost(s,i,'harp',h,'--3-2--1',.155,hold=3.35)
        if 8<=i<24:
            s.play(i,3,'glass',h[2]+12,4,.103)
            if i%2==0:hit(s,i,0,'drum',.197)
            if i>=16:
                ost(s,i,'harp',h,'--1-3423',.144,hold=1.69)
                hit(s,i,5,'drum',.159)
        if i in [7,15,19,23]:hit(s,i,7.89,'rush',.081)
    s.mix('05  岩壁里的旧信')


def storm():
    s=Score('storm',128,8,48,.29,2.66)
    harmony=chords("""
      Bm Bm G F# Bm A G F#
      Bm A G F# Bm A G F#
      Em Df G A Bm A G F#
      Bm D G Df Em Bm G F#
      Bm A G F# Bm A G F#
      Em Df G F# Bm A F# Bm""")
    shards=""" B4 _ . B4 D5 _ F#5 _ | A5 _ _ E5 _ C#5 A4 _ | G4 _ . G4 B4 _ D5 _ | C#5 _ _ A#4 _ _ F#4 _ |
      B4 _ . B4 D5 F#5 B5 _ | A5 _ _ E5 _ _ C#5 _ | D5 _ B4 _ G4 _ D5 _ | C#5 _ _ _ A#4 _ _ _ """
    gust=""" E5 _ _ _ B4 _ G4 _ | A4 _ D5 _ F#5 _ E5 D5 | G5 _ _ D5 _ _ B4 _ | C#5 _ _ _ E5 _ A5 _ |
      F#5 _ _ D5 _ _ B4 _ | E5 _ _ C#5 _ _ A4 _ | G4 _ B4 _ D5 _ G5 _ | F#5 _ _ _ _ _ _ _ """
    eye=""" . . B4 D5 _ _ F#5 _ | A5 _ _ _ _ F#5 E5 D5 | G5 _ _ D5 _ _ B4 _ | A4 _ _ _ F#4 _ D5 _ |
      E5 _ B4 _ G4 _ E4 _ | F#4 _ B4 _ D5 _ F#5 _ | G5 _ _ _ B5 _ A5 G5 | F#5 _ _ _ A#5 _ _ _ """
    tail=""" E5 _ B4 E5 _ B4 G5 _ | F#5 _ A4 F#5 _ A4 D5 _ | G5 _ D5 G5 _ D5 B5 _ | A#5 _ _ F#5 C#5 _ A#4 _ |
      B4 _ D5 F#5 _ B5 _ _ | A5 _ E5 _ C#5 _ _ _ | C#5 _ _ _ A#4 _ _ _ | B4 _ _ _ _ _ _ _ """
    for pos,line in [(8,shards),(16,gust),(32,shards),(40,tail)]:
        s.melody(pos,'brass',line,.495,-12,.89)
        s.melody(pos,'bow',line,.469,legato=.955)
    s.melody(24,'choir',eye,.283,legato=1.04)
    s.melody(24,'felt',eye,.417)
    s.melody(0,'brass','B3 _ . . . . . . | . . . F#4 _ _ . . | G4 _ . . . . . . | F#4 _ _ _ _ _ . .',.48)
    for i,h in enumerate(harmony):
        if 24<=i<30:
            pad(s,i,[h[0],h[1],h[2]],.18,'bow')
            ost(s,i,'felt',h,'01213212',.224,hold=2.26)
            if not i%2:hit(s,i,0,'drum',.42)
            continue
        if i in [0,8,16,32,40,47]:hit(s,i,0,'crash',.156)
        if i in [7,15,23,31,39,46]:hit(s,i,7.96,'rush',.173)
        if i==47:
            pad(s,i,h[:4],.265,'brass',4.3)
            hit(s,i,0,'drum',.89)
            break
        s.play(i,0,'bow',h[0],7.91,.43)
        ost(s,i,'bow',h,'00102101' if i%2 else '00102102',.528,hold=.677)
        if i>=4:
            ost(s,i,'bow',h,'2--32-42' if i%2 else '31-21-32',.237,hold=.701)
        if i>=32:
            ost(s,i,'pizz',h,'1234321312343241',.189,.5,.44)
        for pos,g in ((0,.79),(3,.37),(5,.5),(6.5,.34)):hit(s,i,pos,'drum',g)
        if i>=4:
            hit(s,i,2,'snare',.17)
            hit(s,i,6,'snare',.231)
            if i%4==3:
                for pos in (7,7.5):hit(s,i,pos,'snare',.144)
        if i%4==0:hit(s,i,1,'tamb',.09)
        if 16<=i<24 or i>=32:pad(s,i,h[1:3],.127,'choir')
    s.mix('06  雷雨之眼')


if __name__=='__main__':
    tracks=[title,village,sailing,night,ruins,storm]
    for track in tracks:
        if len(sys.argv)==1 or track.__name__ in sys.argv[1:]:
            track()
