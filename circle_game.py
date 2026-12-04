"""Circle Royale — a top-down battle royale where every player is a round badge (1–16 players + bots).

The host's browser runs the match (the same game code as the single-player version), so the
server only keeps the lobby and passes messages along:
  - every player sends their controls (move, aim, fire, reload...) to POST /api/rooms/CODE/rt
    and gets back the newest picture of the arena;
  - the host sends that picture and gets back everyone's controls.
That live traffic is kept in memory only (RT below) and never saved with the room.
Each player's circle shows their anime avatar or a country flag (room["looks"][pid]).
"""
import time

import media
from media import Refuse

HOST_ACTIONS = {"settings", "start", "playagain", "finish", "tolobby", "kick"}

MAX_FIGHTERS = 16     # humans + bots in one arena
HOST_LOST_SEC = 15    # no picture from the host this long ends the match

rooms = None
lock = None
changed = None
rid = None

RT = {}  # room code -> live match traffic (memory only)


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
    room["match"] = {"id": mid, "humans": humans, "bots": bots, "started": time.time()}
    room["phase"] = "playing"
    room["last"] = None
    RT[room["code"]] = {"m": mid, "snap": None, "static": None, "loot": None, "lv": 0,
                        "inputs": {}, "hostAt": time.time(), "over": None}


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

    if action == "finish":
        m = room.get("match")
        if room.get("phase") != "playing" or not m or b.get("match") != m["id"]:
            return False  # an old match's result arriving late
        res = []
        for r in (b.get("results") or [])[:MAX_FIGHTERS]:
            try:
                res.append({"pid": str(r.get("pid") or "")[:16], "name": str(r.get("name") or "")[:20],
                            "place": int(r.get("place") or 0), "kills": int(r.get("kills") or 0),
                            "bot": bool(r.get("bot")), "flag": _clean_flag(r.get("flag"))})
            except (TypeError, ValueError, AttributeError):
                continue
        res.sort(key=lambda r: (r["place"] or 99, -r["kills"]))
        win = next((r for r in res if r["place"] == 1), None)
        if win and not win["bot"] and win["pid"] in room["players"]:
            room["wins"][win["pid"]] = room["wins"].get(win["pid"], 0) + 1
        room["last"] = {"match": m["id"], "results": res, "winner": win}
        room["phase"] = "over"
        RT.pop(room["code"], None)
        return True

    if action == "tolobby":
        room["phase"] = "lobby"
        room["match"] = None
        RT.pop(room["code"], None)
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
    return lo if v < lo else hi if v > hi else v


def _clean_input(raw):
    raw = raw if isinstance(raw, dict) else {}
    out = {k: round(_num(raw.get(k), -4000, 4000), 3) for k in ("mx", "my", "ax", "ay")}
    out["f"] = 1 if raw.get("f") else 0
    for k in ("rl", "hl", "pk", "sw"):  # counters: each new number is one press
        out[k] = int(_num(raw.get(k), 0, 1e9))
    t = raw.get("to")
    out["to"] = t if t in (0, 1, "cycle") else None
    out["seq"] = int(_num(raw.get("seq"), 0, 1e12))
    return out


def realtime(room, b, is_host, pid):
    """One live message, in either direction. Runs under the server lock; never marks the room changed."""
    rt = RT.get(room["code"])
    m = room.get("match")
    if room.get("phase") != "playing" or not rt or not m or b.get("m") != rt["m"]:
        return {"phase": room.get("phase"), "m": rt["m"] if rt else None}
    now = time.time()
    if is_host and b.get("host"):
        rt["hostAt"] = now
        if isinstance(b.get("static"), dict):
            rt["static"] = b["static"]
        if isinstance(b.get("snap"), dict):
            rt["snap"] = b["snap"]
        if isinstance(b.get("loot"), list):
            rt["loot"] = b["loot"]
            rt["lv"] = int(_num(b.get("lv"), 0, 1e12))
        if pid and pid in m["humans"] and "inp" in b:  # the host's own controls ride along too
            rt["inputs"][pid] = {**_clean_input(b.get("inp")), "at": now}
        return {"m": rt["m"], "inputs": {p: {**v, "age": round(now - v["at"], 2)} for p, v in rt["inputs"].items()}}
    if pid and pid in m["humans"] and "inp" in b:
        rt["inputs"][pid] = {**_clean_input(b.get("inp")), "at": now}
    out = {"m": rt["m"], "snap": rt["snap"], "lv": rt["lv"]}
    if rt["static"] is not None and b.get("have") != rt["static"].get("gid"):
        out["static"] = rt["static"]
    if rt["loot"] is not None and b.get("lv") != rt["lv"]:
        out["loot"] = rt["loot"]
    return out


def tick(room):
    code = room.get("code")
    if room.get("phase") != "playing":
        RT.pop(code, None)
        return False
    rt = RT.get(code)
    m = room.get("match") or {}
    if not rt or rt.get("m") != m.get("id"):  # the server restarted mid-match: start over in the lobby
        room["phase"] = "lobby"
        room["match"] = None
        return True
    if time.time() - rt["hostAt"] > HOST_LOST_SEC:
        RT.pop(code, None)
        room["phase"] = "lobby"
        room["match"] = None
        media.chat_say(room, "The match stopped because the host's screen closed. Start a new one from the lobby.")
        return True
    return False


def public(room, viewer):
    r = {k: v for k, v in room.items() if k not in ("hostKey",)}
    r["now"] = time.time()
    r["players"] = {pid: {k: v for k, v in p.items() if k != "key"} for pid, p in room["players"].items()}
    return r
