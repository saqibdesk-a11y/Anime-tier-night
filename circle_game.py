"""Circle Royale — a top-down battle royale where every player is a round badge (1–16 players + bots).

The server runs the match itself (circle_sim.py), in one background thread per match, 30 steps a second:
  - every player sends their controls (move, aim, fire, reload...) to POST /api/rooms/CODE/rt
    and gets back the newest picture of the arena;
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
from media import Refuse

HOST_ACTIONS = {"settings", "start", "playagain", "tolobby", "kick"}

MAX_FIGHTERS = 16     # humans + bots in one arena
STEP = 1 / 30         # one step of the match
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


def _start(room):
    humans = [pid for pid, p in room["players"].items() if not p.get("wantSitout")][:MAX_FIGHTERS]
    if not humans:
        raise Refuse("Someone has to play! Turn off sitting out.", 409)
    fill = int(room.get("fill") or 0)
    bots = max(0, min(MAX_FIGHTERS, fill) - len(humans)) if fill else 0
    if len(humans) + bots < 2:
        bots = 1  # a lone player still gets someone to fight
    room["round"] = room.get("round", 0) + 1
    mid = rid(6)
    looks = room.get("looks") or {}
    g = S.new_game(room.get("mode") or "guns", [{"pid": pid, "name": room["players"][pid]["name"], "flag": looks.get(pid, "")}
                                                for pid in humans], bots)
    room["match"] = {"id": mid, "humans": humans, "bots": bots, "started": time.time()}
    room["phase"] = "playing"
    room["last"] = None
    _stop(room["code"])
    now = time.time()
    rt = {"m": mid, "g": g, "stop": False, "inputs": {}, "seen": {}, "lastIn": now,
          "static": _dump(S.pack_static(g)), "lootJ": None, "loot": b"[]", "lv": 0, "snap": b"null"}
    _pack(rt)
    RT[room["code"]] = rt
    threading.Thread(target=_run, args=(room["code"], rt), daemon=True, name="circle-" + room["code"]).start()


def _pack(rt):
    g = rt["g"]
    loot = _dump(S.pack_loot(g))
    if loot != rt["loot"]:
        rt["loot"], rt["lv"] = loot, rt["lv"] + 1
    rt["snap"] = _dump(S.pack_snap(g))


def _apply_inputs(rt):
    g, now = rt["g"], time.time()
    for f in g.fighters:
        if not f.pid or not f.alive:
            continue
        inp = rt["inputs"].get(f.pid)
        if not inp:
            continue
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
        f.ack = inp["seq"]


def _clear_one_shots(g):
    for f in g.fighters:
        if f.pid:
            f.input.update(pickup=False, pickupId=None, reload=False, heal=False, switchTo=None)


def _run(code, rt):
    """The match's own loop: controls in, one step, a fresh picture out — 30 times a second."""
    g, nxt = rt["g"], time.perf_counter()
    try:
        while not rt["stop"]:
            _apply_inputs(rt)
            S.update(g, STEP)
            _clear_one_shots(g)
            _pack(rt)
            if g.over:
                g.overT -= STEP
                if g.overT <= 0:
                    _finish(code, rt)
                    return
            nxt += STEP
            wait = nxt - time.perf_counter()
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
    return out


def realtime(room, b, is_host, pid):
    """One live message: store this player's controls, answer with the newest picture.
    Runs under the server lock; never marks the room changed. Returns ready-made JSON bytes."""
    rt = RT.get(room["code"])
    m = room.get("match")
    if room.get("phase") != "playing" or not rt or not m or b.get("m") != rt["m"]:
        return {"phase": room.get("phase"), "m": rt["m"] if rt else None}
    now = time.time()
    rt["lastIn"] = now
    if pid and pid in m["humans"] and "inp" in b:
        inp, prev = _clean_input(b.get("inp")), rt["inputs"].get(pid)
        if not prev or inp["seq"] > prev["seq"]:  # an older message overtaken by a newer one is skipped
            rt["inputs"][pid] = {**inp, "at": now}
    parts = [b'{"m":', _dump(rt["m"]), b',"lv":', str(rt["lv"]).encode(), b',"snap":', rt["snap"]]
    if b.get("have") != rt["g"].gid:
        parts += [b',"static":', rt["static"]]
    if b.get("lv") != rt["lv"]:
        parts += [b',"loot":', rt["loot"]]
    parts.append(b"}")
    return b"".join(parts)


def tick(room):
    code = room.get("code")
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
    r = {k: v for k, v in room.items() if k not in ("hostKey",)}
    r["now"] = time.time()
    r["players"] = {pid: {k: v for k, v in p.items() if k != "key"} for pid, p in room["players"].items()}
    return r
