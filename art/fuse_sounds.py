"""Builds sounds/fuse.pack, Last Fuse's recorded sounds, from downloaded recordings.  python art/fuse_sounds.py SOURCES

Every source is CC0 (no rights reserved), from opengameart.org:
  the-free-firearm-sound-library (Still North Media): AK-47, AR-15/M4, Benelli Nova, Walther PPQ, 1911, Carl Gustav M45, Mosin Nagant
  gun-reload-sounds, gun-reload-sound-effects, handgun-reload-sound-effect, dynamite-sound-effect,
  muffled-distant-explosion, fantozzis-footsteps-grasssand-stone, 100-cc0-sfx,
  50-rpg-sound-effects and interface-sounds (Kenney, www.kenney.nl)
SOURCES holds lib/x/Prepared SFX Library, rel/*.wav, etc/*.wav, dec/*.raw and dec2/*.raw (32 kHz mono, decoded from the
.ogg files; in dec2 r_ is the RPG pack, i_ the interface pack, e_ 100-cc0-sfx). The bomb's electronics are made here.
The pack: 4 bytes (little-endian) length of a JSON list {name: [start, samples]}, the JSON, then 8-bit mu-law at 32 kHz.
"""
import audioop
import json
import math
import os
import random
import struct
import sys
import wave

SRC, RATE = sys.argv[1], 32000
LIB = os.path.join(SRC, "lib", "x", "Prepared SFX Library")


def load(path):
    if path.endswith(".raw"):
        d = open(path, "rb").read()
    else:
        w = wave.open(path)
        sw, ch, r = w.getsampwidth(), w.getnchannels(), w.getframerate()
        d = audioop.lin2lin(w.readframes(w.getnframes()), sw, 2)
        if ch == 2:
            d = audioop.tomono(d, 2, .5, .5)
        d, _ = audioop.ratecv(d, 2, 1, r, RATE, None)
    return [v / 32768 for v in struct.unpack("<%dh" % (len(d) // 2), d)]


def cut(x, at, length, find=True):
    """`length` seconds from the bang nearest `at`, starting 3 ms before it."""
    a = int(at * RATE)
    if find:
        near = x[max(0, a - 1600):a + 2600]
        top = max(abs(v) for v in near)
        a = max(0, max(0, a - 1600) + next(i for i, v in enumerate(near) if abs(v) > top * .25) - 96)
    return x[a:a + int(length * RATE)]


def pitch(x, k):
    n = int(len(x) / k) - 1
    return [x[int(i * k)] * (1 - i * k % 1) + x[int(i * k) + 1] * (i * k % 1) for i in range(n - 1)]


def low(x, hz):
    k, y, o = 1 - math.exp(-2 * math.pi * hz / RATE), 0, []
    for v in x:
        y += (v - y) * k
        o.append(y)
    return o


def shape(x, drive=1.0, peak=.95, fade=.35, bass=0):
    """Louder body (soft clipping), a touch more low end, a fade at the end, and an even level."""
    top = max(abs(v) for v in x) or 1
    x = [v / top for v in x]
    if bass:
        x = [v + bass * b for v, b in zip(x, low(low(x, 170), 170))]
    if drive > 1:
        x = [math.tanh(v * drive) for v in x]
    n, f = len(x), int(len(x) * fade)
    x = [v * (1 if i < n - f else ((n - i) / f) ** 2) for i, v in enumerate(x)]
    top = max(abs(v) for v in x) or 1
    return [v / top * peak for v in x]


def add(*parts):
    """Lays sounds over each other: (samples, start in seconds, volume)."""
    n = max(int(t * RATE) + len(x) for x, t, _ in parts)
    o = [0.0] * n
    for x, t, k in parts:
        a = int(t * RATE)
        for i, v in enumerate(x):
            o[a + i] += v * k
    return o


out = {}
lib = lambda p: load(os.path.join(LIB, p))
rel = lambda p: load(os.path.join(SRC, "rel", p + ".wav"))
dec = lambda p: load(os.path.join(SRC, "dec", p + ".raw"))


def gun(name, near, times, far, far_at, length, drive, bass, tune=1.0):
    x = lib(near)
    for i, t in enumerate(times):
        out[f"{name}{i}"] = shape(pitch(cut(x, t, length * tune), tune) if tune != 1 else cut(x, t, length), drive, .95, .5, bass)
    y = cut(lib(far), far_at, 1.5)
    out[f"{name}far"] = shape(low(pitch(y, tune) if tune != 1 else y, 2600), 2.2, .9, .6, .5)


gun("ak47", "AK-47/C_28P.wav", (.6, 3.24, 6.02), "AK-47/C_31P.wav", .34, .8, 4.5, 1.6)
gun("m4a1", "AR-15/D_32P.wav", (.7, 5.64), "AR-15/D_24P.wav", .54, .75, 4, 1.1)
gun("mp5", "Carl Gustav M45/G_31P.wav", (.3, 3.5, 6.72), "Carl Gustav M45/G_20P.wav", .34, .55, 3.5, .9, 1.06)
gun("nova", "Nova/O_21P.wav", (.42, 3.46), "Nova/O_17P.wav", .68, 1.2, 5.5, 2.2)
gun("awp", "Mosin Nagant/M_21P.wav", (1.02, 5.0), "Mosin Nagant/M_26P.wav", 1.12, 1.9, 6.5, 2.4, .9)
gun("glock", "Walther PPQ/X_39P.wav", (1.4, 6.44, 10.66), "Walther PPQ/X_31P.wav", 1.08, .55, 3.5, .9)
gun("deagle", "1911/A_42P.wav", (.94, 5.0), "1911/A_34P.wav", 1.54, .95, 5.5, 2.2, .86)

out["reloadlong"] = shape(rel("assaultriflereload1_0"), 1.3, .8, .1)
out["reloadpistol"] = shape(rel("gunreload1"), 1.3, .8, .1)
pump = shape(rel("shotguncock_0"), 1.2, .8, .15)
out["pump"] = pump
out["shell"] = shape(rel("singlebullet1"), 1.2, .7, .2)
out["bolt"] = shape(pitch(rel("shotguncock_0"), .82), 1.2, .75, .15)
out["draw"] = shape(rel("clipload2"), 1, .6, .3)
out["dry"] = shape(dec("zay"), 1, .5, .3)
for i, k in enumerate("ghijkl"):
    out[f"step{i}"] = shape(low(dec("za" + k), 3400), 1.6, .8, .3, .6)
out["land"] = shape(low(add((dec("zag"), 0, 1), (dec("zaj"), .025, 1)), 1500), 2, .85, .4, 1.2)
out["gundrop"] = shape(add((dec("zaw"), 0, .8), (low(dec("zce"), 1400), 0, 1), (dec("zan"), .13, .35)), 1.3, .8, .3)
out["bounce"] = shape(dec("zan"), 1, .7, .3)
dyn, far = load(os.path.join(SRC, "etc", "dyn.wav")), load(os.path.join(SRC, "etc", "far.wav"))
bang = shape(cut(dyn, 1.62, 2.4), 2.2, .95, .6, .8)
rumble = shape(low(far[:int(3.4 * RATE)], 700), 1.6, .95, .6, .8)
out["boom"] = shape(add((bang, 0, 1), (rumble[:int(1.8 * RATE)], .01, .4)), 1.25, .97, .5)
out["blast"] = shape(add((pitch(bang, .72), 0, 1), (rumble, .02, .8)), 1.4, .98, .5)

# ---------- the newer guns ----------
gun("galil", "AK-47/C_27P.wav", (.26, 5.74), "AK-47/C_29P.wav", 1.06, .75, 4, 1.2, 1.07)
gun("mac10", "Model 12/K_17P.wav", (.9, 7.04), "Model 12/K_22P.wav", .84, .45, 4, 1.0, 1.04)
gun("xm", "Mossberg/N_26P.wav", (.78, 4.56), "Mossberg/N_30P.wav", 1.68, .95, 5, 2.0, 1.03)
gun("ssg", "Tikka/W_24P.wav", (.74, 5.36), "Tikka/W_29P.wav", .56, 1.4, 6, 1.7)
gun("lmg", "AK-47/C_34P.wav", (.74, 5.16, 9.1), "AK-47/C_34P.wav", 13.56, .7, 5, 2.4, .9)
# silenced: the bang mostly taken away, the slide moving left in
for i, t in enumerate((.42, 4.8)):
    x = cut(lib("Bersa/F_41P.wav"), t, .34)
    out[f"usp{i}"] = shape(add((shape(low(low(x, 1100), 1500), 2.2, .9, .8, .6), 0, 1), (low(dec("zay"), 5000)[640:3400], .035, .22)), 1.1, .8, .5)
out["uspfar"] = shape(low(out["usp0"], 700), 1.2, .6, .6)


# ---------- hands, cloth and tools ----------
def two(n):
    return load(os.path.join(SRC, "dec2", n + ".raw"))


def trim(x, a, b):
    return x[int(a * RATE):int(b * RATE)]


out["cloth0"] = shape(low(trim(two("r_clothbelt"), .04, .62), 5200), 1.1, .7, .3)
out["cloth1"] = shape(low(trim(two("r_cloth1"), .08, .5), 5200), 1.1, .7, .3)
out["cloth2"] = shape(low(trim(two("r_handlesmallleather"), .05, .3), 5200), 1.1, .7, .3)
out["strap"] = shape(low(add((trim(two("r_clothbelt2"), .05, .5), 0, 1), (trim(two("r_dropleather"), .01, .3), .2, 1.2)), 4200), 1.2, .8, .3)
out["helm"] = shape(low(add((trim(two("r_dropleather"), .01, .3), 0, 1), (dec("zao"), .1, .7)), 3400), 1.3, .8, .3)
out["latch"] = shape(low(trim(two("r_metallatch"), .03, .2), 4200), 1.2, .8, .4)
for i, (n, a, b) in enumerate((("e_tools_04", .02, .3), ("r_metalclick", .08, .32), ("e_tools_01", .04, .3))):
    out[f"tool{i}"] = shape(low(low(trim(two(n), a, b), 5200), 5200), 1.2, .75, .4)
out["snip"] = shape(add((low(trim(two("r_knifeslice"), .08, .2), 5000), 0, .6), (low(dec("zay")[800:4000], 5000), .07, 1)), 1.3, .85, .3)
out["put"] = shape(low(add((trim(two("r_bookplace1"), .02, .24), 0, 1), (dec("zao"), .012, .5)), 2600), 1.5, .85, .4, .5)
for i, n in enumerate(("r_knifeslice", "r_knifeslice2")):
    x = low(trim(two(n), .02, .34), 3800)
    out[f"swing{i}"] = shape([v * min(1, j / 900) for j, v in enumerate(x)], 1.1, .7, .5)
out["stab"] = shape(add((low(trim(two("r_chop"), .04, .2), 1700), 0, 1), (low(trim(two("r_cloth1"), .08, .3), 2600), .01, .5)), 1.7, .9, .4, .7)
out["knife"] = shape(low(trim(two("r_drawknife3"), .05, .36), 4600), 1.1, .6, .4)
# steps on other ground: wood and snow
for i, n in enumerate((0, 1, 3, 8)):
    out[f"wstep{i}"] = shape(low(trim(two(f"r_footstep0{n}"), .01, .2), 2600), 1.6, .8, .4, .5)
for i, k in enumerate("abde"):
    out[f"sstep{i}"] = shape(low(trim(dec("za" + k), .01, .28), 3000), 1.3, .75, .4, .4)
random.seed(4)
grit = [random.uniform(-1, 1) * math.sin(math.pi * min(1, i / (.62 * RATE))) ** .6 * (.6 + .4 * random.random()) for i in range(int(.62 * RATE))]
out["slide"] = shape(add((low(low(grit, 900), 1500), 0, 1), (low(trim(two("r_clothbelt"), .04, .62), 2600), 0, .25)), 1.2, .75, .35)


# ---------- the bomb, and small sounds for hits and buttons ----------
def note(hz, length, buzz=.35, up=.002, die=6.0, bend=0.0):
    """An electronic beep through a small speaker: a few harmonics, a soft start and a quick end."""
    o, ph = [], 0.0
    for i in range(int(length * RATE)):
        t = i / RATE
        ph += 2 * math.pi * hz * (1 + bend * t / length) / RATE
        v = math.sin(ph) + buzz * math.sin(3 * ph) / 2 + buzz * math.sin(2 * ph) / 3
        o.append(v * min(1, t / up) * math.exp(-die * t / length) * min(1, (length - t) / .006))
    return o


def tick(length, hz, die=5.0):
    x = low([random.uniform(-1, 1) for _ in range(int(length * RATE))], hz)
    return [v * math.exp(-die * i / len(x)) for i, v in enumerate(x)]


click = low(two("i_select_002"), 4000)
for i, hz in enumerate((1180, 1320, 1050, 1400)):   # the keypad: a button going down and its beep
    out[f"key{i}"] = shape(add((click, 0, .55), (note(hz, .075, .5, .003, 2.2), .012, .75)), 1.1, .8, .1)
out["armed"] = shape(add((note(990, .09, .5, .003, 1.5), 0, .8), (note(1480, .34, .45, .003, 3), .12, .9), (low(tick(.03, 3000), 3000), .1, .4)), 1.1, .85, .2)
out["beep"] = shape(add((note(1560, .11, .55, .002, 2.6), 0, 1), (note(780, .11, .2, .002, 3), 0, .35)), 1.3, .9, .15)
hum = [math.sin(2 * math.pi * (70 + 55 * (i / RATE / 1.7) ** 2) * i / RATE) * (.55 + .45 * math.sin(2 * math.pi * 9 * i / RATE)) * min(1, i / RATE / .25) for i in range(int(1.7 * RATE))]
out["ten"] = shape(add((low(hum, 1200), 0, 1), (note(520, .5, .5, .02, 2, .5), .0, .35), (note(780, .8, .5, .02, 2, .6), .55, .4)), 1.4, .8, .3)
out["off"] = shape(add((low(dec("zay")[800:4000], 4000), 0, .9), (note(1320, .1, .4, .003, 2), .1, .6), (note(990, .1, .4, .003, 2), .23, .6), (note(660, .42, .4, .003, 3, -.35), .36, .75)), 1.1, .85, .2)
pot = trim(two("r_metalpot2"), .1, .42)
out["dink"] = shape(add((pitch(pot, 1.9), 0, .8), (tick(.018, 4500), 0, .8), (note(2350, .13, .1, .001, 6), 0, .35)), 1.2, .85, .5)
for i in range(3):
    out[f"thud{i}"] = shape(add((tick(.05, 1500 + 160 * i, 4), 0, 1), (note(235 - 18 * i, .05, .2, .001, 4), 0, .5)), 1.4, .85, .3)
out["kill"] = shape(add((note(150, .12, .3, .001, 5, -.5), 0, 1), (tick(.03, 3200), 0, .5), (note(1175, .3, .12, .002, 5.5), .035, .32), (note(1760, .34, .08, .002, 5.5), .085, .24)), 1.2, .9, .3)
crack = [random.uniform(-1, 1) * math.exp(-i / 70) for i in range(500)]
whiz = low([random.uniform(-1, 1) * math.sin(math.pi * i / 6400) ** 2 for i in range(6400)], 2600)
for i, k in enumerate((1, 1.16, .9)):
    out[f"whiz{i}"] = shape(add((pitch(crack, k), 0, 1), (pitch(whiz, k), .006, .55)), 1.2, .8, .4)
out["ui"] = shape(low(two("i_select_002"), 3200), 1, .6, .3)
out["no"] = shape(low(two("i_error_008"), 900), 1, .6, .3)
out["low"] = shape(low(dec("zay")[800:3000], 4200), 1, .5, .3)

head, body = {}, b""
for k, x in out.items():
    pcm = struct.pack("<%dh" % len(x), *(int(max(-1, min(1, v)) * 32767) for v in x))
    head[k] = [len(body), len(x)]
    body += audioop.lin2ulaw(pcm, 2)
    rms = audioop.rms(pcm[:int(.15 * RATE) * 2], 2) / 32768
    print("%-13s %.2fs  loudness of the first 150 ms %.2f" % (k, len(x) / RATE, rms))
h = json.dumps(head, separators=(",", ":")).encode()
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sounds", "fuse.pack")
open(p, "wb").write(struct.pack("<I", len(h)) + h + body)
print("size", os.path.getsize(p))
