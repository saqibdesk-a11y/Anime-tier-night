"""Who Am I? (Headbands) for Discord voice calls and chat.

Everyone sits round a table and can see every card except their own. On your turn ask one
yes/no question (typed or out loud) or take a guess; the others answer with one tap.

Decks: anime characters, anime series, movies & more, a custom AI topic, or Friends Pick
(each player names the card for the next player round the table)."""
import difflib
import random
import re
import threading
import time

import ai
import media
from media import Refuse

rooms = lock = changed = rid = None
gallery = None           # server.py sets this to avatar_gallery (characters)
anime_gallery = None     # server.py sets this to anime_gallery (anime series)
chars_for_animes = None  # server.py sets this to characters_for_animes
resolve_portrait = None  # server.py sets this to resolve_portrait

HOST_ACTIONS = ("start", "settings", "next", "finish", "skip", "award", "kick", "playagain", "fill")
MIN_PLAYERS, MAX_PLAYERS = 2, 10

GENRES = [
    "Action", "Adventure", "Comedy", "Drama", "Fantasy",
    "Romance", "Sci-Fi", "Mystery", "Thriller", "Slice of Life",
    "Sports", "Horror", "Supernatural",
]

FALLBACK_ANIME = [
    {"name": "Attack on Titan", "alias": "Shingeki no Kyojin", "genres": ["Action", "Drama", "Fantasy"], "year": 2013, "format": "TV", "episodes": 89},
    {"name": "Death Note", "genres": ["Mystery", "Thriller", "Supernatural"], "year": 2006, "format": "TV", "episodes": 37},
    {"name": "One Piece", "genres": ["Action", "Adventure", "Comedy", "Fantasy"], "year": 1999, "format": "TV", "episodes": 1100},
    {"name": "Naruto", "genres": ["Action", "Adventure", "Fantasy"], "year": 2002, "format": "TV", "episodes": 220},
    {"name": "Jujutsu Kaisen", "genres": ["Action", "Supernatural", "Fantasy"], "year": 2020, "format": "TV", "episodes": 47},
    {"name": "Demon Slayer", "alias": "Kimetsu no Yaiba", "genres": ["Action", "Fantasy", "Supernatural"], "year": 2019, "format": "TV", "episodes": 55},
    {"name": "Fullmetal Alchemist: Brotherhood", "alias": "FMAB", "genres": ["Action", "Adventure", "Drama", "Fantasy"], "year": 2009, "format": "TV", "episodes": 64},
    {"name": "Hunter x Hunter", "genres": ["Action", "Adventure", "Fantasy"], "year": 2011, "format": "TV", "episodes": 148},
    {"name": "Steins;Gate", "genres": ["Sci-Fi", "Thriller", "Drama"], "year": 2011, "format": "TV", "episodes": 24},
    {"name": "Spy x Family", "genres": ["Action", "Comedy", "Slice of Life"], "year": 2022, "format": "TV", "episodes": 37},
    {"name": "Chainsaw Man", "genres": ["Action", "Horror", "Supernatural"], "year": 2022, "format": "TV", "episodes": 12},
    {"name": "My Hero Academia", "alias": "Boku no Hero Academia", "genres": ["Action", "Adventure", "Comedy"], "year": 2016, "format": "TV", "episodes": 159},
    {"name": "One Punch Man", "genres": ["Action", "Comedy", "Sci-Fi"], "year": 2015, "format": "TV", "episodes": 24},
    {"name": "Dragon Ball Z", "alias": "DBZ", "genres": ["Action", "Adventure", "Fantasy"], "year": 1989, "format": "TV", "episodes": 291},
    {"name": "Bleach", "genres": ["Action", "Adventure", "Supernatural"], "year": 2004, "format": "TV", "episodes": 366},
    {"name": "Tokyo Ghoul", "genres": ["Action", "Horror", "Drama", "Supernatural"], "year": 2014, "format": "TV", "episodes": 48},
    {"name": "Code Geass", "genres": ["Action", "Drama", "Sci-Fi", "Thriller"], "year": 2006, "format": "TV", "episodes": 50},
    {"name": "Vinland Saga", "genres": ["Action", "Adventure", "Drama"], "year": 2019, "format": "TV", "episodes": 48},
    {"name": "Mob Psycho 100", "genres": ["Action", "Comedy", "Supernatural", "Slice of Life"], "year": 2016, "format": "TV", "episodes": 37},
    {"name": "Frieren: Beyond Journey's End", "alias": "Sousou no Frieren", "genres": ["Adventure", "Drama", "Fantasy"], "year": 2023, "format": "TV", "episodes": 28},
    {"name": "Solo Leveling", "genres": ["Action", "Adventure", "Fantasy"], "year": 2024, "format": "TV", "episodes": 25},
    {"name": "Haikyuu!!", "genres": ["Sports", "Comedy", "Drama"], "year": 2014, "format": "TV", "episodes": 85},
    {"name": "Blue Lock", "genres": ["Sports", "Drama", "Thriller"], "year": 2022, "format": "TV", "episodes": 38},
    {"name": "Kaguya-sama: Love is War", "genres": ["Comedy", "Romance", "Slice of Life"], "year": 2019, "format": "TV", "episodes": 37},
    {"name": "Your Name", "alias": "Kimi no Na wa", "genres": ["Romance", "Drama", "Supernatural"], "year": 2016, "format": "MOVIE", "episodes": 1},
    {"name": "Spirited Away", "alias": "Sen to Chihiro", "genres": ["Adventure", "Fantasy", "Supernatural"], "year": 2001, "format": "MOVIE", "episodes": 1},
    {"name": "Horimiya", "genres": ["Romance", "Comedy", "Slice of Life"], "year": 2021, "format": "TV", "episodes": 26},
    {"name": "Fruits Basket", "genres": ["Romance", "Drama", "Fantasy", "Slice of Life"], "year": 2019, "format": "TV", "episodes": 63},
    {"name": "Bocchi the Rock!", "genres": ["Comedy", "Slice of Life"], "year": 2022, "format": "TV", "episodes": 12},
    {"name": "Gintama", "genres": ["Action", "Comedy", "Sci-Fi"], "year": 2006, "format": "TV", "episodes": 367},
    {"name": "Cyberpunk: Edgerunners", "genres": ["Action", "Sci-Fi", "Drama"], "year": 2022, "format": "ONA", "episodes": 10},
    {"name": "Cowboy Bebop", "genres": ["Action", "Adventure", "Sci-Fi", "Drama"], "year": 1998, "format": "TV", "episodes": 26},
    {"name": "Neon Genesis Evangelion", "alias": "Evangelion", "genres": ["Action", "Drama", "Sci-Fi", "Thriller"], "year": 1995, "format": "TV", "episodes": 26},
    {"name": "Re:Zero", "genres": ["Drama", "Fantasy", "Thriller"], "year": 2016, "format": "TV", "episodes": 50},
    {"name": "Sword Art Online", "alias": "SAO", "genres": ["Action", "Adventure", "Fantasy", "Romance"], "year": 2012, "format": "TV", "episodes": 96},
    {"name": "Kuroko's Basketball", "alias": "Kuroko no Basket", "genres": ["Sports", "Comedy"], "year": 2012, "format": "TV", "episodes": 75},
    {"name": "Monster", "genres": ["Drama", "Mystery", "Thriller"], "year": 2004, "format": "TV", "episodes": 74},
    {"name": "Erased", "alias": "Boku dake ga Inai Machi", "genres": ["Mystery", "Thriller", "Supernatural"], "year": 2016, "format": "TV", "episodes": 12},
    {"name": "Another", "genres": ["Horror", "Mystery", "Thriller"], "year": 2012, "format": "TV", "episodes": 12},
    {"name": "Parasyte", "alias": "Kiseijuu", "genres": ["Action", "Horror", "Sci-Fi", "Drama"], "year": 2014, "format": "TV", "episodes": 24},
    {"name": "Violet Evergarden", "genres": ["Drama", "Fantasy", "Slice of Life"], "year": 2018, "format": "TV", "episodes": 13},
    {"name": "A Silent Voice", "alias": "Koe no Katachi", "genres": ["Drama", "Romance"], "year": 2016, "format": "MOVIE", "episodes": 1},
    {"name": "Oshi no Ko", "genres": ["Drama", "Mystery", "Supernatural"], "year": 2023, "format": "TV", "episodes": 24},
    {"name": "JoJo's Bizarre Adventure", "alias": "JoJo", "genres": ["Action", "Adventure", "Supernatural"], "year": 2012, "format": "TV", "episodes": 190},
]

FALLBACK = {
    "characters": [
        {"name": "Naruto Uzumaki", "show": "Naruto", "genres": ["Action", "Adventure", "Fantasy"], "year": 2002},
        {"name": "Monkey D. Luffy", "show": "One Piece", "genres": ["Action", "Adventure", "Comedy"], "year": 1999},
        {"name": "Son Goku", "show": "Dragon Ball Z", "genres": ["Action", "Adventure", "Fantasy"], "year": 1989},
        {"name": "Satoru Gojo", "show": "Jujutsu Kaisen", "genres": ["Action", "Supernatural"], "year": 2020},
        {"name": "Levi Ackerman", "show": "Attack on Titan", "genres": ["Action", "Drama", "Fantasy"], "year": 2013},
        {"name": "Light Yagami", "show": "Death Note", "genres": ["Mystery", "Thriller", "Supernatural"], "year": 2006},
        {"name": "Tanjiro Kamado", "show": "Demon Slayer", "genres": ["Action", "Fantasy", "Supernatural"], "year": 2019},
        {"name": "Anya Forger", "show": "Spy x Family", "genres": ["Action", "Comedy", "Slice of Life"], "year": 2022},
        {"name": "Saitama", "show": "One Punch Man", "genres": ["Action", "Comedy", "Sci-Fi"], "year": 2015},
        {"name": "Roronoa Zoro", "show": "One Piece", "genres": ["Action", "Adventure", "Comedy"], "year": 1999},
        {"name": "Killua Zoldyck", "show": "Hunter x Hunter", "genres": ["Action", "Adventure", "Fantasy"], "year": 2011},
        {"name": "Lelouch Lamperouge", "show": "Code Geass", "genres": ["Action", "Sci-Fi", "Thriller"], "year": 2006},
        {"name": "Shoyo Hinata", "show": "Haikyuu!!", "genres": ["Sports", "Comedy", "Drama"], "year": 2014},
        {"name": "Kaguya Shinomiya", "show": "Kaguya-sama: Love is War", "genres": ["Comedy", "Romance"], "year": 2019},
    ],
    "movies": [
        {"name": "Batman", "show": "DC Comics", "genres": ["Action", "Crime"]},
        {"name": "Spider-Man", "show": "Marvel", "genres": ["Action", "Sci-Fi"]},
        {"name": "Darth Vader", "show": "Star Wars", "genres": ["Sci-Fi", "Adventure"]},
        {"name": "Shrek", "show": "DreamWorks", "genres": ["Comedy", "Fantasy"]},
        {"name": "Harry Potter", "show": "Wizarding World", "genres": ["Fantasy", "Adventure"]},
        {"name": "Iron Man", "show": "Marvel", "genres": ["Action", "Sci-Fi"]},
        {"name": "SpongeBob", "show": "Nickelodeon", "genres": ["Comedy", "Cartoon"]},
        {"name": "Elsa", "show": "Frozen", "genres": ["Fantasy", "Musical"]},
        {"name": "Jack Sparrow", "show": "Pirates of the Caribbean", "genres": ["Adventure", "Comedy"]},
        {"name": "Gandalf", "show": "Lord of the Rings", "genres": ["Fantasy", "Adventure"]},
        {"name": "Mario", "show": "Nintendo", "genres": ["Video Game", "Adventure"]},
        {"name": "Godzilla", "show": "Kaiju", "genres": ["Action", "Sci-Fi"]},
    ],
    "things": [
        {"name": "Penguin", "show": "Animal"}, {"name": "Octopus", "show": "Animal"},
        {"name": "Capybara", "show": "Animal"}, {"name": "Shark", "show": "Animal"},
        {"name": "Panda", "show": "Animal"}, {"name": "Red Fox", "show": "Animal"},
        {"name": "Toaster", "show": "Kitchen Appliance"}, {"name": "Umbrella", "show": "Everyday Object"},
        {"name": "Lightsaber", "show": "Sci-Fi Prop"}, {"name": "Guitar", "show": "Instrument"},
        {"name": "Bubble Tea", "show": "Drink"}, {"name": "Ramen Bowl", "show": "Food"},
        {"name": "Headphones", "show": "Tech"}, {"name": "Skateboard", "show": "Gear"},
    ],
}
FALLBACK["anime"] = FALLBACK["characters"]  # backwards-compatible alias
FALLBACK["animals"] = FALLBACK["things"][:6]
FALLBACK["objects"] = FALLBACK["things"][6:]
FALLBACK["mix"] = FALLBACK["characters"] + FALLBACK["movies"] + FALLBACK["things"]


def setup(rooms_, lock_, changed_, rid_):
    global rooms, lock, changed, rid
    rooms, lock, changed, rid = rooms_, lock_, changed_, rid_


def name(room, pid):
    p = room["players"].get(pid)
    return p["name"] if p else "Someone"


def norm(s):
    w = re.sub(r"[^a-z0-9]", "", str(s or "").lower())
    return w[:-1] if w.endswith("s") and len(w) > 3 else w


def clean_card_name(nm):
    return re.sub(r"\s*\([^)]*\)$", "", str(nm or "")).strip()


def matches_card(guess, card):
    g = norm(guess)
    if len(g) < 2:
        return False
    cands = [card["name"], clean_card_name(card["name"]), card.get("alias", "")] + list(card.get("synonyms") or [])
    for c in list(cands):
        parts = [p for p in re.split(r"[\s:;\-/]+", str(c or "")) if len(p) >= 4]
        cands.extend(parts)
    for c in cands:
        nc = norm(c)
        if not nc:
            continue
        if g == nc:
            return True
        if len(nc) >= 4 and (nc in g or g in nc) and abs(len(g) - len(nc)) <= 3:
            return True
        # Forgive common misspellings / romanization differences (e.g. Shenron vs Shen Long, Gojou vs Gojo)
        if len(nc) >= 5 and len(g) >= 4 and difflib.SequenceMatcher(None, g, nc).ratio() >= 0.78:
            return True
    return False


def era_label(year):
    if not year:
        return ""
    if year < 1990:
        return "Classic (pre-1990)"
    if year < 2000:
        return "1990s Classic"
    if year < 2010:
        return "2000s"
    if year < 2020:
        return "2010s"
    return "2020s Modern"


def word_pattern(nm):
    words = [re.sub(r"[^A-Za-z0-9]", "", w) for w in clean_card_name(nm).split()]
    words = [w for w in words if w]
    if not words:
        return ""
    first = words[0][0].upper()
    if len(words) == 1:
        return f"Starts with '{first}' · 1 word ({len(words[0])} letters)"
    lens = ", ".join(str(len(w)) for w in words[:4])
    return f"Starts with '{first}' · {len(words)} words ({lens} letters)"

def difficulty_slice(pool, max_q, need):
    """Adjust pool difficulty based on question budget: fewer questions = more famous/iconic characters."""
    if not pool or len(pool) <= max(need + 2, 6):
        return list(pool)
    # Sort by popularity if favs exists (keep AniList popularity order otherwise)
    ordered = sorted(pool, key=lambda c: c.get("favs", 0), reverse=True) if any(c.get("favs") for c in pool) else list(pool)
    total = len(ordered)
    if max_q == 2:
        cut = max(need + 4, min(total, max(14, int(total * 0.25))))
        return ordered[:cut]
    if max_q == 3:
        cut = max(need + 6, min(total, max(28, int(total * 0.55))))
        return ordered[:cut]
    # 5+ questions or unlimited: mix deeper cuts & supporting fan-favorites so it actually takes 4-5 questions!
    if total >= need + 16:
        skip = min(12, total // 6)
        deeper = ordered[skip:]
        if len(deeper) >= need + 4:
            return deeper
    return ordered

def filter_by_genres(items, genres):
    if not genres:
        return items
    gset = {g.lower() for g in genres}
    matched = [x for x in items if any(g.lower() in gset for g in (x.get("genres") or []))]
    return matched if len(matched) >= 2 else items


def hydrate_cards_portraits(cards, kind_default="character"):
    """Fill missing portraits concurrently using AniList / Wikipedia resolver so cards show real art."""
    if not resolve_portrait:
        return cards
    missing = [c for c in cards if c and not c.get("img") and c.get("name")]
    if not missing:
        return cards
    threads = []
    for card in missing:
        k = "anime_title" if card.get("kind") == "anime_title" else kind_default

        def _work(c=card, kk=k):
            try:
                img = resolve_portrait(c["name"], kk)
                if img:
                    c["img"] = img
            except Exception:
                pass

        t = threading.Thread(target=_work, daemon=True)
        t.start()
        threads.append(t)
    for t in threads:
        t.join(timeout=4.5)
    return cards


def hydrate_room_card_async(code, target_pid, card_name, kind="character"):
    if not resolve_portrait or not card_name:
        return

    def _run():
        img = resolve_portrait(card_name, kind)
        if not img:
            return
        with lock:
            room = rooms.get(code)
            g = room and room.get("g")
            card = g and g.get("cards", {}).get(target_pid)
            if card and card.get("name") == card_name and not card.get("img"):
                card["img"] = img
                changed(room)

    threading.Thread(target=_run, daemon=True).start()


def build_cards(settings, n):
    mode = settings["mode"]
    genres = settings.get("genres") or []
    inc = settings.get("includeAnime") or []
    exc = settings.get("excludeAnime") or []
    max_q = int(settings.get("maxQuestions", 5))

    if mode == "anime_title":
        live = [a for a in (anime_gallery() if anime_gallery else []) if a.get("img")]
        pool = filter_by_genres(live, genres) if len(live) >= n else []
        if inc or exc:
            fpool = media.filter_anime(pool or live, inc, exc, get_names=lambda a: [a.get("name", ""), a.get("alias", "")] + list(a.get("synonyms") or []))
            if len(fpool) >= min(n, 2):
                pool = fpool
        if len(pool) < n:
            fb = filter_by_genres(FALLBACK_ANIME, genres)
            fb_f = media.filter_anime(fb, inc, exc, get_names=lambda a: [a.get("name", ""), a.get("alias", "")])
            pool = fb_f if len(fb_f) >= min(n, 2) else (fb if len(fb) >= n else FALLBACK_ANIME[:])
        pool = difficulty_slice(pool, max_q, n)
        chosen = random.sample(pool, min(n, len(pool)))
        cards = [{
            "name": clean_card_name(a["name"]),
            "alias": a.get("alias", ""),
            "synonyms": a.get("synonyms") or [],
            "show": " · ".join((a.get("genres") or [])[:2]) + (f" ({a['year']})" if a.get("year") else ""),
            "genres": a.get("genres") or [],
            "year": a.get("year"),
            "format": a.get("format", "TV"),
            "episodes": a.get("episodes"),
            "img": a.get("img"),
            "kind": "anime_title",
        } for a in chosen]
        return hydrate_cards_portraits(cards, "anime_title")

    if mode == "characters":
        chars = [c for c in (gallery() if gallery else []) if c.get("img")]
        if inc and chars_for_animes:
            extra = chars_for_animes(inc)
            seen_img = {c["img"] for c in chars}
            for c in extra:
                if c.get("img") and c["img"] not in seen_img:
                    seen_img.add(c["img"])
                    chars.append(c)
        if inc or exc:
            fchars = media.filter_anime(chars, inc, exc, get_names=lambda c: [c.get("show", ""), c.get("name", "")])
            if len(fchars) >= min(n, 2):
                chars = fchars
        pool = filter_by_genres(chars, genres) if len(chars) >= n else chars
        if len(pool) >= n:
            pool = difficulty_slice(pool, max_q, n)
            return [{
                "name": clean_card_name(c["name"]),
                "show": c.get("show", ""),
                "genres": c.get("genres") or [],
                "year": c.get("year"),
                "img": c["img"],
                "alias": c.get("alias", ""),
                "kind": "characters",
            } for c in random.sample(pool, n)]
        fb = filter_by_genres(FALLBACK["characters"], genres)
        if inc or exc:
            fb_f = media.filter_anime(fb, inc, exc, get_names=lambda c: [c.get("show", ""), c.get("name", "")])
            if len(fb_f) >= min(n, 2):
                fb = fb_f
        if len(fb) < n:
            fb = FALLBACK["characters"][:]
        cards = [{**x, "img": None, "kind": "characters"} for x in random.sample(fb, min(n, len(fb)))]
        return hydrate_cards_portraits(cards, "character")

    if mode == "custom" and settings["custom"]:
        try:
            clause = media.anime_prompt_clause(inc, exc)
            res, _, _ = ai.ask_builtin(
                "You pick well-known secret identities for the party game Headbands / Who Am I.",
                f"Pick {n + 4} famous, easily guessable names/things about: {settings['custom']}.{clause} "
                'Return only JSON: {"items":[{"name":"...","show":"short category","genres":["vibe1","vibe2"]}]}',
                timeout=25, text_first=True)
            out = [{
                "name": str(x.get("name") or "").strip()[:44],
                "show": str(x.get("show") or "").strip()[:36],
                "genres": [str(g)[:20] for g in (x.get("genres") or [])][:3],
                "img": None, "kind": "custom",
            } for x in (res.get("items") or []) if isinstance(x, dict) and str(x.get("name") or "").strip()]
            if len(out) >= n:
                random.shuffle(out)
                return hydrate_cards_portraits(out[:n], "character")
        except (ai.AIError, ValueError, TypeError, AttributeError):
            pass

    pool = FALLBACK.get(mode, FALLBACK["mix"])[:]
    if inc or exc:
        fpool = media.filter_anime(pool, inc, exc, get_names=lambda c: [c.get("show", ""), c.get("name", "")])
        if len(fpool) >= min(n, 2):
            pool = fpool
    random.shuffle(pool)
    cards = [{**x, "img": None, "kind": mode} for x in pool[:n]]
    return hydrate_cards_portraits(cards, "character")


def build_cards_for_players(settings, pids, player_watched):
    """Build one card per player. If a player has watchedAnime (and host didn't lock includeAnime),
    deal THAT player a card from their own watched anime scaled by maxQuestions difficulty!"""
    n = len(pids)
    mode = settings["mode"]
    max_q = int(settings.get("maxQuestions", 5))
    host_inc = settings.get("includeAnime") or []
    exc = settings.get("excludeAnime") or []

    # Per-player personalized dealing when players have watchedAnime in anime modes!
    if settings.get("assign") != "friends" and not host_inc and mode in ("characters", "anime_title") and any(player_watched.get(p) for p in pids):
        base_cards = build_cards(settings, n)
        used_names = set()
        result = {}
        for i, pid in enumerate(pids):
            wl = media.clean_anime_list(player_watched.get(pid) or [])
            wl = [w for w in wl if not (exc and media.anime_matches_any([w], exc))]
            picked = None
            if wl:
                p_set = {**settings, "includeAnime": wl}
                cands = build_cards(p_set, min(6, max(3, n)))
                for c in cands:
                    ck = norm(c.get("name"))
                    if ck and ck not in used_names:
                        picked = c
                        break
            if not picked:
                for c in base_cards:
                    ck = norm(c.get("name"))
                    if ck and ck not in used_names:
                        picked = c
                        break
            if not picked and base_cards:
                picked = base_cards[i % len(base_cards)]
            if picked:
                used_names.add(norm(picked.get("name")))
                result[pid] = picked
        return result

    cards = build_cards(settings, n)
    return {pid: cards[i % len(cards)] for i, pid in enumerate(pids)} if cards else {}


# ----------------------------------------------------------------------------------------------
#  Simple rules (v2.9):
#   - Your turn: ask ONE yes/no question (typed, or "Asked out loud" on voice) or make a guess.
#   - Everyone else answers Yes / No / Maybe. The turn moves on once all have answered.
#   - A typed guess that matches is solved instantly; anything else (typos, out-loud guesses)
#     is judged by the table with one tap: Right / Wrong.
#   - Clues: the first one is free, two more cost 1 point each. You can give up to see your card.
#   - Friends Pick never auto-assigns behind your back: the host fills missing cards on purpose,
#     always from the deck type the table chose.
# ----------------------------------------------------------------------------------------------

DONE_PAUSE = 4      # seconds the answers stay on the table before the next turn
IDEAS_SHOWN = 6     # idea chips a Friends Pick picker sees at once


def clean_settings(b, old=None):
    old = old or {}
    pick = lambda k, d: b.get(k, old.get(k, d))
    mode = b.get("mode", old.get("mode", "characters"))
    mode = {"anime": "characters", "movies": "mix", "things": "mix"}.get(mode, mode)
    if mode not in ("characters", "anime_title", "mix", "custom"):
        mode = "characters"
    assign = "friends" if pick("assign", "auto") == "friends" else "auto"
    if assign == "friends" and mode == "custom":
        mode = "mix"
    raw_genres = pick("genres", [])
    if isinstance(raw_genres, str):
        raw_genres = [raw_genres] if raw_genres else []
    try:
        turn_sec = int(pick("turnSec", 0))
    except (TypeError, ValueError):
        turn_sec = 0
    try:
        rounds = int(pick("rounds", 2))
    except (TypeError, ValueError):
        rounds = 2
    return {
        "mode": mode,
        "category": mode,  # kept for older clients
        "assign": assign,
        "genres": [g for g in (raw_genres or []) if g in GENRES][:4],
        "includeAnime": media.clean_anime_list(pick("includeAnime", [])),
        "excludeAnime": media.clean_anime_list(pick("excludeAnime", [])),
        "custom": str(pick("custom", "")).strip()[:160],
        "clues": bool(pick("clues", True)),
        "turnSec": turn_sec if turn_sec in (0, 30, 60) else 0,
        "rounds": max(1, min(5, rounds)),
        "maxQuestions": 3,  # card-pool difficulty: well-known names, not deep cuts
    }


def create(room, b):
    room.update({
        "game": "mask", "phase": "lobby", "settings": clean_settings(b), "deadline": None,
        "round": -1, "scores": {}, "g": None,
    })


def on_join(room, pid):
    room["scores"].setdefault(pid, 0)
    room["players"][pid]["sitout"] = room["phase"] != "lobby"


KIND_WORD = {"characters": "Anime character", "anime_title": "Anime series", "custom": "Custom topic"}


def card_clues(card, settings):
    """Three clues, from vague to strong. Clue 1 is free; it never names the card."""
    kind = card.get("kind") or settings.get("mode") or "characters"
    gs = card.get("genres") or []
    era = era_label(card.get("year"))
    what = KIND_WORD.get(kind) or (card.get("show") if kind in ("mix", "movies", "things") and card.get("show") else "") or "Someone or something famous"
    first = what + (f" · {' / '.join(gs[:2])}" if gs else "") + (f" · {era}" if era else "")
    second = word_pattern(card.get("name") or "") or "A well-known name"
    if kind == "characters" and card.get("show"):
        third = f"From {card['show']}"
    elif kind == "anime_title":
        bits = [str(card["year"])] if card.get("year") else []
        if card.get("episodes"):
            bits.append(f"{card['episodes']} episode{'s' if card['episodes'] != 1 else ''}")
        clean = clean_card_name(card.get("name") or "")
        third = "Came out " + " · ".join(bits) if bits else (f"Ends with '{clean[-1].upper()}'" if clean else "Very popular")
    elif card.get("show") and kind not in ("mix",):
        third = f"From {card['show']}"
    else:
        clean = clean_card_name(card.get("name") or "")
        third = f"Ends with '{clean[-1].upper()}'" if clean else "Very popular"
    return [first, second, third]


def scope_label(settings):
    mode = settings.get("mode", "characters")
    base = {
        "characters": "Anime characters", "anime_title": "Anime series",
        "mix": "Movies, games & more", "custom": f"Custom: {settings.get('custom') or 'AI topic'}",
    }.get(mode, "Who Am I?")
    return ("Friends pick · " + base) if settings.get("assign") == "friends" else base


# ---------- dealing ----------

def idea_pool(settings, n=40):
    """Cards of the table's chosen kind, for Friends Pick ideas and for filling in missing picks."""
    s = {**settings, "assign": "auto", "mode": settings["mode"] if settings["mode"] != "custom" else "mix"}
    try:
        cards = build_cards(s, n)
    except Exception:
        cards = []
    seen, out = set(), []
    for c in cards:
        k = norm(c.get("name"))
        if k and k not in seen:
            seen.add(k)
            out.append({kk: c.get(kk) for kk in ("name", "show", "img", "genres", "year", "kind", "alias", "episodes") if c.get(kk)})
    if not out:  # never leave the table without ideas of the right kind
        fb = FALLBACK_ANIME if s["mode"] == "anime_title" else FALLBACK.get(s["mode"], FALLBACK["mix"])
        out = [{**x, "kind": s["mode"]} for x in fb]
    random.shuffle(out)
    return out


def begin_round_thread(code, rnd):
    with lock:
        room = rooms.get(code)
        if not room:
            return
        settings = dict(room["settings"])
        pids = [pid for pid, p in room["players"].items() if not p.get("wantSitout")][:MAX_PLAYERS]
        if len(pids) < MIN_PLAYERS:
            pids = list(room["players"])[:MAX_PLAYERS]
        player_watched = {pid: list((room["players"].get(pid) or {}).get("watchedAnime") or []) for pid in pids}
    if settings["assign"] == "friends":
        card_map, ideas = {}, idea_pool(settings)
    else:
        card_map, ideas = build_cards_for_players(settings, pids, player_watched), []
    with lock:
        room = rooms.get(code)
        if room and room["phase"] == "starting":
            setup_round(room, rnd, pids, card_map, ideas)
            changed(room)


def setup_round(room, rnd, pids, card_map, ideas=None):
    pids = [p for p in pids if p in room["players"]]
    if len(pids) < MIN_PLAYERS:
        room["phase"] = "lobby"
        return
    random.shuffle(pids)
    for pid in room["players"]:
        room["players"][pid]["sitout"] = pid not in pids
    room["round"] = rnd
    friends = room["settings"]["assign"] == "friends"
    room["g"] = {
        "order": pids,
        "cards": {} if friends else {pid: card_map[pid] for pid in pids if pid in card_map},
        "pickedBy": {},
        "ideas": ideas or [],
        "ideaOffset": {pid: i * IDEAS_SHOWN for i, pid in enumerate(pids)},
        "solved": [],
        "gaveUp": [],
        "turn": 0,
        "stage": "choose",      # choose -> answer (others reply) | judge (others rule on a guess)
        "question": None,       # {id, pid, text, voice, votes{}, done}
        "guess": None,          # {id, pid, text, voice}
        "log": {pid: [] for pid in pids},
        "clues": {pid: 1 for pid in pids},   # clue 1 is free and always shown
        "event": None,          # last headline for the table: solved / wrong / gave up
    }
    room["deadline"] = None
    if friends:
        room["phase"] = "assign"
    else:
        room["phase"] = "play"
        set_timer(room)


def pick_target(g, pid):
    """Each player picks for the next player round the table."""
    i = g["order"].index(pid)
    return g["order"][(i + 1) % len(g["order"])]


def picker_of(g, target):
    i = g["order"].index(target)
    return g["order"][(i - 1) % len(g["order"])]


def fill_missing_cards(room):
    """Host chose to start: anyone without a card gets one from the table's deck type."""
    g = room["g"]
    used = {norm(c.get("name")) for c in g["cards"].values()}
    pool = [c for c in (g.get("ideas") or []) if norm(c.get("name")) not in used]
    for target in g["order"]:
        if target in g["cards"]:
            continue
        card = dict(pool.pop(0)) if pool else {"name": "Pikachu", "show": "Pokémon", "kind": "characters"}
        card["by"] = ""
        g["cards"][target] = card
        used.add(norm(card.get("name")))
    start_play(room)


def start_play(room):
    g = room["g"]
    g["ideas"] = []  # no longer needed; keep the saved room small
    room["phase"] = "play"
    g["stage"] = "choose"
    set_timer(room)


# ---------- turns ----------

def active(room):
    g = room["g"]
    done = set(g["solved"]) | set(g["gaveUp"])
    return [pid for pid in g["order"] if pid in room["players"] and pid not in done]


def current_pid(room):
    g = room.get("g")
    if not g:
        return None
    rem = active(room)
    if not rem:
        return None
    pid = g["order"][g["turn"] % len(g["order"])]
    return pid if pid in rem else rem[0]


def set_timer(room):
    g = room.get("g")
    if not g or room["phase"] != "play":
        room["deadline"] = None
        return
    if g["stage"] == "answer" and g.get("question") and g["question"].get("done"):
        room["deadline"] = time.time() + DONE_PAUSE
        return
    sec = room["settings"].get("turnSec", 0)
    room["deadline"] = (time.time() + sec + 1) if sec else None


def round_over_check(room):
    g = room["g"]
    rem = active(room)
    # with 3+ players the last one left can't be helped much more: end the round
    if not rem or (len(rem) == 1 and len(g["order"]) >= 3):
        if g.get("question"):
            log_question(g)
        room["phase"] = "roundover"
        room["deadline"] = None
        g["stage"] = "choose"
        g["guess"] = None
        return True
    return False


def log_question(g):
    q = g.get("question")
    if q:
        vs = list(q["votes"].values())
        g["log"].setdefault(q["pid"], []).append({
            "text": q["text"], "voice": q["voice"],
            "yes": vs.count("yes"), "no": vs.count("no"), "maybe": vs.count("maybe"),
        })
    g["question"] = None


def advance_turn(room):
    g = room["g"]
    log_question(g)
    g["guess"] = None
    g["stage"] = "choose"
    if round_over_check(room):
        return
    rem = active(room)
    for step in range(1, len(g["order"]) + 1):
        idx = (g["turn"] + step) % len(g["order"])
        if g["order"][idx] in rem:
            g["turn"] = idx
            break
    set_timer(room)


def voters(room, asker):
    """Everyone at the table except the asker answers (players already solved still help)."""
    g = room["g"]
    return [p for p in g["order"] if p in room["players"] and p != asker]


def award_player(room, pid):
    g = room["g"]
    if pid in g["solved"] or pid not in g["order"]:
        return False
    if pid in g["gaveUp"]:
        g["gaveUp"].remove(pid)
    g["solved"].append(pid)
    rank = len(g["solved"])
    pts = max(1, {1: 5, 2: 3, 3: 2}.get(rank, 1) - max(0, g["clues"].get(pid, 1) - 1))
    room["scores"][pid] = room["scores"].get(pid, 0) + pts
    card = g["cards"].get(pid) or {}
    g["event"] = {"id": rid(6), "type": "solved", "pid": pid, "text": card.get("name", ""), "pts": pts}
    if room["phase"] != "play":
        return True
    busy = (g.get("guess") or {}).get("pid") == pid or (g.get("question") or {}).get("pid") == pid
    if busy or current_pid(room) is None or current_pid(room) == pid:
        advance_turn(room)
    else:
        round_over_check(room)
    return True


def legacy(room):
    """A table saved by the old version of this game: send it back to the lobby instead of crashing."""
    g = room.get("g")
    if g and "stage" not in g:
        for p in room["players"].values():
            p["sitout"] = False
        room.update({"phase": "lobby", "deadline": None, "round": -1, "g": None,
                     "settings": clean_settings({}, room.get("settings") or {})})
        return True
    return False


def tick(room):
    if legacy(room):
        return True
    g = room.get("g")
    if not g or room["phase"] != "play":
        return False
    if room.get("deadline") and time.time() >= room["deadline"]:
        if g["stage"] == "judge" and g.get("guess"):
            gs = g["guess"]
            g["event"] = {"id": rid(6), "type": "wrong", "pid": gs["pid"], "text": gs["text"]}
        advance_turn(room)
        return True
    return False


def chat_rules(room, pid):
    g = room.get("g")
    if room["phase"] == "play" and g:
        block = [c["name"] for p, c in g["cards"].items() if p not in g["solved"] and p not in g["gaveUp"] and c.get("name")]
        return {"read": ["all"], "write": ["all"], "block": block}
    return {"read": ["all"], "write": ["all"]}


def public(room, viewer):
    legacy(room)
    r = {k: v for k, v in room.items() if k not in ("hostKey", "g")}
    r["now"] = time.time()
    r["players"] = {pid: {k: v for k, v in p.items() if k != "key"} for pid, p in room["players"].items()}
    r["scope"] = scope_label(room["settings"])
    r["allGenres"] = GENRES
    g = room.get("g")
    if not g:
        return r
    reveal_all = room["phase"] in ("roundover", "final")
    knows = set(g["solved"]) | set(g["gaveUp"])
    cards_out, my_clues = {}, []
    for pid, c in g["cards"].items():
        if reveal_all or pid != viewer or pid in knows:
            cards_out[pid] = c
        else:
            cards_out[pid] = {"hidden": True, "kind": c.get("kind") or room["settings"]["mode"]}
            used = g["clues"].get(pid, 1) if room["settings"].get("clues", True) else 1
            my_clues = card_clues(c, room["settings"])[:used]
    if viewer in g["order"] and viewer not in knows and not room["settings"].get("clues", True):
        my_clues = my_clues[:1]
    out = {
        "order": g["order"],
        "cards": cards_out,
        "solved": g["solved"],
        "gaveUp": g["gaveUp"],
        "turnPid": current_pid(room) if room["phase"] == "play" else None,
        "stage": g["stage"],
        "question": g["question"],
        "guess": g["guess"],
        "voters": len(voters(room, g["question"]["pid"])) if g.get("question") else 0,
        "log": {pid: g["log"].get(pid, [])[-8:] for pid in g["order"]},
        "myClues": my_clues,
        "cluesOn": bool(room["settings"].get("clues", True)),
        "event": g.get("event"),
    }
    if room["phase"] == "assign":
        out["picked"] = list(g["cards"])
        if viewer in g["order"]:
            target = pick_target(g, viewer)
            mine = g["cards"].get(target)
            ideas = g.get("ideas") or []
            off = g["ideaOffset"].get(viewer, 0)
            out["assignTarget"] = target
            out["myPick"] = mine
            out["ideas"] = [ideas[(off + i) % len(ideas)] for i in range(min(IDEAS_SHOWN, len(ideas)))] if ideas else []
    r["table"] = out
    return r


# ---------- actions ----------

def player_action(room, action, b, pid):
    legacy(room)
    g, ph = room.get("g"), room["phase"]
    if not g or pid not in g["order"]:
        raise Refuse("You're watching this round. You'll get a card next round!", 409)

    if action in ("assign", "ideas"):
        if ph != "assign":
            raise Refuse("Cards are already handed out.", 409)
        if action == "ideas":
            n = max(1, len(g.get("ideas") or []))
            g["ideaOffset"][pid] = (g["ideaOffset"].get(pid, 0) + IDEAS_SHOWN) % n
            return True
        target = pick_target(g, pid)
        text = " ".join(str(b.get("name") or "").split())[:44]
        if len(text) < 2:
            raise Refuse("Type a name for them first.")
        idea = next((c for c in (g.get("ideas") or []) if norm(c.get("name")) == norm(text)), None)
        if idea:
            card = dict(idea)
        else:
            kind = room["settings"]["mode"]
            card = {"name": text, "show": "", "img": None, "kind": kind}
            hydrate_room_card_async(room["code"], target, text, "anime_title" if kind == "anime_title" else "character")
        card["by"] = name(room, pid)
        g["cards"][target] = card
        g["pickedBy"][target] = pid
        if all(p in g["cards"] for p in g["order"]):
            start_play(room)
        return True

    if ph != "play":
        raise Refuse("Not in play right now.", 409)
    cur = current_pid(room)
    stage = g["stage"]

    if action == "clue":
        if not room["settings"].get("clues", True):
            raise Refuse("Clues are off for this game.", 409)
        if pid in g["solved"] or pid in g["gaveUp"]:
            raise Refuse("You already know your card!", 409)
        if g["clues"].get(pid, 1) >= 3:
            raise Refuse("No more clues for this card.", 409)
        g["clues"][pid] = g["clues"].get(pid, 1) + 1
        return True

    if action == "giveup":
        if pid in g["solved"] or pid in g["gaveUp"]:
            raise Refuse("You already know your card!", 409)
        g["gaveUp"].append(pid)
        card = g["cards"].get(pid) or {}
        g["event"] = {"id": rid(6), "type": "gaveup", "pid": pid, "text": card.get("name", "")}
        if (g.get("guess") or {}).get("pid") == pid or (g.get("question") or {}).get("pid") == pid or cur == pid:
            advance_turn(room)
        else:
            round_over_check(room)
        return True

    if action == "ask":
        if pid != cur or stage != "choose":
            raise Refuse("Wait for your turn.", 409)
        text = " ".join(str(b.get("text") or "").split())[:120]
        voice = not text
        g["question"] = {"id": rid(6), "pid": pid, "text": text or "Asked out loud", "voice": voice, "votes": {}, "done": False}
        g["stage"] = "answer"
        g["event"] = None
        set_timer(room)
        return True

    if action == "reply":
        q = g.get("question")
        if not q or stage != "answer":
            raise Refuse("No question right now.", 409)
        if pid == q["pid"]:
            raise Refuse("Your friends answer this one!", 409)
        ans = str(b.get("ans") or "")
        if ans not in ("yes", "no", "maybe"):
            raise Refuse("Pick Yes, No or Maybe.")
        q["votes"][pid] = ans
        if not q["done"] and all(p in q["votes"] for p in voters(room, q["pid"])):
            q["done"] = True
            set_timer(room)   # short pause so everyone sees the answers, then next turn
        return True

    if action == "moveon":   # the asker (or anyone, once all answered) moves the table on
        if stage == "answer" and g.get("question"):
            q = g["question"]
            if pid != q["pid"] and not q["done"]:
                raise Refuse("Wait for everyone to answer.", 409)
            advance_turn(room)
            return True
        if stage == "choose" and pid == cur:
            advance_turn(room)  # pass
            return True
        raise Refuse("Nothing to move on from.", 409)

    if action == "guess":
        if pid != cur or stage != "choose":
            raise Refuse("Wait for your turn to guess.", 409)
        text = " ".join(str(b.get("text") or "").split())[:50]
        card = g["cards"].get(pid) or {}
        g["event"] = None
        if text and matches_card(text, card):
            award_player(room, pid)
            return True
        # out loud, or a typed guess we can't match (typos happen): the table decides
        g["guess"] = {"id": rid(6), "pid": pid, "text": text or "Guessing out loud", "voice": not text}
        g["stage"] = "judge"
        set_timer(room)
        return True

    if action == "judge":
        gs = g.get("guess")
        if not gs or stage != "judge":
            raise Refuse("No guess to judge right now.", 409)
        if pid == gs["pid"]:
            raise Refuse("Your friends decide this one!", 409)
        if b.get("right"):
            award_player(room, gs["pid"])
        else:
            g["event"] = {"id": rid(6), "type": "wrong", "pid": gs["pid"], "text": gs["text"]}
            advance_turn(room)
        return True

    raise Refuse("Unknown action")


def host_action(room, action, b):
    legacy(room)
    ph = room["phase"]
    g = room.get("g")
    if action == "settings":
        if ph != "lobby":
            raise Refuse("Settings lock once the round starts.")
        room["settings"] = clean_settings(b, room["settings"])
    elif action == "start":
        if ph != "lobby":
            raise Refuse("Game already started.")
        if len(room["players"]) < MIN_PLAYERS:
            raise Refuse(f"You need at least {MIN_PLAYERS} players.")
        room["scores"] = {pid: 0 for pid in room["players"]}
        room["phase"] = "starting"
        threading.Thread(target=begin_round_thread, args=(room["code"], 0), daemon=True).start()
    elif action == "award":
        if ph not in ("play", "roundover") or not g:
            raise Refuse("No round to award.", 409)
        target = b.get("pid")
        if not target or not award_player(room, target):
            raise Refuse("That player already has their card or isn't in this round.", 409)
    elif action == "finish":
        if ph not in ("play", "roundover", "assign"):
            raise Refuse("Nothing to finish.")
        room["phase"] = "final"
        room["deadline"] = None
    elif action == "fill":
        if ph != "assign":
            raise Refuse("Cards are already handed out.", 409)
        fill_missing_cards(room)
    elif action in ("next", "skip"):
        if ph == "assign":
            fill_missing_cards(room)
        elif ph == "play":
            if action == "skip":
                gs = g.get("guess")
                if g["stage"] == "judge" and gs:
                    g["event"] = {"id": rid(6), "type": "wrong", "pid": gs["pid"], "text": gs["text"]}
                advance_turn(room)
            else:
                log_question(g)
                room["phase"] = "roundover"
                room["deadline"] = None
        elif ph == "roundover":
            if room["round"] + 1 >= room["settings"].get("rounds", 2):
                room["phase"] = "final"
                room["deadline"] = None
            else:
                room["phase"] = "starting"
                threading.Thread(target=begin_round_thread, args=(room["code"], room["round"] + 1), daemon=True).start()
        else:
            raise Refuse("Nothing to advance.")
    elif action == "kick":
        pid = b.get("pid")
        was_turn = g and ph == "play" and current_pid(room) == pid
        room["players"].pop(pid, None)
        if g and ph == "play":
            q, gs = g.get("question"), g.get("guess")
            if was_turn or (q and q["pid"] == pid) or (gs and gs["pid"] == pid):
                advance_turn(room)
            elif q and not q["done"] and all(p in q["votes"] for p in voters(room, q["pid"])):
                q["done"] = True
                set_timer(room)
            else:
                round_over_check(room)
        elif g and ph == "assign" and pid in g["order"]:
            g["order"].remove(pid)
            g["cards"].pop(pid, None)
            if len(g["order"]) < MIN_PLAYERS:
                room["phase"] = "lobby"
                room["g"] = None
            elif all(p in g["cards"] for p in g["order"]):
                start_play(room)
    elif action == "playagain":
        for p in room["players"].values():
            p["sitout"] = False
        room.update({"phase": "lobby", "deadline": None, "round": -1, "scores": {pid: 0 for pid in room["players"]}, "g": None})
    return True
