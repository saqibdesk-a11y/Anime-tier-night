"""Bits every game shares: uploaded pictures (drawings, player photos), the room chat, and the
error a game raises to refuse a move."""
import random
import re
import string
import time

IMAGES = {}  # image id -> jpeg bytes, kept in memory only (gone when the server restarts)


class Refuse(Exception):
    """A move the game won't allow; the message is shown to the player."""

    def __init__(self, msg, status=400):
        super().__init__(msg)
        self.status = status


# ---------- chat ----------
# Every game has the same chat. A game says who can read and write which channel with a
# chat_rules(room, pid) hook; without one, everyone reads and writes "all".
# Rules: {"read": [...], "write": [...], "names": {ch: label}, "why": reason you can't write,
#         "block": [words a message may not contain]}. A message on channel "*" is a game event
# that shows in every channel. Chat lives in memory only: a server restart clears it.

CHAT = {}  # room code -> messages
LAST_CHAT = {}   # (room code, pid) -> when they last sent a message
LAST_PRANK = {}  # (room code, pid) -> when they last threw something
RECENT_THROWS = {}  # (room code, pid) -> times of their throws in the last BURST window
CHAT_KEEP = 150
DEFAULT_RULES = {"read": ["all"], "write": ["all"], "names": {"all": "Everyone"}, "why": "", "block": []}


def _rid(n):
    return "".join(random.choice(string.ascii_letters + string.digits) for _ in range(n))


def chat_rules(game, room, pid):
    hook = getattr(game, "chat_rules", None) if game else None
    rules = dict(DEFAULT_RULES, **(hook(room, pid) if hook else {}))
    if pid not in room["players"]:  # spectators and people still joining only read
        rules["write"] = []
    return rules


def chat_say(room, text, ch="*", pid=None):
    """Adds a line to the room's chat. pid None means a game event."""
    log = CHAT.setdefault(room["code"], [])
    p = room["players"].get(pid) if pid else None
    log.append({"id": _rid(8), "ch": ch, "pid": pid, "name": p["name"] if p else "", "text": text, "t": time.time(), "sys": pid is None})
    del log[:-CHAT_KEEP]


def chat_view(game, room, viewer):
    rules = chat_rules(game, room, viewer)
    read = set(rules["read"])
    msgs = [m for m in CHAT.get(room["code"], []) if m["ch"] in read or (m["ch"] == "*" and read)][-100:]
    return {"chat": msgs, "chatRead": rules["read"], "chatWrite": rules["write"], "chatNames": rules["names"], "chatWhy": rules["why"]}


def chat_post(game, room, pid, b):
    rules = chat_rules(game, room, pid)
    ch = str(b.get("ch") or (rules["write"] or ["all"])[0])
    text = " ".join(str(b.get("text") or "").split())[:300]
    if not text:
        raise Refuse("Type a message first.")
    if ch not in rules["write"]:
        raise Refuse(rules["why"] or "You can't write there right now.", 409)
    low = text.lower()
    for w in rules["block"]:
        if w and w.lower() in low:
            raise Refuse("That message gives away the secret word. Try saying it another way.", 409)
    if time.time() - LAST_CHAT.get((room["code"], pid), 0) < .4:
        raise Refuse("Slow down a little.", 429)
    LAST_CHAT[(room["code"], pid)] = time.time()
    chat_say(room, text, ch, pid)


# ---------- pranks ----------
# Things players throw at each other for fun (a fart, a water balloon, a kiss, a "FAHHH"...). They never
# change the game. A game may say which ones a player can throw with a prank_rules(room, pid) hook
# returning {"kinds": [...]}; otherwise everyone gets LIVING. Kept in memory only.

LIVING = ["fart", "bomb", "duck", "pigeon", "balloon", "curse", "goldfish", "takoyaki", "kiss", "fahhh", "booing", "hearts", "crown"]
GHOSTLY = ["boo", "chill", "fart", "fahhh"]
PRANK_KINDS = set(LIVING) | set(GHOSTLY)
PRANKS = {}       # room code -> recent pranks
PRANK_STATS = {}  # room code -> {"sent": {pid: n}, "got": {pid: n}, "kinds": {pid: {kind: n}}}
PRANK_SHOW = 12   # seconds a prank stays in the room view (long enough for every phone to see it)
COOLDOWN = 6      # seconds between your throws
BURST = (4, 30)   # at most 4 throws in 30 seconds per player, even with the cooldown
TARGET = (6, 20)  # nobody gets hit more than 6 times in 20 seconds


def _kinds(game, room, pid):
    hook = getattr(game, "prank_rules", None) if game else None
    return hook(room, pid)["kinds"] if hook else LIVING


def _ready_at(room, pid, now):
    """When this player may throw again: the cooldown, or the burst limit, whichever is later."""
    mine = sorted(t for t in RECENT_THROWS.get((room["code"], pid), []) if now - t < BURST[1])
    ready = LAST_PRANK.get((room["code"], pid), 0) + COOLDOWN
    if len(mine) >= BURST[0]:
        ready = max(ready, mine[-BURST[0]] + BURST[1])
    return ready


def prank_post(game, room, pid, b):
    kind, to = str(b.get("kind") or ""), str(b.get("to") or "")
    if kind not in PRANK_KINDS or kind not in _kinds(game, room, pid):
        raise Refuse("You can't throw that right now.", 409)
    if to == pid or to not in room["players"]:
        raise Refuse("Pick someone else to prank.")
    now = time.time()
    wait = _ready_at(room, pid, now) - now
    if wait > 0:
        raise Refuse(f"Reloading. Ready in {int(wait) + 1}s.", 429)
    log = [x for x in PRANKS.get(room["code"], []) if now - x["t"] < 60]
    if sum(1 for x in log if x["to"] == to and now - x["t"] < TARGET[1]) >= TARGET[0]:
        raise Refuse(f'{room["players"][to]["name"]} has had enough for now. Pick someone else.', 429)
    LAST_PRANK[(room["code"], pid)] = now
    key = (room["code"], pid)
    RECENT_THROWS[key] = [t for t in RECENT_THROWS.get(key, []) if now - t < BURST[1]] + [now]
    log.append({"id": _rid(8), "from": pid, "to": to, "kind": kind, "t": now, "back": bool(b.get("back"))})
    PRANKS[room["code"]] = log[-40:]
    st = PRANK_STATS.setdefault(room["code"], {"sent": {}, "got": {}, "kinds": {}})
    st["sent"][pid] = st["sent"].get(pid, 0) + 1
    st["got"][to] = st["got"].get(to, 0) + 1
    st["kinds"].setdefault(to, {})[kind] = st["kinds"].get(to, {}).get(kind, 0) + 1


def prank_view(game, room, viewer):
    now = time.time()
    joined = viewer in room["players"]
    return {"pranks": [x for x in PRANKS.get(room["code"], []) if now - x["t"] < PRANK_SHOW],
            "prankKinds": _kinds(game, room, viewer) if joined else [],
            "prankWait": max(0, _ready_at(room, viewer, now) - now) if joined else 0,
            "prankCooldown": COOLDOWN,
            "prankStats": PRANK_STATS.get(room["code"], {"sent": {}, "got": {}, "kinds": {}})}


def forget_gone(codes, keep_images=None):
    """Drops chat, prank, presence and image memory for rooms that no longer exist, so a long-running server doesn't grow forever."""
    for d in (CHAT, PRANKS, PRANK_STATS, HOST_VOTES, HOST_ALERTED):
        for code in [c for c in d if c not in codes]:
            d.pop(code, None)
    for d in (LAST_CHAT, LAST_PRANK, RECENT_THROWS, ACTIVE_POLLS, LAST_SEEN, HOST_GRANTS):
        for key in [k for k in d if k[0] not in codes]:
            d.pop(key, None)
    if keep_images is not None:
        for img_id in [k for k in IMAGES if k not in keep_images]:
            IMAGES.pop(img_id, None)


def prank_reset(room):
    """A new game starts the prank awards from zero."""
    PRANK_STATS.pop(room["code"], None)


# ---------- live presence & host takeover (in memory only) ----------

ACTIVE_POLLS = {}  # (code, pid) -> open long-poll count
LAST_SEEN = {}     # (code, pid) -> last active timestamp
HOST_VOTES = {}    # code -> {voter_pid: target_pid}
HOST_GRANTS = {}   # (code, pid) -> newly granted hostKey (cleared once acknowledged)
HOST_ALERTED = {}  # code -> bool (whether we already woke clients at the 20s offline mark)
ONLINE_GRACE = 8   # seconds between long-poll reconnects before someone counts as offline
HOST_OFFLINE_SEC = 20


def touch(code, pid, now=None):
    if code and pid:
        LAST_SEEN[(code, pid)] = time.time() if now is None else now


def poll_enter(code, pid):
    if not code or not pid:
        return
    key = (code, pid)
    ACTIVE_POLLS[key] = ACTIVE_POLLS.get(key, 0) + 1
    LAST_SEEN[key] = time.time()


def poll_leave(code, pid):
    if not code or not pid:
        return
    key = (code, pid)
    n = ACTIVE_POLLS.get(key, 0) - 1
    if n <= 0:
        ACTIVE_POLLS.pop(key, None)
    else:
        ACTIVE_POLLS[key] = n
    LAST_SEEN[key] = time.time()


def is_online(code, pid, now=None):
    if not code or not pid:
        return False
    now = time.time() if now is None else now
    key = (code, pid)
    return ACTIVE_POLLS.get(key, 0) > 0 or (now - LAST_SEEN.get(key, 0)) < ONLINE_GRACE


def offline_for(code, pid, fallback=0, now=None):
    now = time.time() if now is None else now
    if is_online(code, pid, now):
        return 0.0
    last = LAST_SEEN.get((code, pid), fallback)
    return max(0.0, now - last)


def online_pids(room, now=None):
    now = time.time() if now is None else now
    code = room["code"]
    return [pid for pid in room.get("players", {}) if is_online(code, pid, now)]


# ---------- Shared Anime Include / Exclude Filter (used across all anime games) ----------
ANIME_ALIASES = (
    ("detective conan", "case closed", "meitantei conan"),
    ("attack on titan", "shingeki no kyojin", "aot"),
    ("demon slayer", "kimetsu no yaiba"),
    ("my hero academia", "boku no hero academia", "mha"),
    ("jujutsu kaisen", "jjk"),
    ("fullmetal alchemist", "fullmetal alchemist brotherhood", "hagane no renkinjutsushi", "fmab"),
    ("hunter x hunter", "hxh"),
    ("dragon ball", "dragon ball z", "dragon ball super", "dbz"),
    ("naruto", "naruto shippuden", "naruto shippuuden"),
    ("one piece",),
    ("bleach", "bleach thousand year blood war"),
    ("death note",),
    ("one punch man", "one-punch man"),
    ("jojo", "jojo's bizarre adventure", "jojos bizarre adventure"),
    ("spy x family", "spy family"),
    ("chainsaw man",),
    ("tokyo ghoul",),
    ("tokyo revengers",),
    ("sword art online", "sao"),
    ("code geass", "code geass lelouch of the rebellion"),
    ("steins gate", "steins;gate"),
    ("haikyu", "haikyuu", "haikyu!!", "haikyuu!!"),
    ("frieren", "frieren beyond journeys end", "sousou no frieren"),
    ("solo leveling", "ore dake level up na ken"),
    ("oshi no ko",),
    ("mob psycho", "mob psycho 100"),
    ("vinland saga",),
    ("neon genesis evangelion", "evangelion"),
    ("cowboy bebop",),
    ("fairy tail",),
    ("black clover",),
    ("blue lock",),
    ("dandadan", "dan da dan"),
    ("kaguya sama", "kaguya-sama love is war"),
    ("re zero", "re:zero"),
    ("bocchi the rock",),
    ("sailor moon",),
    ("pokemon", "pokémon"),
    ("gintama",),
    ("berserk",),
    ("monster",),
    ("your name", "kimi no na wa"),
    ("spirited away",),
)


def _norm_anime(s):
    return " ".join(re.sub(r"[^a-z0-9]+", " ", str(s or "").lower()).split())


def _anime_terms(name):
    n = _norm_anime(name)
    if not n:
        return []
    terms = {n}
    for group in ANIME_ALIASES:
        gn = [_norm_anime(x) for x in group]
        if any(n == x or (len(n) >= 4 and (n in x or x in n)) for x in gn):
            terms.update(gn)
    return [t for t in terms if len(t) >= 2]


def clean_anime_list(raw, limit=60):
    if not isinstance(raw, (list, tuple)):
        return []
    out, seen = [], set()
    for x in raw:
        s = " ".join(str(x or "").split())[:48]
        k = _norm_anime(s)
        if s and k and k not in seen:
            seen.add(k)
            out.append(s)
        if limit and len(out) >= limit:
            break
    return out


def anime_matches_any(haystack_strings, filter_names):
    if not filter_names:
        return False
    hays = [_norm_anime(s) for s in haystack_strings if s]
    hays = [h for h in hays if h]
    if not hays:
        return False
    for fname in filter_names:
        for term in _anime_terms(fname):
            for h in hays:
                if term == h or (len(term) >= 4 and (term in h or h in term)):
                    return True
    return False


def filter_anime(items, include=None, exclude=None, get_names=None):
    """Filter a list of anime items/characters/OPs using include (whitelist) and exclude (blacklist)."""
    inc = clean_anime_list(include)
    exc = clean_anime_list(exclude)
    if not inc and not exc:
        return list(items)
    if get_names is None:
        get_names = lambda x: [x.get("show", ""), x.get("name", ""), x.get("alias", "")] + list(x.get("synonyms") or [])
    out = []
    for item in items:
        names = get_names(item)
        if exc and anime_matches_any(names, exc):
            continue
        if inc and not anime_matches_any(names, inc):
            continue
        out.append(item)
    return out


def anime_prompt_clause(include=None, exclude=None):
    """Extra instruction snippet for AI-generated anime prompts/words."""
    inc = clean_anime_list(include)
    exc = clean_anime_list(exclude)
    parts = []
    if inc:
        parts.append("ONLY draw from these specific anime series: " + ", ".join(inc) + ".")
    if exc:
        parts.append("NEVER use characters, titles, items, or references from these excluded anime: " + ", ".join(exc) + ".")
    return (" " + " ".join(parts)) if parts else ""


def room_watched_anime(room, exclude=None):
    """Smart group watched-anime list for all active players in a room who set watchedAnime.
    Prioritizes anime watched by 2+ players (shared knowledge!), then includes remaining watched shows."""
    players = (room or {}).get("players") or {}
    exc = clean_anime_list(exclude)
    counts, label_for = {}, {}
    contributors = 0
    for p in players.values():
        if p.get("wantSitout") or p.get("sitout"):
            continue
        wl = p.get("watchedAnime") or []
        if not wl:
            continue
        contributors += 1
        seen_p = set()
        for nm in wl:
            k = _norm_anime(nm)
            if not k or k in seen_p:
                continue
            if exc and anime_matches_any([nm], exc):
                continue
            seen_p.add(k)
            counts[k] = counts.get(k, 0) + 1
            label_for.setdefault(k, nm)
    if not counts:
        return [], contributors
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    shared = [label_for[k] for k, c in ranked if c >= 2]
    all_w = [label_for[k] for k, _ in ranked]
    # Prefer shared shows when 3+ shared shows exist; otherwise use union so pool stays rich!
    chosen = shared if len(shared) >= 3 else all_w
    return chosen[:60], contributors
