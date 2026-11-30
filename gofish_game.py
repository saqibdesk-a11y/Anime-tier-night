"""Go Fish — multiplayer classic card game (2–8 players, zero dependencies).

Standard 52-card deck (A–K × ♠ ♥ ♦ ♣).
On your turn, pick an opponent who holds cards and ask for any rank in your hand.
  - Hit: they hand over ALL cards of that rank, and you go again!
  - Miss: "Go Fish!" — tap the center Pond to draw a card.
    If "Fished your wish" is enabled and you draw the exact rank you asked for,
    reveal it and keep your turn!
Complete sets of 4 (Classic) or pairs of 2 (Quick Pairs) to score books.
Most books when the pond & hands empty wins.
"""
import random
import time

import media
from media import Refuse

AFK_SEC = 20   # a player who has left the page this long gets an automatic move, so the table never stalls

HOST_ACTIONS = {"settings", "start", "skip", "kick", "playagain", "tolobby"}

MIN_PLAYERS = 2
MAX_PLAYERS = 8

RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
SUITS = ["S", "H", "D", "C"]
RANK_IDX = {r: i for i, r in enumerate(RANKS)}
SUIT_IDX = {s: i for i, s in enumerate(SUITS)}

rooms = None
lock = None
changed = None
rid = None


def setup(rooms_, lock_, changed_, rid_):
    global rooms, lock, changed, rid
    rooms, lock, changed, rid = rooms_, lock_, changed_, rid_


def rank_of(card):
    return card[:-1]


def suit_of(card):
    return card[-1]


def sort_hand(cards):
    cards.sort(key=lambda c: (RANK_IDX.get(rank_of(c), 99), SUIT_IDX.get(suit_of(c), 99)))
    return cards


def make_deck():
    deck = [f"{r}{s}" for r in RANKS for s in SUITS]
    random.shuffle(deck)
    return deck


def _know(t, pid, rank, holds):
    """Public memory: ranks the table has seen a player hold (asked for, received, or revealed)."""
    k = t.setdefault("known", {}).setdefault(pid, [])
    if holds and rank not in k:
        k.append(rank)
    elif not holds and rank in k:
        k.remove(rank)


def _emit(t, what, **kw):
    t["seq"] += 1
    ev = {"id": t["seq"], "what": what, **kw}
    t["events"].append(ev)
    if len(t["events"]) > 30:
        del t["events"][:-30]
    return ev


def create(room, b):
    room.update({
        "game": "gofish",
        "phase": "lobby",
        "round": 0,
        "bookSize": 4,        # 4 = Classic books, 2 = Quick pairs
        "handSize": "auto",   # "auto" (7 for 2-3p, 5 for 4+p), 5, or 7
        "turnSec": 0,         # 0 = relaxed / no timer, or 30 / 45 / 60
        "catchRule": True,    # Draw the rank you asked for -> reveal & go again
        "wins": {},           # pid -> games won in this room
        "g": None,            # private server state (never sent raw to clients)
    })


def on_join(room, pid):
    room.setdefault("wins", {}).setdefault(pid, 0)


def _book_size(room):
    return 2 if room.get("bookSize") == 2 else 4


def _deal_count(room, n_players):
    hs = room.get("handSize", "auto")
    if hs in (5, 7):
        return hs
    return 7 if n_players <= 3 else 5


def _set_deadline(room, t):
    t["turnAt"] = time.time()
    sec = int(room.get("turnSec") or 0)
    t["deadline"] = (time.time() + sec) if sec > 0 else 0


def _check_books(room, t, pid):
    """Extract any completed books from pid's hand and emit book events."""
    bs = _book_size(room)
    hand = t["hands"].get(pid, [])
    by_rank = {}
    for c in hand:
        by_rank.setdefault(rank_of(c), []).append(c)
    made = []
    for r in RANKS:
        cards = by_rank.get(r)
        if not cards:
            continue
        while len(cards) >= bs:
            take = cards[:bs]
            cards = cards[bs:]
            for tc in take:
                hand.remove(tc)
            book = {"rank": r, "cards": take}
            t["books"].setdefault(pid, []).append(book)
            if not any(rank_of(c) == r for c in hand):
                _know(t, pid, r, False)
            _emit(t, "book", pid=pid, rank=r, cards=take)
            made.append(book)
    sort_hand(hand)
    return made


def _refill_if_empty(room, t, pid):
    """If a player's hand is empty and the pond has cards, draw 1 card so play continues."""
    hand = t["hands"].get(pid)
    if hand is None or len(hand) > 0 or not t["pond"]:
        return False
    drew = 0
    while not hand and t["pond"]:
        card = t["pond"].pop()
        hand.append(card)
        sort_hand(hand)
        t["lastDrawn"][pid] = card
        drew += 1
        _check_books(room, t, pid)
    _emit(t, "refill", pid=pid, count=drew)
    return True


def _active_holders(t):
    return [p for p in t["order"] if len(t["hands"].get(p, [])) > 0]


def _next_holder(t, current_pid):
    order = t["order"]
    if not order:
        return None
    try:
        idx = order.index(current_pid)
    except ValueError:
        idx = -1
    for step in range(1, len(order) + 1):
        cand = order[(idx + step) % len(order)]
        if len(t["hands"].get(cand, [])) > 0:
            return cand
    return None


def _maybe_finish(room, t):
    """Check if the game is over (all books claimed, or no valid moves left)."""
    bs = _book_size(room)
    total_possible = 52 // bs
    claimed = sum(len(v) for v in t["books"].values())
    holders = _active_holders(t)

    if claimed >= total_possible or (not t["pond"] and len(holders) < 2) or len(t["order"]) < MIN_PLAYERS:
        for p in t["order"]:
            _check_books(room, t, p)
        counts = {p: len(t["books"].get(p, [])) for p in t["order"]}
        top = max(counts.values()) if counts else 0
        winners = [p for p in t["order"] if counts[p] == top] if top > 0 else []
        t["winners"] = winners
        t["tie"] = len(winners) > 1
        t["stage"] = "done"
        t["pendingAsk"] = None
        t["deadline"] = 0
        for w in winners:
            room["wins"][w] = room["wins"].get(w, 0) + 1
        _emit(t, "won", winners=winners, tie=t["tie"], topBooks=top)
        room["phase"] = "over"
        return True
    return False


def _advance_turn(room, t):
    """Advance to the next player who holds cards (refilling if needed) or finish."""
    t["stage"] = "ask"
    t["pendingAsk"] = None
    if _maybe_finish(room, t):
        return
    nxt = _next_holder(t, t["turn"])
    if nxt is None:
        order = t["order"]
        try:
            idx = order.index(t["turn"])
        except ValueError:
            idx = -1
        for step in range(1, len(order) + 1):
            cand = order[(idx + step) % len(order)]
            if _refill_if_empty(room, t, cand):
                nxt = cand
                break
    if nxt is None:
        _maybe_finish(room, t)
        return
    t["turn"] = nxt
    _set_deadline(room, t)


def _start_round(room):
    players = [pid for pid, p in room["players"].items() if not p.get("wantSitout")]
    if len(players) < MIN_PLAYERS:
        raise Refuse(f"Need at least {MIN_PLAYERS} seated players to start.", 409)
    if len(players) > MAX_PLAYERS:
        players = players[:MAX_PLAYERS]
    random.shuffle(players)

    deck = make_deck()
    n_deal = _deal_count(room, len(players))
    if n_deal * len(players) > len(deck):
        n_deal = max(3, len(deck) // len(players))

    hands = {}
    books = {p: [] for p in players}
    for p in players:
        h = [deck.pop() for _ in range(n_deal)]
        sort_hand(h)
        hands[p] = h

    room["round"] = room.get("round", 0) + 1
    t = {
        "order": players,
        "hands": hands,
        "books": books,
        "pond": deck,
        "turn": players[0],
        "stage": "ask",
        "pendingAsk": None,
        "deadline": 0,
        "events": [],
        "seq": 0,
        "lastDrawn": {},
        "winners": [],
        "tie": False,
        "askCount": 0,
        "known": {p: [] for p in players},
        "turnAt": time.time(),
    }
    room["g"] = t
    room["phase"] = "playing"
    _emit(t, "start", count=n_deal)

    for p in players:
        _check_books(room, t, p)
        _refill_if_empty(room, t, p)

    if not t["hands"].get(t["turn"]):
        nxt = _next_holder(t, t["turn"])
        if nxt:
            t["turn"] = nxt

    if not _maybe_finish(room, t):
        _set_deadline(room, t)


def _do_fish(room, t, pid, timeout=False):
    pending = t.get("pendingAsk") or {}
    asked_rank = pending.get("rank")
    t["pendingAsk"] = None
    t["stage"] = "ask"

    if not t["pond"]:
        _emit(t, "fish", pid=pid, rankAsked=asked_rank, matched=False, card=None, emptyPond=True, timeout=timeout)
        _advance_turn(room, t)
        return

    card = t["pond"].pop()
    t["hands"][pid].append(card)
    sort_hand(t["hands"][pid])
    t["lastDrawn"] = {pid: card}

    matched = bool(room.get("catchRule", True) and asked_rank and rank_of(card) == asked_rank)
    _emit(
        t,
        "fish",
        pid=pid,
        rankAsked=asked_rank,
        matched=matched,
        card=(card if matched else None),
        emptyPond=False,
        timeout=timeout,
    )

    if matched:
        _know(t, pid, asked_rank, True)
    _check_books(room, t, pid)
    _refill_if_empty(room, t, pid)

    if _maybe_finish(room, t):
        return

    if matched and len(t["hands"][pid]) > 0:
        others_with_cards = [p for p in t["order"] if p != pid and len(t["hands"].get(p, [])) > 0]
        if others_with_cards:
            t["stage"] = "ask"
            _set_deadline(room, t)
            return

    _advance_turn(room, t)


def player_action(room, action, b, pid):
    t = room.get("g")
    if room.get("phase") != "playing" or not t:
        raise Refuse("Game isn't running right now.", 409)
    if pid not in t["order"]:
        raise Refuse("You're watching this round. You'll be dealt in next round.", 409)

    if action == "ask":
        if t["turn"] != pid:
            raise Refuse("Wait for your turn.", 409)
        if t["stage"] != "ask":
            raise Refuse("Tap the Pond to Go Fish first!", 409)
        target = str(b.get("target") or "")
        rank = str(b.get("rank") or "").upper()
        if target == pid or target not in t["order"]:
            raise Refuse("Pick another player at the table.")
        if len(t["hands"].get(target, [])) == 0:
            raise Refuse("That player has no cards left.", 409)
        if rank not in RANK_IDX:
            raise Refuse("Pick a valid card rank.")
        my_hand = t["hands"].get(pid, [])
        if not any(rank_of(c) == rank for c in my_hand):
            raise Refuse("You can only ask for a rank already in your hand.", 409)

        t["lastDrawn"] = {}
        t["askCount"] = t.get("askCount", 0) + 1
        _know(t, pid, rank, True)
        target_hand = t["hands"][target]
        matching = [c for c in target_hand if rank_of(c) == rank]

        if matching:
            for c in matching:
                target_hand.remove(c)
                my_hand.append(c)
            _know(t, target, rank, False)
            sort_hand(my_hand)
            t["lastDrawn"][pid] = matching[-1]
            _emit(t, "ask_hit", pid=pid, target=target, rank=rank, cards=matching, count=len(matching), auto=bool(b.get("auto")))

            _check_books(room, t, pid)
            _refill_if_empty(room, t, target)
            _refill_if_empty(room, t, pid)

            if _maybe_finish(room, t):
                return True

            others = [p for p in t["order"] if p != pid and len(t["hands"].get(p, [])) > 0]
            if len(my_hand) > 0 and others:
                t["stage"] = "ask"
                _set_deadline(room, t)
            else:
                _advance_turn(room, t)
            return True
        else:
            empty_pond = len(t["pond"]) == 0
            _emit(t, "ask_miss", pid=pid, target=target, rank=rank, emptyPond=empty_pond, auto=bool(b.get("auto")))
            if empty_pond:
                _advance_turn(room, t)
            else:
                t["stage"] = "fish"
                t["pendingAsk"] = {"asker": pid, "target": target, "rank": rank}
                _set_deadline(room, t)
            return True

    if action == "fish":
        if t["turn"] != pid:
            raise Refuse("Wait for your turn.", 409)
        if t["stage"] != "fish":
            raise Refuse("Pick a rank and a player to ask first.", 409)
        _do_fish(room, t, pid, timeout=False)
        return True

    raise Refuse("Unknown action.")


def host_action(room, action, b):
    if action == "settings":
        if room.get("phase") != "lobby":
            raise Refuse("Settings can only be changed in the lobby.", 409)
        if "bookSize" in b:
            bs = int(b["bookSize"])
            if bs in (2, 4):
                room["bookSize"] = bs
        if "handSize" in b:
            hs = b["handSize"]
            if hs == "auto":
                room["handSize"] = "auto"
            elif str(hs) in ("5", "7"):
                room["handSize"] = int(hs)
        if "turnSec" in b:
            ts = int(b["turnSec"])
            if ts in (0, 30, 45, 60):
                room["turnSec"] = ts
        if "catchRule" in b:
            room["catchRule"] = bool(b["catchRule"])
        return True

    if action in ("start", "playagain"):
        _start_round(room)
        return True

    if action == "tolobby":
        room["phase"] = "lobby"
        room["g"] = None
        return True

    if action == "skip":
        t = room.get("g")
        if room.get("phase") != "playing" or not t:
            raise Refuse("No active turn to skip.", 409)
        cur = t["turn"]
        if t["stage"] == "fish":
            _do_fish(room, t, cur, timeout=True)
        else:
            _emit(t, "skip", pid=cur, timeout=False)
            _advance_turn(room, t)
        return True

    if action == "kick":
        target = str(b.get("pid") or "")
        if not target or target not in room["players"]:
            raise Refuse("Player not found.", 404)
        room["players"].pop(target, None)
        t = room.get("g")
        if t and target in t["order"]:
            leftover = t["hands"].pop(target, [])
            if leftover:
                t["pond"].extend(leftover)
                random.shuffle(t["pond"])
            was_turn = (t["turn"] == target)
            idx = t["order"].index(target)
            t["order"].remove(target)
            t["lastDrawn"].pop(target, None)
            t.get("known", {}).pop(target, None)
            if room["phase"] == "playing":
                if len(t["order"]) < MIN_PLAYERS:
                    _maybe_finish(room, t)
                elif was_turn:
                    t["stage"] = "ask"
                    t["pendingAsk"] = None
                    if t["order"]:
                        t["turn"] = t["order"][(idx - 1) % len(t["order"])]
                        _advance_turn(room, t)
                else:
                    _maybe_finish(room, t)
        return True

    raise Refuse("Unknown host action.")


def _auto_move(room, t, pid):
    """Plays a sensible move for someone who has left: fish if told to, else ask for their biggest group."""
    if t["stage"] == "fish":
        _do_fish(room, t, pid, timeout=True)
        return
    hand = t["hands"].get(pid, [])
    targets = [p for p in t["order"] if p != pid and t["hands"].get(p)]
    if not hand or not targets:
        _emit(t, "skip", pid=pid, timeout=True)
        _advance_turn(room, t)
        return
    counts = {}
    for c in hand:
        counts[rank_of(c)] = counts.get(rank_of(c), 0) + 1
    rank = max(counts, key=lambda r: (counts[r], random.random()))
    player_action(room, "ask", {"target": random.choice(targets), "rank": rank, "auto": True}, pid)


def tick(room):
    t = room.get("g")
    if room.get("phase") != "playing" or not t:
        return False
    now = time.time()
    cur = t["turn"]
    code = room.get("code")
    if code and now - (t.get("turnAt") or now) >= AFK_SEC and media.offline_for(code, cur, t.get("turnAt") or now, now) >= AFK_SEC             and any(p != cur and media.is_online(code, p, now) for p in t["order"]):
        _auto_move(room, t, cur)
        return True
    dl = t.get("deadline") or 0
    if dl <= 0 or now < dl:
        return False
    if t["stage"] == "fish":
        _do_fish(room, t, cur, timeout=True)
    else:
        _emit(t, "skip", pid=cur, timeout=True)
        _advance_turn(room, t)
    return True


def public(room, viewer):
    r = {k: v for k, v in room.items() if k not in ("hostKey", "g")}
    r["now"] = time.time()
    r["players"] = {pid: {k: v for k, v in p.items() if k != "key"} for pid, p in room["players"].items()}
    r["bookSize"] = _book_size(room)
    t = room.get("g")
    if t:
        my_hand = list(t["hands"].get(viewer, [])) if viewer else []
        r["table"] = {
            "order": list(t["order"]),
            "handCounts": {p: len(t["hands"].get(p, [])) for p in t["order"]},
            "books": {p: list(t["books"].get(p, [])) for p in t["order"]},
            "pondCount": len(t["pond"]),
            "turn": t["turn"],
            "stage": t["stage"],
            "pendingAsk": dict(t["pendingAsk"]) if t.get("pendingAsk") else None,
            "deadline": t.get("deadline") or 0,
            "events": list(t["events"]),
            "myHand": my_hand,
            "lastDrawn": t.get("lastDrawn", {}).get(viewer) if viewer else None,
            "winners": list(t.get("winners", [])),
            "tie": bool(t.get("tie", False)),
            "totalBooks": 52 // _book_size(room),
            "known": {p: list(t.get("known", {}).get(p, [])) for p in t["order"]},
        }
    else:
        r["table"] = None
    return r
