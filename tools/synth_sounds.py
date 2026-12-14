import numpy as np, subprocess, os, wave
from scipy.signal import butter, lfilter, fftconvolve

SR = 44100
rng = np.random.default_rng(11)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'assets', 'sfx'))
TMP = os.path.join(HERE, '_wav_tmp')
os.makedirs(TMP, exist_ok=True)

def tt(d): return np.arange(int(d * SR)) / SR
def mf(n): return 440.0 * 2 ** ((n - 69) / 12)
def lp(x, fc, o=2): b, a = butter(o, min(fc, SR * 0.45) / (SR / 2), 'low'); return lfilter(b, a, x)
def hp(x, fc, o=2): b, a = butter(o, fc / (SR / 2), 'high'); return lfilter(b, a, x)
def bp(x, lo, hi, o=2): b, a = butter(o, [lo / (SR / 2), min(hi, SR * 0.45) / (SR / 2)], 'band'); return lfilter(b, a, x)
def noise(d): return rng.uniform(-1, 1, int(d * SR))
def saw(f, t): return 2 * ((f * t) % 1.0) - 1
def expenv(t, tau, atk=0.003): return (1 - np.exp(-t / atk)) * np.exp(-t / tau)

def bell(f, d, tau=0.25, ratios=(1, 2, 3, 4.2), amps=(1, .45, .25, .12)):
    t = tt(d); s = np.zeros_like(t)
    for r, a in zip(ratios, amps):
        s += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (tau / (0.6 + 0.4 * r)))
    return s * (1 - np.exp(-t / 0.002))

def pluck(f, d, tau=0.2, cut=3000):
    t = tt(d)
    s = 0.6 * saw(f, t) + 0.4 * np.sin(2 * np.pi * f * t)
    return lp(s, cut) * expenv(t, tau, 0.004)

def sine_sweep(f0, f1, d, tau=None):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph)
    return s * (expenv(t, tau or d / 3, 0.002))

def add(buf, sig, t0, g=1.0):
    i = int(t0 * SR)
    if i >= len(buf): return
    n = min(len(sig), len(buf) - i)
    if buf.ndim == 1: buf[i:i + n] += sig[:n] * g
    else:
        buf[i:i + n, 0] += sig[:n] * g; buf[i:i + n, 1] += sig[:n] * g

def reverb_ir(rt=1.6, ch=1, pre=0.012):
    n = int(rt * SR); t = np.arange(n) / SR
    ir = rng.standard_normal((n, ch)) * np.exp(-t / (rt / 5.5))[:, None]
    ir = lp(ir.T, 5500).T if ch > 1 else lp(ir[:, 0], 5500)[:, None]
    ir[:int(pre * SR)] = 0
    return ir

def reverb(x, wet=0.2, rt=1.6):
    if x.ndim == 1:
        y = fftconvolve(x, reverb_ir(rt, 1)[:, 0])[:len(x) + int(rt * SR)]
        out = np.zeros(len(y)); out[:len(x)] += x * (1 - wet * 0.5); out += y * wet * 0.12
        return out
    n = len(x) + int(rt * SR); out = np.zeros((n, 2)); out[:len(x)] += x
    ir = reverb_ir(rt, 2)
    for c in range(2):
        y = fftconvolve(x[:, c], ir[:, c]); out[:len(y), c] += y[:n] * wet * 0.12
    return out

def echo(x, delay, fb=0.35, n=4, tone=3500):
    out = x.copy(); d = int(delay * SR); cur = x
    for k in range(n):
        cur = lp(np.concatenate([np.zeros(d), cur])[:len(x)], tone) * fb
        out += cur
    return out

def finish(x, peak=0.89):
    x = np.tanh(x * 1.1) / np.tanh(1.1)
    m = np.max(np.abs(x)) + 1e-9
    x = x / m * peak
    return x

def fade(x, a=0.002, r=0.02):
    x = x.copy(); na, nr = int(a * SR), int(r * SR)
    if na: x[:na] *= np.linspace(0, 1, na)
    if nr: x[-nr:] *= np.linspace(1, 0, nr)
    return x

TARGET = {'lobby_music': 0.085, 'victory': 0.12, 'chest_open': 0.10, 'pickup0': 0.10, 'pickup1': 0.10,
          'shield_break': 0.11, 'elim': 0.11, 'heal': 0.09, 'bus_horn': 0.10, 'headshot': 0.10,
          'ui_confirm': 0.09, 'equip': 0.08, 'build_snap': 0.09}
PEAK = {'ui_click': 0.6, 'ui_hover': 0.35, 'hitmarker': 0.8}
def save(name, x, stereo=False, br='96k'):
    x = np.asarray(x, dtype=float)
    if name in TARGET:
        g = TARGET[name] / (np.sqrt(np.mean(x ** 2)) + 1e-9); x = x * g
    elif name in PEAK:
        x = x / (np.max(np.abs(x)) + 1e-9) * PEAK[name]
    x = np.clip(x, -0.85, 0.85)
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    p = f'{TMP}/{name}.wav'
    with wave.open(p, 'wb') as w:
        w.setnchannels(2 if stereo else 1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-codec:a', 'libmp3lame', '-b:a', br,
                    '-ac', '2' if stereo else '1', f'{OUT}/{name}.mp3'], check=True)
    print(name, f'{len(x) / SR:.2f}s', os.path.getsize(f'{OUT}/{name}.mp3'), 'bytes')

# ---------------------------------------------------------------- UI
def ui_click():
    t = tt(0.09)
    s = np.sin(2 * np.pi * (1500 * np.exp(-t * 25)) * t) * np.exp(-t / 0.018)
    s += hp(noise(0.09), 3000) * np.exp(-t / 0.004) * 0.25
    return s
def ui_hover():
    return bell(2093, 0.12, 0.05, (1, 2), (1, .3)) * 0.8
def ui_confirm():
    b = np.zeros(int(0.5 * SR))
    add(b, bell(987.8, 0.4, 0.14), 0.0, 0.8)
    add(b, bell(1479.98, 0.45, 0.2), 0.07, 0.9)
    add(b, bell(1975.5, 0.45, 0.22), 0.07, 0.35)
    return b

# ---------------------------------------------------------------- Pickup / loot
def pickup(base):
    b = np.zeros(int(0.55 * SR))
    add(b, bell(base, 0.45, 0.16), 0, 0.8)
    add(b, bell(base * 1.5, 0.45, 0.2), 0.05, 0.7)
    add(b, hp(noise(0.1), 6000) * expenv(tt(0.1), 0.03), 0.03, 0.12)
    return b

def chest_open():
    b = np.zeros(int(2.2 * SR))
    add(b, sine_sweep(110, 45, 0.5, 0.15), 0, 0.9)                      # thump
    add(b, lp(noise(0.6), 900) * expenv(tt(0.6), 0.18), 0, 0.35)         # creak/air
    pent = [72, 76, 79, 84, 88, 91, 96]
    for i, n in enumerate(pent):                                         # rising harp
        add(b, bell(mf(n), 1.2, 0.5), 0.18 + i * 0.07, 0.34)
    swell = hp(noise(1.6), 5000) * (np.sin(np.pi * tt(1.6) / 1.6) ** 2) * 0.07
    add(b, swell, 0.2, 1)
    for k in range(10):                                                  # sparkles
        add(b, bell(mf(rng.choice([96, 100, 103, 108])), 0.35, 0.12), 0.7 + k * 0.09 + rng.uniform(0, .04), 0.12)
    return reverb(b, 0.7, 1.5)[:int(2.2 * SR)]

# ---------------------------------------------------------------- Combat feedback
def hitmarker():
    t = tt(0.1)
    s = hp(noise(0.1), 2500) * np.exp(-t / 0.012) * 0.6
    s += np.sin(2 * np.pi * 2000 * t) * np.exp(-t / 0.025) * 0.7
    return s
def headshot():
    b = np.zeros(int(0.5 * SR))
    add(b, hitmarker(), 0, 0.7)
    add(b, bell(3136, 0.4, 0.12, (1, 2.01), (1, .4)), 0.0, 0.7)
    add(b, bell(2093, 0.4, 0.2, (1, 2.01), (1, .4)), 0.045, 0.6)
    add(b, sine_sweep(180, 60, 0.15, 0.05), 0, 0.5)
    return b
def shield_break():
    b = np.zeros(int(1.0 * SR))
    add(b, sine_sweep(1800, 300, 0.45, 0.12), 0, 0.45)                    # blue energy sweep down
    add(b, hp(noise(0.12), 2000) * expenv(tt(0.12), 0.03), 0, 0.7)       # crack
    for k in range(22):                                                  # glass shards
        f = rng.uniform(2500, 7500)
        add(b, bell(f, 0.25, rng.uniform(.03, .1), (1, 1.5), (1, .3)), rng.uniform(0.0, 0.45), rng.uniform(.1, .3))
    add(b, lp(noise(0.3), 600) * expenv(tt(0.3), 0.09), 0.0, 0.3)
    return reverb(b, 0.4, 0.9)[:int(1.0 * SR)]
def equip():
    t = tt(0.16)
    s = bp(noise(0.16), 1200, 5000) * np.exp(-t / 0.03) * 0.5
    s += np.sin(2 * np.pi * 220 * t) * np.exp(-t / 0.02) * 0.4
    b = np.zeros(int(0.22 * SR)); add(b, s, 0, 1); add(b, bell(1760, .1, .03, (1, 2.4), (1, .4)), 0.08, 0.4)
    return b
def build_snap():
    b = np.zeros(int(0.35 * SR)); t = tt(0.3)
    add(b, bp(noise(0.3), 300, 2200) * (np.sin(np.pi * np.clip(t / 0.3, 0, 1)) ** 1.5) * 0.25, 0, 1)  # whoosh
    add(b, sine_sweep(260, 90, 0.18, 0.05), 0.12, 0.8)                                               # pop/thud
    add(b, hp(noise(0.05), 2500) * expenv(tt(0.05), 0.01), 0.12, 0.3)
    return b

# ---------------------------------------------------------------- Game events
def elim():
    b = np.zeros(int(0.9 * SR))
    add(b, sine_sweep(140, 40, 0.4, 0.12), 0, 1.0)
    add(b, bell(1760, 0.5, 0.14, (1, 2.76), (1, .4)), 0.0, 0.6)
    add(b, bell(2349, 0.5, 0.18, (1, 2.76), (1, .4)), 0.09, 0.6)
    add(b, bell(1175, 0.6, 0.3, (1, 2, 3), (1, .5, .2)), 0.09, 0.45)
    return reverb(b, 0.3, 0.8)[:int(0.9 * SR)]
def heal():
    b = np.zeros(int(1.2 * SR))
    for i in range(4):                                                   # glug
        add(b, sine_sweep(220 + i * 40, 520 + i * 70, 0.09, 0.05), i * 0.11, 0.5)
    for i, n in enumerate([76, 79, 83, 88]):
        add(b, bell(mf(n), 0.7, 0.3), 0.45 + i * 0.07, 0.35)
    return reverb(b, 0.35, 0.9)[:int(1.2 * SR)]
def bus_horn():
    b = np.zeros(int(1.3 * SR))
    for f0, st, d in [(311, 0.0, 0.32), (392, 0.38, 0.7)]:
        t = tt(d); vib = 1 + 0.006 * np.sin(2 * np.pi * 6 * t)
        s = saw(f0 * vib, t) * 0.6 + np.sign(np.sin(2 * np.pi * f0 * 1.003 * t)) * 0.3
        s = lp(s, 1500) * np.minimum(1, t / 0.02) * np.minimum(1, (d - t) / 0.06)
        add(b, s, st, 0.5)
    return b

def victory():
    n = int(4.4 * SR); b = np.zeros(n)
    def brass(f, d, g=0.5):
        t = tt(d); vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.4)
        s = (saw(f * vib, t) + saw(f * 1.004 * vib, t)) * 0.5
        m = np.minimum(1, t / 0.12); s = (lp(s, 900) * (1 - m) + lp(s, 4200) * m) * np.minimum(1, t / 0.03) * np.minimum(1, (d - t) / 0.35)
        return s * g
    def timp(t0):
        add(b, sine_sweep(120, 55, 0.7, 0.25), t0, 0.9); add(b, lp(noise(0.3), 400) * expenv(tt(.3), .1), t0, 0.5)
    timp(0.0); timp(0.62)
    for i, nn in enumerate([60, 64, 67]):
        add(b, brass(mf(nn), 0.22), i * 0.2, 0.6)
    for nn in (72, 76, 79, 84):
        add(b, brass(mf(nn), 2.6), 0.62, 0.35)
    for nn in (48, 55):
        add(b, brass(mf(nn), 2.6), 0.62, 0.4)
    add(b, hp(noise(2.2), 4500) * (tt(2.2) / 2.2) ** 0.5 * np.exp(-tt(2.2) / 1.0) * 0.12, 0.62, 1)  # cymbal swell
    for k, nn in enumerate([96, 100, 103, 108, 103, 100, 96, 108, 103, 108, 112]):
        add(b, bell(mf(nn), 0.8, 0.3), 0.9 + k * 0.11, 0.2)
    return reverb(b, 0.6, 2.0)[:n]

# ---------------------------------------------------------------- Lobby music
def lobby_music():
    BPM = 100; beat = 60 / BPM; bar = 4 * beat; BARS = 16
    total = BARS * bar; tail = 3.0
    N = int((total + tail) * SR)
    dry = np.zeros((N, 2)); wet = np.zeros((N, 2)); drums = np.zeros((N, 2))
    kicks = []
    def put(bus, sig, t0, g=1.0, pan=0.0):
        l = g * np.cos((pan + 1) * np.pi / 4); r = g * np.sin((pan + 1) * np.pi / 4)
        i = int(t0 * SR)
        if i >= N: return
        n = min(len(sig), N - i)
        bus[i:i + n, 0] += sig[:n] * l; bus[i:i + n, 1] += sig[:n] * r

    chords = [[53, 57, 60, 64], [55, 59, 62, 67], [52, 55, 59, 62], [57, 60, 64, 67]]  # Fmaj7 G Em7 Am7
    roots = [41, 43, 40, 45]
    for b in range(BARS):
        ch = chords[b % 4]; t0 = b * bar
        # pad
        d = bar + 0.5
        tp = tt(d)
        pad = np.zeros_like(tp)
        for nn in ch:
            for det in (-0.07, 0.0, 0.07):
                pad += saw(mf(nn + 12) * (1 + det * 0.01), tp)
        pad = lp(pad, 1300 + 700 * np.sin(b / 3.0)) * np.minimum(1, tp / 0.25) * np.minimum(1, (d - tp) / 0.5) * 0.045
        put(wet, pad, t0, 1.0, -0.2)
        # bass (syncopated)
        for bp_, dur, oct_ in [(0, 0.9, 0), (1.5, 0.45, 0), (2.5, 0.45, 12), (3, 0.9, 0)]:
            f = mf(roots[b % 4] + oct_ + 12)
            tb = tt(dur * beat + 0.15)
            s = np.sin(2 * np.pi * f * tb) + 0.35 * lp(saw(f, tb), 500)
            s *= expenv(tb, dur * beat * 0.8, 0.006) * 0.32
            put(dry, s, t0 + bp_ * beat, 1.0, 0)
        # arp, 8th notes (16 notes pattern across chord tones)
        pat = [0, 2, 1, 3, 2, 3, 1, 2]
        for k in range(8):
            nn = ch[pat[k]] + 24 if b % 2 == 0 else ch[pat[(k + 3) % 8]] + 24
            pk = pluck(mf(nn), 0.35, 0.16, 2800) * 0.13
            put(wet, pk, t0 + k * beat / 2, 1.0, -0.5 if k % 2 else 0.5)
        # drums
        if b >= 2:
            for k in range(4):
                if k in (0, 2) or (k == 3 and b % 2 == 1 and b % 4 == 3):
                    kk = sine_sweep(160, 46, 0.28, 0.09) * 0.8
                    put(drums, kk, t0 + k * beat, 1.0, 0); kicks.append(t0 + k * beat)
                if k in (1, 3):
                    cl = np.zeros(int(0.25 * SR))
                    for o in (0, 0.011, 0.024):
                        add(cl, bp(noise(0.2), 1100, 6500) * expenv(tt(0.2), 0.05 if o > 0.02 else 0.012), o, 0.7)
                    put(drums, cl, t0 + k * beat, 0.5, 0.1)
            for k in range(8):
                sw = 0.02 if k % 2 else 0
                h = hp(noise(0.06), 7500) * expenv(tt(0.06), 0.014 if k % 2 == 0 else 0.022)
                put(drums, h, t0 + k * beat / 2 + sw, 0.17 if k % 2 else 0.1, 0.35)
            if b % 4 == 3:
                for k in range(3):
                    put(drums, hp(noise(0.05), 6000) * expenv(tt(.05), .012), t0 + 3.25 * beat + k * beat / 4, 0.1, 0.2)
    kicks.append(-10)
    # melody
    A = [[(0, 81, 1.5), (1.5, 79, .5), (2, 76, 1), (3, 79, 1)],
         [(0, 79, 1.5), (1.5, 76, .5), (2, 74, 1), (3, 76, 1)],
         [(0, 76, 1), (1, 79, 1), (2, 83, 1.5), (3.5, 81, .5)],
         [(0, 81, 2), (2, 79, 1), (3, 76, 1)]]
    B = [[(0, 84, 1.5), (1.5, 81, .5), (2, 79, 1), (3, 81, 1)],
         [(0, 83, 1), (1, 79, 1), (2, 74, 1), (3, 79, 1)],
         [(0, 76, .5), (.5, 79, .5), (1, 83, 1), (2, 81, 1), (3, 79, 1)],
         [(0, 81, 1.5), (1.5, 84, .5), (2, 81, 2)]]
    mel = np.zeros((N, 2))
    for b in range(BARS):
        sec = None
        if 4 <= b < 8: sec = A
        elif 12 <= b < 16: sec = B
        elif 8 <= b < 12: sec = None
        if sec is None: continue
        for bp_, nn, dur in sec[b % 4]:
            f = mf(nn)
            ln = dur * beat + 0.5; tm = tt(ln)
            s = (np.sin(2 * np.pi * f * tm) + 0.3 * np.sin(2 * np.pi * f * 2 * tm) * np.exp(-tm / 0.1)
                 + 0.15 * np.sin(2 * np.pi * f * 3.01 * tm) * np.exp(-tm / 0.06))
            s *= expenv(tm, 0.45 + dur * 0.2, 0.006) * 0.16
            put(mel, s, b * bar + bp_ * beat, 1.0, 0.1)
    # sidechain curve from kicks
    tgrid = np.arange(N) / SR; sc = np.ones(N)
    for kt in kicks:
        m = tgrid >= kt
        sc = np.minimum(sc, 1 - 0.55 * np.exp(-np.clip(tgrid - kt, 0, None) / 0.13) * m)
    pad_wet = wet * sc[:, None]
    bass_dry = dry * sc[:, None]
    mel_wet = echo(mel[:, 0], beat * 0.75, 0.38, 3)[:, None] * np.array([[1.0, 0.8]]) + echo(mel[:, 1], beat * 0.5, 0.3, 3)[:, None] * np.array([[0.0, 0.5]])
    mel_wet[:, 1] += mel[:, 1] * 0.2
    arp_echo = echo(pad_wet[:, 0], beat * 0.75, 0.3, 3, 3000)[:, None] * np.array([[0.4, 0.2]])
    wetmix = pad_wet + mel_wet + arp_echo
    mix_d = bass_dry + drums * 0.9 + mel_wet * 0.0
    rv = reverb(wetmix, 0.9, 2.2)
    rv = rv[:N] if len(rv) >= N else np.vstack([rv, np.zeros((N - len(rv), 2))])
    full = rv + mix_d
    # seamless loop: fold tail onto start
    ti = int(total * SR)
    out = full[:ti].copy(); tl = full[ti:ti + int(tail * SR)]
    out[:len(tl)] += tl
    # gentle master EQ/limiting
    out = np.tanh(out * 1.25) / np.tanh(1.25)
    out = out / np.max(np.abs(out)) * 0.85
    return out

if __name__ == '__main__':
    save('ui_click', finish(ui_click(), .7))
    save('ui_hover', finish(ui_hover(), .55))
    save('ui_confirm', finish(ui_confirm(), .8))
    save('pickup0', finish(pickup(1318.5), .85))
    save('pickup1', finish(pickup(1568), .85))
    save('chest_open', finish(chest_open(), .9))
    save('hitmarker', finish(hitmarker(), .85))
    save('headshot', finish(headshot(), .9))
    save('shield_break', finish(shield_break(), .9))
    save('equip', finish(equip(), .8))
    save('build_snap', finish(build_snap(), .85))
    save('elim', finish(elim(), .9))
    save('heal', finish(heal(), .85))
    save('bus_horn', finish(bus_horn(), .85))
    save('victory', finish(victory(), .92))
    save('lobby_music', lobby_music(), stereo=True, br='128k')
