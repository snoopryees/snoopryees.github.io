"""Draws the sticker logos: one for each project, and the name with Piper asleep beside it.

Each is built from cut-out shapes like the lettering, then given a white border as if it
had been cut off a sticker sheet, and a ribbon with pinked edges for its one-line pitch.

Writes logos/*.svg, and logos/standees.json with the outline of each sticker, which the 3D
room cuts out of foam board.

Five typefaces are borrowed for this and turned into shapes, so the site never loads them.
All are free under the SIL Open Font License, from github.com/google/fonts:
  Overlock Black (the ribbons), Saira Stencil One, Cherry Bomb One, Potta One, Racing Sans One
The rest of the lettering is Minoru, No. 3 Road and pixels, drawn for this site.

    pip install fonttools shapely
    python type/logos.py <folder with those .ttf files>
"""

import json
import sys
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

from minoru import CAP, GLYPHS
from shapes import LineString, Point, Polygon, affinity, bar, box, dee, math, move, oval, polygons, ring, rings, soften, stitches, sweep, unary_union

HERE = Path(__file__).parent
OUT = HERE.parent / "logos"
FACES = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE
BORDER = 34

INK = "#2a1b2c"
WHITE = "#ffffff"


# Letters as shapes ---------------------------------------------------------------------


class Face:
    def __init__(self, file):
        self.font = TTFont(FACES / file)
        self.set = self.font.getGlyphSet()
        self.map = self.font.getBestCmap()
        self.em = self.font["head"].unitsPerEm

    def letter(self, ch):
        """One character at 1000 to the em, and how far to move on after it."""
        name = self.map[ord(ch)]
        pen = DecomposingRecordingPen(self.set)
        self.set[name].draw(pen)
        k = 1000 / self.em
        loops, pts = [], []
        for op, args in pen.value:
            if op == "moveTo":
                pts = [args[0]]
            elif op == "lineTo":
                pts.append(args[0])
            elif op == "qCurveTo":
                ctrl = list(args)
                if ctrl[-1] is None:
                    ctrl = ctrl[:-1]
                    first = ((ctrl[-1][0] + ctrl[0][0]) / 2, (ctrl[-1][1] + ctrl[0][1]) / 2)
                    pts = [first]
                    ctrl.append(first)
                for i, c in enumerate(ctrl[:-1]):
                    last = i == len(ctrl) - 2
                    end = ctrl[-1] if last else ((c[0] + ctrl[i + 1][0]) / 2, (c[1] + ctrl[i + 1][1]) / 2)
                    a = pts[-1]
                    pts += [((1 - u) ** 2 * a[0] + 2 * u * (1 - u) * c[0] + u * u * end[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * c[1] + u * u * end[1]) for u in [j / 8 for j in range(1, 9)]]
            elif op == "curveTo":
                a, (b, c, d) = pts[-1], args
                pts += [tuple((1 - u) ** 3 * a[i] + 3 * u * (1 - u) ** 2 * b[i] + 3 * u * u * (1 - u) * c[i] + u**3 * d[i] for i in (0, 1)) for u in [j / 10 for j in range(1, 11)]]
            elif op in ("closePath", "endPath") and len(pts) > 2:
                loops.append(Polygon([(x * k, y * k) for x, y in pts]))
        loops.sort(key=lambda p: -p.area)
        shape = Polygon()
        way = loops[0].exterior.is_ccw if loops else True
        for p in loops:
            good = p if p.is_valid else p.buffer(0)
            shape = shape | good if p.exterior.is_ccw == way else shape - good
        return shape, self.set[name].width * k


def own(ch):
    shape, left, right = GLYPHS[ch]
    x0, _, x1, _ = shape.bounds
    return affinity.translate(shape, left - x0), x1 - x0 + left + right


def word(letter, text, size, x=0, y=0, track=0, tilt=(), hop=(), kern=None, middle=False):
    """Set a word; returns a list of letter shapes. tilt and hop repeat along the word."""
    k = size / 1000
    pen, out = 0, []
    for i, ch in enumerate(text):
        if ch == " ":
            pen += 260 + track
            continue
        shape, wide = letter(ch)
        turn = tilt[i % len(tilt)] if tilt else 0
        up = hop[i % len(hop)] if hop else 0
        out.append(move(affinity.translate(shape, pen, 0), 0, up, turn=turn, about=(pen + wide / 2, 300)))
        pen += wide + track + (kern or {}).get(text[i : i + 2], 0)
    pen -= track
    shift = -pen / 2 if middle else 0
    return [affinity.translate(affinity.scale(g, k, k, origin=(0, 0)), x + shift * k, y) for g in out]


# Stickers ------------------------------------------------------------------------------


class Sticker:
    def __init__(self, name, title):
        self.name, self.title = name, title
        self.layers = []

    def add(self, shape, fill, more=""):
        if isinstance(shape, (list, tuple)):
            shape = unary_union(shape)
        if not shape.is_empty:
            self.layers.append((shape, fill, more))
        return self

    def thick(self, faces, fill, ink, edge=20, drop=(34, -44), side=None, shine=0.5):
        """Letters with an outline and a side. Each has its own colour if fill is a list."""
        whole = unary_union(faces)
        body = whole.buffer(edge, quad_segs=5)
        self.add(sweep(body, *drop), side or ink)
        self.add(body, ink)
        for i, face in enumerate(faces):
            self.add(face, fill[i % len(fill)] if isinstance(fill, (list, tuple)) else fill)
        if shine:
            self.shine(faces, shine)
        return self

    def shine(self, faces, strength=0.5, inset=15, wide=13):
        """A strip of light along the top left of each letter."""
        glints = []
        for f in faces:
            core = f.buffer(-inset, quad_segs=4)
            glints.append((core - affinity.translate(core, wide, -wide * 1.15)).buffer(-2.6).buffer(2.6, quad_segs=3))
        return self.add(glints, WHITE, f' fill-opacity="{strength}"')

    def ribbon(self, text, y, fill, ink, trim, tall=150, pad=120, x=0, size=106, tail=0.62):
        letters = word(OVERLOCK, text, size, middle=True, track=6)
        wide = unary_union(letters).bounds
        half = max(330, (wide[2] - wide[0]) / 2 + pad)
        y0, y1 = y - tall, y
        dark = shade(fill, 0.74)
        for side in (-1, 1):
            out = half + tall * tail
            drop = tall * 0.24
            x0, x1 = side * (half - tall * 0.36), side * out
            notch = x1 - side * tall * 0.3
            band = Polygon([(x0, y0 - drop), (x1, y0 - drop), (notch, (y0 + y1) / 2 - drop), (x1, y1 - drop), (x0, y1 - drop)])
            band = pinked(band, y0 - drop, y1 - drop)
            self.add(affinity.translate(band, x, 0), shade(fill, 0.88))
            fold = Polygon([(side * half, y0), (side * half, y0 - drop), (side * (half - tall * 0.36), y0)])
            self.add(affinity.translate(fold, x, 0), dark)
        band = pinked(box(-half, y0, half, y1), y0, y1)
        self.add(affinity.translate(band, x, 0), fill)
        rows = []
        for at in (y0 + tall * 0.13, y1 - tall * 0.13):
            n = round((2 * half - 40) / 44)
            step = (2 * half - 40) / n
            rows += [box(x - half + 20 + i * step + step * 0.2, at - 3.2, x - half + 20 + i * step + step * 0.8, at + 3.2) for i in range(n)]
        self.add(rows, trim)
        self.add([affinity.translate(g, x, y0 + (tall - size * 0.66) / 2) for g in letters], ink)
        return self

    def outline(self):
        whole = unary_union([s.simplify(0.8) for s, _, _ in self.layers])
        cut = whole.buffer(BORDER + 34, quad_segs=8).buffer(-34, quad_segs=8)
        return unary_union([Polygon(p.exterior) for p in polygons(cut)])

    def save(self):
        cut = self.outline()
        x0, y0, x1, y1 = cut.bounds
        x0, y0, x1, y1 = x0 - 2, y0 - 2, x1 + 2, y1 + 2
        w, h = x1 - x0, y1 - y0

        def path(shape, close=0.8):
            d = []
            for pts in rings(shape.simplify(close)):
                pts = [(round(x - x0), round(y1 - y)) for x, y in pts]
                pts = [p for i, p in enumerate(pts) if p != pts[i - 1]]
                if len(pts) < 3:
                    continue
                d.append(f"M{pts[0][0]} {pts[0][1]}")
                at, run = pts[0], []
                for p in pts[1:]:
                    dx, dy = p[0] - at[0], p[1] - at[1]
                    run.append(f"{dx}{'' if dy < 0 else ' '}{dy}")
                    at = p
                d.append("l" + "".join(r if i == 0 or r[0] == "-" else " " + r for i, r in enumerate(run)) + "z")
            return "".join(d)

        body = "".join(f'<path fill="{fill}"{more} d="{path(shape)}"/>' for shape, fill, more in self.layers)
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{round(w)}" height="{round(h)}" viewBox="0 0 {round(w)} {round(h)}"><title>{self.title}</title><path fill="{WHITE}" d="{path(cut)}"/>{body}</svg>'
        file = OUT / f"{self.name}.svg"
        file.write_text(svg, encoding="utf8")
        big = max(polygons(cut), key=lambda p: p.area).simplify(4)
        pts = [[round((x - x0) / w, 4), round((y - y0) / h, 4)] for x, y in rings(big)[0]]
        print(f"{file.name}: {round(w)} x {round(h)}, {file.stat().st_size // 1024} KB, {len(pts)} points round the edge")
        return {"wide": round(w), "tall": round(h), "edge": pts}


def pinked(shape, y0, y1, tooth=22, deep=15):
    """Cut with pinking shears along the top and bottom."""
    a, _, b, _ = shape.bounds
    n = max(2, round((b - a) / tooth))
    step = (b - a) / n
    bites = []
    for i in range(n):
        x = a + i * step
        bites.append(Polygon([(x, y1 + 1), (x + step, y1 + 1), (x + step / 2, y1 - deep)]))
        bites.append(Polygon([(x, y0 - 1), (x + step, y0 - 1), (x + step / 2, y0 + deep)]))
    return shape - unary_union(bites)


def shade(color, k):
    rgb = [int(color[i : i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{max(0, min(255, round(v * k if k <= 1 else v + (255 - v) * (k - 1)))):02x}" for v in rgb)


def line(points, w, cap="round"):
    return LineString(points).buffer(w / 2, cap_style=cap, quad_segs=6)


def curve(points, w, cap="round", steps=14):
    """A smooth line through the points."""
    out = []
    p = [points[0], *points, points[-1]]
    for i in range(1, len(p) - 2):
        for j in range(steps):
            u = j / steps
            out.append(tuple(0.5 * (2 * p[i][k] + (p[i + 1][k] - p[i - 1][k]) * u + (2 * p[i - 1][k] - 5 * p[i][k] + 4 * p[i + 1][k] - p[i + 2][k]) * u * u + (3 * p[i][k] - p[i - 1][k] - 3 * p[i + 1][k] + p[i + 2][k]) * u**3) for k in (0, 1)))
    out.append(points[-1])
    return line(out, w, cap)


# Piper ---------------------------------------------------------------------------------


def fluff(points):
    """A furry edge: overlapping tufts, each [x, y, r]."""
    return unary_union([oval(x, y, r, r, 20) for x, y, r in points])


def tuft(x, y, w, turn=0):
    """A small curl drawn inside the fur."""
    pts = [(-w, 0), (-w * 0.45, -w * 0.42), (w * 0.35, -w * 0.4), (w, w * 0.12)]
    return affinity.rotate(curve([(x + a, y + b) for a, b in pts], 9), turn, origin=(x, y))


def piper(st, x, y, k):
    """Asleep on her front, chin on her paws, tail curled up behind."""

    def put(shape, fill, more=""):
        shape = unary_union(shape) if isinstance(shape, list) else shape
        st.add(affinity.translate(affinity.scale(shape, k, k, origin=(0, 0)), x, y), fill, more)

    fur, soft, line_, grey, dark = "#ffffff", "#e4e7f3", "#c3c8da", "#a7abbd", INK
    body = fluff([(-190, 200, 128), (-80, 252, 132), (50, 268, 140), (180, 240, 138), (262, 160, 124), (240, 92, 92), (120, 84, 86), (0, 84, 86), (-120, 86, 88)])
    tail = fluff([(330, 236, 66), (376, 300, 62), (372, 372, 54), (318, 404, 46), (274, 376, 34)])
    hind = fluff([(196, 40, 42), (252, 36, 44), (304, 44, 40)])
    head = fluff([(-330, 214, 112), (-262, 176, 112), (-394, 160, 96), (-322, 122, 104), (-392, 104, 74), (-256, 104, 78)])
    mop = fluff([(-372, 306, 44), (-322, 322, 48), (-274, 308, 42)])
    near = soften(fluff([(-196, 232, 62), (-168, 176, 66), (-162, 112, 60), (-178, 62, 46)]), 0, 20)
    far = soften(fluff([(-440, 224, 46), (-462, 176, 48), (-462, 120, 42)]), 0, 20)
    paws = [fluff([(-402, 36, 40), (-362, 34, 42)]), fluff([(-296, 34, 42), (-254, 38, 40)])]
    whole = unary_union([body, tail, hind, head, mop, near, far, *paws]).buffer(10, quad_segs=5).buffer(-10, quad_segs=5)
    put(whole.buffer(17, quad_segs=6), dark)
    put(unary_union([body, tail]), fur)
    # Her spots: one on her left side, one by her tail
    put(soften(fluff([(22, 236, 48), (74, 218, 50), (52, 262, 46), (108, 240, 36)]), 0, 14) & body, grey)
    put(soften(fluff([(272, 262, 40), (312, 236, 38), (304, 278, 34)]), 0, 12) & unary_union([body, tail]), grey)
    put(unary_union([body, tail]) - affinity.translate(unary_union([body, tail]), -14, 40), soft)
    put(hind.buffer(7), line_)
    put(hind, fur)
    put([tuft(-60, 190, 40), tuft(70, 142, 40, 10), tuft(230, 236, 44, 24), tuft(150, 190, 34, 12), tuft(352, 330, 30, 80)], line_)
    # Head on top, casting a little shade on her shoulder
    put(affinity.translate(unary_union([head, near]), 26, -10) & body, soft)
    # The far ear is white and the near one grey
    put(far.buffer(8), line_)
    put(far, "#f3f4fa")
    put(unary_union([head, mop]), fur)
    put(affinity.translate(head, 0, 0) - affinity.translate(head, -6, 26), soft)
    for paw in paws:
        put(paw.buffer(8), line_)
        put(paw, fur)
    put([line([(-388, 34), (-388, 14)], 8), line([(-364, 32), (-364, 12)], 8), line([(-284, 32), (-284, 12)], 8), line([(-260, 34), (-260, 14)], 8)], line_)
    put(near.buffer(9), "#878ba0")
    put(near, grey)
    put([tuft(-176, 190, 26, 80), tuft(-168, 130, 24, 80)], "#8d91a6")
    put([tuft(-338, 312, 26, 12), tuft(-300, 306, 22, -10)], line_)
    # Shut eyes, blush, a nose and a small mouth
    put([curve([(-414, 186), (-388, 168), (-360, 184)], 15), curve([(-302, 186), (-274, 168), (-246, 186)], 15)], dark)
    put([oval(-424, 138, 27, 17), oval(-238, 138, 27, 17)], "#ffb3cf")
    put(soften(oval(-331, 142, 34, 25) | box(-354, 144, -308, 162), 9, 0), dark)
    put(oval(-341, 153, 9, 6), WHITE, ' fill-opacity="0.8"')
    put([curve([(-331, 122), (-331, 104), (-354, 94)], 9), curve([(-331, 104), (-308, 94)], 9)], dark)


def name():
    st = Sticker("nathan-hong", "Nathan Hong")
    size = 1000
    kern = {"NA": -6, "AT": -40, "TH": 6, "HA": 0, "AN": 0}
    top = word(own, "NATHAN", size, 0, 800, kern=kern)
    low = word(own, "HONG", size, 0, 0)
    # The O is a button
    x0, y0, x1, y1 = low[1].bounds
    cx, cy, r = (x0 + x1) / 2, (y0 + y1) / 2, 368
    disc = oval(cx, cy, r, r, 48)
    holes = [oval(cx + a * 92, cy + b * 92, 47, 47, 20) for a in (-1, 1) for b in (-1, 1)]
    low[1] = disc - unary_union(holes)
    whole = top + low
    edge, ink = 40, "#5b1f45"
    body = unary_union(whole).buffer(edge, quad_segs=6) | disc.buffer(edge)
    st.add(sweep(body, 84, -92), "#a63a72")
    st.add(body, ink)
    colors = ["#f98fc0"] * 6 + ["#f98fc0", "#ffd23e", "#f98fc0", "#f98fc0"]
    for face, color in zip(whole, colors):
        st.add(face, color)
    st.add(ring(cx, cy, r - 26, r - 26, 26), "#e8a92a")
    st.add(unary_union(holes), ink)
    st.add([line([(cx - 92, cy - 92), (cx + 92, cy + 92)], 30), line([(cx + 92, cy - 92), (cx - 92, cy + 92)], 30)], WHITE)
    st.shine([f for i, f in enumerate(whole) if i != 7], 0.55, 20, 17)
    st.add([stitches(f, 44, 44, 34, 15) for i, f in enumerate(whole) if i != 7], WHITE, ' fill-opacity="0.92"')
    right = unary_union(top).bounds[2]
    left = unary_union(low).bounds[2]
    piper(st, (left + right) / 2 + 170, -66, 1.5)
    for zx, zy, zs, turn in ((2905, 596, 210, 8), (3075, 640, 150, 16)):
        z = move(own("z")[0], zx, zy, zs / 1000, turn, (0, 0))
        st.add(z.buffer(17), ink)
        st.add(z, "#8fd0ff")
    return st


# Projects ------------------------------------------------------------------------------


def dirk():
    st = Sticker("dirk", "Dirk Interactive")
    # The lid of a flight case with the name stencilled on it. A label, not the studio's logo.
    wide, tall = 1760, 830
    case = box(-wide / 2, 0, wide / 2, tall)
    st.add(soften(case.buffer(30), 60, 0), "#8b909c")
    st.add(soften(case, 40, 0), "#1c1e27")
    ribs = [box(-wide / 2 + 10, y, wide / 2 - 10, y + 9) for y in range(30, tall - 20, 34)]
    st.add(unary_union(ribs) & soften(case, 40, 0).buffer(-14), "#262935")
    for sx in (-1, 1):
        for sy in (0, 1):
            cx, cy = sx * (wide / 2 - 24), 24 if not sy else tall - 24
            corner = (oval(cx, cy, 128, 128, 40)) & case.buffer(30)
            st.add(soften(corner, 20, 0), "#c9ced8")
            st.add([oval(cx - sx * a, cy + (b if not sy else -b), 11, 11, 12) for a, b in ((14, 62), (62, 14), (48, 48))], "#6d7280")
    dirks = word(SAIRA.letter, "DIRK", 500, -64, 372, middle=True, track=60)
    act = word(SAIRA.letter, "INTERACTIVE", 232, 0, 142, middle=True, track=22)
    st.add(dirks + act, "#f6f4ef")
    # Somebody's rolling
    st.add(oval(702, 566, 66, 66), "#4a0f0d")
    st.add(oval(702, 566, 49, 49), "#ff3b30")
    st.add(oval(686, 584, 15, 15, 16), "#ffc2bb")
    st.ribbon("Paid Unreal tools work", 44, "#e9ecf2", "#1c1e27", "#9aa1b0", tall=178, size=128)
    return st


def blocks(text, height, width_of):
    """No. 3 Road, the site's older block lettering, from its outlines."""
    data = json.loads((HERE / "letters.json").read_text())
    k = height / data["cap"]
    out, pen = [], 0
    for ch in text:
        g = data["glyphs"][ch]
        wide = g["width"] * width_of(ch)
        paths = [Polygon([((a + slope * wide) * k, h * k) for a, slope, h in p]) for p in g["paths"]]
        shape = paths[0]
        for hole in paths[1:]:
            shape = shape - hole
        out.append(affinity.translate(shape, pen, 0))
        pen += (wide + data["gap"] * 1.25) * k
    return out, pen - data["gap"] * 1.25 * k


def hiips():
    st = Sticker("hiips360", "HIIPS360")
    letters, wide = blocks("HIIPS360", 560, lambda ch: 0.62 if ch == "I" else 0.92)
    hop = [0, 26, -8, 18, -6, 22, 0, 14]
    turn = [-3, 2, -2, 3, -2, 2, -3, 3]
    letters = [move(soften(g, 14, 5), -wide / 2, 120 + hop[i], turn=turn[i], about=(g.centroid.x, 280)) for i, g in enumerate(letters)]
    # A plank with hazard tape along it
    plank = box(-wide / 2 - 70, 20, wide / 2 + 70, 128)
    st.add(plank.buffer(16, join_style="mitre"), INK)
    st.add(plank, "#ffcf33")
    st.add(unary_union([Polygon([(x, 20), (x + 62, 20), (x + 140, 128), (x + 78, 128)]) for x in range(-1400, 1400, 124)]) & plank, INK)
    faces = ["#ff9d1f"] * 5 + ["#ffe9b8"] * 3
    st.thick(letters, faces, INK, 20, (30, -40), shine=0.45)
    # A hard hat on the first letter
    x, y = letters[0].centroid.x - 6, letters[0].bounds[3] - 34
    dome = (oval(x, y, 170, 172, 40) & box(x - 400, y, x + 400, y + 400)) | box(x - 170, y - 6, x + 170, y + 10)
    brim = soften(box(x - 236, y - 40, x + 214, y + 12), 22, 0)
    ridge = soften(box(x - 34, y, x + 34, y + 196), 26, 0)
    hat = dome | brim | ridge
    hat, dome, brim, ridge = (affinity.rotate(s, 7, origin=(x, y)) for s in (hat, dome, brim, ridge))
    st.add(hat.buffer(20), INK)
    st.add(dome, "#ffd23e")
    st.add(affinity.translate(dome, 0, 0) - affinity.translate(dome, -30, 16), "#e3a81c")
    st.add(ridge, "#ffe88a")
    st.add(brim, "#ffd23e")
    st.ribbon("Chosen by WorkSafeBC", 10, "#ff8a00", "#2a1405", "#ffd9a6", tall=226, size=166, pad=150)
    return st


def leaf(x, y, long, wide, turn):
    pts = [(long * u, math.sin(math.pi * u**0.8) * wide) for u in [i / 14 for i in range(15)]]
    pts += [(px, -py) for px, py in reversed(pts)]
    return affinity.translate(affinity.rotate(Polygon(pts).buffer(0), turn, origin=(0, 0)), x, y)


def pantry():
    st = Sticker("pantry-pilot", "Pantry Pilot")
    tilt = (-5, 4, -3, 5, -4, 3)
    hop = (0, 18, -6, 14, 0, 10)
    top = word(CHERRY.letter, "Pantry", 640, -700, 420, tilt=tilt, hop=hop, track=6)
    low = word(CHERRY.letter, "Pilot", 640, -360, -30, tilt=(4, -4, 3, -3, 5), hop=(6, 0, 14, 0, 12), track=6)
    greens = ["#3fae4e", "#57bd46", "#2f9e5b"]
    faces = top + low
    # The dot on the i is a tomato
    body = unary_union(faces)
    st.thick(faces, greens, "#0f4326", 22, (30, -40), shine=0.5)
    idot = max(polygons(low[1]), key=lambda p: p.centroid.y)
    x, y = idot.centroid.x, idot.centroid.y
    st.add(oval(x, y, 92, 84, 36), "#0f4326")
    st.add(oval(x, y, 74, 66, 36), "#ef3f2f")
    st.add(oval(x - 26, y + 24, 20, 13, 18), WHITE, ' fill-opacity="0.7"')
    st.add([leaf(x, y + 58, 52, 13, a) for a in (20, 90, 160, -20, 200)], "#0f4326")
    # A paper plane folded out of a receipt, off the end of the y
    px, py = 700, 960

    def plane(pts):
        return Polygon([(px + a, py + b) for a, b in pts])

    nose = (420, 210)
    wing = plane([nose, (-90, 150), (70, 40)])
    near = plane([nose, (70, 40), (150, -80)])
    keel = plane([nose, (70, 40), (92, -70), (126, 12)])
    whole = unary_union([wing, near, keel])
    st.add(whole.buffer(20, join_style="round"), "#0f4326")
    st.add(wing, "#ffffff")
    st.add(near, "#f1eee4")
    st.add(keel, "#cfcaba")
    # printed lines, following the fold
    prints = []
    for u, long in ((0.2, 0.5), (0.34, 0.66), (0.48, 0.42), (0.62, 0.6)):
        a = (px + 420 + (-90 - 420) * (1 - u) * 0.98, py + 210 + (150 - 210) * (1 - u) * 0.98)
        b = (px + 420 + (70 - 420) * (1 - u) * 0.98, py + 210 + (40 - 210) * (1 - u) * 0.98)
        prints.append(line([(a[0] + (b[0] - a[0]) * 0.18, a[1] + (b[1] - a[1]) * 0.18), (a[0] + (b[0] - a[0]) * (0.18 + long), a[1] + (b[1] - a[1]) * (0.18 + long))], 9, "flat"))
    st.add(unary_union(prints) & wing.buffer(-6), "#8c96a0")
    st.ribbon("A model reads receipts", -52, "#1c7a40", "#ffffff", "#a5e0b4", tall=186, size=136, x=60)
    return st


def pot(st, cx, cy, r, ink):
    """A four-section hotpot from straight above."""
    broths = ["#d8321f", "#f0a52a", "#8a5a33", "#f4ead0"]
    st.add([soften(box(cx - r - 74, cy - 46, cx + r + 74, cy + 46), 30, 0)], ink)
    st.add([ring(cx - r - 20, cy, 40, 30, 14), ring(cx + r + 20, cy, 40, 30, 14)], "#c3c9d4")
    st.add(oval(cx, cy, r + 18, r + 18, 48), ink)
    st.add(oval(cx, cy, r, r, 48), "#d5dae3")
    inner = oval(cx, cy, r * 0.84, r * 0.84, 48)
    g = r * 0.045
    quarters = [box(cx - r, cy + g, cx - g, cy + r), box(cx + g, cy + g, cx + r, cy + r), box(cx - r, cy - r, cx - g, cy - g), box(cx + g, cy - r, cx + r, cy - g)]
    for q, c in zip(quarters, broths):
        st.add(inner & q, c)
        st.add((inner & q) - affinity.translate(inner & q, r * 0.05, -r * 0.06), shade(c, 0.82))
    bits = [(-0.42, 0.42, 0.13, "#ff9a5c"), (-0.28, 0.24, 0.08, "#8c1a10"), (0.36, 0.4, 0.14, "#7bb04a"), (0.5, 0.22, 0.09, "#ffe29a"), (-0.38, -0.4, 0.15, "#c98d4e"), (-0.22, -0.24, 0.07, "#4d2f18"), (0.4, -0.38, 0.13, "#ffffff"), (0.24, -0.5, 0.08, "#8fc05a")]
    for a, b, s, c in bits:
        st.add(oval(cx + a * r, cy + b * r, s * r, s * r * 0.86, 18), c)


def hotpot():
    st = Sticker("hotpot", "good HOTPOT game")
    ink = "#4a0d0b"
    size = 760
    letters = word(POTTA.letter, "HOTPOT", size, 0, 300, middle=True, track=22, tilt=(-3, 0, 2, -2, 0, 3), hop=(0, 0, 14, -4, 0, 10))
    pots = [letters[1].centroid, letters[4].centroid]
    kept = [g for i, g in enumerate(letters) if i not in (1, 4)]
    r = (letters[1].bounds[3] - letters[1].bounds[1]) / 2 * 0.98
    good = word(POTTA.letter, "good", 400, -870, 930, tilt=(-4, 3, -2, 4), track=6)
    game = word(POTTA.letter, "game", 400, 360, -20, tilt=(3, -3, 2, -4), track=6)
    # Steam coming off the pots
    for c, flip in ((pots[0], 1), (pots[1], -1)):
        for dx, tall in ((-90, 190), (10, 260), (110, 180)):
            x, y = c.x + dx, c.y + r + 10
            swirl = curve([(x, y), (x + 34 * flip, y + tall * 0.3), (x - 26 * flip, y + tall * 0.62), (x + 22 * flip, y + tall)], 34)
            st.add(swirl.buffer(12), ink)
            st.add(swirl, WHITE)
    st.thick(kept, ["#f23b2a", "#ff5a36", "#f23b2a", "#ff5a36"], ink, 24, (32, -44), shine=0.5)
    for c in pots:
        pot(st, c.x, c.y, r, ink)
    st.thick(good + game, "#ffc93a", ink, 18, (20, -26), shine=0.6)
    # Chopsticks reaching for the second pot
    x, y = pots[1].x, pots[1].y
    for a, b in (((x + 40, y + 30), (x + 520, y + 560)), ((x + 96, y - 10), (x + 590, y + 470))):
        stick = Polygon([(a[0] - 9, a[1] + 9), (a[0] + 9, a[1] - 9), (b[0] + 19, b[1] - 19), (b[0] - 19, b[1] + 19)]).buffer(6)
        st.add(stick.buffer(14), ink)
        st.add(stick, "#a4552c")
        st.add(stick & box(b[0] - 130, b[1] - 150, b[0] + 60, b[1] + 60), "#ffd23e")
    st.ribbon("Live on Roblox", 196, "#c22418", "#fff3d6", "#ffbe6b", x=-620, tall=250, size=184, pad=170)
    return st


def abalone():
    st = Sticker("abalone", "Abalone")
    r, gap = 205, 424
    rows = [("ABA", 760), ("LONE", 760 - gap * 0.866)]
    places = []
    for text, y in rows:
        for i, ch in enumerate(text):
            places.append((ch, (i - (len(text) - 1) / 2) * gap, y))
    # The board: a hexagon tray with the marbles in its cups
    tray = Polygon([(-1010, 576), (-740, 1060), (740, 1060), (1010, 576), (740, 92), (-740, 92)])
    st.add(soften(tray.buffer(46), 90, 0), "#8a5a2c")
    st.add(soften(tray.buffer(34), 84, 0), "#e2a95a")
    st.add(soften(tray, 60, 0), "#1f2a5c")
    st.add(soften(tray, 60, 0) - affinity.translate(soften(tray, 60, 0), 0, -26), "#141c42")
    st.add([ring(x, y, r + 26, r + 26, 12) for _, x, y in places], "#33428a")
    for n, (ch, x, y) in enumerate(places):
        black = n % 2 == 0
        ball = oval(x, y, r, r, 56)
        st.add(oval(x + 12, y - 22, r, r, 48), "#0d1330")
        st.add(ball, "#23252f" if black else "#f7f4ee")
        st.add(ball - oval(x - 26, y + 34, r * 1.02, r * 1.02, 56), "#0f1017" if black else "#cfcbd8")
        g = own(ch)[0]
        x0, y0, x1, y1 = g.bounds
        k = 0.29
        g = affinity.translate(affinity.scale(affinity.translate(g, -(x0 + x1) / 2, -(y0 + y1) / 2), k, k, origin=(0, 0)), x, y - 6)
        st.add(g, "#ffffff" if black else "#1f2a5c")
        st.add(affinity.rotate(oval(x - 84, y + 122, 66, 34, 28), 34), WHITE, f' fill-opacity="{0.62 if black else 1}"')
    st.ribbon("Play my evaluation", 78, "#2f55d4", "#ffffff", "#b3c5ff", tall=186, size=136)
    return st


PIXELS = {
    "A": ["0110", "1001", "1001", "1111", "1001", "1001"],
    "R": ["1110", "1001", "1001", "1110", "1010", "1001"],
    "C": ["0111", "1000", "1000", "1000", "1000", "0111"],
    "D": ["1110", "1001", "1001", "1001", "1001", "1110"],
    "E": ["1111", "1000", "1110", "1000", "1000", "1111"],
}


def arcade():
    st = Sticker("arcade", "Arcade")
    u = 78
    letters, pen = [], 0
    for ch in "ARCADE":
        cells = [box(pen + c * u, (5 - r) * u, pen + (c + 1) * u + 0.5, (6 - r) * u + 0.5) for r, row in enumerate(PIXELS[ch]) for c, on in enumerate(row) if on == "1"]
        letters.append(unary_union(cells))
        pen += 5.15 * u
    pen -= 1.15 * u
    letters = [affinity.translate(g, -pen / 2, 330 + (0, u / 2, 0, u / 2, 0, u / 2)[i]) for i, g in enumerate(letters)]
    ink = "#2a0f45"
    whole = unary_union(letters)
    edge = whole.buffer(26, join_style="mitre")
    st.add(unary_union([affinity.translate(edge, 0, -d) for d in range(0, 79, 26)]), "#8d2bd1")
    st.add(edge, ink)
    for i, g in enumerate(letters):
        st.add(g, ["#ff5fa8", "#ffd23e", "#42d3f5"][i % 3])
        st.add(g - affinity.translate(g, 0, -20), WHITE, ' fill-opacity="0.6"')
        st.add(g - affinity.translate(g, 0, 20), ink, ' fill-opacity="0.22"')
    # The control panel under it: joystick, three buttons
    deck = soften(box(-1060, 120, 1330, 262), 40, 0)
    st.layers.insert(0, (deck, "#5a2690", ""))
    st.layers.insert(0, (deck.buffer(24), ink, ""))
    x = 1130
    base = oval(x, 250, 170, 62, 40)
    shaft = Polygon([(x - 30, 250), (x + 30, 250), (x + 74, 640), (x + 22, 640)])
    ball = oval(x + 50, 720, 128, 128, 48)
    st.add(unary_union([base, shaft, ball]).buffer(24), ink)
    st.add(affinity.translate(base, 0, -40) | base, "#5a2690")
    st.add(base, "#7c3cbd")
    st.add(oval(x, 262, 62, 24, 28), ink)
    st.add(shaft, "#d9dee8")
    st.add(ball, "#ff3d4f")
    st.add(ball - oval(x + 34, 738, 130, 130, 48), "#c81f38")
    st.add(oval(x + 4, 768, 34, 25, 24), WHITE, ' fill-opacity="0.8"')
    for i, c in enumerate(("#ffd23e", "#42d3f5", "#ff5fa8")):
        bx = 330 + i * 190
        st.add(oval(bx, 176, 66, 40, 28), ink)
        st.add(oval(bx, 190, 52, 30, 28), c)
    st.ribbon("Three browser games", 118, "#ff4f9a", "#ffffff", "#ffc4de", x=60, tall=200, size=146)
    return st


def shortline():
    st = Sticker("shortline", "Shortline")
    ink = "#0c1f5c"
    letters = word(RACE.letter, "Shortline", 640, -60, 330, middle=True, track=4)
    letters = [affinity.skew(g, 0, 4.5, origin=(0, 330)) for g in letters]

    # The track runs along under the word and loops up past the end
    def rail(u):
        if u < 0.62:
            v = u / 0.62
            return (-1180 + v * 2130, 70 + v * 96 + math.sin(v * math.pi * 2) * 44)
        a = (u - 0.62) / 0.38 * math.pi * 1.62 - math.pi / 2
        return (950 + 400 * math.cos(a), 166 + 440 + 440 * math.sin(a))

    pts = [rail(i / 90) for i in range(91)]
    ties = []
    for i in range(2, 90, 3):
        (ax, ay), (bx, by) = pts[i - 1], pts[i + 1]
        d = math.hypot(bx - ax, by - ay)
        nx, ny = -(by - ay) / d, (bx - ax) / d
        x, y = pts[i]
        ties.append(line([(x + nx * 40, y + ny * 40), (x - nx * 40, y - ny * 40)], 18, "flat"))
    def off(s):
        out = []
        for i in range(91):
            (ax, ay), (bx, by) = pts[max(0, i - 1)], pts[min(90, i + 1)]
            d = math.hypot(bx - ax, by - ay)
            out.append((pts[i][0] - (by - ay) / d * s, pts[i][1] + (bx - ax) / d * s))
        return line(out, 20)
    rails = [off(26), off(-26)]
    st.add(unary_union(rails + ties).buffer(13), ink)
    st.add(ties, "#ffd23e")
    st.add(rails, "#ff4b3e")
    st.thick(letters, "#2f7bff", ink, 22, (-40, -34), shine=0.6)
    # The car, first up the hill
    cx, cy = -930, 182
    car = affinity.rotate(soften(box(cx - 190, cy - 30, cx + 170, cy + 96) | oval(cx + 150, cy + 30, 110, 62, 30) | box(cx - 190, cy + 60, cx - 120, cy + 190), 24, 14), 7, origin=(cx, cy))
    seat = affinity.rotate(soften(box(cx - 100, cy + 70, cx + 80, cy + 130), 20, 0), 7, origin=(cx, cy))
    wheels = [affinity.rotate(oval(cx + a, cy - 44, 36, 36, 24), 7, origin=(cx, cy)) for a in (-120, 100)]
    st.add(unary_union([car, *wheels]).buffer(20), ink)
    st.add(wheels, "#d9dee8")
    st.add(car, "#ffd23e")
    st.add(car - affinity.translate(car, 0, 24), "#e0a21c")
    st.add(affinity.rotate(soften(box(cx - 150, cy + 24, cx + 190, cy + 44), 8, 0), 7, origin=(cx, cy)) & car, "#ff4b3e")
    st.ribbon("Ride wait alerts", 26, "#ff4b3e", "#ffffff", "#ffc9c4", x=60, tall=220, size=162, pad=150)
    return st


if __name__ == "__main__":
    OVERLOCK = Face("Overlock-Black.ttf").letter
    SAIRA = Face("SairaStencilOne.ttf")
    CHERRY = Face("CherryBombOne.ttf")
    POTTA = Face("PottaOne.ttf")
    RACE = Face("RacingSansOne.ttf")
    OUT.mkdir(exist_ok=True)
    edges = {}
    for make in (name, dirk, hiips, pantry, hotpot, abalone, arcade, shortline):
        st = make()
        edges[st.name] = st.save()
    (OUT / "standees.json").write_text(json.dumps(edges, separators=(",", ":")))
