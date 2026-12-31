"""Matches on servers near the players (Circle Royale, Last Fuse).

The main server keeps the rooms, accounts and lobbies. A match itself can run on a match server: this same
program, started in another part of the world with MATCH_FOR set to the main server's address
(render-servers.yaml sets them up). How a match gets there and back:

  1. the host picks a server in the lobby and starts. The main server knocks (POST /api/host on the match server)
     with the room code, the match id and a one-time token;
  2. the match server asks the main server, at the one address it trusts, for the players and settings
     (POST /api/rooms/CODE/remote), and starts the match;
  3. the players' pages connect to the match server directly for the match, and to the main server for the rest;
  4. every 2 seconds the match server reports in and hears who joined, left, or that the host stopped it;
  5. at the end it hands the result back and forgets the room.

If the match server doesn't answer, the main server runs the match itself.
"""
import hmac
import json
import os
import re
import secrets
import socket
import threading
import time
import traceback
import urllib.error
import urllib.request

import media
from media import Refuse

MATCH_FOR = os.environ.get("MATCH_FOR", "").rstrip("/")   # set on a match server: the main server's address
DEFAULT = "singapore=https://anime-tier-night-singapore.onrender.com,frankfurt=https://anime-tier-night-frankfurt.onrender.com"
SERVERS = {} if MATCH_FOR else {k.strip(): u.strip().rstrip("/") for k, _, u in
                                (s.partition("=") for s in os.environ.get("MATCH_SERVERS", DEFAULT).split(",")) if u.strip()}
AWAKE_SEC = 13 * 60   # a free server sleeps after 15 quiet minutes
BEAT_SEC, LOST_SEC = 2, 30
CITIES = {"singapore": "ap-southeast-1", "frankfurt": "eu-central-1", "virginia": "us-east-1", "ohio": "us-east-2", "oregon": "us-west-2"}

rooms = lock = changed = rid = games = None
here = {"place": ""}       # which city this server is in
seen = {}                  # match server -> when it last answered somebody
missing = {k: True for k in SERVERS}   # not set up (yet): kept out of the list
NET = {}                   # room code -> {player: (their delays by server, when)}
_probed = [0.0]


def setup(rooms_, lock_, changed_, rid_, games_):
    global rooms, lock, changed, rid, games
    rooms, lock, changed, rid, games = rooms_, lock_, changed_, rid_, games_
    for room in rooms.values():   # a match elsewhere carries on while this server restarts
        if room.get("remote"):
            room["remote"]["beat"] = time.time() + 20
    if os.environ.get("RENDER"):
        threading.Thread(target=_find_city, daemon=True).start()


def _find_city():
    """The nearest of Render's cities answers in a millisecond or two; the others take far longer."""
    best = (0.02, "")
    for city, region in CITIES.items():
        for _ in range(2):
            try:
                at = time.perf_counter()
                socket.create_connection((f"dynamodb.{region}.amazonaws.com", 443), timeout=2).close()
                best = min(best, (time.perf_counter() - at, city))
            except OSError:
                pass
    here["place"] = best[1]


def _post(url, body, timeout):
    req = urllib.request.Request(url, json.dumps(body).encode("utf-8"), {"Content-Type": "application/json", "User-Agent": "game-night-server"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


# ---------- the main server's side ----------

def _probe():
    for k, url in SERVERS.items():
        try:
            req = urllib.request.Request(url + "/api/ping", headers={"User-Agent": "game-night-server"})
            with urllib.request.urlopen(req, timeout=12) as r:
                ok = json.loads(r.read().decode("utf-8")).get("match") is True
            missing[k] = not ok
            if ok:
                seen[k] = time.time()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                missing[k] = True   # nothing at that address
            else:
                missing[k] = False  # it's there, but waking up
        except (OSError, ValueError):
            missing[k] = missing[k] and not SERVERS[k].startswith("https:")


def listing():
    """The servers to choose from, for the lobby."""
    now = time.time()
    if SERVERS and now - _probed[0] > 30:
        _probed[0] = now
        threading.Thread(target=_probe, daemon=True).start()
    return [{"id": "main", "url": "", "place": here["place"]}] + [
        {"id": k, "url": u, "place": k} for k, u in SERVERS.items() if not missing[k] and k != here["place"]]


def report(room, pid, raw):
    """A player in the lobby says how far they are from each server, and hears about the others. Under the lock."""
    now, net = time.time(), NET.setdefault(room["code"], {})
    if pid:
        ms = {k: v for k, v in (raw if isinstance(raw, dict) else {}).items() if (k == "main" or k in SERVERS) and type(v) is int and 0 < v < 10000}
        for k in ms:
            seen[k] = now
        net[pid] = (ms, now)
    for code in [c for c in NET if c not in rooms]:
        NET.pop(code, None)
    return {"servers": listing(), "pick": pick(room), "all": {p: ms for p, (ms, at) in net.items() if now - at < 25 and p in room["players"]}}


def choose(room, b):
    if b.get("server") == "main" or b.get("server") in SERVERS:
        room["server"] = b["server"]


def pick(room):
    k = room.get("server") or "main"
    return k if k in SERVERS and not missing[k] and k != here["place"] else "main"


def ready(room):
    """Before a match starts: refuses while the chosen server is still waking up."""
    k = pick(room)
    if k != "main" and time.time() - seen.get(k, 0) > AWAKE_SEC:
        listing()
        raise Refuse("That server is still waking up. Try again in a minute, or pick another one.", 409)


def send(room, spec):
    """Hands the match to the chosen server. False: run it here."""
    k = pick(room)
    room.pop("remote", None)
    if k == "main":
        return False
    m, url = room["match"], SERVERS[k]
    m["host"], m["place"] = url, k
    room["remote"] = {"m": m["id"], "tok": secrets.token_urlsafe(18), "spec": spec, "server": k, "beat": time.time()}
    threading.Thread(target=_knock, args=(room["code"], url, dict(room["remote"])), daemon=True).start()
    return True


def _knock(code, url, r):
    for _ in range(2):
        try:
            if _post(url + "/api/host", {"code": code, "m": r["m"], "tok": r["tok"]}, 9).get("ok"):
                return
        except (OSError, ValueError) as e:
            print("Match server didn't answer:", r["server"], e)
        time.sleep(.5)
    with lock:
        room = rooms.get(code)
        now = room.get("remote") if room else None
        if not now or now["tok"] != r["tok"] or room.get("phase") != "playing" or now.get("on"):
            return
        room.pop("remote")
        room["match"].pop("host", None)
        room["match"].pop("place", None)
        seen.pop(r["server"], None)
        media.chat_say(room, "The server you picked didn't answer, so this match runs on the main one.")
        games[room["game"]].begin(room, r["spec"])
        changed(room)


def from_match(room, b):
    """A match server calling in: for the match's details, to report in, or with the result. Under the lock."""
    r, m = room.get("remote"), room.get("match")
    if not r or not m or r["m"] != m["id"] or not hmac.compare_digest(str(b.get("tok") or ""), r["tok"]) or room.get("phase") != "playing":
        return {"stop": True}
    r["beat"], r["on"] = time.time(), True
    seen[r["server"]] = time.time()
    done = b.get("done")
    if isinstance(done, dict):
        room.pop("remote")
        last = done.get("last")
        if done.get("phase") == "over" and isinstance(last, dict):
            room["phase"], room["last"] = "over", last
            for p, n in (done.get("wins") or {}).items():
                if p in room["players"] and n:
                    room["wins"][p] = room["wins"].get(p, 0) + 1
        else:
            room["phase"], room["match"] = "lobby", None
            media.chat_say(room, "The match stopped. Start a new one from the lobby.")
        changed(room)
        return {"ok": True}
    out = {"players": {p: {"name": v["name"], "key": v["key"], **{k: v[k] for k in ("easy", "who") if k in v}} for p, v in room["players"].items()}, "humans": m["humans"]}
    if b.get("hello"):
        out.update(game=room["game"], match={k: v for k, v in m.items() if k not in ("host", "place")}, spec=r["spec"], version=room["version"])
    return out


def tick(room):
    """A match running elsewhere that went quiet is over."""
    r = room["remote"]
    if room.get("phase") != "playing":
        room.pop("remote")
        return False
    if time.time() - r["beat"] < LOST_SEC:
        return False
    room.pop("remote")
    room["phase"], room["match"] = "lobby", None
    media.chat_say(room, "The connection to the match was lost. Start a new one from the lobby.")
    return True


# ---------- a match server's side ----------

def host(b):
    """The main server knocked: fetch the match from it and start. Runs without the lock."""
    code, mid, tok = str(b.get("code") or ""), str(b.get("m") or ""), str(b.get("tok") or "")
    if not MATCH_FOR or not re.fullmatch(r"[A-Z0-9]{3,8}", code) or not mid or not tok:
        return False
    home = f"{MATCH_FOR}/api/rooms/{code}/remote"
    d = _post(home, {"m": mid, "tok": tok, "hello": 1}, 8)
    game = games.get(d.get("game"))
    if d.get("stop") or not hasattr(game, "begin") or d["match"]["id"] != mid:
        return False
    with lock:
        now = time.time()
        room = {"code": code, "hostKey": rid(16), "title": "", "created": now, "lastActive": now, "version": 0}
        game.create(room, {})
        room.update(players=d["players"], match=d["match"], phase="playing", wins={}, version=int(d["version"]))
        game.begin(room, d["spec"])
        rooms[code] = room
    threading.Thread(target=_call_home, args=(game, code, mid, tok, home), daemon=True, name="home-" + code).start()
    return True


def _call_home(game, code, mid, tok, home):
    nxt, lost = time.time(), 0
    while True:
        time.sleep(.25)
        done = None
        with lock:
            room = rooms.get(code)
            rt = game.RT.get(code)
            if not room or (rt and rt["m"] != mid):
                return   # a newer match took over this room
            if room.get("phase") != "playing" or not rt:
                done = {"phase": room.get("phase"), "last": room.get("last"), "wins": room.get("wins")}
        if done:
            for wait in (0, 1, 3, 6):
                time.sleep(wait)
                try:
                    _post(home, {"m": mid, "tok": tok, "done": done}, 8)
                    break
                except (OSError, ValueError) as e:
                    print("Result not delivered:", e)
            with lock:
                if rooms.get(code) is room and not game.RT.get(code):
                    rooms.pop(code)
            return
        if time.time() < nxt:
            continue
        nxt = time.time() + BEAT_SEC
        try:
            d, lost = _post(home, {"m": mid, "tok": tok}, 8), 0
        except (OSError, ValueError):
            lost += 1   # the main server may be restarting. The match goes on; after a while nobody is left to tell
            if lost < 30:
                continue
            d = {"stop": True}
        with lock:
            if rooms.get(code) is not room or game.RT.get(code) is not rt:
                continue
            if d.get("stop"):
                game._stop(code)
                rooms.pop(code)
                return
            try:
                game.sync(room, rt, d["players"], d["humans"])
            except Exception:
                traceback.print_exc()
