"""Builds sounds/fuse.pack, Last Fuse's recorded sounds, from downloaded recordings.  python art/fuse_sounds.py SOURCES

Every source is CC0 (no rights reserved), from opengameart.org:
  the-free-firearm-sound-library (Still North Media): AK-47, AR-15/M4, Benelli Nova, Walther PPQ, 1911, Carl Gustav M45, Mosin Nagant
  gun-reload-sounds, gun-reload-sound-effects, handgun-reload-sound-effect, dynamite-sound-effect,
  muffled-distant-explosion, fantozzis-footsteps-grasssand-stone, 100-cc0-sfx
SOURCES holds lib/x/Prepared SFX Library, rel/*.wav, etc/*.wav and dec/*.raw (32 kHz mono, decoded from the .ogg files).
The pack: 4 bytes (little-endian) length of a JSON list {name: [start, samples]}, the JSON, then 8-bit mu-law at 32 kHz.
"""
import audioop
import json
import math
import os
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
out["buy"] = shape(dec("zcc"), 1, .6, .3)
dyn, far = load(os.path.join(SRC, "etc", "dyn.wav")), load(os.path.join(SRC, "etc", "far.wav"))
bang = shape(cut(dyn, 1.62, 2.4), 2.2, .95, .6, .8)
rumble = shape(low(far[:int(3.4 * RATE)], 700), 1.6, .95, .6, .8)
out["boom"] = shape(add((bang, 0, 1), (rumble[:int(1.8 * RATE)], .01, .4)), 1.25, .97, .5)
out["blast"] = shape(add((pitch(bang, .72), 0, 1), (rumble, .02, .8)), 1.4, .98, .5)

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
