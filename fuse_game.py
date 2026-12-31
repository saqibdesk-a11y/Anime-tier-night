"""Last Fuse — a first-person bomb game: attackers plant, defenders stop them (1–14 players + bots).

Works like Circle Royale (circle_game.py): the match runs here, in one background thread, 20 steps a
second (fuse_sim.py), and every player keeps one live connection open (GET /api/rooms/CODE/live).
Where a WebSocket can't get through, the page asks POST /api/rooms/CODE/rt over and over instead.
That live traffic is kept in memory only (RT below) and never saved with the room.
"""
import json
import math
import random
import threading
import time
import traceback

import fuse_maps
import fuse_sim as S
import livesock
import media
import regions
from circle_game import _Viewer, pings, self_timed
from media import Refuse

HOST_ACTIONS = {"settings", "start", "playagain", "tolobby", "kick", "shuffle"}

STEP = 1 / 20
MAX_LIVE = 40         # live connections per match
AWAY_SEC = 6          # no word from a player this long: a bot plays for them until they're back
GONE_SEC = 15         # the same with bots off: they leave the field until they're back
IDLE_END_SEC = 45     # nobody sent anything this long: the match ends
SIZES = (1, 2, 3, 4, 5, 6, 7)   # fighters per team
MAPS = (*fuse_maps.MAPS, "mix")

rooms = lock = changed = rid = None
RT = {}  # room code -> the running match (memory only)


def setup(rooms_, lock_, changed_, rid_):
    global rooms, lock, changed, rid
    rooms, lock, changed, rid = rooms_, lock_, changed_, rid_


def create(room, b):
    room.update({
        "game": "fuse",
        "phase": "lobby",
        "round": 0,
        "map": "mix",         # a map id, or "mix" to take turns
        "size": 5,            # fighters per team, bots included
        "mode": "bomb",       # one of fuse_sim.MODES
        "solo": False,        # everyone for themselves, where the mode allows it
        "length": "normal",   # short | normal | long
        "bots": True,         # bots fill the empty spots
        "skill": "normal",    # how good the bots are
        "teams": {},          # pid -> 0 (Blue) | 1 (Orange)
        "wins": {},
        "match": None,        # {id, map, humans:[pid], started}
        "last": None,
    })


def _small_team(room, but=None):
    n = [sum(1 for p, t in room["teams"].items() if t == i and p != but and p in room["players"]) for i in (0, 1)]
    return 0 if n[0] <= n[1] else 1


def on_join(room, pid):
    room.setdefault("wins", {}).setdefault(pid, 0)
    if pid not in room.setdefault("teams", {}):
        room["teams"][pid] = _small_team(room, pid)


def player_action(room, action, b, pid):
    if action == "team":
        if room.get("phase") == "playing":
            raise Refuse("You can change teams between matches.", 409)
        if b.get("team") in (0, 1):
            t = b["team"]
            if sum(1 for p, x in room["teams"].items() if x == t and p != pid and p in room["players"]) >= SIZES[-1]:
                raise Refuse("That team is full.", 409)
            room["teams"][pid] = t
        return True
    if action == "me":     # how you like to play, and who you play as. Counts from your next match
        p = room["players"][pid]
        if isinstance(b.get("easy"), bool):
            p["easy"] = b["easy"]
        if b.get("who") in ("", "trooper", *S.WHO):
            p["who"] = b["who"]
        return True
    if action == "hopin":   # arrived mid-match: take over a bot when the next round starts
        rt, m = RT.get(room["code"]), room.get("match")
        if room.get("phase") != "playing" or not (rt or room.get("remote")) or not m or pid in m["humans"]:
            raise Refuse("There's no match to join right now.", 409)
        if len(m["humans"]) >= (2 * SIZES[-1] if m.get("bots") is False else sum(1 for f in rt["g"].fighters) if rt else room["remote"]["spec"]["size"] * 2):
            raise Refuse("Every spot is taken. You can watch until the next match.", 409)
        m["humans"].append(pid)
        if rt:
            rt["g"].joins.append(_joiner(room, pid))
            rt["heard"][pid] = time.time() + 150   # their page only starts sending once they have a place
        return True
    raise Refuse("Unknown action.")


def _joiner(room, pid):
    p = room["players"][pid]
    return pid, p["name"], bool(p.get("easy")), p.get("who") if p.get("who") in ("trooper", *S.WHO) else ""


def _dump(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _stop(code):
    rt = RT.pop(code, None)
    if rt:
        rt["stop"] = True
        for c in list(rt["live"]):
            c.fresh.set()


def _start(room):
    people = [pid for pid, p in room["players"].items() if not p.get("wantSitout")]
    if not people:
        raise Refuse("Someone has to play! Turn off sitting out.", 409)
    regions.ready(room)
    teams = {0: [], 1: []}
    for pid in people[:2 * SIZES[-1]]:
        t = room["teams"].get(pid)
        t = t if t in (0, 1) else _small_team(room, pid)
        if len(teams[t]) >= SIZES[-1]:
            t = 1 - t
        teams[t].append(pid)
        room["teams"][pid] = t
    bots = room.get("bots") is not False
    if not bots:
        if room.get("mode") == "race" or room.get("solo") and room.get("mode") not in (None, "bomb"):
            if len(people) < 2:
                raise Refuse("Bots are off, so you need at least two players.", 409)
        elif not teams[0] or not teams[1]:
            raise Refuse("Bots are off, so each team needs at least one player.", 409)
    size = max(int(room.get("size") or 5) if bots else 1, len(teams[0]), len(teams[1]))
    room["round"] = room.get("round", 0) + 1
    pick = room.get("map")
    mode = room.get("mode") if room.get("mode") in S.MODES else "bomb"
    fit = fuse_maps.fit(mode)
    if pick not in fuse_maps.MAPS or mode == "bomb" and not fuse_maps.MAPS[pick]["sites"]:
        pick = fit[(room["round"] - 1) % len(fit)]
    mid = rid(6)
    spec = {"map": pick, "length": room.get("length") or "normal", "skill": room.get("skill") or "normal", "size": size, "mode": mode, "solo": bool(room.get("solo")), "bots": bots,
            "people": [{"pid": p, "name": room["players"][p]["name"], "team": t, "easy": bool(room["players"][p].get("easy")), "who": room["players"][p].get("who") or ""} for t in (0, 1) for p in teams[t]]}
    room["match"] = {"id": mid, "map": pick, "mode": mode, "bots": bots, "humans": teams[0] + teams[1], "started": time.time()}
    room["phase"], room["last"] = "playing", None
    _stop(room["code"])
    if not regions.send(room, spec):
        begin(room, spec)


def begin(room, spec):
    """Starts the match on this server. The room already says which match it is."""
    mid, people = room["match"]["id"], [p["pid"] for p in spec["people"]]
    g = S.new_game(mid, spec["map"], spec["length"], spec["skill"], spec["people"], spec["size"], spec.get("mode") or "bomb", bool(spec.get("solo")), spec.get("bots") is not False)
    _stop(room["code"])
    now = time.time()
    rt = {"m": mid, "g": g, "stop": False, "inputs": {}, "orders": {}, "heard": {p: now + 12 for p in people}, "lastIn": now,
          "static": b"null", "sid": "", "loot": b"[]", "lv": 0, "snap": b"null", "n": 0, "live": set(), "ping": {}}
    _pack(rt)
    RT[room["code"]] = rt
    threading.Thread(target=_run, args=(room["code"], rt), daemon=True, name="fuse-" + room["code"]).start()


def sync(room, rt, players, humans):
    """On a match server: the main server says who is in the room now. Under the lock."""
    for p in [p for p in room["players"] if p not in players]:
        room["players"].pop(p)
        rt["heard"][p] = 0   # a bot takes their place
    room["players"].update(players)
    for p in humans:
        if p not in room["match"]["humans"] and p in room["players"]:
            room["match"]["humans"].append(p)
            rt["g"].joins.append(_joiner(room, p))
            rt["heard"][p] = time.time() + 150   # their page only starts sending once they have a place


def _pack(rt):
    g = rt["g"]
    if rt["sid"] != S.gid(g):
        rt["static"], rt["sid"] = _dump(S.pack_static(g)), S.gid(g)
    rt["snap"], rt["n"] = _dump(S.pack_snap(g)), rt["n"] + 1
    for c in list(rt["live"]):
        c.fresh.set()


def _picture(rt, have):
    parts = [b'{"m":', _dump(rt["m"]), b',"n":', str(rt["n"]).encode(), b',"snap":', rt["snap"]]
    if have != rt["sid"]:
        parts += [b',"static":', rt["static"]]
    parts.append(b"}")
    return b"".join(parts)


class Viewer(_Viewer):
    def pump(self):
        rt, have, sent = self.rt, None, -1
        try:
            while not self.gone:
                self.fresh.wait(5)
                self.fresh.clear()
                if self.gone:
                    return
                if rt["stop"]:
                    self.sock.send(b'{"end":1}')
                    self.sock.bye()
                    return
                if rt["n"] == sent or (self.seen and rt["n"] - self.seen > 30 and rt["n"] % 10):
                    continue  # nothing new, or this connection is clogged: let it drain
                sent, now = rt["n"], rt["sid"]
                self.sock.send(self.probe(_picture(rt, have)))
                have = now
        except livesock.Closed:
            self.gone = True


def _apply_inputs(rt):
    g, now = rt["g"], time.time()
    for f in g.fighters:
        if not f.pid:
            continue
        away = now - rt["heard"].get(f.pid, 0) > (AWAY_SEC if g.bots else GONE_SEC)
        if not g.bots and away != f.away:
            f.away = away
            if away:
                S.step_out(g, f)
            else:
                f.back, f.fix = g.t, f.fix + 1
        if g.bots and away != (f.bot is not None):   # lost their connection (or closed the page): a bot fills in
            f.bot = {} if away else None
            f.away = away
            if away and g.mode == "bomb" and g.phase != "freeze" and f.team != g.att:
                S.guard(g, f, random.choice(list(g.world.m["sites"])))
            f.use, f.lean = False, 0.0
            if not away:
                f.fix += 1
        if away:
            continue
        inp = rt["inputs"].get(f.pid)
        if inp and not inp["used"]:
            inp["used"] = True
            S.control(g, f, inp, inp["at"])
        q = rt["orders"].get(f.pid)
        while q:
            n, e = q.pop(0)
            if n > f.ack:
                f.ack = n
                S.order(g, f, e)


def _run(code, rt):
    g, nxt = rt["g"], time.perf_counter()
    try:
        while not rt["stop"]:
            _apply_inputs(rt)
            S.update(g, STEP)
            nxt += STEP
            late = nxt - time.perf_counter()
            if late > -STEP or g.over:  # running late: catch up first, draw after
                _pack(rt)
            if g.over:
                g.overT -= STEP
                if g.overT <= 0:
                    _finish(code, rt)
                    return
            late = nxt - time.perf_counter()
            if late > 0:
                time.sleep(late)
            elif late < -1:
                nxt = time.perf_counter()
    except Exception:
        traceback.print_exc()
        with lock:
            room = rooms.get(code)
            if room and RT.get(code) is rt:
                _stop(code)
                room["phase"], room["match"] = "lobby", None
                media.chat_say(room, "Last Fuse hit a problem and the match stopped. Start a new one from the lobby.")
                changed(room)


def _finish(code, rt):
    g = rt["g"]
    with lock:
        room = rooms.get(code)
        m = room.get("match") if room else None
        if not room or RT.get(code) is not rt or room.get("phase") != "playing" or not m or m["id"] != rt["m"]:
            return
        res = [{"pid": f.pid or "", "name": f.name, "team": f.team, "k": f.k, "d": f.d, "a": f.a, "dmg": f.dmg,
                "plants": f.plants, "defuses": f.defuses, "lv": f.lv, "pts": f.lv * 100 + f.k if g.ladder else f.k * 2 + f.a + (f.plants + f.defuses) * 2} for f in g.fighters]
        res.sort(key=lambda r: (-r["pts"], r["d"]))
        if g.winner is not None:
            for r in res:
                if r["pid"] in room["players"] and r["team"] == g.winner:
                    room["wins"][r["pid"]] = room["wins"].get(r["pid"], 0) + 1
        best = next((r for r in res if g.winner is None or r["team"] == g.winner), res[0])
        room["last"] = {"match": m["id"], "map": g.map, "mode": g.mode, "solo": g.solo, "score": list(g.score), "winner": g.winner, "results": res, "mvp": best["name"], "mvpPid": best["pid"]}
        room["phase"] = "over"
        _stop(code)
        changed(room)


def host_action(room, action, b):
    if action == "settings":
        if room.get("phase") == "playing":
            raise Refuse("Settings can only be changed in the lobby.", 409)
        for key, allowed in (("map", MAPS), ("length", tuple(S.LENGTHS)), ("skill", tuple(S.SKILL)), ("size", SIZES), ("mode", tuple(S.MODES))):
            if b.get(key) in allowed:
                room[key] = b[key]
        for key in ("solo", "bots"):
            if isinstance(b.get(key), bool):
                room[key] = b[key]
        if room.get("mode", "bomb") == "bomb" and room["map"] in fuse_maps.MAPS and not fuse_maps.MAPS[room["map"]]["sites"]:
            room["map"] = "mix"   # a map without bomb sites
        regions.choose(room, b)
        return True

    if action == "shuffle":
        if room.get("phase") == "playing":
            raise Refuse("You can change teams between matches.", 409)
        pids = list(room["players"])
        random.shuffle(pids)
        for i, p in enumerate(pids):
            room["teams"][p] = i % 2
        return True

    if action in ("start", "playagain"):
        if room.get("phase") == "playing":
            raise Refuse("A match is already running.", 409)
        _start(room)
        return True

    if action == "tolobby":
        room["phase"], room["match"] = "lobby", None
        _stop(room["code"])
        return True

    if action == "kick":
        target = str(b.get("pid") or "")
        if target not in room["players"]:
            raise Refuse("Player not found.", 404)
        room["players"].pop(target, None)
        room["teams"].pop(target, None)
        rt = RT.get(room["code"])
        if rt:
            rt["heard"][target] = 0   # a bot takes their place
        return True

    raise Refuse("Unknown host action.")


# ---------- live controls ----------

def _num(v, lo, hi):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return 0.0
    if v != v:
        return 0.0
    return lo if v < lo else hi if v > hi else v


def _vec(v, lo, hi):
    v = v if isinstance(v, list) and len(v) >= 3 else [0, 0, 0]
    return tuple(_num(q, lo, hi) for q in v[:3])


def _unit(v):
    x, y, z = _vec(v, -1.01, 1.01)
    d = math.sqrt(x * x + y * y + z * z)
    return (x / d, y / d, z / d) if d > .1 else (0.0, 0.0, -1.0)


def _controls(rt, pid, raw):
    if not isinstance(raw, dict):
        return
    now = time.time()
    rt["lastIn"] = rt["heard"][pid] = now
    seq, prev = int(_num(raw.get("seq"), 0, 1e12)), rt["inputs"].get(pid)
    if not prev or seq > prev["seq"]:
        x, y, z = _vec(raw.get("p"), -200, 200)
        rt["inputs"][pid] = {"seq": seq, "at": now, "used": False, "x": x, "y": y, "z": z, "yaw": _num(raw.get("yaw"), -1e4, 1e4),
                             "pitch": _num(raw.get("pitch"), -1.6, 1.6), "cr": raw.get("cr"), "use": raw.get("use"), "sl": raw.get("sl"), "ln": _num(raw.get("ln"), -1, 1),
                             "cur": int(_num(raw.get("cur"), 0, 2)), "fix": int(_num(raw.get("fix"), -1, 1e9)), "vt": _num(raw.get("vt"), 0, 1e7)}
    # things done, in order. Unanswered ones are sent again; each has a number so none counts twice
    q = rt["orders"].setdefault(pid, [])
    last = q[-1][0] if q else 0
    for e in (raw.get("do") or [])[:24]:
        if not isinstance(e, list) or len(e) < 2:
            continue
        n, k = int(_num(e[0], 0, 1e9)), e[1]
        if n <= last or len(q) > 60:
            continue
        if k == "shot" and len(e) >= 5 and e[2] in S.WEAPONS and isinstance(e[4], list) and e[4]:
            q.append((n, ("shot", e[2], _vec(e[3], -200, 200), [_unit(d) for d in e[4][:12]])))
        elif k == "throw" and len(e) >= 5:
            q.append((n, ("throw", e[2], _vec(e[3], -200, 200), _unit(e[4]))))
        elif k in ("buy", "sell") and len(e) >= 3 and e[2] in S.SHOP:
            q.append((n, (k, e[2])))
        elif k == "drop" and len(e) >= 3 and e[2] in S.WEAPONS:
            q.append((n, ("drop", e[2])))
        elif k == "take" and len(e) >= 3:
            q.append((n, ("take", int(_num(e[2], 0, 1e9)))))
        elif k == "mark" and len(e) >= 3:
            q.append((n, ("mark", _vec(e[2], -200, 200), 1 if len(e) > 3 and e[3] else 0)))
        elif k in ("reload", "dropb", "auto"):
            q.append((n, (k,)))
        else:
            continue
        last = n


def live(code, sock):
    """Serves one live connection until the match or the connection ends. Runs without the server lock."""
    try:
        hello = json.loads(sock.recv())
        pid = str(hello.get("pid") or "")
        with lock:
            room, rt = rooms.get(code), RT.get(code)
            p = room["players"].get(pid) if room else None
            ok = bool(rt) and hello.get("m") == rt["m"] and len(rt["live"]) < MAX_LIVE
            real = bool(p) and p["key"] == hello.get("key")
    except (ValueError, AttributeError):
        return sock.bye()
    except livesock.Closed:
        return
    if not ok:
        return sock.bye()
    v = Viewer(sock, rt)
    rt["live"].add(v)
    v.fresh.set()
    threading.Thread(target=v.pump, daemon=True, name="live-" + code).start()
    touched = checked = 0.0
    try:
        while not v.gone and not rt["stop"]:
            if not real and time.time() - checked > 1:   # joined the room a moment ago: a match server hears about it a little later
                checked = time.time()
                with lock:
                    p = room["players"].get(pid)
                    real = bool(p) and p["key"] == hello.get("key")
            msg = json.loads(sock.recv())
            if not isinstance(msg, dict):
                break
            if "e" in msg:
                if real:
                    v.answered(msg["e"], pid)
                continue
            v.seen = max(v.seen, int(_num(msg.get("n"), 0, 1e9)))
            rt["lastIn"] = now = time.time()
            if real and "inp" in msg and pid in rt["heard"] and rt["heard"][pid] != 0:
                _controls(rt, pid, msg["inp"])
            elif real and "inp" in msg and any(f.pid == pid for f in rt["g"].fighters):
                with lock:
                    here = pid in room["players"]
                if here:
                    _controls(rt, pid, msg["inp"])
            if real and now - touched > 2:
                touched = now
                media.touch(code, pid)
    except (ValueError, TypeError, livesock.Closed):
        pass
    finally:
        v.gone = True
        v.fresh.set()
        rt["live"].discard(v)


def realtime(room, b, is_host, pid):
    """One live message over plain web requests. Runs under the server lock."""
    rt = RT.get(room["code"])
    m = room.get("match")
    if room.get("phase") != "playing" or not rt or not m or b.get("m") != rt["m"]:
        return {"phase": room.get("phase"), "m": rt["m"] if rt else None}
    rt["lastIn"] = time.time()
    if pid and pid in m["humans"] and "inp" in b:
        _controls(rt, pid, b.get("inp"))
        self_timed(rt, pid, b.get("lag"))
    return _picture(rt, b.get("have"))[:-1] + b',"pg":' + _dump([0, pings(rt)]) + b"}"


def tick(room):
    code = room.get("code")
    if room.get("remote"):
        return regions.tick(room)
    if room.get("phase") != "playing":
        _stop(code)
        return False
    rt = RT.get(code)
    m = room.get("match") or {}
    if not rt or rt.get("m") != m.get("id"):  # the server restarted mid-match: start over in the lobby
        room["phase"], room["match"] = "lobby", None
        return True
    if time.time() - rt["lastIn"] > IDLE_END_SEC:
        _stop(code)
        room["phase"], room["match"] = "lobby", None
        media.chat_say(room, "The match stopped because nobody was playing. Start a new one from the lobby.")
        return True
    return False


def public(room, viewer):
    r = {k: v for k, v in room.items() if k not in ("hostKey", "remote")}
    r["now"] = time.time()
    r["players"] = {pid: {k: v for k, v in p.items() if k != "key"} for pid, p in room["players"].items()}
    return r


def page_data():
    """Maps and gun numbers for the page, so both sides always agree."""
    return b'{"maps":' + fuse_maps.page_json() + b',"guns":' + _dump(S.WEAPONS) + b',"rules":' + _dump(
        {"run": S.RUN, "lean": S.LEAN, "smokeR": S.SMOKE_R, **S.T, "shop": S.SHOP, "gear": S.GEAR, "helmetOnly": S.HELMET_ONLY, "buyLive": S.BUY_LIVE, "buyNear": S.BUY_NEAR, "open": S.OPEN, "modes": S.MODES, "money": S.MONEY, "fits": {k: fuse_maps.fit(k) for k in S.MODES}}) + b"}"
