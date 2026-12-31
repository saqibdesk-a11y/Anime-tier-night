"""Last Fuse's maps: one description used by the server (walls, bots' routes) and by the page (the 3D world).

Each map is drawn as text, one letter per 2 x 2 metre square, north (defenders) at the top:
  #  building            W  warehouse wall       .  open ground
  D  doorway             T  low tunnel           R  open floor under the warehouse roof
  c  crate (1 m, you can jump on it)             C  tall crate (2 m)
  K  shipping container  Q  two stacked          p  stone platform (1 m)    s  step up to it (half a metre)
  v  car (1.45 m)        B  bus or lorry (3 m)   b  small boat (1 m, you can jump on it)
  t  tree                o  post                 g  stone lantern           l  low wall (1 m)
  L  giant machine's leg  f  well
Boxes with a name at the end (car, tree, ...) are drawn as that thing by fuseworlds.js. The box itself is what stops you and bullets.
`mirror` maps are drawn as their left half only, so both bomb sites are exactly as easy to take.
Heights are in metres, x runs east, z runs south, y runs up.
"""
import heapq
import json
import math

CELL = 2
MATS = ["plaster", "brick", "stone", "wood", "metal", "concrete", "sand", "asphalt", "sheet", "tile", "timber", "tower", "panel", "planks"]
M = {k: i for i, k in enumerate(MATS)}

TOWN = """
#################
#######..........
#######..........
#................
#................
#...###DD####..c.
#........####..##
#.C......####..##
#....C...####....
#ps......####....
#pp.....cD..D....
#ps......D..D..c.
#..CC....####....
#...C...c####....
#........####..CC
#....##DD####..##
#....##TT####..##
#....##TT####..##
#.c..##..####..cc
#....##..####....
#....D....D......
#....D....D......
#....###..###....
#..C.###..###.C..
#....###TT###....
#....###TT###....
#C...###..###...s
#....###..###..sp
#....###..####.sp
#....###DD#####DD
#................
#.........c......
#....c...........
#######..........
#######..........
#################
"""

DOCKS = """
################################
########................########
########................########
#..............................#
#.............c......c.........#
#...KKK...####..####WWWDDWWWWWW#
#.........####..####WRRRRRRRRRW#
#.K....c..####...###WRRRRRRCRRW#
#.K.......D..D......DRRCRRRRRRW#
#.....CC..D..D......DRRCRRRRcRW#
#.........####..####WRRRRRRRRRW#
#..c......####..####WRcRRRRRRRW#
#....KKK..####c.####WRRRRRCCRRW#
#.........####..####WRRRRRRRRRW#
#.......c.####..####WRRRcRRRRRW#
#...#DD####......###WWWWWDD#...#
#...#TT####......###TTTTTTT#...#
#...#..####.KK.............#...#
#...#...........QQ.........#...#
#...D...........QQ.........D...#
#.c.D.....##....QQ..##.....D...#
#...##..####........####...#.c.#
#...##..####..cc....####...#...#
#...##..####........####.K.#...#
#...##..####DD####DD####.K.#...#
#...##..####..####..####...#...#
#.......####..####..####.......#
#..............................#
#...K..........................#
#...K......c........c..........#
########................########
########................########
################################
"""


# a neon crossing at night: open middle, side streets, one site under the railway
SHIBUYA = """
################################
##########............##########
##########............##########
#..............................#
#..............................#
#......###..########..###......#
#..vv..###..########..###RRRRRR#
#......###..########..###RRRRRR#
#.........c.########.c...RRcRRR#
#.c.........########.....RRRRRR#
#.....####............####RRCRR#
#.....####............####RRRRR#
##..######...BBBB.....######..##
##..######............######..##
#.........D..........D.........#
#.........D....v.....D.........#
#..v..####.....v......####..c..#
#..v..####............####.....#
#.....####...cc...v...####..l..#
#.....####........v...####..l..#
#.....########....########.....#
#..c..########....########.....#
#.....####............####..v..#
#.....####..c......c..####..v..#
#.....DD................DD.....#
#.....DD................DD.....#
####..####............####..####
#..............................#
#..............................#
#....c..................c......#
##########............##########
##########............##########
################################
"""

# timbered houses behind a giant wall: crooked streets, a well square and a church yard
WALLS = """
##################################
############..........############
############..........############
#................................#
#.................c..............#
#....###....####......####.......#
#....###....####..##..####....C..#
#...........####..##..####.......#
#.....l..c..####..##........c....#
#..ff.........D...##..........c..#
#..ff.........D...##..####.......#
#...........####..c...####.......#
#.c......c..####.C....####.......#
#...........####..c.C.####..c....#
####DD####TT####......####TT##DD##
####DD####TT####..c...####TT##DD##
#.....##......##......##.........#
#.....##......####....##.........#
#.c...##..c...####....####....c..#
#.....######..####..######.......#
#.....######..####..######..####.#
#.....######..####..######..####.#
#...........................####.#
#...C...........................c#
####..####..######..####..####..##
####..####..######..####..####..##
#................................#
#......c..................c......#
#................................#
############..........############
############..........############
##################################
"""

# a mountain shrine at night: torii, stone lanterns, a hall you can fight through
SHRINE = """
#################
###########......
###########......
#................
#................
#..t...##..WWWWWD
#......##..WRRRRR
#..........WRRRRC
#..sps.....DRRRRR
#..ppp..t..DRRRRR
#..sps.....WRRcRR
#..t.......WWWDDW
#.C.....g........
#................
###..####...l.o..
###..####........
#.......##..t....
#.......DD.......
#..l....DD......g
#..l..t.##..t....
#.......##.......
#....######..####
#....######..####
#................
#..c......t....c.
####..####...l...
####..####.......
#................
#.....c..........
#................
###########......
###########......
#################
"""

# a launch bay with a giant machine standing in the middle
HANGAR = """
#################
###########......
###########......
#................
#................
#WWWDDWWW........
#WRRRRRRW..c.....
#WRRRRCRW........
#WRcRRRRD.....LL.
#WRRRRRRD.....LL.
#WRRRRRRW.....LL.
#WRRCRRRW.K......
#WRRRRRRW.K......
#WWDDWTTW........
###DD#TT#........
#........##..C...
#........##......
#..K.....DD......
#..K..cc.DD....QQ
#........##....QQ
#........##......
#..####..####..##
#..####..####..##
#................
#....C......c....
####..#####..####
####..#####..####
#................
#......c.........
#................
###########......
###########......
#################
"""

# a pirate hideout on a beach: a deck to storm on one side, a stone fort on the other
COVE = """
################################
###########..........###########
###########..........###########
#..............................#
#..............................#
#...c.....###..##..##WWWDDWWWWW#
#.........###..##..##WRRRRRRRRW#
#..sppps..###..##..##WRRcRRRCRW#
#..ppppp.......##....DRRRRRRRRW#
#..ppppp.......##....DRRRRRRRRW#
#..sppps..##......##.WRCRRRRRRW#
#.........##......##.WRRRRRRcRW#
#.c.....C.##..c...##.WRRRRRRRRW#
#.........##......##.WRRRRRRRRW#
###..##..###......##.WWWDDWWDDW#
###..##..###..##..##.###DD##DD##
#.........D..###...............#
#.........D..###....c.....b....#
#..b..##..##......##..####b....#
#..b..##..##......##..####..c..#
#.....##..##..##..##..####.....#
#.........##C.##C.##...........#
#...c.........##......c........#
#..............................#
####..######..##..######..######
####..######..##..######..######
#..............................#
#.....c...................c....#
#..............................#
###########..........###########
###########..........###########
################################
"""


# a snowy pass with long clear lines, for snipers. Drawn as its top left quarter: both halves mirror, and so do both ends
PEAK = """
#################
#................
#.t..........c...
#................
#....WWDWW...l...
#.c..WRRRW.......
#....DRRRR...t...
#....WRRRR.......
#....WWDWW....c..
#...............C
#..t.......l.....
#................
#......spps......
#.C....pppp...l..
#......spps......
#................
###..t......c....
###...........t..
#.......####.....
#...c...####.....
#.......####....C
#..t....####..c..
"""

# a bathhouse at night: small rooms, corners and two pools, for shotguns. Also a quarter
BATH = """
############
#.....#.....
#.c...D...c.
#.....#.....
##D####..l..
#.......##D#
#..##.....#.
#..##..c..#.
#......o..D.
##D##.....#.
#...D..s....
"""


def _cell(m, c, r):
    """The middle of a map square, in metres."""
    return m["x0"] + (c + .5) * CELL, m["z0"] + (r + .5) * CELL


def _merge(rows, chars):
    """Joins equal letters into as few rectangles as possible: (letter, col, row, cols, rows)."""
    H, W = len(rows), len(rows[0])
    done, out = set(), []
    for r in range(H):
        for c in range(W):
            ch = rows[r][c]
            if ch not in chars or (c, r) in done:
                continue
            w = 1
            while c + w < W and rows[r][c + w] == ch and (c + w, r) not in done:
                w += 1
            h = 1
            while r + h < H and all(rows[r + h][c + i] == ch and (c + i, r + h) not in done for i in range(w)):
                h += 1
            for y in range(h):
                for x in range(w):
                    done.add((c + x, r + y))
            out.append((ch, c, r, w, h))
    return out


SKINS = {"v": ("car", 1.45, "metal", .12), "B": ("bus", 3, "metal", .1), "b": ("boat", 1, "wood", .2), "t": ("tree", 6, "wood", .65),
         "o": ("post", 6, "wood", .7), "f": ("well", 1.3, "stone", .1), "g": ("lantern", 1.9, "stone", .55), "L": ("leg", 9, "metal", .1)}


SEATS = ((0, -4), (1, 4), (0, -8), (1, 8), (0, 0), (0, 4), (1, -4))   # where a team starts: which row, and x
HEAVEN = 2.5   # how high the raised spots are


def _raise(m, box, W, mir, p, up, rail, mat="concrete", bar="metal"):
    """p: the platform (col, row, cols, rows). up: where the stairs start and which way they climb. rail: the sides with a low wall."""
    swap = {"E": "W", "W": "E"}
    c, r, w, h = p
    uc, ur, way = up
    if mir:
        c, uc, way, rail = W - c - w, W - uc - 1, swap.get(way, way), "".join(swap.get(s, s) for s in rail)
    dc, dr = {"E": (1, 0), "W": (-1, 0), "S": (0, 1), "N": (0, -1)}[way]
    box(c, r, w, h, 0, HEAVEN, mat)
    for i in range(4):   # one metre deep and half a metre high each
        a = uc + (i * .5 if dc > 0 else .5 - i * .5 if dc < 0 else 0)
        b = ur + (i * .5 if dr > 0 else .5 - i * .5 if dr < 0 else 0)
        box(a, b, .5 if dc else 1, .5 if dr else 1, 0, (i + 1) * .5, mat)
    t = .15   # in squares, so 30 cm
    for s in rail:
        q = {"N": (c, r, w, t), "S": (c, r + h - t, w, t), "W": (c, r, t, h), "E": (c + w - t, r, t, h)}[s]
        box(*q, HEAVEN, HEAVEN + .9, bar)
    for a, b, g, f in ((c, r, w, h), (min(uc, uc + dc), min(ur, ur + dr), 1 + abs(dc), 1 + abs(dr))):
        m["high"].append([a * CELL, b * CELL, g * CELL, f * CELL])   # in whole metres from the corner


def _build(key, name, text, theme, mirror=False, ends=False, **k):
    rows = text.strip("\n").split("\n")
    if ends:
        rows = rows + rows[::-1]
    if mirror:
        rows = [r + r[::-1] for r in rows]
    H, W = len(rows), len(rows[0])
    assert all(len(r) == W for r in rows), (key, [i for i, r in enumerate(rows) if len(r) != W])
    m = {"id": key, "name": name, "theme": theme, "w": W * CELL, "h": H * CELL, "x0": -W * CELL / 2, "z0": -H * CELL / 2}
    boxes, roofs = [], []

    def box(c, r, w, h, y0, y1, mat, tint=0, inset=0.0, skin=None):
        boxes.append([m["x0"] + c * CELL + inset, y0, m["z0"] + r * CELL + inset, w * CELL - 2 * inset, y1 - y0, h * CELL - 2 * inset, M[mat], tint] + ([skin] if skin else []))

    wall = k.get("wall", "plaster")
    for ch, c, r, w, h in _merge(rows, "#WDTRcCKQpsvBbtoglLf"):
        seed = (min(c, W - c - w) * 7 + r * 13) if mirror else c * 7 + r * 13
        edge = c == 0 or r == 0 or c + w == W or r + h == H
        if ch == "#":
            low, step = k.get("edge", (7.5, .5)) if edge else k.get("inner", (5.5, .5))
            top = low + (seed % 4) * step
            box(c, r, w, h, 0, top, k["edgeMat"] if edge and "edgeMat" in k else wall if seed % 3 else k.get("wall2", "brick"), seed % 5)
        elif ch == "W":
            box(c, r, w, h, 0, 7.5, k.get("hall", "sheet"), 1)
        elif ch == "R":
            box(c, r, w, h, 6.6, 7.2, k.get("roof", "sheet"), 2)
            roofs.append([c, r, w, h])
        elif ch == "D":
            by = {rows[y][x] for y in range(max(0, r - 1), min(H, r + h + 1)) for x in range(max(0, c - 1), min(W, c + w + 1))}
            if theme not in ("town", "docks"):
                box(c, r, w, h, 2.8, 7.5 if "W" in by else k.get("inner", (5.5, .5))[0], k["hall"] if "W" in by else wall, 1)
                continue
            box(c, r, w, h, 2.8, 7.5 if theme == "docks" and c >= 20 and r <= 16 else 5.5, "sheet" if theme == "docks" and c >= 20 and r <= 15 else wall, 1)
        elif ch == "T":
            box(c, r, w, h, 3, k.get("inner", (5.5, .5))[0], wall, 1)
        elif ch in "cC":
            for x in range(w):
                for y in range(h):
                    box(c + x, r + y, 1, 1, 0, 1 if ch == "c" else 2, "wood", seed % 3, .1)
        elif ch in "KQ":
            box(c, r, w, h, 0, 2.6, "metal", seed % 4, .05)
            if ch == "Q":
                box(c, r, w, h, 2.6, 5.2, "metal", (seed + 1) % 4, .05)
        elif ch == "p":
            box(c, r, w, h, 0, 1, k.get("deck", "stone"))
        elif ch == "s":
            box(c, r, w, h, 0, .5, k.get("deck", "stone"))
        elif ch == "l":
            box(c, r, w, h, 0, 1, "stone", 0, .35)
        elif ch in SKINS:
            skin, top, mat, inset = SKINS[ch]
            box(c, r, w, h, 0, top, mat, seed % 5, inset, skin)
    # raised spots ("heaven"): two squares of stairs up to a platform with a low wall to peek over
    m["high"] = []
    for hi in k.get("high", []):
        for mir in (False, True) if mirror else (False,):
            _raise(m, box, W, mir, **hi)
    m["boxes"] = boxes
    pt = lambda c, r: list(_cell(m, c, r))
    flip = lambda c: W - 1 - c
    m["sites"] = {}
    for s, (c0, r0, c1, r1) in k.get("sites", {}).items():
        m["sites"][s] = [m["x0"] + c0 * CELL, m["z0"] + r0 * CELL, m["x0"] + (c1 + 1) * CELL, m["z0"] + (r1 + 1) * CELL]
    ways = {s: {n: [pt(*q) for q in path] for n, path in v.items()} for s, v in k.get("ways", {}).items()}
    doors = {s: [pt(*q) for q in v] for s, v in k.get("doors", {}).items()}
    lamps = [list(q) for q in k.get("lamps", [])]
    if mirror and "sites" not in k:
        lamps += [[-q[0]] + q[1:] for q in lamps]
    elif mirror:
        c0, r0, c1, r1 = k["sites"]["A"]
        m["sites"]["B"] = [m["x0"] + flip(c1) * CELL, m["z0"] + r0 * CELL, m["x0"] + (flip(c0) + 1) * CELL, m["z0"] + (r1 + 1) * CELL]
        ways["B"] = {n: [[-x, z] for x, z in path] for n, path in ways["A"].items()}
        doors["B"] = [[-x, z] for x, z in doors["A"]]
        lamps += [[-q[0]] + q[1:] for q in lamps]
    m["ways"], m["doors"], m["lamps"] = ways, doors, lamps
    m["mid"] = [pt(*q) for q in k.get("mid", [])] + ([[-pt(*q)[0], pt(*q)[1]] for q in k.get("mid", [])] if mirror else [])
    m["spawn"] = {"att": [[x, k["attZ"][i % 2]] for i, x in SEATS],
                  "def": [[x, k["defZ"][i % 2]] for i, x in SEATS]}
    return m


# lamps: x, y, z, red, green, blue
MAPS = {
    "town": _build("town", "Old Town", TOWN, "town", mirror=True, wall="plaster", wall2="brick",
                   sites={"A": (3, 7, 7, 12)}, attZ=(31, 33), defZ=(-31, -33),
                   high=[dict(p=(5, 6, 2, 1), up=(3, 6, "E"), rail="SE", mat="stone", bar="stone")],
                   ways={"A": {"long": [(3, 31), (2, 24), (3, 17), (3, 14)],
                               "short": [(8, 27), (8, 21), (7, 18), (7, 14)],
                               "middle": [(14, 25), (13, 20), (13, 11), (10, 10), (8, 11)]}},
                   doors={"A": [(2, 15), (7, 15), (9, 11)]}, mid=[(13, 8)],
                   lamps=[(-19, 2.7, -3, 1, .72, .4), (-17, 2.7, 14, 1, .72, .4), (-13, 2.6, -15, 1, .72, .4)]),
    "docks": _build("docks", "Dockyard", DOCKS, "docks", wall="concrete", wall2="brick",
                    sites={"A": (2, 7, 7, 12), "B": (22, 7, 28, 12)}, attZ=(28, 30), defZ=(-28, -30),
                    high=[dict(p=(27, 6, 3, 1), up=(25, 6, "E"), rail="S")],
                    ways={"A": {"long": [(2, 27), (2, 22), (2, 16), (3, 13)],
                                "short": [(6, 26), (6, 21), (5, 17), (5, 13)],
                                "middle": [(12, 26), (13, 20), (15, 12), (12, 8), (8, 8)]},
                          "B": {"long": [(29, 27), (29, 20), (25, 19), (25, 17), (25, 14)],
                                "short": [(25, 26), (25, 21), (25, 17), (25, 13)],
                                "middle": [(19, 26), (18, 21), (15, 14), (17, 8), (21, 8)]}},
                    doors={"A": [(2, 15), (5, 15), (10, 8)], "B": [(25, 15), (26, 15), (20, 8)]},
                    mid=[(14, 9), (15, 11)],
                    lamps=[(14, 6, -17, 1, .85, .6), (24, 6, -17, 1, .85, .6), (14, 6, -7, 1, .85, .6), (24, 6, -7, 1, .85, .6),
                           (-21, 2.7, -.5, 1, .72, .4), (14, 2.7, 0, 1, .72, .4), (-9, 2.6, -16, 1, .72, .4)]),
    "shibuya": _build("shibuya", "Shibuya Nights", SHIBUYA, "shibuya", wall="tower", wall2="tower", edge=(15, 5), inner=(9, 3), roof="concrete",
                      sites={"A": (1, 6, 6, 10), "B": (25, 6, 30, 10)}, attZ=(28, 30), defZ=(-28, -30),
                      high=[dict(p=(30, 7, 1, 3), up=(30, 5, "S"), rail="W")],
                      ways={"A": {"long": [(4, 27), (3, 22), (2, 15), (3, 11)],
                                  "short": [(12, 27), (8, 24), (6, 15), (3, 12)],
                                  "middle": [(15, 27), (15, 20), (12, 14), (10, 9), (8, 9)]},
                            "B": {"long": [(28, 27), (27, 21), (29, 15), (29, 11)],
                                  "short": [(20, 27), (24, 24), (25, 15), (28, 12)],
                                  "middle": [(16, 27), (16, 20), (19, 14), (21, 9), (23, 9)]}},
                      doors={"A": [(2, 13), (3, 13), (9, 9)], "B": [(28, 13), (29, 13), (22, 9)]}, mid=[(11, 9), (20, 10)],
                      lamps=[(-11.5, 5, -8, .25, .8, 1), (11.5, 5, -8, 1, .3, .75), (0, 7, 8, 1, .8, .6), (-9, 5, 14, 1, .3, .6), (9, 5, 14, .3, .9, 1),
                             (-27, 4.5, -18, 1, .35, .7), (-19, 4.5, -25, .4, .8, 1), (24, 5.8, -16, 1, .9, .75), (24, 5.8, -21, 1, .9, .75), (19, 4.5, -25, 1, .5, .3),
                             (-28, 4.5, 4, .3, .9, .9), (-28, 4.5, 18, 1, .6, .3), (28, 4.5, 4, 1, .4, .8), (28, 4.5, 18, .5, .6, 1), (-8, 5, 23, 1, .7, .4), (8, 5, 23, 1, .7, .4),
                             (0, 5, -28, .6, .7, 1), (-20, 4.5, 24, 1, .4, .7), (20, 4.5, 24, .3, .8, 1), (0, 7, -5, .8, .6, 1)]),
    "walls": _build("walls", "Walled Town", WALLS, "walls", wall="timber", wall2="timber", edge=(6, .5), inner=(5.5, .4),
                    sites={"A": (2, 7, 9, 12), "B": (26, 7, 31, 12)}, attZ=(27, 29), defZ=(-27, -29),
                    ways={"A": {"long": [(4, 27), (4, 22), (3, 17), (4, 14)],
                                "short": [(11, 27), (10, 23), (8, 22), (4, 19), (4, 14)],
                                "middle": [(16, 27), (13, 23), (12, 18), (10, 14)]},
                          "B": {"long": [(30, 27), (32, 21), (30, 17), (30, 14)],
                                "short": [(21, 27), (27, 22), (27, 18), (27, 14)],
                                "middle": [(18, 27), (19, 22), (20, 15), (21, 9), (24, 9)]}},
                    doors={"A": [(4, 14), (10, 14), (14, 9)], "B": [(27, 14), (30, 14), (23, 8)]}, mid=[(17, 11), (20, 12)],
                    lamps=[(-23, 2.7, -2, 1, .72, .4), (-12, 2.8, -2, 1, .72, .4), (21, 2.8, -2, 1, .72, .4), (27, 2.7, -2, 1, .72, .4), (-5, 2.7, -12, 1, .72, .4)]),
    "shrine": _build("shrine", "Moon Shrine", SHRINE, "shrine", mirror=True, wall="planks", wall2="planks", edgeMat="plaster", edge=(4, 0), inner=(4.6, .3), hall="planks", roof="planks",
                     sites={"A": (2, 7, 8, 11)}, attZ=(28, 30), defZ=(-28, -30),
                     ways={"A": {"long": [(4, 27), (4, 23), (2, 17), (3, 13)],
                                 "short": [(11, 27), (11, 22), (10, 17), (9, 12)],
                                 "middle": [(12, 27), (12, 20), (14, 12), (13, 9), (10, 9)]}},
                     doors={"A": [(3, 14), (10, 13), (11, 9)]}, mid=[(13, 13)],
                     lamps=[(-17, 2.2, -8, 1, .62, .3), (-1, 2.2, 4, 1, .62, .3), (-8, 5.6, -17, 1, .7, .4), (-8, 5.6, -24, 1, .5, .3), (-24, 3.4, -20, 1, .45, .3), (-15, 2.7, 2, 1, .55, .3),
                            (-26, 3.2, 8, 1, .55, .3), (-9, 3.4, 13, 1, .45, .3), (-24, 3.2, 19, 1, .6, .35), (-10, 3.4, 27, 1, .5, .3), (-10, 3.4, -28, 1, .5, .3), (-20, 3.4, -25, .8, .5, 1)]),
    "hangar": _build("hangar", "Mech Hangar", HANGAR, "hangar", mirror=True, wall="panel", wall2="panel", edge=(9, 1), inner=(5.5, .5), hall="panel", roof="panel",
                     high=[dict(p=(2, 9, 1, 3), up=(2, 7, "S"), rail="E", mat="panel")], sites={"A": (2, 7, 7, 12)}, attZ=(28, 30), defZ=(-28, -30),
                     ways={"A": {"long": [(2, 27), (2, 21), (4, 16), (4, 13)],
                                 "short": [(7, 27), (7, 21), (7, 16), (6, 13)],
                                 "middle": [(12, 27), (13, 21), (12, 15), (10, 10), (7, 9)]}},
                     doors={"A": [(4, 13), (6, 13), (8, 9)]}, mid=[(11, 9)],
                     lamps=[(-28, 6, -18, .75, .9, 1), (-22, 6, -18, .75, .9, 1), (-28, 6, -10, .75, .9, 1), (-22, 6, -10, .75, .9, 1), (-25, 2.7, -5, 1, .7, .3), (-21, 2.7, -5, 1, .7, .3),
                            (-15, 2.7, 3, 1, .7, .3), (-4, 5, -8, 1, .55, .2), (-26, 5, 6, .7, .9, 1), (-9, 5, 14, .7, .9, 1), (-24, 5, 18, 1, .6, .3), (-9, 5, 27, .7, .9, 1), (-9, 5, -27, .7, .9, 1)]),
    "cove": _build("cove", "Pirate Cove", COVE, "cove", wall="planks", wall2="stone", edge=(4.6, .3), inner=(5, .5), hall="stone", roof="planks", deck="planks",
                   high=[dict(p=(28, 6, 2, 1), up=(26, 6, "E"), rail="S", mat="stone", bar="planks")], sites={"A": (2, 6, 8, 11), "B": (22, 7, 28, 12)}, attZ=(27, 29), defZ=(-27, -29),
                   ways={"A": {"long": [(4, 26), (3, 22), (3, 17), (4, 14)],
                               "short": [(9, 26), (8, 22), (7, 17), (7, 14)],
                               "middle": [(13, 26), (13, 21), (13, 13), (12, 8), (9, 9)]},
                         "B": {"long": [(29, 26), (24, 23), (29, 20), (28, 16), (28, 13)],
                               "short": [(24, 26), (22, 21), (21, 17), (24, 16), (24, 13)],
                               "middle": [(17, 26), (17, 20), (16, 13), (18, 8), (20, 9)]}},
                   doors={"A": [(4, 14), (7, 14), (10, 8)], "B": [(24, 14), (28, 14), (21, 8)]}, mid=[(15, 11), (13, 11)],
                   lamps=[(14, 5.6, -17, 1, .7, .4), (24, 5.6, -17, 1, .7, .4), (14, 5.6, -8, 1, .7, .4), (24, 5.6, -8, 1, .7, .4), (17, 2.7, -2, 1, .65, .35), (25, 2.7, -2, 1, .65, .35), (-11, 2.7, 2, 1, .65, .35)]),
    # no bomb sites: these are for the modes where you come back
    "peak": _build("peak", "Frost Peak", PEAK, "peak", mirror=True, ends=True, wall="planks", wall2="stone", edgeMat="stone", edge=(5, .4), inner=(4.8, .3), hall="planks", roof="planks", attZ=(40, 38), defZ=(-40, -38),
                   lamps=[(-19, 3.4, -31, 1, .68, .36), (-19, 3.4, 31, 1, .68, .36), (-20, 2.6, 3, 1, .68, .36)]),
    "bath": _build("bath", "Night Bathhouse", BATH, "bath", mirror=True, ends=True, wall="planks", wall2="planks", edge=(4.8, 0), inner=(4.2, 0), attZ=(18, 16), defZ=(-18, -16),
                   lamps=[(-17, 3, -17, 1, .62, .3), (-6, 3, -17, 1, .5, .28), (-19, 3, -5, 1, .55, .3), (-8, 3, -7, 1, .62, .34), (-17, 3, 17, 1, .62, .3), (-6, 3, 17, 1, .5, .28), (-19, 3, 5, 1, .55, .3), (-8, 3, 7, 1, .62, .34), (-3, 3, 0, 1, .6, .4), (-17, 3, 0, .7, .6, 1)]),
}
ORDER = [k for k in MAPS if MAPS[k]["sites"]]


def fit(mode):
    """The maps a mode takes turns on when nobody picks one, best first."""
    return {"bomb": ORDER, "snipe": ["peak", "walls", "cove", "docks", "town"], "shot": ["bath", "hangar", "shrine", "shibuya"],
            "race": ["bath", *ORDER, "peak"]}.get(mode) or [*ORDER, "peak", "bath"]


# ---------- what the server needs: fast "what's in the way" checks and routes for bots ----------

STEP = .55       # how high a step you can walk up
HEAD = 1.8


class World:
    """Walls sorted into 1 m columns, plus the walkable squares bots use."""

    def __init__(self, m):
        self.m, self.w, self.h = m, int(m["w"]), int(m["h"])
        self.x0, self.z0 = m["x0"], m["z0"]
        self.cols = [[] for _ in range(self.w * self.h)]
        for b in m["boxes"]:
            x, y, z, sx, sy, sz = b[:6]
            q = (x, y, z, x + sx, y + sy, z + sz)
            for cz in range(max(0, int(math.floor(z - self.z0))), min(self.h, int(math.ceil(z + sz - self.z0)))):
                for cx in range(max(0, int(math.floor(x - self.x0))), min(self.w, int(math.ceil(x + sx - self.x0)))):
                    self.cols[cz * self.w + cx].append(q)
        self.high = {(z + b) * self.w + x + a for x, z, w, h in m.get("high", []) for a in range(w) for b in range(h)}
        self.floor = [self._floor(i) for i in range(self.w * self.h)]
        self.near = [self._near(i) for i in range(self.w * self.h)]
        self.fields = {}
        self.holds = {}
        self.places = None

    def _floor(self, i):
        """Height bots stand at on this square, or None if it's blocked."""
        top = 0.0
        for q in self.cols[i]:
            if q[1] < .1:
                top = max(top, q[4])
        if top > (2.6 if i in self.high else 1.05) or any(q[1] >= .1 and q[1] < top + HEAD for q in self.cols[i]):
            return None
        return top

    def _near(self, i):
        f = self.floor[i]
        if f is None:
            return []
        x, z, W, H, out, ok = i % self.w, i // self.w, self.w, self.h, [], {}
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = x + dx, z + dz
            if 0 <= a < W and 0 <= b < H:
                g = self.floor[b * W + a]
                if g is not None and abs(g - f) <= STEP:
                    ok[dx, dz] = 1
                    out.append((b * W + a, 1.0))
        for dx, dz in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
            if (dx, 0) in ok and (0, dz) in ok:
                j = (z + dz) * W + x + dx
                g = self.floor[j]
                if g is not None and abs(g - f) <= STEP:
                    out.append((j, 1.414))
        return out

    def at(self, x, z):
        cx, cz = int(x - self.x0), int(z - self.z0)
        return min(max(cz, 0), self.h - 1) * self.w + min(max(cx, 0), self.w - 1)

    def mid(self, i):
        return self.x0 + i % self.w + .5, self.z0 + i // self.w + .5

    def open_near(self, x, z):
        """The closest square a bot can stand on."""
        i = self.at(x, z)
        if self.near[i]:
            return i
        best, bd = i, 1e9
        cx, cz = i % self.w, i // self.w
        for r in range(1, 5):
            for b in range(cz - r, cz + r + 1):
                for a in range(cx - r, cx + r + 1):
                    if 0 <= a < self.w and 0 <= b < self.h and self.near[b * self.w + a]:
                        d = (self.x0 + a + .5 - x) ** 2 + (self.z0 + b + .5 - z) ** 2
                        if d < bd:
                            best, bd = b * self.w + a, d
            if bd < 1e9:
                break
        return best

    def field(self, x, z):
        """Walking distance from every square to (x, z). Kept, because bots reuse the same places."""
        goal = self.open_near(x, z)
        f = self.fields.get(goal)
        if f is None:
            if len(self.fields) > 90:
                self.fields = {}
            f = [1e9] * (self.w * self.h)
            f[goal] = 0.0
            heap, near = [(0.0, goal)], self.near
            while heap:
                d, i = heapq.heappop(heap)
                if d > f[i]:
                    continue
                for j, c in near[i]:
                    if d + c < f[j]:
                        f[j] = d + c
                        heapq.heappush(heap, (d + c, j))
            self.fields[goal] = f
        return f

    def ray(self, ox, oy, oz, dx, dy, dz, far):
        """Distance to the first wall along a (length 1) direction, or `far` if nothing is in the way."""
        x, z = ox - self.x0, oz - self.z0
        cx, cz, W, H, cols = int(math.floor(x)), int(math.floor(z)), self.w, self.h, self.cols
        sx, sz = (1 if dx > 0 else -1), (1 if dz > 0 else -1)
        ix = 1 / dx if dx else 1e18
        iy = 1 / dy if dy else 1e18
        iz = 1 / dz if dz else 1e18
        tx = ((cx + (sx > 0)) - x) * ix if dx else 1e18
        tz = ((cz + (sz > 0)) - z) * iz if dz else 1e18
        ax, az = abs(ix), abs(iz)
        best = far
        if dy < 0:
            t = -oy * iy
            if 0 <= t < best:
                best = t
        while 0 <= cx < W and 0 <= cz < H:
            for q in cols[cz * W + cx]:
                a, b = (q[0] - ox) * ix, (q[3] - ox) * ix
                if a > b:
                    a, b = b, a
                c, d = (q[1] - oy) * iy, (q[4] - oy) * iy
                if c > d:
                    c, d = d, c
                if c > a:
                    a = c
                if d < b:
                    b = d
                c, d = (q[2] - oz) * iz, (q[5] - oz) * iz
                if c > d:
                    c, d = d, c
                if c > a:
                    a = c
                if d < b:
                    b = d
                if a <= b and b > 0:
                    t = a if a > 0 else 0.0
                    if t < best:
                        best = t
            if tx < tz:
                if tx > best:
                    break
                cx += sx
                tx += ax
            else:
                if tz > best:
                    break
                cz += sz
                tz += az
        return best

    def clear(self, ax, ay, az, bx, by, bz):
        dx, dy, dz = bx - ax, by - ay, bz - az
        d = math.sqrt(dx * dx + dy * dy + dz * dz)
        return d < .01 or self.ray(ax, ay, az, dx / d, dy / d, dz / d, d) >= d - .02

    def solid(self, x, y, z):
        return any(q[0] < x < q[3] and q[1] < y < q[4] and q[2] < z < q[5] for q in self.cols[self.at(x, z)])

    def spots(self):
        """Roomy places spread over the whole map: where people come back, and where bots roam."""
        if self.places is None:
            home, got = self.field(*self.mid(max(range(len(self.near)), key=lambda i: len(self.near[i])))), []
            for i in sorted(range(len(self.floor)), key=lambda i: (i * 7919) % 10007):
                if self.floor[i] == 0 and len(self.near[i]) == 8 and home[i] < 1e8:
                    x, z = self.mid(i)
                    if all((x - a) ** 2 + (z - b) ** 2 > 36 for a, b in got):
                        got.append((x, z))
            self.places = got[:56]
        return self.places

    def hold_spots(self, site):
        """Good places to guard a site from: they see a way in, from a sensible distance, with cover beside them."""
        got = self.holds.get(site)
        if got is not None:
            return got
        x0, z0, x1, z1 = self.m["sites"][site]
        got = []
        for dx, dz in self.m["doors"][site]:
            ranked = []
            for i, f in enumerate(self.floor):
                if f is None or not self.near[i]:
                    continue
                x, z = self.mid(i)
                if not (x0 - 5 < x < x1 + 5 and z0 - 3 < z < z1 + 3) or (i % self.w + i // self.w) % 2:
                    continue
                d = math.hypot(dx - x, dz - z)
                if not 7 < d < 21 or not self.clear(x, f + 1.5, z, dx, 1.4, dz):
                    continue
                cover = sum(1 for a in range(8) if self.ray(x, f + .8, z, math.cos(a * .785), 0, math.sin(a * .785), 1.6) < 1.6)
                ranked.append((-min(cover, 4) - (.5 if 9 < d < 16 else 0), x, z))
            ranked.sort()
            picked = []
            for _, x, z in ranked:
                if (self.floor[self.at(x, z)] or 0) < 2 and all(math.hypot(x - a, z - b) > 3.5 for a, b in picked):
                    picked.append((x, z))
                if len(picked) == 4:
                    break
            got += [(x, z, dx, dz) for x, z in picked]
            up = [q for q in ranked if self.floor[self.at(q[1], q[2])] > 2 and all(math.hypot(q[1] - h[0], q[2] - h[1]) > 1.5 for h in got)]
            if up and sum(self.floor[self.at(h[0], h[1])] > 2 for h in got) < 2:   # and one or two spots up high
                got.append((up[0][1], up[0][2], dx, dz))
        self.holds[site] = got
        return got


_worlds = {}


def world(mid):
    if mid not in _worlds:
        _worlds[mid] = World(MAPS[mid])
    return _worlds[mid]


def page_json():
    """The maps as the page needs them."""
    keep = ("id", "name", "theme", "w", "h", "x0", "z0", "boxes", "sites", "lamps", "spawn")
    return json.dumps({k: {n: m[n] for n in keep} for k, m in MAPS.items()}, separators=(",", ":")).encode()
