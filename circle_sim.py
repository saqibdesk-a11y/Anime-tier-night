"""Circle Royale's game rules, run on the server (a line-by-line port of the original JavaScript game).

Every fighter is driven by its `input` dict. Bots fill it in bot_think(); people fill it from the
controls their phone sends (circle_game.py). update(g, dt) moves the whole arena one step forward.
pack_static / pack_loot / pack_snap turn the arena into the small JSON pictures the page draws.
Plain Python, no dependencies.
"""
import math
import random
from collections import deque

RADIUS = 18
SPEED = 240
MAX_HP = 100

WEAPONS = {
    "fists":   {"name": "Fists", "melee": True, "dmg": 12, "rate": 2.4, "reach": 30, "knock": 140, "tier": 0},
    "glove":   {"name": "Boxing Glove", "melee": True, "dmg": 22, "rate": 1.5, "reach": 44, "knock": 620, "tier": 1},
    "katana":  {"name": "Katana", "melee": True, "dmg": 24, "rate": 1.4, "reach": 58, "dash": 560, "knock": 180, "tier": 2},
    "hammer":  {"name": "Big Hammer", "melee": True, "dmg": 42, "rate": .8, "windup": .35, "aoe": 78, "knock": 700, "tier": 2},
    "saws":    {"name": "Saw Orbit", "melee": True, "dmg": 9, "orbit": 52, "knock": 260, "tier": 3},
    "popper":  {"name": "Popper", "dmg": 17, "rate": 3.5, "speed": 900, "range": 620, "spread": .05, "mag": 12, "reload": 1.1, "len": 16, "pref": 300, "shot": "line", "tier": 1},
    "buzz":    {"name": "Buzz SMG", "dmg": 8, "rate": 12, "speed": 950, "range": 520, "spread": .14, "mag": 32, "reload": 1.6, "len": 22, "pref": 220, "shot": "line", "tier": 2},
    "boom":    {"name": "Boomstick", "dmg": 9, "rate": 1.2, "speed": 820, "range": 330, "spread": .3, "mag": 6, "reload": 2, "pellets": 7, "len": 26, "pref": 120, "shot": "pellet", "tier": 2},
    "ranger":  {"name": "Ranger", "dmg": 18, "rate": 6.5, "speed": 1200, "range": 820, "spread": .04, "mag": 25, "reload": 1.8, "len": 30, "pref": 380, "shot": "line", "tier": 3},
    "bouncer": {"name": "Bouncer", "dmg": 20, "rate": 2.6, "speed": 620, "range": 1100, "spread": .06, "mag": 8, "reload": 1.6, "len": 20, "pref": 260, "shot": "ball", "bounces": 3, "tier": 2},
    "rail":    {"name": "Railgun", "dmg": 70, "rate": .7, "speed": 2600, "range": 1500, "spread": 0, "mag": 3, "reload": 2.4, "len": 42, "pref": 620, "shot": "beam", "pierce": True, "tier": 3},
    "thumper": {"name": "Thumper", "dmg": 60, "rate": .6, "speed": 560, "range": 900, "spread": .02, "mag": 2, "reload": 2.6, "len": 34, "pref": 340, "shot": "rocket", "splash": 85, "tier": 3},
}
WK = list(WEAPONS)  # same order as the page's WEAPONS, so indexes match
HEAL = {
    "bandage": {"name": "Bandage", "time": 1.6, "hp": 20, "max": 6, "color": "#f1d6b8"},
    "medkit":  {"name": "Medkit", "time": 3.5, "hp": 60, "max": 3, "color": "#ff6b6b"},
    "shield":  {"name": "Shield", "time": 2.6, "sh": 50, "max": 3, "color": "#4dabf7"},
}
HK = list(HEAL)
SHOTS = ["line", "pellet", "ball", "rocket", "beam"]
ZST = ["wait", "shrink", "final"]
MODES = {
    "guns": {"loot": [("popper", 28), ("buzz", 22), ("boom", 18), ("ranger", 14), ("bouncer", 12), ("rail", 6), ("thumper", 5)], "weapons": 55, "ammo": 40},
    "melee": {"loot": [("glove", 34), ("katana", 26), ("hammer", 22), ("saws", 18)], "weapons": 50, "ammo": 0},
}
HEAL_LOOT = {"bandage": 30, "medkit": 12, "shield": 14}
PERF = (.42, .6)
ZONE = [{"wait": 18, "shrink": 14, "r": 1150, "dps": 3}, {"wait": 16, "shrink": 13, "r": 720, "dps": 6},
        {"wait": 14, "shrink": 11, "r": 420, "dps": 10}, {"wait": 12, "shrink": 10, "r": 200, "dps": 16},
        {"wait": 10, "shrink": 12, "r": 0, "dps": 28}]
NAMES = ["Blip", "Dot", "Orbit", "Pebble", "Zed", "Nova", "Bean", "Comet", "Pixel", "Rolo", "Moxie", "Taro", "Fizz", "Kiwi", "Juno", "Wasabi"]
COLORS = ["#ff6b6b", "#ffa94d", "#ffd43b", "#69db7c", "#38d9a9", "#4dabf7", "#748ffc", "#da77f2", "#f783ac", "#ff8787", "#63e6be", "#a9e34b", "#ffc078", "#91a7ff"]
BOT_FLAGS = ["PK", "IN", "BD", "TR", "SA", "AE", "EG", "NG", "ID", "CN", "JP", "BR", "AR", "MX", "CA", "US", "GB", "DE", "FR", "IT", "ES",
             "KR", "PH", "MY", "VN", "TH", "IR", "IQ", "MA", "DZ", "KE", "ZA", "GH", "ET", "RU", "UA", "PL", "NL", "SE", "NO", "PT", "GR",
             "AU", "NZ", "CO", "CL", "PE", "NP", "LK", "AF", "QA", "KW", "JO", "SG", "IE", "CH", "BE", "AT", "FI", "DK"]
FISTS = {"t": "fists"}
PI2 = math.pi * 2


def rand(a, b):
    return a + random.random() * (b - a)


def clamp(v, a, b):
    return a if v < a else b if v > b else v


def lerp(a, b, k):
    return a + (b - a) * k


def d2(ax, ay, bx, by):
    x, y = ax - bx, ay - by
    return x * x + y * y


def pick_weighted(table):
    s = sum(w for _, w in table)
    r = random.random() * s
    for k, w in table:
        r -= w
        if r < 0:
            return k
    return table[0][0]


def new_inst(t):
    W = WEAPONS[t]
    return {"t": t} if W.get("melee") else {"t": t, "mag": W["mag"], "res": W["mag"] * 2}


def wep(f):
    return f.slots[f.cur] or FISTS


def melee_reach(t):
    W, R = WEAPONS[t], RADIUS
    if t == "katana":
        return R * 2 + W["reach"] + 60
    if t == "hammer":
        return 40 + W["aoe"]
    if t == "saws":
        return W["orbit"] * 1.35 + R
    return R * 2 + W["reach"]


class Game:
    pass


class Fighter:
    __slots__ = ("id", "x", "y", "angle", "hp", "shield", "slots", "cur", "items", "reloadT", "reloadDur", "perfTried", "cool",
                 "windT", "dashT", "katHit", "kx", "ky", "heal", "sawA", "sawR", "sawCd", "alive", "pid", "name", "color", "flag",
                 "kills", "hit", "place", "ack", "ackT", "lag", "ownLag", "killedBy", "input", "ai")


class Bullet:
    __slots__ = ("x", "y", "vx", "vy", "left", "dmg", "owner", "wk", "shot", "bounces", "pierce", "hitSet", "splash", "r", "selfOk", "id", "lag")


def add_fx(g, e):
    e["id"] = g.fxn
    g.fxn += 1
    g.fx.append(e)


MAX_REWIND = .4  # seconds a shot may look back, so a very slow connection can't hit someone long gone


def targets(g, by, lag):
    """Everyone `by` could hit, as (fighter, x, y), where they stood `lag` seconds ago.
    A player sees the others a moment late; checking their shots against that same moment means
    what looked like a hit on their screen is a hit. Bots have no lag."""
    back = min(lag, MAX_REWIND) / g.dt if lag > 0 else 0.0
    k = int(back)
    if back <= 0 or not g.hist:
        return [(o, o.x, o.y) for o in g.fighters if o.alive]
    mix, n = back - k, len(g.hist)
    new = g.hist[-k] if 0 < k <= n else g.hist[0] if k > n else None
    old = g.hist[-(k + 1)] if k + 1 <= n else g.hist[0]
    out = []
    for i, o in enumerate(g.fighters):
        if not o.alive:
            continue
        if o is by:
            out.append((o, o.x, o.y))
            continue
        ax, ay = new[i] if new else (o.x, o.y)
        bx, by_ = old[i]
        out.append((o, ax + (bx - ax) * mix, ay + (by_ - ay) * mix))
    return out


def new_game(mode, humans, bots):
    """humans = [{pid, name, flag}], bots = how many. The arena grows with the number of fighters."""
    n = len(humans) + bots
    g = Game()
    g.W = round(clamp(1300 + 75 * n, 1300, 2500))
    g.zk = g.W / 2400
    W, R, M, k2 = g.W, RADIUS, MODES.get(mode) or MODES["guns"], g.zk * g.zk
    g.t, g.mode, g.fighters, g.bullets, g.loot, g.rocks, g.feed, g.fx = 0.0, mode, [], [], [], [], [], []
    g.over, g.overT, g.result, g.nid, g.fxn, g.feedn = False, 0.0, None, 1, 1, 1
    g.lootv, g.bid, g.dt, g.hist = 0, 1, 1 / 20, deque(maxlen=12)  # hist: where everyone stood in the last few steps
    g.gid = "%07x" % random.getrandbits(28)
    for _ in range(round(38 * k2)):
        r = rand(30, 85)
        g.rocks.append({"x": rand(r + 60, W - r - 60), "y": rand(r + 60, W - r - 60), "r": r})

    def free(x, y, p):
        return all(d2(x, y, k["x"], k["y"]) > (k["r"] + p) ** 2 for k in g.rocks)

    def spot(p):
        for _ in range(300):
            x, y = rand(80, W - 80), rand(80, W - 80)
            if free(x, y, p):
                return x, y
        return W / 2, W / 2

    starts, gap = [], 320 * g.zk
    for _ in range(n):
        s = None
        for _ in range(80):
            s = spot(R + 12)
            if all(d2(s[0], s[1], q[0], q[1]) > gap * gap for q in starts):
                break
        starts.append(s)
    random.shuffle(starts)
    for i, h in enumerate(humans):
        g.fighters.append(make_fighter(g, starts[i], h["pid"], h["name"], COLORS[i % len(COLORS)], h.get("flag") or ""))
    names = NAMES[:]
    random.shuffle(names)
    for i in range(bots):
        g.fighters.append(make_fighter(g, starts[len(humans) + i], None, names[i % len(names)],
                                       COLORS[(i + len(humans)) % len(COLORS)], random.choice(BOT_FLAGS)))

    def add(l):
        x, y = spot(22)
        l.update(id=g.nid, x=x, y=y)
        g.nid += 1
        g.loot.append(l)

    def scale(v):
        return max(round(v * k2), round(v * n / 15))

    for _ in range(scale(M["weapons"])):
        add({"kind": "weapon", "inst": new_inst(pick_weighted(M["loot"]))})
    for _ in range(scale(M["ammo"])):
        add({"kind": "ammo"})
    for it, cnt in HEAL_LOOT.items():
        for _ in range(scale(cnt)):
            add({"kind": "heal", "it": it})
    g.zone = {"x": W / 2, "y": W / 2, "r": 1750 * g.zk, "phase": 0, "state": "wait", "timer": 0.0, "dps": 2}
    set_next_zone(g)
    return g


def make_fighter(g, s, pid, name, color, flag):
    f = Fighter()
    f.id = g.nid
    g.nid += 1
    f.x, f.y = s
    f.angle = rand(0, 6.28)
    f.hp, f.shield, f.slots, f.cur = float(MAX_HP), 0.0, [None, None], 0
    f.items = {"bandage": 0, "medkit": 0, "shield": 0}
    f.reloadT, f.reloadDur, f.perfTried, f.cool, f.windT, f.dashT = 0.0, 1.0, False, 0.0, 0.0, 0.0
    f.katHit, f.kx, f.ky, f.heal, f.sawA, f.sawR, f.sawCd = None, 0.0, 0.0, None, rand(0, 6), 52.0, {}
    f.alive, f.pid, f.name, f.color, f.flag = True, pid, name, color, flag
    f.kills, f.hit, f.place, f.ack, f.killedBy = 0, 0.0, 0, 0, None
    f.ackT, f.lag, f.ownLag = 0.0, 0.0, 0.0
    f.input = {"mx": 0.0, "my": 0.0, "ax": 0.0, "ay": 0.0, "fire": False, "pickup": False, "pickupId": None,
               "reload": False, "heal": False, "switchTo": None}
    f.ai = None if pid else {"thinkT": 0.0, "target": None, "threat": None, "spot": 0.0, "react": rand(.45, .9),
                             "aimErr": rand(.1, .24), "errPh": rand(0, 6), "strafe": 1 if random.random() < .5 else -1,
                             "strafeT": 0.0, "wander": None, "wanderT": 0.0, "lootGoal": None, "td": 0.0, "tdx": 0.0, "tdy": 0.0}
    return f


def set_next_zone(g):
    z = g.zone
    if z["phase"] >= len(ZONE):
        return
    p = ZONE[z["phase"]]
    pr = p["r"] * g.zk
    z["fx"], z["fy"], z["fr"], z["tr"] = z["x"], z["y"], z["r"], pr
    off = max(0, min(z["r"], 1200 * g.zk) - pr) * .55
    a, d, m = rand(0, 6.283), rand(0, off), min(pr, g.W / 2)
    z["tx"] = clamp(z["x"] + math.cos(a) * d, m, g.W - m)
    z["ty"] = clamp(z["y"] + math.sin(a) * d, m, g.W - m)
    z["state"], z["timer"] = "wait", p["wait"]


def update_zone(g, dt):
    z = g.zone
    if z["phase"] >= len(ZONE):
        return
    p = ZONE[z["phase"]]
    z["timer"] -= dt
    if z["state"] == "wait":
        if z["timer"] <= 0:
            z["state"], z["timer"], z["dps"] = "shrink", p["shrink"], p["dps"]
    else:
        k = clamp(1 - z["timer"] / p["shrink"], 0, 1)
        z["x"], z["y"], z["r"] = lerp(z["fx"], z["tx"], k), lerp(z["fy"], z["ty"], k), lerp(z["fr"], z["tr"], k)
        if z["timer"] <= 0:
            z["phase"] += 1
            if z["phase"] < len(ZONE):
                set_next_zone(g)
            else:
                z["state"], z["tx"], z["ty"], z["tr"] = "final", z["x"], z["y"], 0


def alive_count(g):
    return sum(1 for f in g.fighters if f.alive)


def fx_text(g, f, s, c):
    add_fx(g, {"k": "txt", "o": f.id, "x": f.x, "y": f.y - RADIUS - 14, "t": .9, "m": .9, "s": s, "c": c})


def damage(g, t, amt, by, kx, ky, raw=False):
    if not t.alive:
        return
    if not raw and t.shield > 0:
        a = min(t.shield, amt)
        t.shield -= a
        amt -= a
    t.hp -= amt
    t.hit = .12
    if kx or ky:
        t.kx += kx
        t.ky += ky
    if t.ai and by and by is not t:
        t.ai["threat"] = by
    if t.hp <= 0:
        t.alive, t.hp = False, 0.0
        t.place = alive_count(g) + 1
        killer = by if by and by is not t else None
        t.killedBy = killer
        if killer:
            killer.kills += 1
        s = f"{killer.name} ✕ {t.name}" if killer else f"{t.name} blew themselves up" if by is t else f"{t.name} lost to the storm"
        g.feed.insert(0, {"id": g.feedn, "s": s, "k": killer.id if killer else 0, "v": t.id, "t": 5.0})
        g.feedn += 1
        del g.feed[5:]

        def drop(l):
            l.update(id=g.nid, x=t.x + rand(-26, 26), y=t.y + rand(-26, 26))
            g.nid += 1
            g.lootv += 1
            g.loot.append(l)

        for s2 in t.slots:
            if s2:
                drop({"kind": "weapon", "inst": s2})
        for it, cnt in t.items.items():
            if cnt > 0:
                drop({"kind": "heal", "it": it})
        if any(s2 and not WEAPONS[s2["t"]].get("melee") for s2 in t.slots):
            drop({"kind": "ammo"})
        add_fx(g, {"k": "die", "x": t.x, "y": t.y, "t": .6, "m": .6, "c": t.color})


def start_reload(f, W, w):
    if not W.get("melee") and w["mag"] < W["mag"] and w["res"] > 0 and f.reloadT <= 0:
        f.reloadT = f.reloadDur = W["reload"]
        f.perfTried = False


def finish_reload(f):
    w = wep(f)
    W = WEAPONS[w["t"]]
    f.reloadT = 0.0
    if W.get("melee"):
        return
    take = min(W["mag"] - w["mag"], w["res"])
    w["mag"] += take
    w["res"] -= take


def choose_heal(f):
    it = f.items
    if f.hp < MAX_HP:
        if f.hp <= 45 and it["medkit"]:
            return "medkit"
        if it["bandage"]:
            return "bandage"
        if it["medkit"]:
            return "medkit"
    if f.shield < 100 and it["shield"]:
        return "shield"
    return None


def shoot(g, f, W, key):
    R = RADIUS
    c, s = math.cos(f.angle), math.sin(f.angle)
    mz, n = R + W["len"] * .8, W.get("pellets", 1)
    for _ in range(n):
        a = f.angle + (random.random() * 2 - 1) * W["spread"]
        sp = W["speed"] * (rand(.85, 1.1) if n > 1 else 1)
        b = Bullet()
        b.x, b.y = f.x + c * mz, f.y + s * mz
        b.vx, b.vy = math.cos(a) * sp, math.sin(a) * sp
        b.left, b.dmg, b.owner, b.wk, b.shot = W["range"], W["dmg"], f, key, W["shot"]
        b.bounces, b.pierce = W.get("bounces", 0), bool(W.get("pierce"))
        b.hitSet = set() if b.pierce else None
        b.splash = W.get("splash", 0)
        b.r = 7 if W["shot"] == "ball" else 6 if W["shot"] == "rocket" else 2
        b.selfOk = False
        b.id, b.lag = g.bid, f.lag
        g.bid += 1
        g.bullets.append(b)
    add_fx(g, {"k": "flash", "x": f.x + c * (mz + 4), "y": f.y + s * (mz + 4), "t": .06, "m": .06, "c": "#fff"})
    if W["shot"] == "rocket":
        f.kx -= c * 160
        f.ky -= s * 160


def explode(g, b):
    for f in g.fighters:
        if not f.alive:
            continue
        dx, dy = f.x - b.x, f.y - b.y
        d = math.hypot(dx, dy) or 1
        if d < b.splash + RADIUS:
            dm = b.dmg * (1 - max(0, d - RADIUS) / b.splash * .6)
            if f is b.owner:
                dm *= .5
            damage(g, f, dm, b.owner, dx / d * 450, dy / d * 450)
    add_fx(g, {"k": "boom", "x": b.x, "y": b.y, "t": .4, "m": .4, "r": b.splash})


def melee_arc(g, f, W, reach, arc, once):
    for o, ox, oy in targets(g, f, f.lag):
        if o is f or (once is not None and o.id in once):
            continue
        dx, dy = ox - f.x, oy - f.y
        d = math.hypot(dx, dy) or 1
        if d > RADIUS * 2 + reach:
            continue
        da = math.atan2(dy, dx) - f.angle
        da = math.atan2(math.sin(da), math.cos(da))
        if abs(da) > arc:
            continue
        if once is not None:
            once.add(o.id)
        damage(g, o, W["dmg"], f, dx / d * W["knock"], dy / d * W["knock"])
        add_fx(g, {"k": "spark", "x": o.x - dx / d * RADIUS, "y": o.y - dy / d * RADIUS, "t": .2, "m": .2, "c": "#fff"})


def melee_attack(g, f, w, W):
    if w["t"] == "katana":
        f.dashT = .15
        f.katHit = set()
        melee_arc(g, f, W, W["reach"], 1.2, f.katHit)
        add_fx(g, {"k": "slash", "x": f.x, "y": f.y, "a": f.angle, "t": .2, "m": .2, "c": "#e9ecef"})
    elif w["t"] == "hammer":
        f.windT = W["windup"]
    else:
        melee_arc(g, f, W, W["reach"], 1.1, None)
        if w["t"] == "glove":
            add_fx(g, {"k": "slash", "x": f.x, "y": f.y, "a": f.angle, "t": .12, "m": .12, "c": "#ff8787"})


def hammer_slam(g, f, W):
    cx, cy = f.x + math.cos(f.angle) * 40, f.y + math.sin(f.angle) * 40
    for o, ox, oy in targets(g, f, f.lag):
        if o is f:
            continue
        dx, dy = ox - cx, oy - cy
        d = math.hypot(dx, dy) or 1
        if d < W["aoe"] + RADIUS:
            damage(g, o, W["dmg"], f, dx / d * W["knock"], dy / d * W["knock"])
    add_fx(g, {"k": "slam", "x": cx, "y": cy, "t": .35, "m": .35, "r": W["aoe"]})


def saw_tick(g, f, W, dt, rev):
    f.sawA += dt * (11 if rev else 6)
    f.sawR = lerp(f.sawR, W["orbit"] * (1.35 if rev else 1), .28)
    near = [t for t in targets(g, f, f.lag) if t[0] is not f and abs(t[1] - f.x) < 110 and abs(t[2] - f.y) < 110]
    for k in range(3 if near else 0):
        a = f.sawA + k * 2.094
        bx, by = f.x + math.cos(a) * f.sawR, f.y + math.sin(a) * f.sawR
        for o, ox, oy in near:
            if not o.alive or f.sawCd.get(o.id, 0) > g.t:
                continue
            if d2(bx, by, ox, oy) < (RADIUS + 11) ** 2:
                dx, dy = ox - f.x, oy - f.y
                d = math.hypot(dx, dy) or 1
                damage(g, o, W["dmg"], f, dx / d * W["knock"], dy / d * W["knock"])
                f.sawCd[o.id] = g.t + .3
                add_fx(g, {"k": "spark", "x": bx, "y": by, "t": .15, "m": .15, "c": "#ffe066"})


def collide_rocks(g, f):
    R = RADIUS
    for k in g.rocks:
        dx, dy = f.x - k["x"], f.y - k["y"]
        m = k["r"] + R
        if dx * dx + dy * dy < m * m:
            d = math.hypot(dx, dy)
            if d > .01:
                f.x, f.y = k["x"] + dx / d * m, k["y"] + dy / d * m
    f.x = clamp(f.x, R, g.W - R)
    f.y = clamp(f.y, R, g.W - R)


def move_speed(f, w):
    spd = SPEED * (.93 if f.ai else 1)
    if f.heal:
        spd *= .5
    if f.windT > 0:
        spd *= .5
    if w["t"] in ("rail", "thumper", "hammer"):
        spd *= .9
    return spd


def step_fighter(g, f, dt):
    inp, R = f.input, RADIUS
    if inp["switchTo"] is not None:
        n = 1 - f.cur if inp["switchTo"] == "cycle" else inp["switchTo"]
        if n != f.cur:
            f.cur, f.reloadT, f.windT, f.dashT = n, 0.0, 0.0, 0.0
            f.cool = max(f.cool, .2)
        inp["switchTo"] = None
    w = wep(f)
    W = WEAPONS[w["t"]]
    mx, my = inp["mx"], inp["my"]
    m = math.hypot(mx, my)
    if m > 1:
        mx, my = mx / m, my / m
    spd = move_speed(f, w)
    if f.dashT > 0 and w["t"] == "katana":
        f.dashT -= dt
        if f.dashT < .001:  # rounding dust must not add a whole extra step of dash
            f.dashT = 0.0
        f.x += math.cos(f.angle) * W["dash"] * dt
        f.y += math.sin(f.angle) * W["dash"] * dt
        melee_arc(g, f, W, W["reach"], 1.2, f.katHit)
    else:
        f.x += mx * spd * dt
        f.y += my * spd * dt
    f.x += f.kx * dt
    f.y += f.ky * dt
    kd = .002 ** dt
    f.kx *= kd
    f.ky *= kd
    collide_rocks(g, f)
    if f.dashT <= 0:
        if math.hypot(inp["ax"], inp["ay"]) > .05:
            f.angle = math.atan2(inp["ay"], inp["ax"])
        elif m > .1:
            f.angle = math.atan2(my, mx)
    f.cool -= dt
    f.hit = max(0.0, f.hit - dt)
    if f.reloadT > 0:
        f.reloadT -= dt
        if f.reloadT <= 0:
            finish_reload(f)
    if inp["reload"]:
        inp["reload"] = False
        if not W.get("melee"):
            if f.reloadT > 0:
                if not f.perfTried:
                    f.perfTried = True
                    p = 1 - (f.reloadT + f.ownLag) / f.reloadDur  # judged by the bar they were looking at
                    if PERF[0] <= p <= PERF[1]:
                        finish_reload(f)
                        fx_text(g, f, "Perfect!", "#ffd166")
                    else:
                        f.reloadT += .5
                        f.reloadDur += .5
                        fx_text(g, f, "Jammed", "#ff8787")
            else:
                start_reload(f, W, w)
    if inp["heal"]:
        inp["heal"] = False
        if not f.heal:
            it = choose_heal(f)
            if it:
                f.heal = {"it": it, "t": HEAL[it]["time"], "d": HEAL[it]["time"]}
    if f.heal:
        if inp["fire"]:
            f.heal = None
        else:
            f.heal["t"] -= dt
            if f.heal["t"] <= 0:
                H = HEAL[f.heal["it"]]
                f.items[f.heal["it"]] -= 1
                if H.get("hp"):
                    f.hp = min(MAX_HP, f.hp + H["hp"])
                if H.get("sh"):
                    f.shield = min(100, f.shield + H["sh"])
                add_fx(g, {"k": "heal", "x": f.x, "y": f.y, "t": .5, "m": .5, "c": H["color"]})
                f.heal = None
    if inp["fire"] and f.cool <= 0 and not f.heal and f.windT <= 0 and f.dashT <= 0:
        if W.get("melee"):
            if w["t"] != "saws":
                f.cool = max(f.cool, -dt) + 1 / W["rate"]
                melee_attack(g, f, w, W)
        elif f.reloadT <= 0:
            if w["mag"] > 0:
                f.cool = max(f.cool, -dt) + 1 / W["rate"]  # carry the remainder: every gun keeps its real fire rate
                w["mag"] -= 1
                shoot(g, f, W, w["t"])
                if w["mag"] == 0:
                    start_reload(f, W, w)
            elif w["res"] > 0:
                start_reload(f, W, w)
            else:
                f.cool = .6
                if f.pid:
                    fx_text(g, f, "No ammo", "#ff8787")
    if f.windT > 0:
        f.windT -= dt
        if f.windT <= 0:
            hammer_slam(g, f, W)
    if w["t"] == "saws":
        saw_tick(g, f, W, dt, inp["fire"] and not f.heal)
    fx, fy, reach = f.x, f.y, R + 18
    reach2 = reach * reach
    for i in range(len(g.loot) - 1, -1, -1):
        l = g.loot[i]
        dx = l["x"] - fx
        if dx > reach or dx < -reach:
            continue
        dy = l["y"] - fy
        if dx * dx + dy * dy > reach2:
            continue
        if l["kind"] == "heal":
            H = HEAL[l["it"]]
            if f.items[l["it"]] < H["max"]:
                f.items[l["it"]] += 1
                g.loot.pop(i)
                g.lootv += 1
                if f.pid:
                    fx_text(g, f, "+" + H["name"], H["color"])
        elif l["kind"] == "ammo":
            took = False
            for s in f.slots:
                if s and not WEAPONS[s["t"]].get("melee"):
                    s["res"] += round(WEAPONS[s["t"]]["mag"] * 1.5)
                    took = True
            if took:
                g.loot.pop(i)
                g.lootv += 1
                if f.pid:
                    fx_text(g, f, "+Ammo", "#ffe066")
        else:
            if None in f.slots:
                e = f.slots.index(None)
                f.slots[e] = l["inst"]
                f.cur, f.reloadT, f.windT, f.dashT = e, 0.0, 0.0, 0.0
                g.loot.pop(i)
                g.lootv += 1
                break
            if inp["pickup"] or inp["pickupId"] == l["id"]:
                old = f.slots[f.cur]
                f.slots[f.cur] = l["inst"]
                f.reloadT, f.windT, f.dashT, f.cool = 0.0, 0.0, 0.0, .25
                inp["pickup"], inp["pickupId"] = False, None
                l["inst"] = old
                g.lootv += 1
                break


def has_los(g, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    L = dx * dx + dy * dy or 1
    for k in g.rocks:
        t = clamp(((k["x"] - x1) * dx + (k["y"] - y1) * dy) / L, 0, 1)
        if d2(x1 + dx * t, y1 + dy * t, k["x"], k["y"]) < k["r"] * k["r"] * .8:
            return False
    return True


def _slot_tier(s):
    if not s:
        return -1
    W = WEAPONS[s["t"]]
    return W["tier"] if (W.get("melee") or s["mag"] + s["res"] > 0) else -1


def bot_think(g, f, dt):
    ai, inp, z, R = f.ai, f.input, g.zone, RADIUS
    inp.update(fire=False, pickup=False, pickupId=None, reload=False, heal=False, switchTo=None)
    ai["thinkT"] -= dt
    ai["strafeT"] -= dt
    ai["wanderT"] -= dt
    if ai["strafeT"] <= 0:
        ai["strafeT"] = rand(.8, 2.2)
        ai["strafe"] *= -1
    if ai["thinkT"] <= 0:
        ai["thinkT"] = rand(.15, .3)
        best, bd = None, 480 * 480
        for o in g.fighters:
            if o is f or not o.alive:
                continue
            d = d2(f.x, f.y, o.x, o.y)
            if d < bd and has_los(g, f.x, f.y, o.x, o.y):
                bd, best = d, o
        th = ai["threat"]
        if th and th.alive and d2(f.x, f.y, th.x, th.y) < 700 * 700 and has_los(g, f.x, f.y, th.x, th.y):
            best = th
        if best is not ai["target"]:
            ai["target"], ai["spot"] = best, 0.0
        bi, bs = f.cur, -99
        for k in range(2):
            s = f.slots[k]
            if not s:
                continue
            sc = _slot_tier(s) * 10
            if best and not WEAPONS[s["t"]].get("melee") and sc >= 0:
                d = math.sqrt(bd)
                if s["t"] == "boom" and d < 220:
                    sc += 15
                if s["t"] == "rail" and d > 420:
                    sc += 12
                if s["t"] == "thumper" and d < 140:
                    sc -= 25
            if sc > bs:
                bs, bi = sc, k
        if bi != f.cur and f.reloadT <= 0 and f.windT <= 0:
            inp["switchTo"] = bi
        ai["lootGoal"] = None
        lb = 550 * 550
        worst = min(_slot_tier(f.slots[0]), _slot_tier(f.slots[1]))
        low_ammo = any(s and not WEAPONS[s["t"]].get("melee") and s["res"] < WEAPONS[s["t"]]["mag"] for s in f.slots)
        for l in g.loot:
            if l["kind"] == "weapon":
                want = WEAPONS[l["inst"]["t"]]["tier"] > worst
            elif l["kind"] == "ammo":
                want = low_ammo
            else:
                want = f.items[l["it"]] < min(2, HEAL[l["it"]]["max"])
            if not want:
                continue
            d = d2(f.x, f.y, l["x"], l["y"])
            if l["kind"] == "heal" and f.hp < 40:
                d *= .5
            if d < lb:
                lb, ai["lootGoal"] = d, l
    w = wep(f)
    W = WEAPONS[w["t"]]
    lg = ai["lootGoal"]
    if lg and (not any(x is lg for x in g.loot) or (lg["kind"] == "weapon" and WEAPONS[lg["inst"]["t"]]["tier"] <= min(_slot_tier(f.slots[0]), _slot_tier(f.slots[1])))):
        ai["lootGoal"] = None
    t = ai["target"] if ai["target"] and ai["target"].alive else None
    if t:
        ai["spot"] += dt
        ai["errPh"] += dt * 2.3
        dx, dy = t.x - f.x, t.y - f.y
        d = math.hypot(dx, dy) or 1
        lead = 0 if W.get("melee") else d / W["speed"] * .5
        tx, ty = t.x + t.input["mx"] * SPEED * lead, t.y + t.input["my"] * SPEED * lead
        a = math.atan2(ty - f.y, tx - f.x) + math.sin(ai["errPh"]) * ai["aimErr"] + (random.random() - .5) * ai["aimErr"] * .6
        inp["ax"], inp["ay"] = math.cos(a), math.sin(a)
        reach = melee_reach(w["t"]) if W.get("melee") else W["range"] * .9
        if d < reach and ai["spot"] > ai["react"]:
            inp["fire"] = True
        ai["td"], ai["tdx"], ai["tdy"] = d, dx / d, dy / d
    else:
        inp["ax"] = inp["ay"] = 0.0
    gx = gy = 0.0

    def toward(x, y):
        dx, dy = x - f.x, y - f.y
        d = math.hypot(dx, dy) or 1
        return dx / d, dy / d

    zd = math.hypot(f.x - z["x"], f.y - z["y"])
    sx, sy, sr, L = z["tx"], z["ty"], z["tr"], ai["lootGoal"]
    if zd > z["r"] - 30:
        gx, gy = toward(z["x"], z["y"])
    elif t and w["t"] == "fists" and L and L["kind"] == "weapon" and math.hypot(L["x"] - f.x, L["y"] - f.y) < ai["td"] + 60:
        gx, gy = toward(L["x"], L["y"])
    elif t and not (f.hp < 35 and L and L["kind"] == "heal"):
        if W.get("melee"):
            radial, st = 1, .35
        else:
            radial = 1 if ai["td"] > W["pref"] + 60 else -.8 if ai["td"] < W["pref"] - 60 else 0
            st = .75
        gx = ai["tdx"] * radial - ai["tdy"] * ai["strafe"] * st
        gy = ai["tdy"] * radial + ai["tdx"] * ai["strafe"] * st
    elif L:
        gx, gy = toward(L["x"], L["y"])
    elif math.hypot(f.x - sx, f.y - sy) > max(sr * .7, 20):
        gx, gy = toward(sx, sy)
    else:
        wd = ai["wander"]
        if not wd or ai["wanderT"] <= 0 or d2(f.x, f.y, wd[0], wd[1]) < 40 * 40:
            a, r = rand(0, 6.283), rand(0, max(sr, 60) * .7)
            ai["wander"] = (clamp(sx + math.cos(a) * r, R, g.W - R), clamp(sy + math.sin(a) * r, R, g.W - R))
            ai["wanderT"] = rand(2, 5)
        gx, gy = toward(*ai["wander"])
        gx *= .6
        gy *= .6
    if L and L["kind"] == "weapon" and d2(f.x, f.y, L["x"], L["y"]) < 45 * 45 and None not in f.slots:
        inp["switchTo"] = 0 if _slot_tier(f.slots[0]) <= _slot_tier(f.slots[1]) else 1
        inp["pickupId"] = L["id"]
    for k in g.rocks:
        dx, dy = f.x - k["x"], f.y - k["y"]
        m = k["r"] + R + 35
        if dx * dx + dy * dy < m * m:
            d = math.hypot(dx, dy)
            if d > 0:
                q = (m - d) / m * 1.6
                gx += dx / d * q - dy / d * q * .6 * ai["strafe"]
                gy += dy / d * q + dx / d * q * .6 * ai["strafe"]
    if not t:
        if not W.get("melee") and f.reloadT <= 0 and w["mag"] < W["mag"] * .5 and w["res"] > 0:
            inp["reload"] = True
        if not f.heal and (f.hp < 75 or f.shield < 50) and choose_heal(f):
            inp["heal"] = True
    elif not W.get("melee") and f.reloadT <= 0 and w["mag"] == 0 and w["res"] > 0:
        inp["reload"] = True
    inp["mx"], inp["my"] = gx, gy


def update(g, dt):
    g.t += dt
    g.dt = dt
    for f in g.fighters:
        if f.alive and f.ai:
            bot_think(g, f, dt)
    for f in g.fighters:
        if f.alive:
            step_fighter(g, f, dt)
    fs = [f for f in g.fighters if f.alive]
    R, R2, WD = RADIUS, RADIUS * 2, g.W
    for i in range(len(fs)):
        a = fs[i]
        for j in range(i + 1, len(fs)):
            b = fs[j]
            dx, dy = b.x - a.x, b.y - a.y
            if dx * dx + dy * dy < R2 * R2:
                d = math.hypot(dx, dy)
                if d > .01:
                    p, ux, uy = (R2 - d) / 2, dx / d, dy / d
                    a.x -= ux * p
                    a.y -= uy * p
                    b.x += ux * p
                    b.y += uy * p
                    collide_rocks(g, a)
                    collide_rocks(g, b)
    keep, seen = [], {}
    for b in g.bullets:
        dead = False
        sp = math.hypot(b.vx, b.vy)
        # only what this shot can reach in one step is worth checking
        far = sp * dt + 60
        bx, by = b.x, b.y
        rocks = [k for k in g.rocks if abs(k["x"] - bx) < far + k["r"] and abs(k["y"] - by) < far + k["r"]]
        key = (b.owner.id, b.lag) if b.lag > 0 else 0
        if key not in seen:
            seen[key] = targets(g, b.owner, b.lag)
        near = [t for t in seen[key] if abs(t[1] - bx) < far and abs(t[2] - by) < far]
        steps = max(3, int(sp * dt / 28) + 1)  # small enough steps that fast shots can't skip through a circle
        for _ in range(steps):
            b.x += b.vx * dt / steps
            b.y += b.vy * dt / steps
            b.left -= sp * dt / steps
            if b.left <= 0:
                if b.splash:
                    explode(g, b)
                dead = True
                break
            if b.x < 0 or b.y < 0 or b.x > WD or b.y > WD:
                if b.bounces > 0:
                    if b.x < 0 or b.x > WD:
                        b.vx *= -1
                    else:
                        b.vy *= -1
                    b.x, b.y = clamp(b.x, 0, WD), clamp(b.y, 0, WD)
                    b.bounces -= 1
                    b.selfOk = True
                else:
                    if b.splash:
                        explode(g, b)
                    dead = True
                    break
            for k in rocks:
                dx, dy = b.x - k["x"], b.y - k["y"]
                if dx * dx + dy * dy >= k["r"] * k["r"]:
                    continue
                if b.bounces > 0:
                    d = math.hypot(dx, dy) or 1
                    nx, ny = dx / d, dy / d
                    dot = b.vx * nx + b.vy * ny
                    b.vx -= 2 * dot * nx
                    b.vy -= 2 * dot * ny
                    b.x, b.y = k["x"] + nx * (k["r"] + 1), k["y"] + ny * (k["r"] + 1)
                    b.bounces -= 1
                    b.selfOk = True
                else:
                    if b.splash:
                        explode(g, b)
                    else:
                        add_fx(g, {"k": "spark", "x": b.x, "y": b.y, "t": .15, "m": .15, "c": "#d8d2c0"})
                    dead = True
                break
            if dead:
                break
            hr = (R + b.r) ** 2
            for f, ox, oy in near:
                if not f.alive or (f is b.owner and not b.selfOk) or (b.hitSet is not None and f.id in b.hitSet):
                    continue
                if d2(b.x, b.y, ox, oy) >= hr:
                    continue
                if b.splash:
                    explode(g, b)
                    dead = True
                    break
                damage(g, f, b.dmg, b.owner, b.vx / sp * 90, b.vy / sp * 90)
                add_fx(g, {"k": "spark", "x": b.x, "y": b.y, "t": .15, "m": .15, "c": "#fff"})
                if b.pierce:
                    b.hitSet.add(f.id)
                else:
                    dead = True
                    break
            if dead:
                break
        if not dead:
            keep.append(b)
    g.bullets = keep
    g.hist.append([(f.x, f.y) for f in g.fighters])
    update_zone(g, dt)
    z = g.zone
    zr2 = z["r"] * z["r"]
    for f in g.fighters:
        if f.alive and d2(f.x, f.y, z["x"], z["y"]) > zr2:
            damage(g, f, z["dps"] * dt, None, 0, 0, True)
    for e in g.fx:
        e["t"] -= dt
    g.fx = [e for e in g.fx if e["t"] > 0]
    for e in g.feed:
        e["t"] -= dt
    while g.feed and g.feed[-1]["t"] <= 0:
        g.feed.pop()
    # the match ends when one circle is left, or when every person is out (the toughest bot left wins)
    if not g.over:
        al = [f for f in g.fighters if f.alive]
        if len(al) <= 1 or not any(f.pid for f in al):
            al.sort(key=lambda f: -(f.hp + f.shield))
            for i, f in enumerate(al):
                f.place = i + 1
            g.over, g.overT = True, 2.2
            w = next((f for f in g.fighters if f.place == 1), None)
            g.result = {"winner": {"id": w.id, "name": w.name, "bot": not w.pid} if w else None}


# ---------- the pictures sent to the page (same layout the page unpacks) ----------

def _r1(v):
    return round(v, 1)


def _r2(v):
    return round(v, 2)


def pack_static(g):
    return {"gid": g.gid, "w": g.W, "mode": g.mode,
            "rocks": [[_r1(k["x"]), _r1(k["y"]), _r1(k["r"])] for k in g.rocks],
            "roster": [[f.id, f.pid or "", f.name, f.color, f.flag or ""] for f in g.fighters]}


def pack_loot(g):
    out = []
    for l in g.loot:
        k = l["kind"]
        sub = WK.index(l["inst"]["t"]) if k == "weapon" else HK.index(l["it"]) if k == "heal" else 0
        out.append([l["id"], 0 if k == "weapon" else 1 if k == "ammo" else 2, sub, _r1(l["x"]), _r1(l["y"])])
    return out


def pack_snap(g):
    def sl(s):
        return WK.index(s["t"]) if s else -1

    def mg(s, k):
        return s.get(k, 0) if s else 0

    z = g.zone
    fighters = []
    for f in g.fighters:
        a, b = f.slots
        h = f.heal
        fighters.append([f.id, _r1(f.x), _r1(f.y), _r2(f.angle), _r1(f.hp), _r1(f.shield), 1 if f.alive else 0, f.cur,
                         sl(a), sl(b), mg(a, "mag"), mg(a, "res"), mg(b, "mag"), mg(b, "res"),
                         _r2(max(0, f.reloadT)), _r2(f.reloadDur), 1 if f.perfTried else 0,
                         HK.index(h["it"]) if h else -1, _r2(h["t"]) if h else 0, _r2(h["d"]) if h else 0,
                         _r2(max(0, f.cool)), _r2(max(0, f.windT)), _r2(max(0, f.dashT)), _r2(f.sawA), _r1(f.sawR), _r2(f.hit),
                         f.kills, f.items["bandage"], f.items["medkit"], f.items["shield"],
                         f.place, f.killedBy.id if f.killedBy else 0, f.ack, _r2(g.t - f.ackT) if f.ack else 0])
    fx = []
    for e in g.fx:
        if e["m"] - e["t"] < .6:
            o = dict(e)
            o["x"], o["y"], o["t"] = _r1(e["x"]), _r1(e["y"]), _r2(e["t"])
            if "a" in o:
                o["a"] = _r2(o["a"])
            fx.append(o)
    return {"gid": g.gid, "t": _r2(g.t),
            "z": [_r1(z["x"]), _r1(z["y"]), _r1(z["r"]), _r1(z["tx"]), _r1(z["ty"]), _r1(z["tr"]), ZST.index(z["state"]), _r2(z["timer"])],
            "f": fighters,
            "b": [[_r1(b.x), _r1(b.y), round(b.vx), round(b.vy), SHOTS.index(b.shot), WK.index(b.wk), b.r, b.owner.id, b.id] for b in g.bullets],
            "fx": fx,
            "fd": [{"id": e["id"], "s": e["s"], "k": e["k"], "v": e["v"], "t": _r2(e["t"])} for e in g.feed],
            "over": g.result if g.over else None}
