"""Circle Royale — a top-down battle royale where every player is a round badge (1–16 players + bots).

The server runs the match itself (circle_sim.py), in one background thread per match, 20 steps a second:
  - every player keeps one live connection open (GET /api/rooms/CODE/live, a WebSocket): their controls
    (move, aim, fire, reload...) go up, and a fresh picture of the arena comes down after every step;
  - where a WebSocket can't get through, the page asks POST /api/rooms/CODE/rt over and over instead;
  - each screen plays the pictures back a moment late so movement stays smooth, and shots are judged
    by what the shooter saw (see targets() in circle_sim.py);
  - nobody's phone runs the game, so the host's connection doesn't slow anyone else down,
    and a host whose screen sleeps doesn't freeze the match.
That live traffic is kept in memory only (RT below) and never saved with the room.
Each player's circle shows their anime avatar or a country flag (room["looks"][pid]).
"""
import json
import threading
import time
import traceback

import media
import circle_sim as S
import livesock
import regions
from media import Refuse

HOST_ACTIONS = {"settings", "start", "playagain", "tolobby", "kick"}

MAX_FIGHTERS = 16     # humans + bots in one arena
STEP = 1 / 20         # one step of the match (screens fill in the movement between steps)
MAX_BEHIND = 30       # pictures a screen may be behind before we stop sending more
MAX_LIVE = 48         # live connections per match
STAND_STILL_SEC = 1.2  # no controls from a player this long: their circle stops moving
IDLE_END_SEC = 45     # nobody sent anything this long: the match ends (everyone closed the page)

rooms = None
lock = None
changed = None
rid = None

RT = {}  # room code -> the running match (memory only)


def setup(rooms_, lock_, changed_, rid_):
    global rooms, lock, changed, rid
    rooms, lock, changed, rid = rooms_, lock_, changed_, rid_


def create(room, b):
    room.update({
        "game": "circle",
        "phase": "lobby",
        "round": 0,
        "mode": "guns",       # guns | melee
        "fill": 16,           # bots fill the arena up to this many fighters (0 = no bots)
        "looks": {},          # pid -> "" (avatar) or a flag code like "PK"
        "wins": {},           # pid -> matches won in this room
        "match": None,        # {id, humans:[pid], bots:n, started}
        "last": None,         # results of the last match
    })


def on_join(room, pid):
    room.setdefault("wins", {}).setdefault(pid, 0)
    room.setdefault("looks", {}).setdefault(pid, "")


def _clean_flag(code):
    code = str(code or "").strip().upper()
    return code if 2 <= len(code) <= 3 and code.isalpha() else ""


def player_action(room, action, b, pid):
    if action == "look":
        room.setdefault("looks", {})[pid] = _clean_flag(b.get("flag"))
        return True
    raise Refuse("Unknown action.")


def _dump(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _stop(code):
    rt = RT.pop(code, None)
    if rt:
        rt["stop"] = True
        for c in list(rt["live"]):
            c.fresh.set()


def _start(room):
    humans = [pid for pid, p in room["players"].items() if not p.get("wantSitout")][:MAX_FIGHTERS]
    if not humans:
        raise Refuse("Someone has to play! Turn off sitting out.", 409)
    regions.ready(room)
    fill = int(room.get("fill") or 0)
    bots = max(0, min(MAX_FIGHTERS, fill) - len(humans)) if fill else 0
    if len(humans) + bots < 2:
        bots = 1  # a lone player still gets someone to fight
    room["round"] = room.get("round", 0) + 1
    mid = rid(6)
    looks = room.get("looks") or {}
    spec = {"mode": room.get("mode") or "guns", "bots": bots,
            "people": [{"pid": pid, "name": room["players"][pid]["name"], "flag": looks.get(pid, "")} for pid in humans]}
    room["match"] = {"id": mid, "humans": humans, "bots": bots, "started": time.time()}
    room["phase"] = "playing"
    room["last"] = None
    _stop(room["code"])
    if not regions.send(room, spec):
        begin(room, spec)


def begin(room, spec):
    """Starts the match on this server. The room already says which match it is."""
    mid = room["match"]["id"]
    g = S.new_game(spec["mode"], spec["people"], spec["bots"])
    _stop(room["code"])
    now = time.time()
    rt = {"m": mid, "g": g, "stop": False, "inputs": {}, "seen": {}, "lastIn": now,
          "static": _dump(S.pack_static(g)), "lootN": -1, "loot": b"[]", "lv": 0, "snap": b"null", "n": 0,
          "live": set(), "ping": {}}
    _pack(rt)
    RT[room["code"]] = rt
    threading.Thread(target=_run, args=(room["code"], rt), daemon=True, name="circle-" + room["code"]).start()


def _pack(rt):
    g = rt["g"]
    if g.lootv != rt["lootN"]:
        rt["loot"], rt["lootN"], rt["lv"] = _dump(S.pack_loot(g)), g.lootv, rt["lv"] + 1
    rt["snap"], rt["n"] = _dump(S.pack_snap(g)), rt["n"] + 1
    for c in list(rt["live"]):
        c.fresh.set()


def sync(room, rt, players, humans):
    """On a match server: the main server says who is in the room now. Under the lock."""
    for p in [p for p in room["players"] if p not in players]:
        room["players"].pop(p)
    room["players"].update(players)


def _apply_inputs(rt):
    g, now = rt["g"], time.time()
    for f in g.fighters:
        if not f.pid or not f.alive:
            continue
        inp = rt["inputs"].get(f.pid)
        if not inp:
            continue
        inp["used"] = True
        i, s = f.input, rt["seen"].setdefault(f.pid, {"rl": 0, "hl": 0, "pk": 0, "sw": 0})
        if now - inp["at"] > STAND_STILL_SEC:  # their connection dropped: stand still
            i["mx"] = i["my"] = 0.0
            i["fire"] = False
        else:
            i["mx"], i["my"], i["ax"], i["ay"], i["fire"] = inp["mx"], inp["my"], inp["ax"], inp["ay"], bool(inp["f"])
        if inp["rl"] != s["rl"]:
            s["rl"], i["reload"] = inp["rl"], True
        if inp["hl"] != s["hl"]:
            s["hl"], i["heal"] = inp["hl"], True
        if inp["pk"] != s["pk"]:
            s["pk"], i["pickup"] = inp["pk"], True
        if inp["sw"] != s["sw"]:
            s["sw"], i["switchTo"] = inp["sw"], inp["to"]
        if inp["seq"] != f.ack:
            f.ack, f.ackT = inp["seq"], g.t
            # how late this player sees the others, and their own circle
            f.lag = max(0.0, min(S.MAX_REWIND, g.t - inp["vt"])) if inp["vt"] else 0.0
            f.ownLag = max(0.0, min(S.MAX_REWIND, g.t - inp["st"])) if inp["st"] else 0.0


def _clear_one_shots(g):
    for f in g.fighters:
        if f.pid:
            f.input.update(pickup=False, pickupId=None, reload=False, heal=False, switchTo=None)


def _run(code, rt):
    """The match's own loop: controls in, one step, a fresh picture out — 20 times a second."""
    g, nxt = rt["g"], time.perf_counter()
    try:
        while not rt["stop"]:
            _apply_inputs(rt)
            S.update(g, STEP)
            _clear_one_shots(g)
            nxt += STEP
            wait = nxt - time.perf_counter()
            if wait > -STEP or g.over:  # running late: catch up first, draw after
                _pack(rt)
                wait = nxt - time.perf_counter()
            if g.over:
                g.overT -= STEP
                if g.overT <= 0:
                    _finish(code, rt)
                    return
            if wait > 0:
                time.sleep(wait)
            elif wait < -1:  # the computer was asleep or very busy: don't race to catch up
                nxt = time.perf_counter()
    except Exception:
        traceback.print_exc()
        with lock:
            room = rooms.get(code)
            if room and RT.get(code) is rt:
                _stop(code)
                room["phase"], room["match"] = "lobby", None
                media.chat_say(room, "Circle Royale hit a problem and the match stopped. Start a new one from the lobby.")
                changed(room)


def _finish(code, rt):
    g = rt["g"]
    with lock:
        room = rooms.get(code)
        m = room.get("match") if room else None
        if not room or RT.get(code) is not rt or room.get("phase") != "playing" or not m or m["id"] != rt["m"]:
            return
        res = [{"pid": f.pid or "", "name": f.name, "place": f.place, "kills": f.kills, "bot": not f.pid,
                "flag": "" if f.pid else f.flag} for f in g.fighters]
        res.sort(key=lambda r: (r["place"] or 99, -r["kills"]))
        win = next((r for r in res if r["place"] == 1), None)
        if win and not win["bot"] and win["pid"] in room["players"]:
            room["wins"][win["pid"]] = room["wins"].get(win["pid"], 0) + 1
        room["last"] = {"match": m["id"], "results": res, "winner": win}
        room["phase"] = "over"
        _stop(code)
        changed(room)


def host_action(room, action, b):
    if action == "settings":
        if room.get("phase") != "lobby":
            raise Refuse("Settings can only be changed in the lobby.", 409)
        if b.get("mode") in ("guns", "melee"):
            room["mode"] = b["mode"]
        if "fill" in b:
            f = int(b["fill"])
            if f in (0, 8, 12, 16):
                room["fill"] = f
        regions.choose(room, b)
        return True

    if action in ("start", "playagain"):
        if room.get("phase") == "playing":
            raise Refuse("A match is already running.", 409)
        _start(room)
        return True

    if action == "tolobby":
        room["phase"] = "lobby"
        room["match"] = None
        _stop(room["code"])
        return True

    if action == "kick":
        target = str(b.get("pid") or "")
        if target not in room["players"]:
            raise Refuse("Player not found.", 404)
        room["players"].pop(target, None)
        return True

    raise Refuse("Unknown host action.")


def _num(v, lo, hi):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return 0.0
    if v != v:  # NaN
        return 0.0
    return lo if v < lo else hi if v > hi else v


def _clean_input(raw):
    raw = raw if isinstance(raw, dict) else {}
    out = {k: _num(raw.get(k), -4000, 4000) for k in ("mx", "my", "ax", "ay")}
    out["mx"], out["my"] = _num(out["mx"], -2, 2), _num(out["my"], -2, 2)
    out["f"] = 1 if raw.get("f") else 0
    for k in ("rl", "hl", "pk", "sw"):  # counters: each new number is one press
        out[k] = int(_num(raw.get(k), 0, 1e9))
    t = raw.get("to")
    out["to"] = t if t in (0, 1, "cycle") else None
    out["seq"] = int(_num(raw.get("seq"), 0, 1e12))
    out["vt"], out["st"] = _num(raw.get("vt"), 0, 1e6), _num(raw.get("st"), 0, 1e6)
    return out


def _controls(rt, pid, raw):
    """Keeps a player's newest controls; an older message overtaken by a newer one is skipped."""
    now = time.time()
    rt["lastIn"] = now
    inp, prev = _clean_input(raw), rt["inputs"].get(pid)
    if not prev or inp["seq"] > prev["seq"]:
        if prev and prev["f"] and not prev["used"]:  # a quick tap between two steps still fires
            inp["f"] = 1
        rt["inputs"][pid] = {**inp, "at": now, "used": False}


def _picture(rt, have, lv):
    parts = [b'{"m":', _dump(rt["m"]), b',"n":', str(rt["n"]).encode(), b',"lv":', str(rt["lv"]).encode(), b',"snap":', rt["snap"]]
    if have != rt["g"].gid:
        parts += [b',"static":', rt["static"]]
    if lv != rt["lv"]:
        parts += [b',"loot":', rt["loot"]]
    parts.append(b"}")
    return b"".join(parts)


def pings(rt):
    """Everyone's delay in milliseconds, by player id. Someone who went quiet drops off the list."""
    now = time.time()
    return {p: ms for p, (ms, at) in list(rt["ping"].items()) if now - at < 6}


def self_timed(rt, pid, raw):
    """Players on plain web requests time their own answers."""
    ms = int(_num(raw, 0, 5000))
    if ms:
        rt["ping"][pid] = (ms, time.time())


class _Viewer:
    """One screen's live connection. Its own thread sends, so a slow phone never holds up the match."""

    def __init__(self, sock, rt):
        self.sock, self.rt, self.fresh, self.gone, self.seen = sock, rt, threading.Event(), False, 0
        self.asked, self.marks, self.took = 0.0, {}, []

    def probe(self, picture):
        """Once a second a picture carries a number the page sends straight back, which times the trip."""
        now = time.time()
        if now - self.asked < 1:
            return picture
        self.asked, k = now, int(now * 1000) % 10 ** 9
        extra = b',"pg":' + _dump([k, pings(self.rt)]) + b"}"
        if len(self.marks) > 8:
            self.marks.clear()
        self.marks[k] = time.perf_counter()
        return picture[:-1] + extra

    def answered(self, k, pid):
        """The number came back. The middle of the last five counts, so one hiccup doesn't show."""
        t = self.marks.pop(k, None) if isinstance(k, int) else None
        if t is None:
            return
        self.took = (self.took + [(time.perf_counter() - t) * 1000])[-5:]
        self.rt["ping"][pid] = (max(1, round(sorted(self.took)[len(self.took) // 2])), time.time())

    def pump(self):
        rt, have, lv, sent = self.rt, None, -1, 0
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
                if rt["n"] == sent or (self.seen and rt["n"] - self.seen > MAX_BEHIND and rt["n"] % 10):
                    continue  # nothing new, or this connection is clogged: let it drain (a trickle still goes out)
                sent, newlv = rt["n"], rt["lv"]
                self.sock.send(self.probe(_picture(rt, have, lv)))
                have, lv = rt["g"].gid, newlv
        except livesock.Closed:
            self.gone = True


def live(code, sock):
    """Serves one live connection until the match or the connection ends. Runs without the server lock."""
    try:
        hello = json.loads(sock.recv())
        pid = str(hello.get("pid") or "")
        with lock:
            room, rt = rooms.get(code), RT.get(code)
            p = room["players"].get(pid) if room else None
            m = (room.get("match") or {}) if room else {}
            ok = bool(rt) and hello.get("m") == rt["m"] and len(rt["live"]) < MAX_LIVE
            fighter = bool(p) and p["key"] == hello.get("key") and pid in (m.get("humans") or [])
    except (ValueError, AttributeError):
        return sock.bye()
    except livesock.Closed:
        return
    if not ok:
        return sock.bye()
    v = _Viewer(sock, rt)
    rt["live"].add(v)
    v.fresh.set()
    threading.Thread(target=v.pump, daemon=True, name="live-" + code).start()
    touched = 0.0
    try:
        while not v.gone and not rt["stop"]:
            msg = json.loads(sock.recv())
            if not isinstance(msg, dict):
                break
            if "e" in msg:
                if fighter:
                    v.answered(msg["e"], pid)
                continue
            v.seen = max(v.seen, int(_num(msg.get("n"), 0, 1e9)))
            rt["lastIn"] = now = time.time()
            if fighter and "inp" in msg:
                _controls(rt, pid, msg["inp"])
            if fighter and now - touched > 2:
                touched = now
                media.touch(code, pid)
    except (ValueError, livesock.Closed):
        pass
    finally:
        v.gone = True
        v.fresh.set()
        rt["live"].discard(v)


def realtime(room, b, is_host, pid):
    """One live message: store this player's controls, answer with the newest picture.
    Runs under the server lock; never marks the room changed. Returns ready-made JSON bytes."""
    rt = RT.get(room["code"])
    m = room.get("match")
    if room.get("phase") != "playing" or not rt or not m or b.get("m") != rt["m"]:
        return {"phase": room.get("phase"), "m": rt["m"] if rt else None}
    rt["lastIn"] = time.time()
    if pid and pid in m["humans"] and "inp" in b:
        _controls(rt, pid, b.get("inp"))
        self_timed(rt, pid, b.get("lag"))
    return _picture(rt, b.get("have"), b.get("lv"))[:-1] + b',"pg":' + _dump([0, pings(rt)]) + b"}"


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
        room["phase"] = "lobby"
        room["match"] = None
        return True
    if time.time() - rt["lastIn"] > IDLE_END_SEC:
        _stop(code)
        room["phase"] = "lobby"
        room["match"] = None
        media.chat_say(room, "The match stopped because nobody was playing. Start a new one from the lobby.")
        return True
    return False


def public(room, viewer):
    r = {k: v for k, v in room.items() if k not in ("hostKey", "remote")}
    r["now"] = time.time()
    r["players"] = {pid: {k: v for k, v in p.items() if k != "key"} for pid, p in room["players"].items()}
    return r
