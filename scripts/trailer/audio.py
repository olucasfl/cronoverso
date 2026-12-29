#!/usr/bin/env python3
"""Trilha do trailer, 100% sintetizada (numpy): taiko, graves, impactos metálicos, risers e zumbido de energia.
Lê remotion/src/timeline.json para sincronizar com os cortes. Saída: remotion/public/trailer-audio.wav (estéreo, 44,1 kHz)."""
import json, wave, sys, os
import numpy as np

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
TL = json.load(open(os.path.join(ROOT, "remotion", "src", "timeline.json")))
SR = 44100
FPS = TL["fps"]
DUR = TL["frames"] / FPS
N = int(SR * DUR)
rng = np.random.default_rng(7)
t_all = np.arange(N) / SR
L = np.zeros(N); R = np.zeros(N)           # barramento seco
RVL = np.zeros(N); RVR = np.zeros(N)       # envio de reverb

def add(sig, t0, pan=0.0, rv=0.0, gain=1.0):
    i = int(t0 * SR)
    if i >= N or i < 0: return
    s = sig[: N - i] * gain
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(s)] += s * l; R[i:i + len(s)] += s * r
    if rv: RVL[i:i + len(s)] += s * rv * l; RVR[i:i + len(s)] += s * rv * r

def env(n, a=0.002, d=0.3, curve=4.0):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d * curve / 4)
    return e

def lp(x, fc):  # passa-baixa de 1 polo, vetorizado por blocos via filtro recursivo simples
    a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = 0.0
    # loop em python é lento para sinais longos; usa FFT para sinais grandes
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / (1 + 1j * f / fc), len(x))

def hp(x, fc): return x - lp(x, fc)

def noise(n): return rng.standard_normal(n)

def taiko(vel=1.0, f0=95, size=0.55):
    n = int(SR * size); t = np.arange(n) / SR
    f = 46 + (f0 - 46) * np.exp(-t * 28)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
    skin = lp(noise(n), 1800) * np.exp(-t * 60) * 0.5
    thump = np.sin(2 * np.pi * 52 * t) * np.exp(-t * 5)
    return np.tanh((body * 1.4 + thump * 0.5 + skin) * 1.5) * vel

def metal(vel=1.0, base=180, size=2.2):
    n = int(SR * size); t = np.arange(n) / SR
    ratios = [1, 2.76, 5.40, 8.93, 13.34, 18.64]
    s = sum(np.sin(2 * np.pi * base * r * t + rng.uniform(0, 6)) * np.exp(-t * (2.2 + 1.3 * k)) / (1 + k * 0.5) for k, r in enumerate(ratios))
    click = hp(noise(n), 3000) * np.exp(-t * 90) * 0.6
    return (s * 0.55 + click) * vel

def boom(vel=1.0, size=2.6):
    n = int(SR * size); t = np.arange(n) / SR
    f = 34 + 70 * np.exp(-t * 6)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6)
    return np.tanh(s * 2.2) * vel + lp(noise(n), 400) * np.exp(-t * 4) * 0.35 * vel

def whoosh(size=0.5, up=True, vel=1.0):
    n = int(SR * size); t = np.arange(n) / SR; x = noise(n)
    # varredura de passa-banda por mistura de duas passa-baixas
    k = t / size if up else 1 - t / size
    out = np.zeros(n); blocks = 12; bl = n // blocks
    for b in range(blocks):
        fc = 300 + 7000 * ((b / blocks) if up else (1 - b / blocks)) ** 2
        seg = x[b * bl:(b + 1) * bl]
        out[b * bl:(b + 1) * bl] = hp(lp(seg, fc), 200) if len(seg) > 8 else seg
    e = np.sin(np.pi * np.clip(t / size, 0, 1)) ** 1.5
    return out * e * vel * 1.4

def riser(size=1.0, vel=1.0, f1=180, f2=1800):
    n = int(SR * size); t = np.arange(n) / SR
    f = f1 * (f2 / f1) ** (t / size)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.5 * np.sin(2 * np.pi * np.cumsum(f * 1.005) / SR)
    sub = (t / size) ** 2
    return (s * 0.5 + lp(hp(noise(n), 800), 6000) * 0.4) * sub * vel

def hum(size=1.6, base=110, vel=1.0):
    """Zumbido de energia: serra desafinada + trêmolo que acelera + brilho que sobe."""
    n = int(SR * size); t = np.arange(n) / SR
    s = 0
    for d in (-0.012, 0, 0.012):
        ph = (base * (1 + d) * t) % 1.0
        s = s + (2 * ph - 1)
    s = s / 3; blk = 8; bl = n // blk; s = np.concatenate([lp(s[b * bl:(b + 1) * bl if b < blk - 1 else n], 600 + 3000 * (b / blk)) for b in range(blk)])
    trem = 0.6 + 0.4 * np.sin(2 * np.pi * (6 + 16 * (t / size)) * t)
    zap = hp(noise(n), 2500) * (np.random.default_rng(3).random(n) > 0.9985) * 4
    e = np.minimum(1, t / 0.15) * np.exp(-np.maximum(0, t - size * 0.6) * 3)
    return (s * trem + lp(zap, 8000) * 0.3) * e * vel

def pad(t0, size, notes, vel=0.12):
    n = int(SR * size); t = np.arange(n) / SR; s = 0
    for f in notes:
        for d in (-0.004, 0.004):
            s = s + np.sin(2 * np.pi * f * (1 + d) * t) + 0.3 * np.sin(2 * np.pi * 2 * f * (1 + d) * t)
    e = np.minimum(1, t / 1.2) * np.minimum(1, (size - t) / 0.8)
    return lp(s, 1800) * e * vel / len(notes)

def pluck(f, size=0.25, vel=0.2):
    n = int(SR * size); t = np.arange(n) / SR
    s = np.sign(np.sin(2 * np.pi * f * t)) * 0.5 + np.sin(2 * np.pi * f * t)
    return lp(s, 2400) * np.exp(-t * 14) * vel

# ---------------- arranjo (tempo = quadros / 30) ----------------
beat = 60 / TL["bpm"]
tt = lambda f: f / FPS
cuts = [s["from"] for s in TL["segments"]]
ult_cuts = [s["from"] for s in TL["segments"] if s["clip"].startswith("t4")]
diag_cuts = [s["from"] for s in TL["segments"] if s.get("fx") == "diag"]
punch_cuts = [s["from"] for s in TL["segments"] if s.get("fx") == "punch"]
logo = next(x["from"] for x in TL["titles"] if x["kind"] == "logo")
end = next(x["from"] for x in TL["titles"] if x["kind"] == "end")

A = 55.0  # lá
am = [110.0, 130.81, 164.81]   # Am (A2 C3 E3)
fm = [87.31, 130.81, 174.61]   # F
cm = [65.41, 98.0, 130.81]     # C
gm = [98.0, 123.47, 146.83]    # G
prog = [am, fm, cm, gm]

# camada de graves contínua com crescendo
n = N; t = t_all
level = np.interp(t, [0, 3.0, 4.0, 9, 15, 21, 26, 30], [0.05, 0.2, 0.3, 0.4, 0.5, 0.55, 0.4, 0.3])
bassf = np.zeros(N)
for k in range(int(DUR / (beat * 4)) + 1):
    root = prog[k % 4][0] / 2
    i0 = int(k * beat * 4 * SR); i1 = min(N, int((k + 1) * beat * 4 * SR))
    bassf[i0:i1] = root
ph = np.cumsum(bassf) / SR
bass = (np.sin(2 * np.pi * ph) + 0.35 * np.sin(2 * np.pi * 2 * ph)) * level
L += bass * 0.55; R += bass * 0.55

# pads (acordes a cada 2 compassos ~ 4 s)
for k in range(int(DUR / (beat * 4)) + 1):
    t0 = k * beat * 4
    if t0 >= DUR: break
    add(pad(t0, beat * 4 + 0.6, prog[k % 4], vel=0.16 if t0 < 4 else 0.12), t0, 0, 0.5)

# taiko: densidade por seção
def hit(t0, vel, big=False):
    add(taiko(vel, 110 if not big else 88, 0.9 if big else 0.55), t0, rng.uniform(-0.15, 0.15), 0.25, 0.9)
    if big: add(boom(0.7), t0, 0, 0.35)

for f in range(0, TL["frames"], 15):   # cada batida = 15 quadros
    s = f / FPS; b = f // 15
    if s < logo / FPS:                  # 0-3 s: coração lento
        if b % 4 == 0: hit(s, 0.5)
        if b % 4 == 2 and s > 1.5: hit(s, 0.35)
    elif s < 9:                          # 3-9 s: toda batida + contratempo
        hit(s, 0.8 if b % 2 == 0 else 0.55)
        if b % 2 == 1: hit(s + beat / 2, 0.35)
    elif s < 15:                         # 9-15 s: colcheias
        hit(s, 0.95 if b % 2 == 0 else 0.7); hit(s + beat / 2, 0.5)
        if b % 4 == 3: hit(s + beat * 0.75, 0.45)
    elif s < 21:                         # 15-21 s: clímax, semicolcheias
        hit(s, 1.0); hit(s + beat / 4, 0.4); hit(s + beat / 2, 0.75); hit(s + beat * 0.75, 0.45)
    elif s < 26:                         # 21-26 s: marcha forte
        hit(s, 0.95 if b % 2 == 0 else 0.7); hit(s + beat / 2, 0.5)
    elif s < end / FPS:
        hit(s, 0.8 if b % 2 == 0 else 0.5)

# arpejo de plucks (Am pentatônica) a partir do ato 3
pent = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25]
pat = [0, 2, 4, 2, 5, 4, 2, 3]
for k in range(int(9 / (beat / 2)), int((end / FPS) / (beat / 2))):
    t0 = k * beat / 2
    if t0 >= end / FPS: break
    vel = 0.10 if t0 < 15 else 0.16
    if 21 <= t0 < 26: vel = 0.13
    add(pluck(pent[pat[k % 8]] * (2 if (k // 8) % 2 else 1), 0.25, vel), t0, rng.uniform(-0.5, 0.5), 0.3)

# impactos metálicos + whoosh em cada corte
for f in punch_cuts:
    add(metal(0.5, 150 + rng.uniform(0, 60), 1.6), tt(f), 0, 0.35)
    add(whoosh(0.35, True, 0.5), tt(f) - 0.3, 0, 0.2)
    hit(tt(f), 1.0)
for f in diag_cuts:
    add(whoosh(0.5, True, 0.7), tt(f) - 0.05, 0.2, 0.3)
    add(metal(0.55, 210, 1.8), tt(f) + 0.12, 0.2, 0.4)
for f in cuts:
    if 270 <= f < 450 and f not in punch_cuts: pass
for f in range(270, 450, 15):
    pass
for f in [s["from"] for s in TL["segments"] if 270 <= s["from"] < 450]:
    add(metal(0.6, 170 + rng.uniform(0, 80), 1.8), tt(f), 0, 0.35); hit(tt(f), 1.0)

# ultimates: riser, zumbido de energia e impacto grande
for f in ult_cuts:
    t0 = tt(f)
    add(riser(0.75, 0.7), t0 - 0.75, 0, 0.3)
    add(hum(1.5, 110 + 20 * (ult_cuts.index(f) % 2), 0.6), t0 - 0.15, 0, 0.4)
    add(boom(1.0), t0, 0, 0.45); add(metal(0.9, 130, 2.4), t0, 0, 0.5)
    add(taiko(1.0, 80, 0.9), t0, 0, 0.3)
    add(hp(noise(int(SR * 0.25)), 1500) * np.exp(-np.arange(int(SR * 0.25)) / SR * 14) * 0.5, t0, 0)

# logo
tl = tt(logo)
add(riser(1.4, 0.8, 120, 1400), tl - 1.4, 0, 0.3)
add(boom(1.2), tl, 0, 0.5); add(metal(1.0, 110, 3.0), tl, 0, 0.6); add(taiko(1.0, 70, 1.0), tl, 0, 0.3)
# abertura: zumbido grave
add(hum(3.2, 55, 0.35), 0.0, 0, 0.3)
# pódio e card final
t6 = tt(780)
add(boom(1.3, 3.0), t6, 0, 0.5); add(metal(0.9, 140, 3.0), t6, 0, 0.6)
te = tt(end)
add(riser(0.9, 0.7, 150, 1200), te - 0.9, 0, 0.3)
add(boom(1.5, 3.5), te, 0, 0.6); add(metal(1.0, 98, 3.5), te, 0, 0.7); add(taiko(1.0, 70, 1.2), te, 0, 0.3)
add(pad(te, DUR - te, [110.0, 164.81, 220.0, 261.63], 0.25), te, 0, 0.6)

# reverb: IR sintética (ruído exponencial) por convolução FFT
def reverb(x, size=2.4):
    n = int(SR * size); t = np.arange(n) / SR
    ir = lp(noise(n), 5000) * np.exp(-t * 2.6); ir[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
    m = len(x) + n; X = np.fft.rfft(x, m); H = np.fft.rfft(ir, m)
    return np.fft.irfft(X * H, m)[: len(x)] / np.sqrt(n) * 0.35
L += reverb(RVL); R += reverb(RVR, 2.7)

# fade de entrada/saída, soft clip e normalização
fade = np.minimum(1, t_all / 0.6) * np.minimum(1, (DUR - t_all) / 0.5)
L *= fade; R *= fade
peak = max(np.abs(L).max(), np.abs(R).max())
g = 0.9 / peak
L = np.tanh(L * g * 1.3) / np.tanh(1.3); R = np.tanh(R * g * 1.3) / np.tanh(1.3)
out = np.stack([L, R], 1)
out = (np.clip(out, -1, 1) * 0.89 * 32767).astype(np.int16)
dest = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "remotion", "public", "trailer-audio.wav")
with wave.open(dest, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(out.tobytes())
print("ok", dest, f"{DUR:.1f}s")
