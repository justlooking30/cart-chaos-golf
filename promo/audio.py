#!/usr/bin/env python3
"""Builds the trailer soundtrack: original synthesized music + SFX + the game's recorded voice clips, with the music ducked under speech.
usage: python3 audio.py  -> audio/mix.wav   (needs frames/<shot>/events.json from shots.js)"""
import re, json, os, subprocess, wave, base64, sys
import numpy as np
from timeline import layout, FPS
SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'audio'); os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
L, TOTAL = layout(); N = int((TOTAL + 1.5) * SR)

# ---------- voice clips from the game's own voices/*.js ----------
def vkey(t):
    h = 0x811c9dc5
    for ch in t: h ^= ord(ch); h = (h * 0x01000193) & 0xffffffff
    return f'{h:08x}'
def clean(t):
    t = re.sub('[\U0001F000-\U0001FFFF☀-➿️]', '', t); t = t.replace('...', ', ')
    t = re.sub(r'\b([A-Z]{2,})\b', lambda m: m.group(1).lower(), t); return re.sub(r'\s+', ' ', t).strip()
def load_pack(fn):
    s = open(os.path.join(ROOT, 'voices', fn), encoding='utf8').read()
    return dict(re.findall(r'"([0-9a-f]{8})":"data:audio/mpeg;base64,([^"]+)"', s))
PACKS = {'daisy': load_pack('voice-heart.js'), 'paul': load_pack('voice-paul.js')}
def clip(who, text):
    k = vkey(clean(text)); b = PACKS[who].get(k)
    if not b: print('  no clip for', who, repr(text)); return None
    p = os.path.join(OUT, f'{who}_{k}.mp3'); w = p[:-4] + '.wav'
    if not os.path.exists(w):
        open(p, 'wb').write(base64.b64decode(b))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-ar', str(SR), '-ac', '1', w], check=True)
    with wave.open(w) as f: return np.frombuffer(f.readframes(f.getnframes()), dtype=np.int16).astype(np.float32) / 32768

# ---------- synth helpers ----------
def env(n, a=.005, d=.2, floor=0.0):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d); return np.maximum(e, floor)
def lowpass(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / (1 + (f / fc) ** 4); return np.fft.irfft(X, len(x))
def highpass(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 - 1 / (1 + (f / fc) ** 4); return np.fft.irfft(X, len(x))
def noise(n): return rng.uniform(-1, 1, n).astype(np.float32)
def add(buf, x, t, g=1.0):
    i = int(t * SR); 
    if i >= len(buf) or i < 0: return
    j = min(len(buf), i + len(x)); buf[i:j] += x[:j - i] * g
def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def tone(f, d, harm=(1, .5, .25, .12), a=.005, dec=.3):
    n = int(d * SR); t = np.arange(n) / SR; x = sum(h * np.sin(2 * np.pi * f * (k + 1) * t) for k, h in enumerate(harm)); return (x * env(n, a, dec)).astype(np.float32)

def psum(*a):
    n = max(len(x) for x in a); o = np.zeros(n, np.float32)
    for x in a: o[:len(x)] += x
    return o
# ---------- sfx ----------
def sfx_thwack(): n = int(.25 * SR); return psum(highpass(noise(n), 800) * env(n, .001, .03) * .9, tone(1100, .12, (1,), .001, .02) * .5, tone(180, .2, (1,), .001, .06) * .8)
def sfx_splash(): n = int(1.3 * SR); x = lowpass(noise(n), 2500); return x * env(n, .01, .35) * .9
def sfx_thud(): n = int(.3 * SR); return psum(lowpass(noise(n), 400) * env(n, .001, .08), tone(70, .3, (1,), .001, .1))
def sfx_horn(): return psum(tone(415, .3, (1, .6, .3), .01, 1), tone(523, .3, (1, .6, .3), .01, 1)) * .35
def sfx_splat():
    n = int(.6 * SR); t = np.arange(n) / SR; return lowpass(noise(n), 700) * env(n, .001, .12) + np.sin(2 * np.pi * (260 * np.exp(-t * 4)) * t) * env(n, .001, .25) * .7
def sfx_bonk(): n = int(.4 * SR); return psum(lowpass(noise(n), 300) * env(n, .001, .06), tone(90, .4, (1, .4), .001, .12))
def sfx_cheer():
    out = np.zeros(int(1.0 * SR), np.float32)
    for i, m in enumerate((72, 76, 79, 84)): add(out, tone(mtof(m), .4, (1, .3), .005, .2), i * .09, .3)
    return out
def sfx_whoosh(d=2.2):
    n = int(d * SR); x = highpass(lowpass(noise(n), 3000), 300); t = np.linspace(0, 1, n); return x * np.sin(np.pi * t) ** 2 * .8
def sfx_wings(): # rising sweep for the wings
    d = 1.4; n = int(d * SR); t = np.arange(n) / SR; ph = 2 * np.pi * np.cumsum(180 + 900 * (t / d) ** 2) / SR
    return (np.sin(ph) * .3 + lowpass(noise(n), 3500) * .5) * np.minimum(1, t / .2) * np.exp(-(t / d) ** 3 * 2)
def sfx_engine(d, f0=70, f1=140, g=.3):
    n = int(d * SR); t = np.arange(n) / SR; f = np.linspace(f0, f1, n); ph = np.cumsum(f) / SR
    x = sum(np.sin(2 * np.pi * ph * k) / k for k in range(1, 9)); return lowpass(x, 700) * g * np.minimum(1, t / .3) * np.minimum(1, (d - t) / .4)
def sfx_surf(d):  # gentle sea wash
    n = int(d * SR); x = lowpass(noise(n), 900); t = np.arange(n) / SR; return x * (.5 + .5 * np.sin(2 * np.pi * t / 6.5 + 1)) * .5
SFX = dict(thwack=sfx_thwack, splash=sfx_splash, thud=lambda: sfx_thud() * .6, horn=sfx_horn, splat=sfx_splat, bonk=sfx_bonk, cheer=sfx_cheer, cup=lambda: tone(1300, .25, (1,), .002, .1) * .5)

# ---------- music: original, 124 BPM, C - G - Am - F ----------
BPM = 124; BEAT = 60 / BPM; BAR = 4 * BEAT
CH = [(48, [60, 64, 67, 72]), (43, [59, 62, 67, 71]), (45, [57, 60, 64, 69]), (41, [57, 60, 65, 69])]
def kick():
    n = int(.35 * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * (45 + 110 * np.exp(-t * 28)) * t * 1.0 + 0) * env(n, .001, .13) * 1.0
def snare(): n = int(.3 * SR); return (highpass(noise(n), 1500) * env(n, .001, .07) * .7 + tone(190, .3, (1,), .001, .05) * .5)
def hat(o=False): n = int((.25 if o else .06) * SR); return highpass(noise(n), 7000) * env(n, .001, .1 if o else .02) * .35
def music():
    m = np.zeros(N, np.float32); nbars = int((TOTAL + 1.5) / BAR) + 2
    # section map by bar: 0-3 intro (pad+arp), 4-?? full groove. s8 end card starts at start_end -> big finale
    end_t = [s for s in L if s['name'] == 's8_end'][0]['start']; fly_t = [s for s in L if s['name'] == 's6_fly'][0]['start']
    k, sn, ht, ho = kick(), snare(), hat(), hat(True)
    for b in range(nbars):
        t0 = b * BAR; root, notes = CH[b % 4]; groove = t0 >= 7.5 and t0 < end_t - .1; fin = t0 >= end_t - .1
        # pad
        for nn in notes[:3]: add(m, tone(mtof(nn - 12), BAR * 1.02, (1, .3, .1), .25, 3) * (.09 if groove else .13), t0)
        # bass
        if groove or fin:
            for e in range(8):
                f = mtof(root - 12 + (12 if e % 4 == 3 else 0)); add(m, tone(f, BEAT * .5, (1, .5, .3), .004, .18) * .3, t0 + e * BEAT / 2)
        # arp (eighths); sparkle octave higher in finale
        for e in range(8):
            nn = notes[[0, 1, 2, 3, 2, 1, 3, 2][e]] + (12 if fin else 0); add(m, tone(mtof(nn), .3, (1, .4, .15), .003, .12) * (.16 if (groove or fin) else .1), t0 + e * BEAT / 2)
        # drums
        if groove or fin:
            for q in range(4):
                add(m, k, t0 + q * BEAT, .75); add(m, hat(), t0 + q * BEAT + BEAT / 2, .6)
                if q in (1, 3): add(m, sn, t0 + q * BEAT, .6)
            if b % 4 == 3: [add(m, sn, t0 + 3 * BEAT + j * BEAT / 4, .35 + .1 * j) for j in range(4)]
        elif t0 < 7.5 and b % 2 == 0: add(m, k, t0, .35)
        # hook melody in the groove: C major pentatonic motif, two bars phrase
        if groove or fin:
            mot = [(0, 79), (1.5, 76), (2, 79), (3, 81), (4, 79), (5.5, 76), (6, 72), (7, 74)] if b % 2 == 0 else [(0, 76), (1.5, 74), (2, 72), (3, 74), (4, 76), (5, 79), (6, 76), (7, 72)]
            for pos, nn in mot: add(m, tone(mtof(nn), .35, (1, .25, .1), .004, .16) * .13, t0 + pos * BEAT / 2)
        if b == int(end_t / BAR) + 1 and False: pass
    # riser into the wings (s6) and a final chord hit
    n = int(2 * SR); rs = highpass(noise(n), 1000) * np.linspace(0, 1, n) ** 2 * .35; add(m, rs, fly_t - 1.2)
    add(m, np.sum([tone(mtof(x), 3.5, (1, .4, .2), .01, 1.4) for x in (48, 55, 60, 64, 67, 72)], axis=0) * .12, end_t + 0.1)
    return m

# ---------- assemble ----------
def main():
    mus = music(); sfx = np.zeros(N, np.float32); voice = np.zeros(N, np.float32); vmask = np.zeros(N, np.float32)
    used = []
    for s in L:
        p = os.path.join(HERE, 'frames', s['name'], 'events.json')
        if not os.path.exists(p): print('missing events', s['name']); continue
        ev = json.load(open(p)); t_lo, t_hi = s['f0'] / FPS, s['f1'] / FPS
        wings = [e['t'] for e in ev if e['k'] == 'wings']
        if s['name'] == 's6_fly' and wings:  # Daisy's shout lands as the wings open (the game's own timer is real-time, so place it on the video clock)
            x = clip('daisy', "WE'RE FLYING?!"); g0 = s['start'] + wings[0] - t_lo + .2
            if x is not None: used.append((g0, g0 + len(x) / SR)); add(voice, x, g0, 1.0); vmask[int(g0 * SR):int(g0 * SR) + len(x)] = 1; print(f"  voice daisy {g0:6.2f}s  WE'RE FLYING?! (wings at {s['start'] + wings[0]:.2f}s)")
        for e in ev:
            if not (t_lo <= e['t'] < t_hi): continue
            g = s['start'] + e['t'] - t_lo
            if e['k'] == 'daisy' and e['text'].startswith("WE'RE FLYING") and wings: g = s['start'] + wings[0] - t_lo + .2  # the shout lands as the wings open
            if e['k'] in ('daisy', 'paul'):
                if s['name'] in ('s6_fly', 's6b_volcano') and e['k'] == 'daisy': continue
                if e['text'].startswith(('Press F', 'Scoot', 'Hold to reel')): continue
                x = clip(e['k'], e['text'])
                if x is None: continue
                if e['k'] == 'paul': g += .5
                for u0, u1 in sorted(used):
                    if e['k'] == 'paul' and g < u1 + .15 and g + len(x) / SR > u0 - .15: g = u1 + .25
                if any(g < u1 + .15 and g + len(x) / SR > u0 - .15 for u0, u1 in used): print('  skip (overlap)', e['text']); continue
                if g + len(x) / SR > s['start'] + s['dur'] + 1.2: g = max(s['start'], s['start'] + s['dur'] - len(x) / SR + 1.0)
                used.append((g, g + len(x) / SR)); add(voice, x, g, 1.0); i = int(g * SR); vmask[i:i + len(x)] = 1; print(f"  voice {e['k']:5s} {g:6.2f}s  {e['text']}")
            elif e['k'] == 'sfx' and e['name'] in SFX:
                add(sfx, SFX[e['name']](), g, .8)
    # extra designed sfx beats
    def at(name): return [s for s in L if s['name'] == name][0]
    add(sfx, sfx_surf(at('s1_open')['dur'] + 1), 0, .5)
    add(sfx, sfx_whoosh(3.0), at('s1_open')['dur'] - 2.2, .5)
    f = at('s6_fly'); WT = (json.load(open(os.path.join(HERE, 'frames', 's6_fly', 'events.json'))) and [e['t'] for e in json.load(open(os.path.join(HERE, 'frames', 's6_fly', 'events.json'))) if e['k'] == 'wings'] or [1.4])[0]
    add(sfx, sfx_engine(3.5, 80, 190, .35), f['start'] - .2); add(sfx, sfx_wings(), f['start'] + WT, .9); add(sfx, sfx_whoosh(5), f['start'] + 2.5, .35)
    v = at('s6b_volcano'); add(sfx, sfx_whoosh(3.4), v['start'], .5); add(sfx, sfx_engine(3.4, 150, 170, .25), v['start'])
    a = at('s7a_boat'); add(sfx, sfx_surf(2.5), a['start'], .5)
    t = at('s7b_trial'); add(sfx, sfx_engine(2.4, 90, 180, .4), t['start'])
    add(sfx, sfx_cheer(), at('s7c_board')['start'] + .2, .6)
    add(sfx, sfx_horn(), at('s8_end')['start'] + .3, .5)
    # duck the music under speech (smooth)
    k = np.ones(int(.12 * SR)) / int(.12 * SR); duck = np.convolve(np.pad(vmask, (int(.25 * SR), 0))[:N], k, 'same')
    duck = np.maximum(duck, np.convolve(vmask, np.ones(int(.5 * SR)) / int(.5 * SR), 'same')); duck = np.clip(duck * 1.6, 0, 1)
    mus_g = 1 - .62 * duck; mix = mus * .85 * mus_g + sfx * .9 + voice * 1.15
    # fades: in 0.4 s, out over the last 2 s of the video
    n_end = int(TOTAL * SR); mix[n_end:] = 0
    mix[:int(.4 * SR)] *= np.linspace(0, 1, int(.4 * SR)); mix[n_end - 2 * SR:n_end] *= np.linspace(1, 0, 2 * SR)
    pk = np.abs(mix).max(); mix = mix / pk * .89 if pk > .89 else mix
    stereo = np.stack([mix, np.roll(mix, 40) * .98], 1)
    with wave.open(os.path.join(OUT, 'mix.wav'), 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((stereo[:n_end] * 32767).astype(np.int16).tobytes())
    print('mix written, peak before norm', round(float(pk), 2), 'len', round(TOTAL, 2))
if __name__ == '__main__': main()
