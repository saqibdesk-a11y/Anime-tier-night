"""Optional lightweight accounts for Anime Game Night (Python stdlib only).

Features:
- Unique username + salted PBKDF2-SHA256 password (zero email required!)
- Security question & salted answer for instant self-service password reset
- Customizable "Watched Anime" list + preference toggle
- Session tokens persisted to users.json locally or Upstash Redis on Render
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
import urllib.request

import media

HERE = os.path.dirname(os.path.abspath(__file__))
USERS_FILE = os.path.join(HERE, "users.json")
REDIS_URL = os.environ.get("UPSTASH_REDIS_REST_URL", "").rstrip("/")
REDIS_TOKEN = os.environ.get("UPSTASH_REDIS_REST_TOKEN", "")
REDIS_USERS_KEY = "anime-tier-night:users"

SECURITY_QUESTIONS = [
    "What was the very first anime you watched?",
    "Who is your all-time favorite anime character?",
    "What is your childhood nickname?",
    "What was the name of your first pet?",
    "What city were you born in?",
    "What is your favorite food?",
]

USER_RE = re.compile(r"^[A-Za-z0-9_.\-]{2,16}$")

_lock = threading.RLock()
_save_pending = threading.Event()
_data = {"users": {}, "tokens": {}}  # users: key(lower)->dict, tokens: token->user_key


def _redis(*cmd):
    req = urllib.request.Request(
        REDIS_URL,
        data=json.dumps(cmd).encode("utf-8"),
        headers={"Authorization": "Bearer " + REDIS_TOKEN, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode("utf-8")).get("result")


def load():
    global _data
    try:
        if REDIS_URL:
            raw = _redis("GET", REDIS_USERS_KEY)
            parsed = json.loads(raw) if raw else {}
        else:
            with open(USERS_FILE, "r", encoding="utf-8") as f:
                parsed = json.load(f)
        if isinstance(parsed, dict) and isinstance(parsed.get("users"), dict):
            _data = {"users": parsed["users"], "tokens": parsed.get("tokens") or {}}
    except (OSError, ValueError):
        _data = {"users": {}, "tokens": {}}
    print(f"Loaded {len(_data['users'])} account(s) from {'Upstash' if REDIS_URL else USERS_FILE}")


def _write_snapshot(snapshot):
    if REDIS_URL:
        _redis("SET", REDIS_USERS_KEY, snapshot)
        return
    tmp = USERS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(snapshot)
    os.replace(tmp, USERS_FILE)


def saver_loop():
    while True:
        _save_pending.wait()
        time.sleep(1.0)
        _save_pending.clear()
        with _lock:
            snapshot = json.dumps(_data)
        try:
            _write_snapshot(snapshot)
        except Exception as e:
            print("Accounts save failed:", e)
            _save_pending.set()
            time.sleep(5)


def start_persistence():
    load()
    threading.Thread(target=saver_loop, daemon=True).start()


def _hash_secret(secret_text, salt_hex=None):
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", str(secret_text).encode("utf-8"), salt, 120_000)
    return salt.hex(), dk.hex()


def _verify_secret(secret_text, salt_hex, expected_hex):
    if not salt_hex or not expected_hex:
        return False
    _, got = _hash_secret(secret_text, salt_hex)
    return hmac.compare_digest(got, expected_hex)


def _norm_answer(ans):
    return " ".join(str(ans or "").strip().lower().split())


def _clean_watched(raw):
    if not isinstance(raw, (list, tuple)):
        return []
    out, seen = [], set()
    for x in raw:
        s = " ".join(str(x or "").split())[:48]
        k = media._norm_anime(s)
        if s and k and k not in seen:
            seen.add(k)
            out.append(s)
        if len(out) >= 80:
            break
    return out


def _public_user(u):
    return {
        "username": u["username"],
        "watchedAnime": list(u.get("watchedAnime") or []),
        "useWatched": bool(u.get("useWatched", True)),
        "secQuestion": u.get("secQuestion") or "",
        "createdAt": u.get("createdAt") or 0,
    }


def _issue_token(ukey):
    tok = secrets.token_urlsafe(24)
    # Keep at most 6 active devices per user
    existing = [t for t, k in _data["tokens"].items() if k == ukey]
    for old_t in existing[:-5]:
        _data["tokens"].pop(old_t, None)
    _data["tokens"][tok] = ukey
    return tok


def signup(username, password, sec_question, sec_answer, watched_anime=None):
    uname = str(username or "").strip()
    if not USER_RE.fullmatch(uname):
        raise media.Refuse("Username must be 2–16 letters, numbers, _, - or . (no spaces).")
    pwd = str(password or "")
    if len(pwd) < 4 or len(pwd) > 72:
        raise media.Refuse("Password must be 4–72 characters.")
    sq = " ".join(str(sec_question or "").split())[:120]
    sa = _norm_answer(sec_answer)
    if not sq or len(sa) < 2:
        raise media.Refuse("Pick a security question and type an answer (at least 2 characters) so you can reset your password later.")

    ukey = uname.lower()
    with _lock:
        if ukey in _data["users"]:
            raise media.Refuse("That username is already taken. Try another one!", 409)
        pw_salt, pw_hash = _hash_secret(pwd)
        sa_salt, sa_hash = _hash_secret(sa)
        user = {
            "username": uname,
            "pwSalt": pw_salt,
            "pwHash": pw_hash,
            "secQuestion": sq,
            "saSalt": sa_salt,
            "saHash": sa_hash,
            "watchedAnime": _clean_watched(watched_anime or []),
            "useWatched": True,
            "createdAt": int(time.time()),
        }
        _data["users"][ukey] = user
        tok = _issue_token(ukey)
        _save_pending.set()
        return {"token": tok, "user": _public_user(user)}


def login(username, password):
    ukey = str(username or "").strip().lower()
    pwd = str(password or "")
    with _lock:
        u = _data["users"].get(ukey)
        if not u or not _verify_secret(pwd, u.get("pwSalt"), u.get("pwHash")):
            raise media.Refuse("Wrong username or password.", 401)
        tok = _issue_token(ukey)
        _save_pending.set()
        return {"token": tok, "user": _public_user(u)}


def get_by_token(token):
    if not token:
        return None
    with _lock:
        ukey = _data["tokens"].get(str(token).strip())
        u = _data["users"].get(ukey) if ukey else None
        return _public_user(u) if u else None


def logout(token):
    if not token:
        return
    with _lock:
        if _data["tokens"].pop(str(token).strip(), None) is not None:
            _save_pending.set()


def reset_question(username):
    ukey = str(username or "").strip().lower()
    with _lock:
        u = _data["users"].get(ukey)
        if not u:
            raise media.Refuse("No account found with that username.", 404)
        return {"username": u["username"], "secQuestion": u.get("secQuestion") or SECURITY_QUESTIONS[0]}


def reset_password(username, sec_answer, new_password):
    ukey = str(username or "").strip().lower()
    sa = _norm_answer(sec_answer)
    pwd = str(new_password or "")
    if len(pwd) < 4 or len(pwd) > 72:
        raise media.Refuse("New password must be 4–72 characters.")
    with _lock:
        u = _data["users"].get(ukey)
        if not u:
            raise media.Refuse("No account found with that username.", 404)
        if not _verify_secret(sa, u.get("saSalt"), u.get("saHash")):
            raise media.Refuse("That security answer doesn't match. Try again!", 401)
        pw_salt, pw_hash = _hash_secret(pwd)
        u["pwSalt"], u["pwHash"] = pw_salt, pw_hash
        # Invalidate old sessions and issue a fresh token
        for t in [t for t, k in _data["tokens"].items() if k == ukey]:
            _data["tokens"].pop(t, None)
        tok = _issue_token(ukey)
        _save_pending.set()
        return {"token": tok, "user": _public_user(u)}


def update_profile(token, watched_anime=None, use_watched=None, sec_question=None, sec_answer=None):
    with _lock:
        ukey = _data["tokens"].get(str(token or "").strip())
        u = _data["users"].get(ukey) if ukey else None
        if not u:
            raise media.Refuse("Please sign in first.", 401)
        if watched_anime is not None:
            u["watchedAnime"] = _clean_watched(watched_anime)
        if use_watched is not None:
            u["useWatched"] = bool(use_watched)
        if sec_question is not None and sec_answer is not None:
            sq = " ".join(str(sec_question or "").split())[:120]
            sa = _norm_answer(sec_answer)
            if not sq or len(sa) < 2:
                raise media.Refuse("Security question and answer (2+ chars) are required.")
            sa_salt, sa_hash = _hash_secret(sa)
            u["secQuestion"], u["saSalt"], u["saHash"] = sq, sa_salt, sa_hash
        _save_pending.set()
        return {"user": _public_user(u)}
