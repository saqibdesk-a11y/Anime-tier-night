"""OP Beat Clash: Guess the Anime Opening OR Normal Song from live 30-second music previews!

songpicker.py finds the songs: the AI DJ (any theme or YouTube playlist link), and a checked 30-second clip
with cover artwork for every song (Apple Music, then Deezer; no keys needed), for:
  - AI DJ: any theme you type, searched on YouTube
  - Anime OPs & EDs (Shounen Bangers, Modern Hits, Classics, Movies & Romance, or All)
  - Global Pop, Hip-Hop & Rap, K-Pop, Rock & Throwbacks, Bollywood & Desi
  - Any Custom Artist / Franchise / Song search!
Supports both fast 4-Choice and Hardcore Type-Answer modes with fuzzy typo tolerance and
speed + streak scoring."""
import difflib
import random
import re
import threading
import time
import traceback

import media
import songpicker
from media import Refuse

rooms = lock = changed = rid = None

HOST_ACTIONS = ("start", "hold", "settings", "next", "skip", "kick", "playagain")
MIN_PLAYERS, MAX_PLAYERS = 1, 12
REVEAL_SEC = 8

# Curated Anime OPs: (search_query, anime_title, song_title, artist, era_tag)
ANIME_OPS = [
    ("Unravel TK from Ling Tosite Sigure", "Tokyo Ghoul", "Unravel", "TK from Ling tosite sigure", "classic"),
    ("Gurenge LiSA", "Demon Slayer", "Gurenge", "LiSA", "modern"),
    ("Idol YOASOBI", "Oshi no Ko", "Idol", "YOASOBI", "modern"),
    ("Bling Bang Bang Born Creepy Nuts", "Mashle", "Bling-Bang-Bang-Born", "Creepy Nuts", "modern"),
    ("Kick Back Kenshi Yonezu", "Chainsaw Man", "KICK BACK", "Kenshi Yonezu", "modern"),
    ("Kaikai Kitan Eve", "Jujutsu Kaisen", "Kaikai Kitan", "Eve", "modern"),
    ("SPECIALZ King Gnu", "Jujutsu Kaisen", "SPECIALZ", "King Gnu", "modern"),
    ("Where Our Blue Is Tatsuya Kitani", "Jujutsu Kaisen", "Where Our Blue Is", "Tatsuya Kitani", "modern"),
    ("Blue Bird Ikimonogakari", "Naruto Shippuden", "Blue Bird", "Ikimonogakari", "shounen"),
    ("Silhouette KANA-BOON", "Naruto Shippuden", "Silhouette", "KANA-BOON", "shounen"),
    ("Haruka Kanata ASIAN KUNG-FU GENERATION", "Naruto", "Haruka Kanata", "ASIAN KUNG-FU GENERATION", "shounen"),
    ("Sign FLOW", "Naruto Shippuden", "Sign", "FLOW", "shounen"),
    ("We Are Hiroshi Kitadani", "One Piece", "We Are!", "Hiroshi Kitadani", "shounen"),
    ("Guren no Yumiya Linked Horizon", "Attack on Titan", "Guren no Yumiya", "Linked Horizon", "shounen"),
    ("Shinzou wo Sasageyo Linked Horizon", "Attack on Titan", "Shinzou wo Sasageyo!", "Linked Horizon", "shounen"),
    ("The Rumbling SiM", "Attack on Titan", "The Rumbling", "SiM", "modern"),
    ("My War Shinsei Kamattechan", "Attack on Titan", "Boku no Sensou", "Shinsei Kamattechan", "modern"),
    ("A Cruel Angel's Thesis Yoko Takahashi", "Neon Genesis Evangelion", "A Cruel Angel's Thesis", "Yoko Takahashi", "classic"),
    ("Again YUI", "Fullmetal Alchemist: Brotherhood", "Again", "YUI", "classic"),
    ("Crossing Field LiSA", "Sword Art Online", "Crossing Field", "LiSA", "classic"),
    ("Peace Sign Kenshi Yonezu", "My Hero Academia", "Peace Sign", "Kenshi Yonezu", "shounen"),
    ("THE DAY Porno Graffitti", "My Hero Academia", "THE DAY", "Porno Graffitti", "shounen"),
    ("The World Nightmare", "Death Note", "the WORLD", "Nightmare", "classic"),
    ("Departure Masatoshi Ono", "Hunter x Hunter", "Departure!", "Masatoshi Ono", "shounen"),
    ("Inferno Mrs GREEN APPLE", "Fire Force", "Inferno", "Mrs. GREEN APPLE", "shounen"),
    ("Black Catcher Vickeblanka", "Black Clover", "Black Catcher", "Vickeblanka", "shounen"),
    ("Black Rover Vickeblanka", "Black Clover", "Black Rover", "Vickeblanka", "shounen"),
    ("Cry Baby Official HIGE DANdism", "Tokyo Revengers", "Cry Baby", "Official HIGE DANdism", "modern"),
    ("Mixed Nuts Official HIGE DANdism", "Spy x Family", "Mixed Nuts", "Official HIGE DANdism", "modern"),
    ("Otonoke Creepy Nuts", "Dandadan", "Otonoke", "Creepy Nuts", "modern"),
    ("Yuusha YOASOBI", "Frieren: Beyond Journey's End", "Yuusha", "YOASOBI", "modern"),
    ("LEveL SawanoHiroyuki TOMORROW X TOGETHER", "Solo Leveling", "LEveL", "SawanoHiroyuki[nZk]:TXT", "modern"),
    ("THE HERO JAM Project", "One Punch Man", "THE HERO!!", "JAM Project", "shounen"),
    ("99 MOB CHOIR", "Mob Psycho 100", "99", "MOB CHOIR", "shounen"),
    ("Colors FLOW", "Code Geass", "COLORS", "FLOW", "classic"),
    ("Kyouran Hey Kids THE ORAL CIGARETTES", "Noragami", "Kyouran Hey Kids!!", "THE ORAL CIGARETTES", "classic"),
    ("Imagination SPYAIR", "Haikyuu!!", "Imagination", "SPYAIR", "shounen"),
    ("Fly High BURNOUT SYNDROMES", "Haikyuu!!", "FLY HIGH!!", "BURNOUT SYNDROMES", "shounen"),
    ("CHA-LA HEAD-CHA-LA Hironobu Kageyama", "Dragon Ball Z", "CHA-LA HEAD-CHA-LA", "Hironobu Kageyama", "classic"),
    ("Tank Seatbelts", "Cowboy Bebop", "Tank!", "Seatbelts", "classic"),
    ("Hacking to the Gate Kanako Ito", "Steins;Gate", "Hacking to the Gate", "Kanako Ito", "classic"),
    ("Sparkle RADWIMPS", "Your Name", "Sparkle", "RADWIMPS", "romance"),
    ("Zenzenzense RADWIMPS", "Your Name", "Zenzenzense", "RADWIMPS", "romance"),
    ("Suzume RADWIMPS", "Suzume", "Suzume", "RADWIMPS", "romance"),
    ("Hikaru Nara Goose house", "Your Lie in April", "Hikaru Nara", "Goose house", "romance"),
    ("DADDY DADDY DO Masayuki Suzuki", "Kaguya-sama: Love is War", "DADDY! DADDY! DO!", "Masayuki Suzuki", "romance"),
    ("Love Dramatic Masayuki Suzuki", "Kaguya-sama: Love is War", "Love Dramatic", "Masayuki Suzuki", "romance"),
    ("Renai Circulation Kana Hanazawa", "Bakemonogatari", "Renai Circulation", "Kana Hanazawa", "romance"),
    ("I Really Want to Stay at Your House Rosa Walton", "Cyberpunk: Edgerunners", "I Really Want to Stay at Your House", "Rosa Walton", "romance"),
    ("Mukanjyo Survive Said The Prophet", "Vinland Saga", "Mukanjyo", "Survive Said The Prophet", "modern"),
    ("Zankyosanka Aimer", "Demon Slayer", "Zankyosanka", "Aimer", "modern"),
    ("Asterisk ORANGE RANGE", "Bleach", "*~Asterisk~*", "ORANGE RANGE", "classic"),
    ("Change the World V6", "Inuyasha", "Change the World", "V6", "classic"),
    ("Bloody Stream Coda", "JoJo's Bizarre Adventure", "BLOODY STREAM", "Coda", "shounen"),
]

# Normal Song Playlists: (search_query, display_title, artist)
SONG_PLAYLISTS = {
    "pop": [
        ("Blinding Lights The Weeknd", "Blinding Lights", "The Weeknd"),
        ("Levitating Dua Lipa", "Levitating", "Dua Lipa"),
        ("As It Was Harry Styles", "As It Was", "Harry Styles"),
        ("Cruel Summer Taylor Swift", "Cruel Summer", "Taylor Swift"),
        ("Uptown Funk Bruno Mars", "Uptown Funk", "Mark Ronson ft. Bruno Mars"),
        ("Bad Guy Billie Eilish", "bad guy", "Billie Eilish"),
        ("Shape of You Ed Sheeran", "Shape of You", "Ed Sheeran"),
        ("Espresso Sabrina Carpenter", "Espresso", "Sabrina Carpenter"),
        ("Drivers License Olivia Rodrigo", "drivers license", "Olivia Rodrigo"),
        ("Starboy The Weeknd", "Starboy", "The Weeknd"),
        ("Flowers Miley Cyrus", "Flowers", "Miley Cyrus"),
        ("Rolling in the Deep Adele", "Rolling in the Deep", "Adele"),
        ("Bad Romance Lady Gaga", "Bad Romance", "Lady Gaga"),
        ("Umbrella Rihanna", "Umbrella", "Rihanna"),
        ("Stay The Kid LAROI Justin Bieber", "STAY", "The Kid LAROI & Justin Bieber"),
        ("Watermelon Sugar Harry Styles", "Watermelon Sugar", "Harry Styles"),
        ("Birds of a Feather Billie Eilish", "BIRDS OF A FEATHER", "Billie Eilish"),
        ("Die With A Smile Lady Gaga Bruno Mars", "Die With A Smile", "Lady Gaga & Bruno Mars"),
        ("Save Your Tears The Weeknd", "Save Your Tears", "The Weeknd"),
        ("Take On Me a-ha", "Take On Me", "a-ha"),
    ],
    "hiphop": [
        ("Not Like Us Kendrick Lamar", "Not Like Us", "Kendrick Lamar"),
        ("HUMBLE Kendrick Lamar", "HUMBLE.", "Kendrick Lamar"),
        ("SICKO MODE Travis Scott", "SICKO MODE", "Travis Scott"),
        ("God's Plan Drake", "God's Plan", "Drake"),
        ("Lose Yourself Eminem", "Lose Yourself", "Eminem"),
        ("Without Me Eminem", "Without Me", "Eminem"),
        ("FE!N Travis Scott", "FE!N", "Travis Scott"),
        ("Goosebumps Travis Scott", "goosebumps", "Travis Scott"),
        ("Sunflower Post Malone Swae Lee", "Sunflower", "Post Malone & Swae Lee"),
        ("No Role Modelz J Cole", "No Role Modelz", "J. Cole"),
        ("Kill Bill SZA", "Kill Bill", "SZA"),
        ("Stronger Kanye West", "Stronger", "Kanye West"),
        ("Heartless Kanye West", "Heartless", "Kanye West"),
        ("Mask Off Future", "Mask Off", "Future"),
        ("Rockstar Post Malone", "rockstar", "Post Malone"),
        ("In Da Club 50 Cent", "In Da Club", "50 Cent"),
        ("Still D.R.E. Dr Dre Snoop Dogg", "Still D.R.E.", "Dr. Dre"),
        ("Creepin Metro Boomin The Weeknd", "Creepin'", "Metro Boomin & The Weeknd"),
    ],
    "kpop": [
        ("Dynamite BTS", "Dynamite", "BTS"),
        ("Butter BTS", "Butter", "BTS"),
        ("DDU-DU DDU-DU BLACKPINK", "DDU-DU DDU-DU", "BLACKPINK"),
        ("How You Like That BLACKPINK", "How You Like That", "BLACKPINK"),
        ("APT ROSE Bruno Mars", "APT.", "ROSÉ & Bruno Mars"),
        ("Super Shy NewJeans", "Super Shy", "NewJeans"),
        ("OMG NewJeans", "OMG", "NewJeans"),
        ("God's Menu Stray Kids", "God's Menu", "Stray Kids"),
        ("Seven Jung Kook", "Seven", "Jung Kook"),
        ("Gangnam Style PSY", "Gangnam Style", "PSY"),
        ("ANTIFRAGILE LE SSERAFIM", "ANTIFRAGILE", "LE SSERAFIM"),
        ("Next Level aespa", "Next Level", "aespa"),
        ("Supernova aespa", "Supernova", "aespa"),
        ("FANCY TWICE", "FANCY", "TWICE"),
        ("Magnetic ILLIT", "Magnetic", "ILLIT"),
        ("LOVE DIVE IVE", "LOVE DIVE", "IVE"),
        ("Cupid FIFTY FIFTY", "Cupid", "FIFTY FIFTY"),
        ("Kill This Love BLACKPINK", "Kill This Love", "BLACKPINK"),
    ],
    "rock": [
        ("Bohemian Rhapsody Queen", "Bohemian Rhapsody", "Queen"),
        ("In the End Linkin Park", "In the End", "Linkin Park"),
        ("Numb Linkin Park", "Numb", "Linkin Park"),
        ("Smells Like Teen Spirit Nirvana", "Smells Like Teen Spirit", "Nirvana"),
        ("Do I Wanna Know Arctic Monkeys", "Do I Wanna Know?", "Arctic Monkeys"),
        ("Believer Imagine Dragons", "Believer", "Imagine Dragons"),
        ("Viva La Vida Coldplay", "Viva La Vida", "Coldplay"),
        ("Mr Brightside The Killers", "Mr. Brightside", "The Killers"),
        ("Livin on a Prayer Bon Jovi", "Livin' on a Prayer", "Bon Jovi"),
        ("Back in Black AC/DC", "Back in Black", "AC/DC"),
        ("Sweet Child O Mine Guns N Roses", "Sweet Child O' Mine", "Guns N' Roses"),
        ("Never Gonna Give You Up Rick Astley", "Never Gonna Give You Up", "Rick Astley"),
        ("Seven Nation Army The White Stripes", "Seven Nation Army", "The White Stripes"),
        ("Boulevard of Broken Dreams Green Day", "Boulevard of Broken Dreams", "Green Day"),
        ("Chop Suey System of a Down", "Chop Suey!", "System of a Down"),
        ("Bring Me to Life Evanescence", "Bring Me to Life", "Evanescence"),
    ],
    "bollywood": [
        ("Tum Hi Ho Arijit Singh", "Tum Hi Ho", "Arijit Singh"),
        ("Kesariya Arijit Singh Pritam", "Kesariya", "Arijit Singh"),
        ("Channa Mereya Arijit Singh", "Channa Mereya", "Arijit Singh"),
        ("Chaleya Arijit Singh", "Chaleya", "Arijit Singh"),
        ("Pasoori Ali Sethi Shae Gill", "Pasoori", "Ali Sethi & Shae Gill"),
        ("Excuses AP Dhillon", "Excuses", "AP Dhillon"),
        ("Brown Munde AP Dhillon", "Brown Munde", "AP Dhillon"),
        ("Tera Ban Jaunga Akhil Sachdeva", "Tera Ban Jaunga", "Akhil Sachdeva"),
        ("Badtameez Dil Benny Dayal", "Badtameez Dil", "Benny Dayal"),
        ("Kala Chashma Badshah Neha Kakkar", "Kala Chashma", "Amar Arshi & Badshah"),
        ("Tujh Mein Rab Dikhta Hai Roop Kumar Rathod", "Tujh Mein Rab Dikhta Hai", "Roop Kumar Rathod"),
        ("Kal Ho Naa Ho Sonu Nigam", "Kal Ho Naa Ho", "Sonu Nigam"),
        ("Chaiyya Chaiyya Sukhwinder Singh", "Chaiyya Chaiyya", "Sukhwinder Singh"),
        ("Lover Diljit Dosanjh", "Lover", "Diljit Dosanjh"),
        ("Raataan Lambiyan Jubin Nautiyal", "Raataan Lambiyan", "Jubin Nautiyal"),
        ("Apna Bana Le Arijit Singh", "Apna Bana Le", "Arijit Singh"),
    ],
}


def setup(rooms_, lock_, changed_, rid_):
    global rooms, lock, changed, rid
    rooms, lock, changed, rid = rooms_, lock_, changed_, rid_


def clean_settings(b, old=None):
    old = old or {}
    pick = lambda k, d: b.get(k, old.get(k, d))
    pack = pick("pack", "anime_op")
    if pack not in ("anime_op", "pop", "hiphop", "kpop", "rock", "bollywood", "mix_songs", "custom", "ai"):
        pack = "anime_op"
    sub = pick("sub", "all")
    if sub not in ("all", "shounen", "modern", "classic", "romance"):
        sub = "all"
    inp = "type" if pick("input", "choices") == "type" else "choices"
    return {
        "pack": pack,
        "sub": sub,
        "includeAnime": media.clean_anime_list(pick("includeAnime", [])),
        "excludeAnime": media.clean_anime_list(pick("excludeAnime", [])),
        "custom": str(pick("custom", "")).strip()[:120],
        "theme": " ".join(str(pick("theme", "")).split())[:300],
        "depth": pick("depth", "mix") if pick("depth", "mix") in songpicker.DEPTH else "mix",
        "input": inp,
        "rounds": max(5, min(20, int(pick("rounds", 10)))),
        "sec": max(10, min(28, int(pick("sec", 18)))),
    }


def create(room, b):
    room.update({
        "game": "op", "phase": "lobby", "settings": clean_settings(b), "deadline": None,
        "startedAt": 0, "tracks": [], "qIndex": -1, "scores": {}, "streaks": {}, "answers": {},
        "loadErr": None, "djNote": None, "heard": [],
    })


def on_join(room, pid):
    room["scores"].setdefault(pid, 0)
    room["streaks"].setdefault(pid, 0)


def norm(s):
    return songpicker.norm(s)


def clean_title(t):
    # Strip trailing "(feat. ...)", "- Single", "[TV Size]", etc. for cleaner display & matching
    t = re.sub(r"\s*[\(\[](feat\.|ft\.|from |tv size|remaster|radio edit|single|explicit|original).*?[\)\]]", "", str(t or ""), flags=re.I)
    return t.strip()[:60] or str(t or "").strip()[:60]


def matches_answer(guess, track):
    g = norm(guess)
    if len(g) < 2:
        return False
    cands = [track["answer"], track.get("song", ""), track.get("anime", ""), track.get("artist", "")]
    for c in list(cands):
        cands.append(clean_title(c))
        for part in re.split(r"[\s:;\-/]+", str(c or "")):
            if len(part) >= 4:
                cands.append(part)
    for c in cands:
        nc = norm(c)
        if not nc:
            continue
        if g == nc:
            return True
        if len(nc) >= 4 and (nc in g or g in nc) and abs(len(g) - len(nc)) <= 4:
            return True
        if len(nc) >= 5 and len(g) >= 4 and difflib.SequenceMatcher(None, g, nc).ratio() >= 0.78:
            return True
    return False


HEARD_MAX = 300


def clean_heard(raw):
    """What the host's browser remembers from earlier nights: [[key, "Song by Artist"], ...], oldest first."""
    out = []
    for x in raw if isinstance(raw, list) else []:
        if isinstance(x, list) and len(x) == 2 and isinstance(x[0], str) and "|" in x[0]:
            out.append([x[0][:120], " ".join(str(x[1]).split())[:90]])
    return out[-HEARD_MAX:]


def unheard_first(pool, heard, key):
    """Shuffles, then puts songs nobody has heard lately in front and the most recently heard last."""
    order = {k: i for i, k in enumerate(heard)}
    pool = list(pool)
    random.shuffle(pool)
    pool.sort(key=lambda x: order.get(key(x), -1))
    return pool


def track(s, anime_mode):
    is_anime = bool(anime_mode and s.get("anime"))
    return {"kind": "anime_op" if is_anime else "song", "answer": s["anime"] if is_anime else s["song"], "anime": s.get("anime") or "",
            "song": s["song"], "artist": s["artist"], "preview": s["preview"], "art": s["art"], "until": s.get("until"),
            "video": s.get("video"), "key": songpicker.song_key(s["song"], s["artist"])}


def add_options(tracks, songs, animes):
    """Four different choices per track, wrong ones drawn from the same kind of answer."""
    for t in tracks:
        opts, seen = [t["answer"]], {songpicker.norm(t["answer"])}
        own, spare = (animes, [x[1] for x in ANIME_OPS]) if t["kind"] == "anime_op" else (songs, [x[1] for v in SONG_PLAYLISTS.values() for x in v])
        for names in (own, spare):
            names = list(names)
            random.shuffle(names)
            for a in names:
                k = songpicker.norm(a)
                if len(opts) < 4 and k and k not in seen:
                    seen.add(k)
                    opts.append(a)
        random.shuffle(opts)
        t["options"], t["correctIdx"] = opts, opts.index(t["answer"])
    return tracks


def build_tracks(settings, heard=(), names=()):
    """Returns (tracks, a note about where they came from). Raises songpicker.PickError with a message for the host."""
    n, pack = settings["rounds"], settings["pack"]
    inc, exc = settings.get("includeAnime") or [], settings.get("excludeAnime") or []

    if pack == "ai":
        extra = media.anime_prompt_clause(None, exc)
        picked, pool, note = songpicker.pick(settings["theme"], n, settings["depth"], heard, names, extra)
        shows = {songpicker.norm(s["anime"]) for s in picked if s["anime"]}
        # "which anime?" is only a question when the answers differ (not for a "Naruto openings" theme)
        anime_mode = len(shows) >= max(4, len(picked) // 2)
        tracks = [track(s, anime_mode) for s in picked]
        random.shuffle(tracks)
        return add_options(tracks, [s["song"] for s in pool], [s["anime"] for s in pool if s["anime"]]), note

    if pack == "custom" and settings["custom"]:
        rows, seen = songpicker.apple(settings["custom"], 50) or songpicker.deezer(settings["custom"], 50), set()
        uniq = []
        for h in rows:
            k = songpicker.norm(songpicker.bare(h["song"]))
            if k and k not in seen:
                seen.add(k)
                uniq.append({**h, "song": songpicker.bare(h["song"])[:60], "anime": ""})
        uniq = unheard_first(uniq, heard, lambda s: songpicker.song_key(s["song"], s["artist"]))
        return add_options([track(s, False) for s in uniq[:n]], [s["song"] for s in uniq], []), None

    if pack == "anime_op":
        sub = settings["sub"]
        pool = [x for x in ANIME_OPS if sub == "all" or x[4] == sub]
        if inc or exc:
            pool = media.filter_anime(ANIME_OPS if inc else pool, inc, exc, get_names=lambda x: [x[1], x[2], x[3]]) or pool
        songs = [{"song": x[2], "artist": x[3], "anime": x[1]} for x in pool]
    else:
        rows = [x for xs in SONG_PLAYLISTS.values() for x in xs] if pack == "mix_songs" else SONG_PLAYLISTS.get(pack, SONG_PLAYLISTS["pop"])
        songs = [{"song": x[1], "artist": x[2], "anime": ""} for x in rows]
    songs = unheard_first(songs, heard, lambda s: songpicker.song_key(s["song"], s["artist"]))
    # one song per anime first, so a match isn't four Attack on Titan openings
    seen, first, rest = set(), [], []
    for s in songs:
        (rest if s["anime"] and s["anime"] in seen else first).append(s)
        seen.add(s["anime"])
    tracks = [track(s, True) for s in songpicker.clips_for(first + rest, n)]
    random.shuffle(tracks)
    return add_options(tracks, [s["song"] for s in songs], [s["anime"] for s in songs if s["anime"]]), None


def begin_game(code):
    with lock:
        room = rooms.get(code)
        settings = dict(room["settings"]) if room else None
        heard = list(room.get("heard") or []) if room else []
        if room and settings and not settings.get("includeAnime"):
            w, _ = media.room_watched_anime(room, settings.get("excludeAnime"))
            if w:
                settings["includeAnime"] = w
    if not settings:
        return
    note, err = None, "Couldn't load music previews for that topic right now. Try another playlist or search term!"
    try:
        tracks, note = build_tracks(settings, [k for k, _ in heard], [nm for _, nm in heard])
    except songpicker.PickError as e:
        tracks, err = [], str(e)
    except Exception:  # never leave the room stuck on the loading screen
        traceback.print_exc()
        tracks = []
    with lock:
        room = rooms.get(code)
        if not room or room["phase"] != "starting":
            return
        if not tracks:
            room["phase"] = "lobby"
            room["loadErr"] = err
            changed(room)
            return
        room["loadErr"], room["djNote"] = None, note
        room["tracks"] = tracks
        room["scores"] = {pid: 0 for pid in room["players"]}
        room["streaks"] = {pid: 0 for pid in room["players"]}
        start_track(room, 0)
        changed(room)


def active_pids(room):
    act = [pid for pid, p in room["players"].items() if not p.get("wantSitout")]
    return act or list(room["players"])


def start_track(room, idx):
    room["qIndex"] = idx
    room["phase"] = "question"
    room["answers"] = {}
    room["startedAt"] = time.time()
    room["deadline"] = room["startedAt"] + room["settings"]["sec"] + 1


def finish_track(room):
    sec = room["settings"]["sec"]
    for pid in active_pids(room):
        ans = room["answers"].get(pid)
        if ans and ans.get("correct"):
            streak = room["streaks"].get(pid, 0) + 1
            room["streaks"][pid] = streak
            elapsed = max(0.0, ans["t"] - room["startedAt"])
            ratio = max(0.0, min(1.0, 1.0 - elapsed / max(1, sec)))
            pts = int(round(350 + 650 * ratio)) + (150 * (streak - 1) if streak >= 2 else 0)
            ans["pts"] = pts
            room["scores"][pid] = room["scores"].get(pid, 0) + pts
        else:
            room["streaks"][pid] = 0
            if ans:
                ans["pts"] = 0
    t = room["tracks"][room["qIndex"]]
    if t.get("key"):  # remembered so the next game picks something else
        room["heard"] = ([h for h in room.get("heard") or [] if h[0] != t["key"]] + [[t["key"], f'{t["song"]} by {t["artist"]}']])[-HEARD_MAX:]
    nxt = room["tracks"][room["qIndex"] + 1] if room["qIndex"] + 1 < len(room["tracks"]) else None
    if nxt and nxt.get("until") and nxt["until"] < time.time() + 120:  # its link would run out mid-song
        threading.Thread(target=refresh_clip, args=(nxt,), daemon=True).start()
    room["phase"] = "reveal"
    room["deadline"] = time.time() + REVEAL_SEC


def refresh_clip(t):
    try:
        songpicker.fresh_clip(t)
    except Exception:
        traceback.print_exc()


def advance_after_reveal(room):
    if room["qIndex"] + 1 < len(room["tracks"]):
        start_track(room, room["qIndex"] + 1)
    else:
        room["phase"] = "final"
        room["deadline"] = None


def tick(room):
    now, ph = time.time(), room["phase"]
    over = room.get("deadline") and now >= room["deadline"]
    if ph == "question":
        act = active_pids(room)
        if over or (act and all(pid in room["answers"] for pid in act)):
            finish_track(room)
            return True
    elif ph == "reveal" and over:
        advance_after_reveal(room)
        return True
    return False


def chat_rules(room, pid):
    if room["phase"] == "question" and 0 <= room["qIndex"] < len(room["tracks"]):
        t = room["tracks"][room["qIndex"]]
        block = [x for x in (t.get("answer"), t.get("song"), t.get("anime")) if x]
        return {"read": ["all"], "write": ["all"], "block": block}
    return {"read": ["all"], "write": ["all"]}


def public(room, viewer):
    r = {k: v for k, v in room.items() if k not in ("hostKey", "tracks", "answers", "heard")}
    r["now"] = time.time()
    r["players"] = {pid: {k: v for k, v in p.items() if k != "key"} for pid, p in room["players"].items()}
    r["totalTracks"] = len(room["tracks"])
    r["dj"] = songpicker.ready()
    if room["phase"] == "final":  # everything that played, to look up afterwards
        r["setlist"] = [{k: t.get(k) for k in ("song", "artist", "anime", "art", "video")} for t in room["tracks"]]
    if 0 <= room["qIndex"] < len(room["tracks"]):
        t = room["tracks"][room["qIndex"]]
        if room["phase"] == "question":
            r["track"] = {
                "kind": t["kind"],
                "preview": t["preview"],
                "options": t["options"],
            }
            r["answeredPids"] = list(room["answers"])
            mine = room["answers"].get(viewer)
            r["myAnswer"] = {"locked": True, "choice": mine.get("choice"), "text": mine.get("text")} if mine else None
        else:
            r["track"] = t
            r["answers"] = room["answers"]
    return r


def player_action(room, action, b, pid):
    if action != "answer":
        raise Refuse("Unknown action")
    if room["phase"] != "question":
        raise Refuse("Not taking answers right now.", 409)
    if pid in room["answers"]:
        raise Refuse("You already locked in your answer.", 409)
    t = room["tracks"][room["qIndex"]]
    now = time.time()
    if room["settings"]["input"] == "type":
        text = " ".join(str(b.get("text") or "").split())[:60]
        if not text:
            raise Refuse("Type your guess!")
        ok = matches_answer(text, t)
        room["answers"][pid] = {"text": text, "correct": ok, "t": now}
    else:
        choice = int(b.get("choice", -1))
        if not 0 <= choice < 4:
            raise Refuse("Pick one of the 4 choices.")
        room["answers"][pid] = {"choice": choice, "correct": choice == t["correctIdx"], "t": now}
    act = active_pids(room)
    if act and all(p in room["answers"] for p in act):
        finish_track(room)
    return True


def host_action(room, action, b):
    ph = room["phase"]
    if action == "settings":
        if ph != "lobby":
            raise Refuse("Settings lock once the quiz starts.")
        room["settings"] = clean_settings(b, room["settings"])
        room["loadErr"] = None
    elif action == "start":
        if ph != "lobby":
            raise Refuse("The quiz already started.")
        if len(room["players"]) < MIN_PLAYERS:
            raise Refuse("Wait for at least 1 player to join.")
        if room["settings"]["pack"] == "ai" and not room["settings"]["theme"]:
            raise Refuse("Type a theme for the AI DJ first.")
        mine = room.get("heard") or []
        known = {h[0] for h in mine}
        room["heard"] = ([h for h in clean_heard(b.get("heard")) if h[0] not in known] + mine)[-HEARD_MAX:]
        room["phase"] = "starting"
        room["loadErr"] = None
        threading.Thread(target=begin_game, args=(room["code"],), daemon=True).start()
    elif action in ("next", "skip"):
        if ph == "question":
            finish_track(room)
        elif ph == "reveal":
            advance_after_reveal(room)
        else:
            raise Refuse("Nothing to skip right now.")
    elif action == "hold":  # stay on the answer, for example to watch the video together
        if ph != "reveal":
            raise Refuse("There's nothing to pause right now.", 409)
        room["deadline"] = None if b.get("on", True) else time.time() + 3
    elif action == "kick":
        room["players"].pop(b.get("pid"), None)
        room["answers"].pop(b.get("pid"), None)
    elif action == "playagain":
        room.update({
            "phase": "lobby", "deadline": None, "tracks": [], "qIndex": -1, "loadErr": None,
            "scores": {pid: 0 for pid in room["players"]}, "streaks": {pid: 0 for pid in room["players"]},
            "answers": {},
        })
    return True
