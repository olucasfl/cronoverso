#!/usr/bin/env python3
"""Sons do Optimus Prime: corta/mistura os MP3 enviados e os pacotes Kenney em public/audio/optimus/*.mp3 e anota origem em audio-report.json.

Uso: python3 tools/audio/optimus.py <pasta dos MP3 enviados> <pasta dos pacotes Kenney (com scifi/ e impact/)>
Precisa de ffmpeg e numpy. Tudo sai mono, 44,1 kHz, com o pico normalizado (-1,5 dB; laços -3 dB).
"""
import glob, json, os, subprocess, sys, tempfile
import numpy as np

UP, KEN = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "audio", "optimus")
REPORT = os.path.join(OUT, "..", "audio-report.json")
os.makedirs(OUT, exist_ok=True)
tmp = tempfile.mkdtemp()


def up(name):
    m = glob.glob(os.path.join(UP, f"*{name}*.mp3"))
    assert m, name
    return m[0]


def ken(pack, name):
    return os.path.join(KEN, pack, "Audio", name + ".ogg")


def ff(args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def dur(f):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout)


def peak_gain(wav, target):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", wav, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
    mx = [float(l.split("max_volume:")[1].split("dB")[0]) for l in r.splitlines() if "max_volume" in l][0]
    return target - mx


def finish(name, wav, origem, target=-1.5):
    g = peak_gain(wav, target)
    mp3 = os.path.join(OUT, name + ".mp3")
    ff(["-i", wav, "-af", f"volume={g}dB", "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3])
    d = round(dur(mp3), 2)
    print(f"optimus/{name}: {d}s  ({origem})")
    return {"slot": f"optimus/{name}", "origem": origem, "duracao_s": d, "ganho_db": round(g, 1), "pico_depois_db": target, "bytes": os.path.getsize(mp3)}


def cut(src, a, b, fade_out=0.08, fade_in=0.004, pitch=1.0, extra=""):
    w = os.path.join(tmp, f"c{len(os.listdir(tmp))}.wav")
    f = [f"atrim={a}:{b}", "asetpts=PTS-STARTPTS"]
    if pitch != 1.0: f += [f"asetrate=44100*{pitch}", "aresample=44100"]
    if extra: f.append(extra)
    d = (b - a) / pitch
    f += [f"afade=t=in:d={fade_in}", f"afade=t=out:st={max(0, d - fade_out)}:d={fade_out}"]
    ff(["-i", src, "-ar", "44100", "-ac", "1", "-af", ",".join(f), w])
    return w


def mix(parts):
    """parts = [(arquivo, volume_db, atraso_s)]"""
    w = os.path.join(tmp, f"m{len(os.listdir(tmp))}.wav")
    ins, fl = [], []
    for i, (f, db, dl) in enumerate(parts):
        ins += ["-i", f]
        fl.append(f"[{i}:a]aformat=sample_rates=44100:channel_layouts=mono,volume={db}dB,adelay={int(dl * 1000)}[a{i}]")
    fl.append("".join(f"[a{i}]" for i in range(len(parts))) + f"amix=inputs={len(parts)}:normalize=0")
    ff([*ins, "-filter_complex", ";".join(fl), w])
    return w


rep = []
truck, swo5, tr3, swo4, trs, walker = up("vintage-truck-driving"), up("swoosh-5"), up("transformation-3"), up("swoosh-4"), up("transformers-sound"), up("3-legged-robot-walker")

# ---- os 6 enviados ----
# motor do caminhão: laço sem emenda (o fim de cruza com o começo)
w = os.path.join(tmp, "truck.wav")
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", truck, "-ac", "1", "-ar", "44100", "-f", "f32le", "-"], capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32)
n, xf = len(x), int(44100 * 0.28)
body, head = x[int(44100 * 0.3):], x[:int(44100 * 0.3)]
ramp = np.linspace(0, 1, xf, dtype=np.float32)
loop = np.concatenate([body[:-xf], body[-xf:] * (1 - ramp) + head[:xf] * ramp, head[xf:]])  # o fim termina onde o começo (0,3 s) continua
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", "44100", "-ac", "1", "-i", "-", w], input=loop.tobytes(), check=True)
rep.append(finish("truck_loop", w, "spinopel vintage-truck-driving, emendado em laço (crossfade 0,28 s; o fim termina onde o começo continua)", -3))
rep.append(finish("truck_start", cut(trs, 0, 1.2, 0.3), "freesound_community transformers-sound 0–1,2 s (Atropelar: vira caminhão)"))
rep.append(finish("weapon_switch", cut(trs, 0, 0.42, 0.1, pitch=1.3), "freesound_community transformers-sound 0–0,42 s, mais agudo (trocar arma)"))
rep.append(finish("transform_back", cut(tr3, 1.0, 2.05, 0.35), "freesound_community transformation-3 1,0–2,05 s (volta a robô)"))
rep.append(finish("transform_ult", cut(tr3, 0, 2.68, 0.4), "freesound_community transformation-3 inteiro (Ultimate: transformação longa)"))
rep.append(finish("axe_swing", cut(swo5, 0.12, 1.05, 0.2), "freesound_community swoosh-5 0,12–1,05 s (machado, golpe pesado)"))
rep.append(finish("dodge", cut(swo4, 0.28, 0.95, 0.15), "freesound_community swoosh-4 0,28–0,95 s (rolamento)"))

# passos: os 4 maiores picos do andador de 3 pernas, com no mínimo 0,7 s entre eles
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", walker, "-ac", "1", "-ar", "22050", "-f", "f32le", "-"], capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32)
env = np.sqrt(np.convolve(x ** 2, np.ones(220) / 220, "same"))
idx, used = [], []
for i in np.argsort(env)[::-1]:
    if env[i] < env.max() * 0.3 or len(idx) == 4: break
    if all(abs(i - u) > 22050 * 0.7 for u in used): used.append(i); idx.append(i)
for n, i in enumerate(sorted(used), 1):
    t = i / 22050
    rep.append(finish(f"step_{n}", cut(walker, max(0, t - 0.05), t + 0.4, 0.2), f"freesound_community 3-legged-robot-walker {t:.1f} s (passo pesado {n})"))

# ---- complementos dos pacotes Kenney ----
rep.append(finish("ion_shot", mix([(cut(ken("scifi", "laserLarge_000"), 0, 0.6, 0.15, pitch=0.85), 0, 0), (cut(ken("impact", "impactPlate_light_001"), 0, 0.3, 0.1), -8, 0)]), "Kenney sci-fi laserLarge_000 (mais grave) + impact impactPlate_light_001 (canhão de íons)"))
rep.append(finish("cannon", mix([(cut(ken("scifi", "laserLarge_004"), 0, 0.7, 0.2, pitch=0.6), 0, 0), (cut(ken("scifi", "lowFrequency_explosion_000"), 0, 1.0, 0.4), -6, 0.05)]), "Kenney sci-fi laserLarge_004 (bem grave) + lowFrequency_explosion_000 (tiro carregado)"))
rep.append(finish("ram_hit", mix([(cut(ken("impact", "impactMetal_heavy_001"), 0, 0.36, 0.1), 0, 0), (cut(ken("impact", "impactPunch_heavy_002"), 0, 0.45, 0.15), -3, 0)]), "Kenney impact impactMetal_heavy_001 + impactPunch_heavy_002 (atropelamento)"))
rep.append(finish("axe_hit", mix([(cut(ken("impact", "impactPlate_heavy_002"), 0, 0.49, 0.15), 0, 0), (cut(ken("impact", "impactMetal_medium_001"), 0, 0.4, 0.1), -4, 0.02)]), "Kenney impact impactPlate_heavy_002 + impactMetal_medium_001 (machado acerta)"))
rep.append(finish("slam", mix([(cut(ken("impact", "impactPlate_heavy_003"), 0, 0.5, 0.15), 0, 0), (cut(ken("scifi", "lowFrequency_explosion_000"), 0, 1.0, 0.4), -4, 0), (cut(ken("impact", "impactMetal_heavy_002"), 0, 0.36, 0.1), -3, 0.03)]), "Kenney impactPlate_heavy_003 + lowFrequency_explosion_000 + impactMetal_heavy_002 (pancada do machado no chão)"))
rep.append(finish("ram_rev", cut(ken("scifi", "thrusterFire_001"), 0.1, 1.0, 0.35), "Kenney sci-fi thrusterFire_001 0,1–1,0 s (motor acelera na investida)"))

# anota no relatório (substitui entradas antigas do mesmo slot)
r = json.load(open(REPORT))
r = [e for e in r if not e["slot"].startswith("optimus/")] + rep
json.dump(r, open(REPORT, "w"), indent=1, ensure_ascii=False)
print("ok,", len(rep), "arquivos")
