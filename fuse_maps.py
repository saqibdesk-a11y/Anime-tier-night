"""Last Fuse's maps: one description used by the server (walls, bots' routes) and by the page (the 3D world).

Each map is drawn as text, one letter per 2 x 2 metre square, north (defenders) at the top:
  #  building            W  warehouse wall       .  open ground
  D  doorway             T  low tunnel           R  open floor under the warehouse roof
  c  crate (1 m, you can jump on it)             C  tall crate (2 m)
  K  shipping container  Q  two stacked          p  stone platform (1 m)    s  step up to it (half a metre)
`mirror` maps are drawn as their left half only, so both bomb sites are exactly as easy to take.
Heights are in metres, x runs east, z runs south, y runs up.
"""
import heapq
import json
import math

CELL = 2
MATS = ["plaster", "brick", "stone", "wood", "metal", "concrete", "sand", "asphalt", "sheet", "tile"]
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


def _build(key, name, text, theme, mirror=False, **k):
    rows = text.strip("\n").split("\n")
    if mirror:
        rows = [r + r[::-1] for r in rows]
    H, W = len(rows), len(rows[0])
    assert all(len(r) == W for r in rows), (key, [i for i, r in enumerate(rows) if len(r) != W])
    m = {"id": key, "name": name, "theme": theme, "w": W * CELL, "h": H * CELL, "x0": -W * CELL / 2, "z0": -H * CELL / 2}
    boxes, roofs = [], []

    def box(c, r, w, h, y0, y1, mat, tint=0, inset=0.0):
        boxes.append([m["x0"] + c * CELL + inset, y0, m["z0"] + r * CELL + inset, w * CELL - 2 * inset, y1 - y0, h * CELL - 2 * inset, M[mat], tint])

    wall = k.get("wall", "plaster")
    for ch, c, r, w, h in _merge(rows, "#WDTRcCKQps"):
        seed = (min(c, W - c - w) * 7 + r * 13) if mirror else c * 7 + r * 13
        edge = c == 0 or r == 0 or c + w == W or r + h == H
        if ch == "#":
            top = (7.5 if edge else 5.5) + (seed % 4) * .5
            box(c, r, w, h, 0, top, wall if seed % 3 else k.get("wall2", "brick"), seed % 5)
        elif ch == "W":
            box(c, r, w, h, 0, 7.5, "sheet", 1)
        elif ch == "R":
            box(c, r, w, h, 6.6, 7.2, "sheet", 2)
            roofs.append([c, r, w, h])
        elif ch == "D":
            box(c, r, w, h, 2.8, 7.5 if theme == "docks" and c >= 20 and r <= 16 else 5.5, "sheet" if theme == "docks" and c >= 20 and r <= 15 else wall, 1)
        elif ch == "T":
            box(c, r, w, h, 3, 5.5, wall, 1)
        elif ch in "cC":
            for x in range(w):
                for y in range(h):
                    box(c + x, r + y, 1, 1, 0, 1 if ch == "c" else 2, "wood", seed % 3, .1)
        elif ch in "KQ":
            box(c, r, w, h, 0, 2.6, "metal", seed % 4, .05)
            if ch == "Q":
                box(c, r, w, h, 2.6, 5.2, "metal", (seed + 1) % 4, .05)
        elif ch == "p":
            box(c, r, w, h, 0, 1, "stone")
        elif ch == "s":
            box(c, r, w, h, 0, .5, "stone")
    m["boxes"] = boxes
    pt = lambda c, r: list(_cell(m, c, r))
    flip = lambda c: W - 1 - c
    m["sites"] = {}
    for s, (c0, r0, c1, r1) in k["sites"].items():
        m["sites"][s] = [m["x0"] + c0 * CELL, m["z0"] + r0 * CELL, m["x0"] + (c1 + 1) * CELL, m["z0"] + (r1 + 1) * CELL]
    ways = {s: {n: [pt(*q) for q in path] for n, path in v.items()} for s, v in k["ways"].items()}
    doors = {s: [pt(*q) for q in v] for s, v in k["doors"].items()}
    lamps = [list(q) for q in k.get("lamps", [])]
    if mirror:
        c0, r0, c1, r1 = k["sites"]["A"]
        m["sites"]["B"] = [m["x0"] + flip(c1) * CELL, m["z0"] + r0 * CELL, m["x0"] + (flip(c0) + 1) * CELL, m["z0"] + (r1 + 1) * CELL]
        ways["B"] = {n: [[-x, z] for x, z in path] for n, path in ways["A"].items()}
        doors["B"] = [[-x, z] for x, z in doors["A"]]
        lamps += [[-q[0]] + q[1:] for q in lamps]
    m["ways"], m["doors"], m["lamps"] = ways, doors, lamps
    m["mid"] = [pt(*q) for q in k["mid"]] + ([[-pt(*q)[0], pt(*q)[1]] for q in k["mid"]] if mirror else [])
    m["spawn"] = {"att": [[x, k["attZ"][i % 2]] for i, x in enumerate((-4, 4, -8, 8, 0))],
                  "def": [[x, k["defZ"][i % 2]] for i, x in enumerate((-4, 4, -8, 8, 0))]}
    return m


# lamps: x, y, z, red, green, blue
MAPS = {
    "town": _build("town", "Old Town", TOWN, "town", mirror=True, wall="plaster", wall2="brick",
                   sites={"A": (3, 7, 7, 12)}, attZ=(31, 33), defZ=(-31, -33),
                   ways={"A": {"long": [(3, 31), (2, 24), (3, 17), (3, 14)],
                               "short": [(8, 27), (8, 21), (7, 18), (7, 14)],
                               "middle": [(14, 25), (13, 20), (13, 11), (10, 10), (8, 11)]}},
                   doors={"A": [(2, 15), (7, 15), (9, 11)]}, mid=[(13, 8)],
                   lamps=[(-19, 2.7, -3, 1, .72, .4), (-17, 2.7, 14, 1, .72, .4), (-13, 2.6, -15, 1, .72, .4)]),
    "docks": _build("docks", "Dockyard", DOCKS, "docks", wall="concrete", wall2="brick",
                    sites={"A": (2, 7, 7, 12), "B": (22, 7, 28, 12)}, attZ=(28, 30), defZ=(-28, -30),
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
}
ORDER = list(MAPS)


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
        self.floor = [self._floor(i) for i in range(self.w * self.h)]
        self.near = [self._near(i) for i in range(self.w * self.h)]
        self.fields = {}
        self.holds = {}

    def _floor(self, i):
        """Height bots stand at on this square, or None if it's blocked."""
        top = 0.0
        for q in self.cols[i]:
            if q[1] < .1:
                top = max(top, q[4])
        if top > 1.05 or any(q[1] >= .1 and q[1] < top + HEAD for q in self.cols[i]):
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
                if all(math.hypot(x - a, z - b) > 3.5 for a, b in picked):
                    picked.append((x, z))
                if len(picked) == 4:
                    break
            got += [(x, z, dx, dz) for x, z in picked]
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
