"""Last Fuse's rules, run on the server: two teams, one bomb, best of several rounds.

People move themselves on their own screen (so it feels instant) and send where they are; the server
checks it, judges every shot by what the shooter saw, and runs the bots, grenades, bomb and score.
Teams swap between attacking and defending at half-time, and in every overtime round, so both teams
always get the same number of rounds on each side whenever the score is level.
Yaw 0 looks north (-z) and grows clockwise. Plain Python, no dependencies.
"""
import math
import random
from collections import deque

import fuse_maps

# dmg: body damage · head/leg: multipliers · pen: share that gets through armour · rate: shots a second · near/far: metres
# where damage starts and stops falling · low: damage left at `far` · spread: radians standing still · kick: how much it
# climbs · speed: how fast you run holding it · pay: money for a kill · slot: 0 main gun, 1 pistol, 2 knife
WEAPONS = {
    "ak47":  {"name": "AK-47", "kind": "Rifle", "slot": 0, "price": 2700, "pay": 300, "dmg": 36, "head": 4, "leg": .75, "pen": .775, "rate": 10, "auto": True, "mag": 30, "res": 90, "reload": 2.5, "near": 30, "far": 70, "low": .85, "spread": .0048, "move": .05, "kick": 1.25, "speed": .93, "zoom": 1.25},
    "m4a1":  {"name": "M4A1", "kind": "Rifle", "slot": 0, "price": 2900, "pay": 300, "dmg": 31, "head": 4, "leg": .75, "pen": .72, "rate": 11.2, "auto": True, "mag": 30, "res": 90, "reload": 2.4, "near": 30, "far": 70, "low": .82, "spread": .0034, "move": .045, "kick": .95, "speed": .97, "zoom": 1.3},
    "mp5":   {"name": "MP5", "kind": "SMG", "slot": 0, "price": 1500, "pay": 600, "dmg": 26, "head": 4, "leg": .8, "pen": .6, "rate": 12.8, "auto": True, "mag": 30, "res": 120, "reload": 2.2, "near": 14, "far": 40, "low": .55, "spread": .008, "move": .018, "kick": .62, "speed": 1.03, "zoom": 1.15},
    "nova":  {"name": "Nova", "kind": "Shotgun", "slot": 0, "price": 1100, "pay": 900, "dmg": 20, "head": 1.6, "leg": .85, "pen": .55, "rate": 1.15, "auto": False, "mag": 7, "res": 28, "reload": 2.8, "near": 7, "far": 22, "low": .2, "spread": .05, "move": .01, "kick": 3.2, "speed": 1.0, "pellets": 9, "zoom": 1.1},
    "awp":   {"name": "AWP", "kind": "Sniper", "slot": 0, "price": 4750, "pay": 100, "dmg": 115, "head": 4, "leg": .75, "pen": .975, "rate": .7, "auto": False, "mag": 5, "res": 20, "reload": 3.4, "near": 99, "far": 199, "low": 1, "spread": .05, "aimed": .0006, "move": .08, "kick": 4.0, "speed": .84, "zoom": 4},
    "glock": {"name": "Glock 17", "kind": "Pistol", "slot": 1, "price": 200, "pay": 300, "dmg": 28, "head": 4, "leg": .8, "pen": .5, "rate": 6.2, "auto": False, "mag": 17, "res": 85, "reload": 1.9, "near": 16, "far": 45, "low": .6, "spread": .0065, "move": .018, "kick": 1.0, "speed": 1.07, "zoom": 1.15},
    "deagle": {"name": "Desert Eagle", "kind": "Pistol", "slot": 1, "price": 700, "pay": 300, "dmg": 54, "head": 4, "leg": .8, "pen": .9, "rate": 3.6, "auto": False, "mag": 7, "res": 35, "reload": 2.1, "near": 20, "far": 55, "low": .65, "spread": .0055, "move": .05, "kick": 2.9, "speed": 1.03, "zoom": 1.2},
    "knife": {"name": "Knife", "kind": "Knife", "slot": 2, "price": 0, "pay": 1500, "dmg": 50, "head": 1, "leg": 1, "pen": .85, "rate": 1.8, "auto": True, "mag": 0, "res": 0, "reload": 0, "near": 9, "far": 9, "low": 1, "spread": 0, "move": 0, "kick": 0, "speed": 1.15, "reach": 2.1, "zoom": 1},
}
WK = list(WEAPONS)
START_GUN = "glock"      # everyone gets one for free
GEAR = {"vest": {"name": "Vest", "price": 650}, "helmet": {"name": "Vest and helmet", "price": 1000}, "kit": {"name": "Defuse kit", "price": 400},
        "frag": {"name": "Grenade", "price": 300}, "smoke": {"name": "Smoke", "price": 300}}
HELMET_ONLY = 350        # the helmet alone, when your vest is still whole
SHOP = [k for k in WK if WEAPONS[k]["price"]] + list(GEAR)
MONEY = {"start": 800, "extra": 10000, "win": 3250, "bomb": 3500, "loss": 1400, "more": 500, "most": 3400, "plant": 300, "defuse": 300, "planted": 800, "cap": 16000}
BUY_LIVE, BUY_NEAR = 15, 6.0   # you can still buy this long into a round, this close to where your team starts
RUN, HIGH, LOW, EYE, EYE_LOW = 5.3, 1.8, 1.25, 1.62, 1.08
T = {"freeze": 10, "first": 15, "live": 100, "fuse": 38, "end": 5.5, "half": 7.5, "plant": 3.2, "defuse": 7.5, "kit": 4.5, "swap": .5}
BLAST_R, BLAST_DMG = 7.0, 115
SMOKE_R, SMOKE_SEC = 3.6, 15
NADE_G, NADE_V = 12.0, 15.0
MAX_REWIND = .45
# how each kind of bot plays: seconds to react, aim error (radians), how fast it turns, how often it checks around
SKILL = {"easy": (.75, .075, 3.2, .3), "normal": (.45, .042, 5.0, .22), "hard": (.27, .022, 7.5, .16)}
HOLD_EDGE = {"town": .68, "docks": .7, "shibuya": .52, "walls": .61, "shrine": .69, "hangar": .72, "cove": .63}   # how much quicker and steadier a bot is while it holds its spot (keeps bots even on each map)
NAMES = ["Kaito", "Rin", "Sora", "Yuki", "Haru", "Aki", "Ren", "Mika", "Jin", "Nao", "Taro", "Emi", "Ryo", "Kenji", "Hana"]
LENGTHS = {"short": 3, "normal": 5, "long": 7}   # rounds needed to win


def clamp(v, a, b):
    return a if v < a else b if v > b else v


def turn_to(a, b, most):
    d = (b - a + math.pi) % (2 * math.pi) - math.pi
    return a + clamp(d, -most, most)


def aim_at(ax, ay, az, bx, by, bz):
    dx, dy, dz = bx - ax, by - ay, bz - az
    return math.atan2(dx, -dz), math.atan2(dy, math.hypot(dx, dz) or .001)


def direction(yaw, pitch):
    c = math.cos(pitch)
    return math.sin(yaw) * c, math.sin(pitch), -math.cos(yaw) * c


class Fighter:
    def __init__(self, i, pid, name, team):
        self.id, self.pid, self.name, self.team = i, pid, name, team
        self.x = self.y = self.z = self.yaw = self.pitch = 0.0
        self.hp, self.alive, self.crouch = 100, True, False
        self.prim, self.side, self.cur = None, START_GUN, 1
        self.money, self.armor, self.helmet, self.kit = 0, 0, False, False
        self.bought = {}   # what you bought this round, and what to give back if you change your mind
        self.mag, self.res = {}, {}
        self.reload = self.cool = self.draw = 0.0
        self.frag = self.smoke = 0
        self.k = self.d = self.a = self.plants = self.defuses = self.dmg = 0
        self.use, self.prog, self.hurt = False, 0.0, {}
        self.fix, self.ack, self.lag, self.last = 0, 0, 0.0, None
        self.bot = None
        self.vx = self.vz = 0.0

    @property
    def weapon(self):
        return (self.prim, self.side, "knife")[self.cur] or "knife"

    def eye(self):
        return self.y + (EYE_LOW if self.crouch else EYE)


class Game:
    pass


def new_game(gid, map_id, length, skill, humans, size):
    """humans: [{"pid", "name", "team": 0/1}]; bots fill both teams up to `size`."""
    g = Game()
    g.id, g.map, g.world, g.skill = gid, map_id, fuse_maps.world(map_id), skill
    g.need = LENGTHS[length]
    g.fighters, g.t, g.dt, g.sv = [], 0.0, .05, 0
    g.names = random.sample(NAMES, len(NAMES))
    for team in (0, 1):
        for h in [h for h in humans if h["team"] == team]:
            f = Fighter(len(g.fighters) + 1, h["pid"], h["name"], team)
            g.fighters.append(f)
        while sum(f.team == team for f in g.fighters) < size:
            f = Fighter(len(g.fighters) + 1, None, g.names.pop(), team)
            f.bot = {}
            g.fighters.append(f)
    g.by = {f.id: f for f in g.fighters}
    g.score, g.round, g.att, g.over, g.overT, g.winner = [0, 0], 0, 0, False, 7.0, None
    g.ev, g.evn = [], 0
    g.hist = deque(maxlen=16)
    g.joins = []
    g.loss = [0, 0]          # rounds lost in a row: the losing team gets more each time
    g.loot, g.lootN, g.lootT = [], 0, 0.0
    start_round(g)
    return g


def say(g, *a):
    """Something every screen should hear about (a shot, a kill, the bomb...). Kept a second so no screen misses it."""
    g.evn += 1
    g.ev.append((g.t, [g.evn, *a]))


def regular(g):
    return 2 * (g.need - 1)


def attackers(g, n):
    """Which team attacks in round n. Sides swap at half-time, then every overtime round."""
    reg = regular(g)
    if n <= reg:
        return 0 if n <= reg // 2 else 1
    return (n - reg) % 2


def start_round(g):
    g.round += 1
    g.att = attackers(g, g.round)
    for pid, name in g.joins:   # friends who arrived mid-match take over a bot
        bots = [f for f in g.fighters if not f.pid]
        if not bots:
            break
        people = [sum(1 for f in g.fighters if f.pid and f.team == t) for t in (0, 1)]
        f = min(bots, key=lambda b: people[b.team])
        f.pid, f.name, f.bot = pid, name, None
        g.sv += 1
    g.joins = []
    g.phase, g.clock = "freeze", T["first"] if g.round == 1 else T["freeze"]
    g.nades, g.smokes, g.last = [], [], None
    g.hist.clear()
    g.loot, g.lootT = [], g.t
    seats, reg = {0: 0, 1: 0}, regular(g)
    fresh = g.round == 1 or g.round == reg // 2 + 1 or g.round > reg   # new half or overtime: everyone starts even
    if fresh:
        g.loss = [0, 0]
    for f in g.fighters:
        if fresh or not f.alive:   # whoever survived keeps what they carried
            f.prim, f.side, f.armor, f.helmet, f.kit, f.frag, f.smoke = None, START_GUN, 0, False, False, 0, 0
        if fresh:
            f.money = MONEY["extra"] if g.round > reg else MONEY["start"]
        f.side = f.side or START_GUN
        f.bought = {}
        for w in (f.prim, f.side):
            if w:
                fill(f, w)
        side = "att" if f.team == g.att else "def"
        x, z = g.world.m["spawn"][side][seats[f.team] % 5]
        seats[f.team] += 1
        f.x, f.y, f.z, f.yaw, f.pitch = x, 0.0, z, 0.0 if side == "att" else math.pi, 0.0
        f.hp, f.alive, f.crouch, f.use, f.prog, f.hurt = 100, True, False, False, 0.0, {}
        f.reload = f.cool = f.draw = 0.0
        f.cur, f.fix, f.last = 0 if f.prim else 1, f.fix + 1, None
        f.vx = f.vz = 0.0
        if f.bot is not None:
            f.bot = {}
    team = [f for f in g.fighters if f.team == g.att]
    carrier = random.choice([f for f in team if f.pid and not getattr(f, "away", False)] or team)
    g.bomb = {"s": "carried", "by": carrier.id, "x": 0.0, "y": 0.0, "z": 0.0, "site": "", "no": 0, "noT": 0.0}
    for t in (0, 1):
        shop_bots(g, t, g.round in (reg // 2, reg) or max(g.score) == g.need - 1)
    plan_round(g)
    say(g, "round", g.round, g.att)


def fill(f, gun):
    f.mag[gun], f.res[gun] = WEAPONS[gun]["mag"], WEAPONS[gun]["res"]


# ---------- money, the shop, and guns on the floor ----------

def earn(f, n):
    f.money = int(clamp(f.money + n, 0, MONEY["cap"]))


def can_buy(g, f):
    """In the countdown, or early in the round while still at your own start."""
    if not f.alive:
        return False
    if g.phase == "freeze":
        return True
    if g.phase != "live" or T["live"] - g.clock > BUY_LIVE:
        return False
    return any((f.x - x) ** 2 + (f.z - z) ** 2 < BUY_NEAR ** 2 for x, z in g.world.m["spawn"]["att" if f.team == g.att else "def"])


def price_of(f, item):
    if item in GEAR:
        return HELMET_ONLY if item == "helmet" and f.armor >= 100 and not f.helmet else GEAR[item]["price"]
    return WEAPONS[item]["price"]


def buy(g, f, item):
    if item not in SHOP or not can_buy(g, f):
        return False
    cost = price_of(f, item)
    if item in WEAPONS:
        slot = "prim" if WEAPONS[item]["slot"] == 0 else "side"
        old = getattr(f, slot)
        if old == item or f.money + (f.bought.get(old) or (0,))[0] < cost:
            return False
        if old and not sell(g, f, old) and not (old == START_GUN and slot == "side"):
            drop_gun(g, f, old)
        f.bought[item] = (cost,)
        setattr(f, slot, item)
        fill(f, item)
        f.reload, f.cur, f.draw = 0.0, WEAPONS[item]["slot"], T["swap"]
    else:
        if f.money < cost or item == "vest" and f.armor >= 100 or item == "helmet" and f.helmet and f.armor >= 100 \
                or item == "kit" and (f.kit or f.team == g.att) or item in ("frag", "smoke") and getattr(f, item):
            return False
        f.bought[item] = (cost, f.armor, f.helmet)
        if item in ("vest", "helmet"):
            f.armor, f.helmet = 100, f.helmet or item == "helmet"
        elif item == "kit":
            f.kit = True
        else:
            setattr(f, item, 1)
    f.money -= cost
    return True


def sell(g, f, item):
    """Gives back something bought this round, if it hasn't been used."""
    if item not in f.bought or not can_buy(g, f):
        return False
    b = f.bought[item]
    if item in WEAPONS:
        slot = "prim" if WEAPONS[item]["slot"] == 0 else "side"
        if getattr(f, slot) != item or f.mag[item] < WEAPONS[item]["mag"]:
            return False
        setattr(f, slot, None if slot == "prim" else START_GUN)
        if slot == "side":
            fill(f, START_GUN)
        f.reload, f.cur = 0.0, 0 if f.prim else 1
    elif item in ("vest", "helmet"):
        if f.armor < 100 or item == "vest" and "helmet" in f.bought:
            return False
        f.armor, f.helmet = b[1], b[2]
    elif item == "kit":
        f.kit = False
    else:
        setattr(f, item, 0)
    del f.bought[item]
    earn(f, b[0])
    return True


def floor_spot(g, f, toss):
    """Where something f lets go of lands: at their feet, or a step ahead."""
    x, z = f.x, f.z
    if toss:
        d = min(toss, g.world.ray(f.x, f.y + .8, f.z, math.sin(f.yaw), 0, -math.cos(f.yaw), toss + .6) - .5)
        if d > 0:
            x, z = x + math.sin(f.yaw) * d, z - math.cos(f.yaw) * d
    i = g.world.open_near(x, z)
    if not g.world.near[g.world.at(x, z)]:
        x, z = g.world.mid(i)
    return x, g.world.floor[i] or 0.0, z


def drop_item(g, f, kind, toss, mag=0, res=0):
    x, y, z = floor_spot(g, f, toss)
    g.lootN += 1
    g.lootT = g.t
    g.loot.append({"id": g.lootN, "k": kind, "x": x, "y": y, "z": z, "r": random.uniform(0, 6.28), "mag": mag, "res": res, "no": f.id, "noT": g.t + 1.6})
    del g.loot[:-24]


def drop_gun(g, f, gun, toss=0):
    if gun not in (f.prim, f.side):
        return
    drop_item(g, f, gun, toss, f.mag[gun], f.res[gun])
    if gun == f.prim:
        f.prim = None
    else:
        f.side = None
    f.bought.pop(gun, None)
    f.reload = 0.0
    if not (f.prim, f.side, "knife")[f.cur]:
        f.cur, f.draw = 0 if f.prim else 1 if f.side else 2, T["swap"]


def take(g, f, it):
    """Picks something up, putting down what was in its place."""
    k = it["k"]
    if k == "kit":
        if f.kit or f.team == g.att:
            return
        f.kit = True
    else:
        slot = WEAPONS[k]["slot"]
        old = (f.prim, f.side)[slot]
        if old:
            drop_gun(g, f, old)
        if slot == 0:
            f.prim = k
        else:
            f.side = k
        f.mag[k], f.res[k] = it["mag"], it["res"]
        f.bought.pop(k, None)
        if slot == 0 or f.cur == 2 and not f.prim:   # a better gun goes straight into your hands
            f.cur, f.reload, f.draw = slot, 0.0, T["swap"]
    g.loot.remove(it)
    g.lootT = g.t
    say(g, "take", f.id, k)


def loot_step(g):
    for it in list(g.loot):
        for f in g.fighters:
            if not f.alive or (f.x - it["x"]) ** 2 + (f.z - it["z"]) ** 2 > 1.1 or abs(f.y - it["y"]) > 1.4 or it["no"] == f.id and g.t < it["noT"]:
                continue
            if it["k"] == "kit":
                if f.kit or f.team == g.att:
                    continue
            else:
                have = (f.prim, f.side)[WEAPONS[it["k"]]["slot"]]
                if have and not (f.bot is not None and not f.bot.get("foe") and f.prog <= 0 and WEAPONS[it["k"]]["price"] > WEAPONS[have]["price"] + 300):
                    continue
            take(g, f, it)
            break


def quick_buy(g, f, force=True):
    """The best set this fighter can afford. Bots use it, and so does the Quick buy button."""
    side = f.team == g.att
    if not force:   # saving up
        if f.money > 2600 and random.random() < .5:
            buy(g, f, "deagle")
        return
    if f.money <= 1000 and not f.prim:   # first round: a vest, or a better pistol
        if f.armor < 100 and not buy(g, f, "vest" if f.pid or random.random() < .7 else "deagle"):
            buy(g, f, "vest")
        return
    if not f.prim:
        m = f.money
        if not f.pid and m >= 5800 and random.random() < .22:
            buy(g, f, "awp")
        elif m >= 3550:
            buy(g, f, "m4a1" if m >= 3900 and random.random() < (.35 if side else .65) else "ak47")
        elif m >= 2150 or f.pid and m >= 1500:
            buy(g, f, "mp5" if f.pid or random.random() < .7 else "nova")
        elif m >= 1750:
            buy(g, f, "nova")
    if f.armor < 100 or not f.helmet:
        if not buy(g, f, "helmet") and f.armor < 60:
            buy(g, f, "vest")
    if not side and (f.pid or random.random() < .6):
        buy(g, f, "kit")
    for k in ("frag", "smoke"):
        if f.pid or random.random() < .7:
            buy(g, f, k)


def shop_bots(g, team, last):
    """Bots save together and spend together, so their team isn't half armed every round."""
    mates = [f for f in g.fighters if f.team == team]
    rich = sum(f.money + (WEAPONS[f.prim]["price"] if f.prim else 0) for f in mates) / len(mates)
    spend = last or rich <= 1000 or rich >= 2900 or random.random() < .15
    for f in mates:
        if f.bot is not None:
            quick_buy(g, f, spend or bool(f.prim))


def end_round(g, winner, why):
    if g.phase == "end":
        return
    g.score[winner] += 1
    g.last = {"win": winner, "why": why}
    g.phase = "end"
    g.loss[winner], g.loss[1 - winner] = 0, g.loss[1 - winner] + 1
    lost = min(MONEY["most"], MONEY["loss"] + MONEY["more"] * (g.loss[1 - winner] - 1))
    if winner != g.att and g.bomb["s"] in ("planted", "defused"):
        lost += MONEY["planted"]
    for f in g.fighters:
        earn(f, lost if f.team != winner else MONEY["bomb"] if why in ("defused", "exploded") else MONEY["win"])
    a, b = g.score
    reg = regular(g)
    if g.round <= reg:
        done = max(a, b) >= g.need
    else:
        done = (g.round - reg) % 2 == 0 and (a != b or g.round >= reg + 4)  # two overtime pairs, then it's a draw
    g.clock = T["half"] if g.round == reg // 2 or done else T["end"]
    say(g, "end", winner, why, 1 if g.round == reg // 2 and not done else 0)
    if done:
        g.over, g.winner, g.overT = True, None if a == b else (0 if a > b else 1), g.clock


# ---------- shooting ----------

def past(g, f, lag):
    """Where f stood `lag` seconds ago: (x, y, z, height)."""
    n = len(g.hist)
    if lag > .01 and n:
        back = min(lag, MAX_REWIND) / g.dt
        k = int(back)
        mix = back - k
        new = g.hist[-k].get(f.id) if 0 < k <= n else None
        old = g.hist[-min(k + 1, n)].get(f.id)
        if new is None:
            new = (f.x, f.y, f.z, LOW if f.crouch else HIGH)
        if old:
            return tuple(a + (b - a) * mix for a, b in zip(new, old))
    return f.x, f.y, f.z, LOW if f.crouch else HIGH


def strike(ox, oy, oz, dx, dy, dz, p, far):
    """Does this shot touch a body at p? (distance, part) or None. Heads are a little generous, for phones."""
    px, py, pz, h = p
    a = dx * dx + dz * dz
    if a < 1e-6:
        return None
    rx, rz = ox - px, oz - pz
    b = rx * dx + rz * dz
    c = rx * rx + rz * rz
    for r, lo, hi, part in ((.2, h - .34, h + .05, "head"), (.36, h * .47, h - .33, "body"), (.3, -.02, h * .47, "leg")):
        q = b * b - a * (c - r * r)
        if q < 0:
            continue
        t = (-b - math.sqrt(q)) / a
        if t < 0:
            t = 0.0 if c < r * r else -1
        if 0 <= t < far and lo <= oy + dy * t - py <= hi:
            return t, part
        t2 = (-b + math.sqrt(q)) / a  # a steep shot can come in through the top
        if 0 < t2 < far and lo <= oy + dy * t2 - py <= hi:
            return t2, part
    return None


def fire(g, f, w, origin, dirs, lag):
    """One pull of the trigger, already allowed. Returns nothing; everyone hears about it through say()."""
    W = WEAPONS[w]
    ox, oy, oz = origin
    reach = W.get("reach", 90)
    foes = [(o, past(g, o, lag)) for o in g.fighters if o.alive and o.team != f.team]
    ends, total, worn = [], {}, {}
    for dx, dy, dz in dirs:
        far = g.world.ray(ox, oy, oz, dx, dy, dz, reach)
        best = None
        for o, p in foes:
            got = strike(ox, oy, oz, dx, dy, dz, p, best[0] if best else far)
            if got:
                best = (got[0], got[1], o)
        if best:
            t, part, o = best
            k = clamp((t - W["near"]) / max(.1, W["far"] - W["near"]), 0, 1)
            amt = W["dmg"] * (1 - k * (1 - W["low"])) * {"head": W["head"], "leg": W["leg"], "body": 1}[part]
            if w == "knife" and math.cos(o.yaw - f.yaw) > .3:   # from behind
                amt = 130
            if part != "leg" and o.armor - worn.get(o.id, 0) > 0 and (part == "body" or o.helmet):
                worn[o.id] = worn.get(o.id, 0) + amt * (1 - W["pen"]) * .5
                amt *= W["pen"]
            was = total.get(o.id, (0, False))
            total[o.id] = (was[0] + amt, was[1] or part == "head")
            far = t
        ends += [round(ox + dx * far, 2), round(oy + dy * far, 2), round(oz + dz * far, 2), 1 if best else 0]
    say(g, "shot", f.id, WK.index(w), round(ox, 2), round(oy, 2), round(oz, 2), ends)
    for i, n in worn.items():
        g.by[i].armor = max(0, int(g.by[i].armor - max(1, n)))
    for i, (amt, head) in total.items():
        hurt(g, g.by[i], amt, f, w, head)
    f.bot is None or f.bot.update(shot=g.t)
    for o in g.fighters:  # bots hear it
        if o.bot is not None and o.team != f.team and o.alive and not o.bot.get("foe") and w != "knife" and (o.x - f.x) ** 2 + (o.z - f.z) ** 2 < 24 ** 2:
            o.bot["heard"] = (f.x, f.z, g.t)


def hurt(g, o, amt, by, w, head=False):
    if not o.alive or g.phase == "freeze":
        return
    amt = min(int(round(amt)), o.hp)
    o.hp -= amt
    if by and by is not o and by.team != o.team:
        by.dmg += amt
        o.hurt[by.id] = o.hurt.get(by.id, 0) + amt
    say(g, "hit", by.id if by else 0, o.id, amt, 1 if head else 0, 1 if o.hp <= 0 else 0)
    if o.bot is not None and by and by.team != o.team:
        o.bot["heard"] = (by.x, by.z, g.t)
    if o.hp > 0:
        return
    o.alive, o.use, o.prog = False, False, 0.0
    o.d += 1
    helper = 0
    if by and by is not o and by.team != o.team:
        by.k += 1
        earn(by, WEAPONS[w]["pay"] if w in WEAPONS else 300)
        for i, n in o.hurt.items():
            if i != by.id and n >= 35:
                g.by[i].a += 1
                helper = i
    say(g, "kill", by.id if by else 0, o.id, w, 1 if head else 0, helper)
    if g.bomb["s"] == "carried" and g.bomb["by"] == o.id:
        drop_bomb(g, o)
    gun = o.prim or (o.side if o.side != START_GUN else None)
    if gun:
        drop_gun(g, o, gun, .5)
    if o.kit:
        drop_item(g, o, "kit", 0)
        o.kit = False


def drop_bomb(g, f, toss=False):
    x, y, z = floor_spot(g, f, 1.6 if toss else 0)
    g.bomb.update(s="dropped", by=0, x=x, y=y, z=z, no=f.id, noT=g.t + 1.5)
    say(g, "drop", f.id)


def throw(g, f, kind, origin, d):
    if kind == "frag" and f.frag > 0:
        f.frag -= 1
    elif kind == "smoke" and f.smoke > 0:
        f.smoke -= 1
    else:
        return
    g.nades.append({"id": g.evn + 1, "k": kind, "x": origin[0], "y": origin[1], "z": origin[2], "t": 0.0, "by": f.id,
                    "vx": d[0] * NADE_V, "vy": d[1] * NADE_V + 2.2, "vz": d[2] * NADE_V})
    f.bought.pop(kind, None)
    say(g, "throw", f.id, kind)


def fly(g, n, dt):
    """Moves one grenade, bouncing off walls. Returns False once it's gone off."""
    n["t"] += dt
    n["vy"] -= NADE_G * dt
    v = math.sqrt(n["vx"] ** 2 + n["vy"] ** 2 + n["vz"] ** 2)
    if v > .4:
        dx, dy, dz = n["vx"] / v, n["vy"] / v, n["vz"] / v
        go = v * dt
        t = g.world.ray(n["x"], n["y"], n["z"], dx, dy, dz, go + .1)
        if t < go + .08:
            go = max(0.0, t - .1)
            hx, hy, hz = n["x"] + dx * (t + .03), n["y"] + dy * (t + .03), n["z"] + dz * (t + .03)
            bx, by, bz = n["x"] + dx * go, n["y"] + dy * go, n["z"] + dz * go
            S = g.world.solid
            if hy <= 0 or S(bx, hy, bz):
                n["vy"] *= -.42
                n["vx"] *= .72
                n["vz"] *= .72
            elif S(hx, by, bz):
                n["vx"] *= -.5
            elif S(bx, by, hz):
                n["vz"] *= -.5
            else:
                n["vx"] *= -.5
                n["vz"] *= -.5
            if v > 2:
                say(g, "clink", round(bx, 1), round(by, 1), round(bz, 1))
        n["x"] += dx * go
        n["y"] = max(.08, n["y"] + dy * go)
        n["z"] += dz * go
    if n["k"] == "frag" and n["t"] > 1.8:
        by = g.by[n["by"]]
        say(g, "boom", round(n["x"], 2), round(n["y"], 2), round(n["z"], 2))
        for o in g.fighters:
            if not o.alive or (o.team == by.team and o is not by):
                continue
            d = math.dist((o.x, o.y + .9, o.z), (n["x"], n["y"], n["z"]))
            if d < BLAST_R and (g.world.clear(n["x"], n["y"] + .15, n["z"], o.x, o.y + 1.0, o.z) or g.world.clear(n["x"], n["y"] + .15, n["z"], o.x, o.y + 1.6, o.z)):
                amt = BLAST_DMG * (1 - d / BLAST_R) ** .8
                if o.armor > 0:
                    o.armor = max(0, int(o.armor - amt * .2))
                    amt *= .62
                hurt(g, o, amt, by, "frag")
        return False
    if n["k"] == "smoke" and (n["t"] > 1.5 and v < 1.5 or n["t"] > 2.6):
        g.smokes.append({"id": n["id"], "x": n["x"], "y": n["y"], "z": n["z"], "t": SMOKE_SEC})
        say(g, "smoke", round(n["x"], 2), round(n["y"], 2), round(n["z"], 2))
        return False
    return True


def smoked(g, ax, ay, az, bx, by, bz):
    """Is there smoke between two points?"""
    for s in g.smokes:
        dx, dy, dz = bx - ax, by - ay, bz - az
        L = dx * dx + dy * dy + dz * dz or 1
        t = clamp(((s["x"] - ax) * dx + (s["y"] + 1.2 - ay) * dy + (s["z"] - az) * dz) / L, 0, 1)
        if (ax + dx * t - s["x"]) ** 2 + (ay + dy * t - s["y"] - 1.2) ** 2 + (az + dz * t - s["z"]) ** 2 < (SMOKE_R * .85) ** 2:
            return True
    return False


# ---------- what people send ----------

def control(g, f, inp, now):
    """A person's newest position and buttons."""
    if inp["fix"] == f.fix and f.alive:
        x, y, z = inp["x"], inp["y"], inp["z"]
        gap = clamp(now - f.last, 0, 1.0) if f.last else .3
        limit = RUN * 1.3 * gap + .8
        if g.phase == "freeze":
            limit = .6
        if math.hypot(x - f.x, z - f.z) > limit or not -.2 < y < 9 or g.world.solid(x, y + .7, z):
            f.fix += 1   # not possible: their screen goes back to where the server has them
        else:
            f.x, f.y, f.z = x, y, z
        f.last = now
    f.yaw, f.pitch, f.crouch = inp["yaw"], inp["pitch"], bool(inp["cr"])
    f.use = bool(inp["use"])
    if inp["cur"] != f.cur and f.alive:
        f.cur, f.reload, f.draw = inp["cur"], 0.0, T["swap"]
    f.lag = clamp(g.t - inp["vt"], 0, MAX_REWIND) if inp["vt"] else 0.0


def order(g, f, e):
    """One thing a person did, in order: a shot, a reload, a throw, something bought, dropped or picked up."""
    k = e[0]
    if k == "buy":
        buy(g, f, e[1])
    elif k == "sell":
        sell(g, f, e[1])
    elif k == "auto" and can_buy(g, f):
        quick_buy(g, f)
    elif k == "drop" and f.alive and f.prog <= 0:
        drop_gun(g, f, e[1], 1.9)
    elif k == "take" and f.alive and f.prog <= 0:
        it = next((q for q in g.loot if q["id"] == e[1]), None)
        if it and (f.x - it["x"]) ** 2 + (f.z - it["z"]) ** 2 < 2.6 ** 2 and abs(f.y - it["y"]) < 1.8:
            take(g, f, it)
    if not f.alive or g.phase == "freeze":
        return
    if k == "shot":
        w, o, dirs = e[1], e[2], e[3]
        if w != f.weapon or math.dist(o, (f.x, f.eye(), f.z)) > 2.0:
            return
        W = WEAPONS[w]
        if w != "knife":
            if f.mag[w] <= 0 or f.reload > 0:
                return
        if f.cool > .12:   # a little slack: messages bunch up on slow connections
            return
        f.cool = max(f.cool, -.15) + 1 / W["rate"]
        if w != "knife":
            f.mag[w] -= 1
        f.prog = 0.0
        fire(g, f, w, o, dirs[:W.get("pellets", 1)], f.lag)
    elif k == "reload":
        start_reload(g, f)
    elif k == "throw":
        if math.dist(e[2], (f.x, f.eye(), f.z)) < 2.0 and e[1] in ("frag", "smoke"):
            throw(g, f, e[1], e[2], e[3])
    elif k == "dropb":
        if g.bomb["s"] == "carried" and g.bomb["by"] == f.id:
            drop_bomb(g, f, True)


def start_reload(g, f):
    w = f.weapon
    if w != "knife" and f.reload <= 0 and f.mag[w] < WEAPONS[w]["mag"] and f.res[w] > 0:
        f.reload = WEAPONS[w]["reload"]
        say(g, "reload", f.id)


# ---------- the bomb ----------

def in_site(g, x, z):
    for s, (x0, z0, x1, z1) in g.world.m["sites"].items():
        if x0 <= x <= x1 and z0 <= z <= z1:
            return s
    return ""


def bomb_step(g, dt):
    b = g.bomb
    if b["s"] == "carried":
        c = g.by[b["by"]]
        b["x"], b["y"], b["z"] = c.x, c.y, c.z
        s = in_site(g, c.x, c.z)
        if g.phase == "live" and c.use and s and c.y < 1.2:
            c.prog += dt / T["plant"]
            if c.prog >= 1:
                c.prog, c.use, c.plants = 0.0, False, c.plants + 1
                earn(c, MONEY["plant"])
                b.update(s="planted", by=c.id, x=c.x, y=c.y, z=c.z, site=s)
                g.phase, g.clock = "planted", T["fuse"]
                say(g, "planted", c.id, s)
        else:
            c.prog = 0.0
    elif b["s"] == "dropped" and g.phase in ("live", "freeze"):
        for f in g.fighters:
            if f.alive and f.team == g.att and not (f.id == b["no"] and g.t < b["noT"]) and (f.x - b["x"]) ** 2 + (f.z - b["z"]) ** 2 < 1.3 ** 2 and abs(f.y - b["y"]) < 1.4:
                b.update(s="carried", by=f.id)
                say(g, "pick", f.id)
                break
    elif b["s"] == "planted" and g.phase == "planted":
        busy = None
        for f in g.fighters:
            near = f.alive and f.team != g.att and f.use and (f.x - b["x"]) ** 2 + (f.z - b["z"]) ** 2 < 1.9 ** 2 and abs(f.y - b["y"]) < 1.5
            if near and (busy is None or f.prog > busy.prog):
                if busy:
                    busy.prog = 0.0
                busy = f
            elif f.team != g.att:
                f.prog = 0.0
        if busy:
            if busy.prog == 0:
                say(g, "defusing", busy.id)
            busy.prog += dt / T["kit" if busy.kit else "defuse"]
            if busy.prog >= 1:
                busy.prog, busy.use, busy.defuses = 0.0, False, busy.defuses + 1
                b["s"] = "defused"
                earn(busy, MONEY["defuse"])
                say(g, "defused", busy.id)
                end_round(g, 1 - g.att, "defused")


def explode_bomb(g):
    b = g.bomb
    b["s"] = "gone"
    say(g, "blast", round(b["x"], 2), round(b["y"], 2), round(b["z"], 2))
    end_round(g, g.att, "exploded")
    for o in g.fighters:
        d = math.dist((o.x, o.z), (b["x"], b["z"]))
        if o.alive and d < 22:
            hurt(g, o, 260 * (1 - d / 22), None, "bomb")


# ---------- bots ----------

def plan_round(g):
    """Before each round the bots pick a plan: which site, who takes which way, and whether to rush or wait."""
    sites = list(g.world.m["sites"])
    site = random.choice(sites)
    rush = random.random() < .45
    g.plan = {"site": site, "go": 0 if rush else random.uniform(14, 38), "seen": {s: {} for s in sites}, "swung": False}
    att = [f for f in g.fighters if f.bot is not None and f.team == g.att]
    dfn = [f for f in g.fighters if f.bot is not None and f.team != g.att]
    lanes = list(g.world.m["ways"][site])
    random.shuffle(lanes)
    main = lanes[0]
    for i, f in enumerate(att):
        lane = main if random.random() < (.6 if rush else .35) else lanes[i % len(lanes)]
        f.bot.update(way=list(g.world.m["ways"][site][lane]), wait=random.uniform(0, 1.6) + (1.2 if g.bomb["by"] == f.id else 0), stop=random.randint(1, 2))
    random.shuffle(dfn)
    people = [f for f in g.fighters if f.bot is None and f.team != g.att]
    n = len(dfn)
    posts = (sites * 3)[:n] if n + len(people) < 5 or random.random() < .3 else (sites * 2)[:n - 1] + ["mid"] if n else []
    for f, s in zip(dfn, posts):
        guard(g, f, s)


def guard(g, f, s):
    """Sends a defending bot to a good spot that watches one way into the site."""
    if s == "mid":
        x, z = random.choice(g.world.m["mid"])
        f.bot.update(post="mid", hold=(x, z, x * .4, 0.0))
        return
    spots = g.world.hold_spots(s)
    taken = [o.bot["hold"][:2] for o in g.fighters if o.bot and o is not f and o.alive and o.bot.get("hold")]
    watched = [o.bot["hold"][2:] for o in g.fighters if o.bot and o is not f and o.alive and o.bot.get("hold")]
    free = [h for h in spots if h[:2] not in taken] or spots
    fresh = [h for h in free if h[2:] not in watched] or free
    f.bot.update(post=s, hold=random.choice(fresh))


def look_around(g, f, B, react):
    """Finds the closest enemy this bot can see. Runs a few times a second, not every step."""
    ex, ey, ez = f.x, f.eye(), f.z
    best, bd = None, 1e9
    fx, fz = math.sin(f.yaw), -math.cos(f.yaw)
    foe = B.get("foe")
    for o in g.fighters:
        if not o.alive or o.team == f.team:
            continue
        dx, dz = o.x - ex, o.z - ez
        d = math.hypot(dx, dz)
        if d > 62 or d >= bd or (d > 2.5 and o.id != foe and (dx * fx + dz * fz) / d < .35):
            continue
        top = o.y + (LOW if o.crouch else HIGH) - .15
        if not g.world.clear(ex, ey, ez, o.x, top, o.z) or g.smokes and smoked(g, ex, ey, ez, o.x, top, o.z):
            continue
        best, bd = o, d
    if best:
        if foe != best.id:
            B["foe"], B["seenT"] = best.id, g.t
            B["react"] = react * random.uniform(.7, 1.35) * (.6 if g.t - B.get("lostT", -9) < 2.5 else 1)
            if f.team != g.att and g.phase == "live" and math.hypot(f.vx, f.vz) < .6:   # holding a spot, already watching it
                B["react"] *= HOLD_EDGE[g.map]
        B["foeAt"], B["foeT"] = (best.x, best.z), g.t
        if g.phase == "live" and f.team != g.att:   # tell the team
            for s, (x0, z0, x1, z1) in g.world.m["sites"].items():
                if x0 - 9 < best.x < x1 + 9 and z0 - 6 < best.z < z1 + 14:
                    g.plan["seen"][s][best.id] = g.t
                    if g.bomb["s"] == "carried" and g.bomb["by"] == best.id:
                        g.plan["seen"][s]["bomb"] = g.t
    elif foe:
        B["foe"], B["lostT"] = None, g.t


def walk(g, f, B, goal, dt, speed, face=True):
    """One step along the shortest way to `goal`. Returns the walking distance left."""
    w = g.world
    field = w.field(*goal)
    i = w.at(f.x, f.z)
    if not w.near[i]:
        i = w.open_near(f.x, f.z)
        B.pop("next", None)
    left = field[i]
    if left < .9:
        f.vx *= .6
        f.vz *= .6
        return left
    if B.get("goal") != goal or g.t >= B.get("nextT", 0) or "next" not in B:
        path, j = [], i
        for _ in range(7):
            k = min(w.near[j], key=lambda q: field[q[0]] + q[1] * .001, default=None)
            if not k or field[k[0]] >= field[j]:
                break
            j = k[0]
            path.append(j)
        B["goal"], B["nextT"] = goal, g.t + .18
        B["next"] = w.mid(path[0]) if path else (f.x, f.z)
        for j in reversed(path[1:]):  # cut the corner as far as the floor allows
            if straight(w, f.x, f.z, *w.mid(j)):
                B["next"] = w.mid(j)
                break
    tx, tz = B["next"]
    dx, dz = tx - f.x, tz - f.z
    d = math.hypot(dx, dz) or 1
    k = min(1, dt * 9)
    f.vx += (dx / d * speed - f.vx) * k
    f.vz += (dz / d * speed - f.vz) * k
    slide(g, f, dt)
    if face:
        B["look"] = (f.x + dx / d * 8, f.z + dz / d * 8)
    if d < .35:
        B["nextT"] = 0
    return left


def straight(w, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    d = math.hypot(dx, dz) or 1
    sx, sz = -dz / d * .33, dx / d * .33
    n = int(d / .45) + 1
    last = w.floor[w.at(ax, az)]
    for k in range(1, n + 1):
        x, z = ax + dx * k / n, az + dz * k / n
        i = w.at(x, z)
        f = w.floor[i]
        if f is None or not w.near[i] or last is None or abs(f - last) > fuse_maps.STEP or w.floor[w.at(x + sx, z + sz)] is None or w.floor[w.at(x - sx, z - sz)] is None:
            return False
        last = f
    return True


def slide(g, f, dt):
    """Moves a bot by its speed, staying on squares it can stand on."""
    w = g.world
    for o in g.fighters:   # don't stand inside each other
        if o is not f and o.alive:
            dx, dz = f.x - o.x, f.z - o.z
            d = dx * dx + dz * dz
            if .0001 < d < .64:
                d = math.sqrt(d)
                f.vx += dx / d * (0.8 - d) * 5
                f.vz += dz / d * (0.8 - d) * 5
    here = w.floor[w.at(f.x, f.z)] or 0.0
    for nx, nz in ((f.x + f.vx * dt, f.z + f.vz * dt), (f.x + f.vx * dt, f.z), (f.x, f.z + f.vz * dt)):
        i = w.at(nx, nz)
        if w.near[i] and abs(w.floor[i] - here) <= fuse_maps.STEP:
            f.x, f.z = nx, nz
            f.y += clamp(w.floor[i] - f.y, -6 * dt, 6 * dt)
            return
    f.vx = f.vz = 0.0


def think(g, f, dt):
    B = f.bot
    react, err, turn, every = SKILL[g.skill]
    if g.t >= B.get("lookT", 0):
        B["lookT"] = g.t + every * random.uniform(.8, 1.3)
        look_around(g, f, B, react)
    w = f.weapon
    if f.mag.get(w, 1) <= 0 and f.reload <= 0:
        if f.res[w] > 0:
            start_reload(g, f)
        elif f.cur == 0 and f.side:
            f.cur, f.draw = 1, T["swap"]
    foe = g.by.get(B.get("foe") or 0)
    f.use = False
    b = g.bomb
    left = g.clock
    if foe and foe.alive:
        duel(g, f, B, foe, dt, err, turn)
        hurry = g.phase == "planted" and f.team != g.att and left < 9
        if not hurry:
            return
    elif f.mag.get(w, 0) < WEAPONS[w]["mag"] * .45 and f.reload <= 0 and g.t - B.get("foeT", -9) > 1.5 and f.res.get(w, 0) > 0:
        start_reload(g, f)
    f.crouch = False
    run = RUN * WEAPONS[w]["speed"] * .97
    B["look"] = None
    grab = better_gun(g, f, B)
    if g.phase == "end":
        f.vx = f.vz = 0
    elif grab:
        walk(g, f, B, (grab["x"], grab["z"]), dt, run)
    elif f.team == g.att:
        attack(g, f, B, b, left, run, dt)
    else:
        defend(g, f, B, b, left, run, dt)
    # where to look: a noise, the last place an enemy was, or where we're going
    heard = B.get("heard")
    look = B.get("look")
    if B.get("foeAt") and g.t - B.get("foeT", -99) < 1.8:
        look = B["foeAt"]
        maybe_nade(g, f, B, look)
    elif heard and g.t - heard[2] < 1.6 and not f.use:
        look = heard[:2]
    if look:
        yaw, _ = aim_at(f.x, 0, f.z, look[0], 0, look[1])
        f.yaw = turn_to(f.yaw, yaw + math.sin(g.t * .9 + f.id) * .12, turn * .8 * dt)
        f.pitch *= .85


def better_gun(g, f, B):
    """A clearly better gun lying close by, worth a short detour."""
    if not g.loot or g.phase != "live" or g.bomb["by"] == f.id or g.t < B.get("grabT", 0):
        return None
    it = next((q for q in g.loot if q["id"] == B.get("grab")), None)
    if it:
        if g.t < B["grabEnd"]:
            return it
        B.update(grab=0, grabT=g.t + 12)   # couldn't reach it: leave it
        return None
    B["grabT"] = g.t + .5
    mine = WEAPONS[f.prim]["price"] if f.prim else 0
    for q in g.loot:
        if q["k"] != "kit" and WEAPONS[q["k"]]["slot"] == 0 and WEAPONS[q["k"]]["price"] > mine + 900 and (q["x"] - f.x) ** 2 + (q["z"] - f.z) ** 2 < 64:
            B.update(grab=q["id"], grabEnd=g.t + 4, grabT=0)
            return q
    return None


def duel(g, f, B, foe, dt, err, turn):
    """Shooting at someone: settle the aim, side-step between bursts."""
    W = WEAPONS[f.weapon]
    d = math.dist((f.x, f.z), (foe.x, foe.z))
    if g.t >= B.get("errT", 0):
        B["errT"] = g.t + random.uniform(.22, .42)
        moving = math.hypot(foe.vx, foe.vz) if foe.bot is not None else 2.5
        settle = clamp(1.7 - (g.t - B["seenT"]) * .75, .6, 1.7)
        s = err * settle * (1 + moving * .09) * (.55 if f.weapon == "awp" else 1)
        if f.team != g.att and g.phase == "live" and B.get("hold") and math.dist((f.x, f.z), B["hold"][:2]) < 1.5:   # settled in
            s *= HOLD_EDGE[g.map]
        B["err"] = (random.gauss(0, s), random.gauss(0, s * .55))
        B["head"] = random.random() < (.32 if g.skill == "hard" else .16)
    h = LOW if foe.crouch else HIGH
    yaw, pitch = aim_at(f.x, f.eye(), f.z, foe.x, foe.y + h * (.9 if B["head"] else .66), foe.z)
    yaw, pitch = yaw + B["err"][0], pitch + B["err"][1]
    f.yaw = turn_to(f.yaw, yaw, turn * dt)
    f.pitch += clamp(pitch - f.pitch, -turn * dt, turn * dt)
    off = abs((yaw - f.yaw + math.pi) % (2 * math.pi) - math.pi)
    # feet
    if g.t >= B.get("stepT", 0):
        B["stepT"] = g.t + random.uniform(.35, .8)
        B["step"] = random.choice((-1, 0, 1)) if d > 6 else random.choice((-1, 1))
        f.crouch = d > 16 and random.random() < .3
    far = f.weapon in ("nova", "mp5") and d > (9 if f.weapon == "nova" else 22)
    side, fwd = B["step"] * 2.6, 3.4 if far else 0
    if f.reload > 0:
        fwd, side = -2.5, B["step"] * 3.5
    if f.crouch:
        side *= .4
    c, s = math.cos(f.yaw), math.sin(f.yaw)
    f.vx += (c * side + s * fwd - f.vx) * min(1, dt * 8)
    f.vz += (s * side - c * fwd - f.vz) * min(1, dt * 8)
    slide(g, f, dt)
    # trigger
    if g.t - B["seenT"] < B["react"] or f.reload > 0 or f.cool > 0 or f.draw > 0 or off > max(.05, .5 / max(d, 1)) or f.mag.get(f.weapon, 0) <= 0:
        return
    if g.t < B.get("restT", 0):
        return
    f.mag[f.weapon] -= 1
    f.cool = 1 / W["rate"] * (1 if W["auto"] else 1.25)
    B["burst"] = B.get("burst", 0) + 1
    if W["auto"] and B["burst"] >= (12 if d < 10 else 6 if d < 24 else 3):
        B["burst"], B["restT"] = 0, g.t + random.uniform(.18, .45)
    s = W.get("aimed", W["spread"]) + (.004 if f.weapon != "awp" else 0) + W["move"] * min(1, math.hypot(f.vx, f.vz) / RUN) ** 2
    dirs = [direction(f.yaw + random.gauss(0, s), f.pitch + random.gauss(0, s)) for _ in range(W.get("pellets", 1))]
    fire(g, f, f.weapon, (f.x, f.eye(), f.z), dirs, 0)


def maybe_nade(g, f, B, at):
    if B.get("nadeT", 0) > g.t or f.frag <= 0 or g.phase == "end":
        return
    B["nadeT"] = g.t + 1.2
    d = math.dist((f.x, f.z), at)
    if not 8 < d < 19 or random.random() > .3 or any(o.alive and o.team == f.team and o is not f and math.dist((o.x, o.z), at) < 5 for o in g.fighters):
        return
    yaw, _ = aim_at(f.x, 0, f.z, at[0], 0, at[1])
    pitch = .5 * math.asin(clamp(NADE_G * d / NADE_V ** 2, 0, 1)) - .08
    dx, dy, dz = direction(yaw, pitch)
    if g.world.ray(f.x, f.eye() + .2, f.z, dx, dy, dz, 5) < 5:
        return
    throw(g, f, "frag", (f.x, f.eye() + .1, f.z), (dx, dy, dz))


def attack(g, f, B, b, left, run, dt):
    m, x0 = g.world.m, None
    if g.phase == "planted":   # keep them off the bomb
        if "post" not in B:
            spots = []
            for _ in range(14):
                a, r = random.uniform(0, 6.28), random.uniform(5, 13)
                i = g.world.open_near(b["x"] + math.cos(a) * r, b["z"] + math.sin(a) * r)
                x, z = g.world.mid(i)
                if g.world.clear(x, (g.world.floor[i] or 0) + 1.5, z, b["x"], b["y"] + .8, b["z"]):
                    spots.append((x, z))
            B["post"] = random.choice(spots or [(b["x"], b["z"])])
        if walk(g, f, B, B["post"], dt, run) < 1.2:
            if g.t > B.get("scanT", 0):
                B["scanT"] = g.t + random.uniform(1.5, 3)
                B["scan"] = random.choice(m["doors"][b["site"]] + [[b["x"], b["z"]]])
            B["look"] = B["scan"]
            f.crouch = True
        return
    if b["s"] == "dropped":   # the closest two fetch it
        near = sorted((o for o in g.fighters if o.bot is not None and o.alive and o.team == g.att), key=lambda o: (o.x - b["x"]) ** 2 + (o.z - b["z"]) ** 2)[:2]
        if f in near:
            walk(g, f, B, (b["x"], b["z"]), dt, run)
            return
    passed = T["live"] - left
    if passed < B.get("wait", 0):
        return
    plan = g.plan
    carrier = g.by.get(b["by"]) if b["s"] == "carried" else None
    if carrier and carrier.bot is None:   # a person has the bomb: go where they go
        for s, (a0, c0, a1, c1) in m["sites"].items():
            if s != plan["site"] and a0 - 7 < carrier.x < a1 + 7 and c0 - 5 < carrier.z < c1 + 7:
                plan["site"], plan["go"] = s, 0
                for o in g.fighters:
                    if o.bot is not None and o.team == g.att:
                        o.bot["way"] = []
    way = B.get("way") or []
    if way:
        held = passed < plan["go"] and B.get("at", 0) >= B.get("stop", 9)
        if held:   # wait for the call, watching ahead
            B["look"] = way[0]
            f.crouch = True
            f.vx = f.vz = 0
            return
        if walk(g, f, B, tuple(way[0]), dt, run) < 2.2:
            way.pop(0)
            B["at"] = B.get("at", 0) + 1
        return
    x0, z0, x1, z1 = m["sites"][plan["site"]]
    if "spot" not in B or B.get("spotS") != plan["site"]:
        B["spotS"] = plan["site"]
        if carrier is f:
            B["spot"] = g.world.mid(g.world.open_near(random.uniform(x0 + 1.5, x1 - 1.5), random.uniform(z0 + 1.5, z1 - 1.5)))
        else:
            B["spot"] = random.choice(g.world.hold_spots(plan["site"]))[:2]
    if carrier is f and not in_site(g, *B["spot"]):
        B.pop("spot")
        return
    if walk(g, f, B, B["spot"], dt, run) < 1.2:
        if carrier is f and in_site(g, f.x, f.z):
            f.use, f.crouch = True, True
            f.vx = f.vz = 0
        else:
            B["look"] = m["doors"][plan["site"]][f.id % 3] if g.t % 6 < 3 else (0, m["spawn"]["def"][0][1])


def defend(g, f, B, b, left, run, dt):
    if g.phase == "planted":
        mates = [o for o in g.fighters if o.alive and o.team == f.team]
        busy = [o for o in mates if o is not f and o.prog > 0]
        d = walk(g, f, B, (b["x"], b["z"]), dt, run)
        if d < 1.6:
            quiet = g.t - max(B.get("foeT", -9), (B.get("heard") or (0, 0, -9))[2]) > 1.0
            if not busy and (quiet or left < 9 or f.prog > .5):
                f.use, f.crouch = True, True
                f.vx = f.vz = 0
                B["look"] = (b["x"] + .1, b["z"])
            else:
                B["look"] = g.world.m["doors"][b["site"]][int(g.t / 1.5) % 3]
        return
    plan = g.plan
    if not plan["swung"]:   # many enemies at one site: the others come over, one stays behind
        for s, seen in plan["seen"].items():
            now = [i for i, t in seen.items() if g.t - t < 9]
            if "bomb" in now or len(now) >= 2:
                plan["swung"] = True
                away = [o for o in g.fighters if o.bot is not None and o.alive and o.team == f.team and o.bot.get("post") != s]
                for o in away[1 if len(away) > 1 else 0:]:
                    guard(g, o, s)
    if b["s"] == "dropped" and f.id % 2 and plan["swung"]:
        B["look"] = (b["x"], b["z"])
    h = B.get("hold")
    if not h:
        guard(g, f, random.choice(list(g.world.m["sites"])))
        h = B["hold"]
    if walk(g, f, B, h[:2], dt, run) < 1.1:
        B["look"] = h[2:]
        f.crouch = (f.id + g.round) % 3 == 0


# ---------- one step ----------

def update(g, dt):
    g.t += dt
    g.dt = dt
    g.ev = [e for e in g.ev if g.t - e[0] < 1.2]
    if g.over and g.phase == "end":
        g.clock = max(0, g.clock - dt)
    for f in g.fighters:
        f.cool = max(-.15, f.cool - dt)
        f.draw = max(0, f.draw - dt)
        if f.reload > 0 and f.alive:
            f.reload -= dt
            if f.reload <= 0:
                f.reload = 0.0
                w = f.weapon
                n = min(WEAPONS[w]["mag"] - f.mag.get(w, 0), f.res.get(w, 0)) if w != "knife" else 0
                if n > 0:
                    f.mag[w] += n
                    f.res[w] -= n
        if f.bot is not None and f.alive and g.phase != "freeze":
            think(g, f, dt)
    g.hist.append({f.id: (f.x, f.y, f.z, LOW if f.crouch else HIGH) for f in g.fighters if f.alive})
    if g.nades:
        g.nades = [n for n in g.nades if fly(g, n, dt)]
    if g.smokes:
        for s in g.smokes:
            s["t"] -= dt
        g.smokes = [s for s in g.smokes if s["t"] > 0]
    bomb_step(g, dt)
    if g.loot:
        loot_step(g)
    if g.over:
        return
    g.clock -= dt
    if g.phase == "freeze":
        if g.clock <= 0:
            g.phase, g.clock = "live", T["live"]
            say(g, "go")
    elif g.phase in ("live", "planted"):
        alive = [any(f.alive for f in g.fighters if f.team == t) for t in (0, 1)]
        if not alive[1 - g.att]:
            end_round(g, g.att, "wiped")
        elif not alive[g.att] and g.phase == "live":
            end_round(g, 1 - g.att, "wiped")
        elif g.clock <= 0:
            if g.phase == "live":
                end_round(g, 1 - g.att, "time")
            else:
                explode_bomb(g)
    elif g.phase == "end" and g.clock <= 0:
        start_round(g)


# ---------- pictures for the screens ----------

def gid(g):
    return f"{g.id}-{g.sv}"


def pack_static(g):
    return {"gid": gid(g), "map": g.map, "need": g.need, "half": regular(g) // 2,
            "roster": [[f.id, f.pid or "", f.name, f.team] for f in g.fighters]}


PH = ["freeze", "live", "planted", "end"]
BS = ["carried", "dropped", "planted", "defused", "gone"]


def pack_snap(g):
    r = round
    b = g.bomb
    return {
        "gid": gid(g), "t": r(g.t, 3), "ph": PH.index(g.phase), "c": r(max(0, g.clock), 1), "rd": g.round, "sc": g.score, "att": g.att,
        "f": [[f.id, r(f.x, 2), r(f.y, 2), r(f.z, 2), r(f.yaw % (2 * math.pi), 3), r(f.pitch, 3), max(0, f.hp),
               (1 if f.alive else 0) | (2 if f.crouch else 0) | (4 if f.reload > 0 else 0), WK.index(f.weapon),
               f.mag.get(f.weapon, 0), f.res.get(f.weapon, 0), r(f.reload, 2), WK.index(f.prim) if f.prim else -1, f.frag, f.smoke,
               f.k, f.d, f.a, r(f.prog, 2), f.fix, f.ack, WK.index(f.side) if f.side else -1, f.money, f.armor, (1 if f.helmet else 0) | (2 if f.kit else 0),
               *([[f.mag.get(f.prim, 0), f.res.get(f.prim, 0), f.mag.get(f.side, 0), f.res.get(f.side, 0)], sum(1 << SHOP.index(k) for k in f.bought)] if f.pid else [])] for f in g.fighters],
        "b": [BS.index(b["s"]), b["by"], r(b["x"], 2), r(b["y"], 2), r(b["z"], 2), b["site"]],
        "n": [[n["id"], 0 if n["k"] == "frag" else 1, r(n["x"], 2), r(n["y"], 2), r(n["z"], 2)] for n in g.nades],
        "sm": [[s["id"], r(s["x"], 2), r(s["y"], 2), r(s["z"], 2), r(s["t"], 1)] for s in g.smokes],
        **({"w": [[q["id"], WK.index(q["k"]) if q["k"] in WEAPONS else -1, r(q["x"], 2), r(q["y"], 2), r(q["z"], 2), r(q["r"], 1)] for q in g.loot]}
           if g.t - g.lootT < .8 or int(g.t * 20) % 10 == 0 else {}),   # guns on the floor: when they change, and now and then
        "e": [e for _, e in g.ev],
        "l": g.last, "ov": 0 if not g.over else [1, g.winner],
    }
