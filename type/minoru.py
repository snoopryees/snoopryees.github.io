"""Builds Minoru, the fat round lettering used for headings and for the name.

Named after the park in the middle of Richmond. Every letter is cut from a few overlapping
pieces (bars, ovals, bites) and then has its corners rubbed off, so it looks stuffed.

Writes
  minoru.woff2       the plain face, for buttons and small headings
  minoru-felt.woff2  a colour font: each letter carries its own shadow, outline and
                     stitches. The face of the letter is the text's own colour; the rest
                     is set here, because Chrome crashes on a page that recolours a font
                     with @font-palette-values once it has been refreshed a dozen times
  name.json          N A T H O G as cushions, for the 3D room

    pip install fonttools brotli shapely
    python type/minoru.py
"""

import json
from pathlib import Path

from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely import constrained_delaunay_triangles

from shapes import LineString, bar, box, dashes, dee, math, move, oval, polygons, ring, rings, soften, stitches, sweep, unary_union

HERE = Path(__file__).parent
CAP = 720
LOW = 545  # height of a, n, o
TALL = 770  # height of b, d, h
DEEP = -205  # foot of g, p, y
OVER = 10  # round letters poke out this far, or they look small
S = 196  # upright strokes
T = 164  # level strokes
t = 138  # level strokes when a letter has three of them
s = 184  # upright strokes, small letters

GLYPHS = {}


def glyph(ch, shape, left=30, right=30, out=46):
    GLYPHS[ch] = (soften(shape, out), left, right)


def dot(x, y, r=98):
    return oval(x, y, r, r, 20)


# Capitals ------------------------------------------------------------------------------

arch = ring(312, 408, 312, CAP - 408 + 4, S, T + 4) & box(0, 408, 624, 900)
glyph("A", arch | box(0, 0, S, 409) | box(624 - S, 0, 624, 409) | box(60, 150, 560, 150 + t))
glyph("B", dee(0, 330, 540, CAP, S, t - 8) | dee(0, 0, 575, 330 + t - 6, S, t - 4), 36, 24)
cee = ring(326, 360, 326, 360 + OVER, S + 2, T + 4)
glyph("C", cee - box(340, 262, 900, 458), 24, 18)
glyph("D", dee(0, 0, 616, CAP, S, T, 0.88), 36, 24)
glyph("E", box(0, 0, S, CAP) | box(0, CAP - t - 4, 480, CAP) | box(0, 298, 440, 298 + t - 6) | box(0, 0, 490, t + 4), 36, 18)
glyph("F", box(0, 0, S, CAP) | box(0, CAP - t - 10, 475, CAP) | box(0, 268, 430, 268 + t), 36, 10)
glyph("G", (cee - box(326, 200, 900, 474)) | (box(360, 236, 652, 236 + t + 6)) | (box(452, 60, 652, 300) & oval(326, 360, 326, 370)) | box(560, 170, 652, 320), 24, 28)
glyph("H", box(0, 0, S, CAP) | box(432, 0, 432 + S, CAP) | box(60, 280, 540, 280 + T - 4), 36, 36)
glyph("I", box(0, 0, S + 4, CAP), 36, 36)
glyph("J", box(262, 215, 262 + S, CAP) | (ring(220, 215, 220, 225, S, T) & box(-10, -100, 460, 216)), 16, 36)
glyph("K", box(0, 0, S, CAP) | (bar(130, 200, 420, CAP, 176) & box(90, 0, 800, CAP)) | (bar(490, 0, 230, 430, 176) & box(150, 0, 800, 430)), 36, 8)
glyph("L", box(0, 0, S, CAP) | box(0, 0, 465, T), 36, 10)
glyph("M", box(0, 0, S - 8, CAP) | box(620, 0, 620 + S - 8, CAP) | bar(404, 120, 118, CAP, 182) | bar(404, 120, 690, CAP, 182), 36, 36)
glyph("N", box(0, 0, S - 4, CAP) | box(448, 0, 448 + S - 4, CAP) | bar(524, 0, 116, CAP, 188), 36, 36)
glyph("O", ring(356, 360, 356, 360 + OVER, S + 4, T + 4), 24, 24)
glyph("P", box(0, 0, S, CAP) | dee(0, 246, 560, CAP, S, t + 6), 36, 14)
glyph("Q", ring(356, 360, 356, 360 + OVER, S + 4, T + 4) | bar(620, -40, 430, 250, 168), 24, 14)
glyph("R", box(0, 0, S, CAP) | dee(0, 262, 562, CAP, S, t + 2) | (bar(482, 0, 330, 330, 180) & box(170, 0, 800, 330)), 36, 14)
upper = ring(276, 517, 272, 213, S - 4, t + 2)
lower = ring(282, 207, 282, 217, S - 4, t + 2)
glyph("S", (upper & box(0, 300, 277, 800)) | (upper & box(276, 548, 800, 800)) | (lower & box(281, -20, 800, 424)) | (lower & box(-10, -20, 282, 172)) | box(270, 298, 290, 424), 22, 22)
glyph("T", box(0, CAP - T - 6, 570, CAP) | box(196, 0, 196 + S, CAP), 14, 14)
glyph("U", box(0, 280, S, CAP) | box(432, 280, 432 + S, CAP) | (ring(314, 290, 314, 300, S, T + 4) & box(-10, -20, 640, 291)), 34, 34)
glyph("V", bar(318, 0, 92, CAP, 182) | bar(318, 0, 544, CAP, 182), 6, 6)
glyph("W", bar(262, 0, 90, CAP, 172) | bar(262, 0, 462, CAP * 0.86, 160) | bar(662, 0, 462, CAP * 0.86, 160) | bar(662, 0, 834, CAP, 172), 6, 6)
glyph("X", bar(100, 0, 520, CAP, 186) | bar(520, 0, 100, CAP, 186), 6, 6)
glyph("Y", box(304 - S / 2, 0, 304 + S / 2, 330) | (bar(304, 230, 96, CAP, 180) & box(-50, 230, 700, CAP)) | (bar(304, 230, 512, CAP, 180) & box(-50, 230, 700, CAP)), 6, 6)
glyph("Z", box(20, CAP - T, 530, CAP) | box(0, 0, 545, T) | (bar(130, 60, 415, CAP - 60, 190) & box(0, 0, 545, CAP)), 20, 20)

# Small letters -------------------------------------------------------------------------

M = LOW / 2
bowl = ring(280, M, 280, M + OVER, s - 4, T - 10)
stem = box(376, 0, 376 + s, LOW)


def arched(width, height=LOW):
    """The top of an n, ending in a leg on the right."""
    r = width / 2
    hump = ring(r, height - r * 0.98, r, r * 0.98 + OVER, s, T - 4) & box(0, height - r * 0.98, width, height + 40)
    return hump | box(width - s, 0, width, height - r * 0.98 + 1)


glyph("a", bowl | stem, 24, 34)
glyph("b", move(bowl, 0) | box(0, 0, s, TALL), 34, 24)
glyph("c", ring(280, M, 280, M + OVER, s - 2, T - 10) - box(290, M - 64, 700, M + 64), 24, 12)
glyph("d", bowl | box(376, 0, 376 + s, TALL), 24, 34)
eye = ring(284, M, 284, M + OVER, s - 8, t - 8)
glyph("e", (eye - box(290, 124, 700, 212)) | (box(90, 210, 540, 316) & oval(284, M, 284, M + OVER)), 24, 20)
hook = ring(278, TALL - 220 + OVER, 226, 220, s, T - 8)
glyph("f", (hook & box(0, TALL - 220 + OVER, 278, 900)) | (hook & box(277, TALL - 130, 392, 900)) | box(52, 0, 52 + s, TALL - 219 + OVER) | box(-20, LOW - 128, 356, LOW), 16, 0)
tail = ring(280, 6, 264, 6 - DEEP, s, T - 14)
glyph("g", bowl | box(376, 0, 376 + s, LOW) | (tail & box(0, -400, 800, 8) - box(-50, -96, 170, 40)), 24, 34)
glyph("h", box(0, 0, s, TALL) | arched(556), 34, 34)
glyph("i", box(8, 0, 8 + s, LOW) | dot(92, 700), 28, 28, 40)
glyph("j", box(148, -10, 148 + s, LOW) | dot(232, 700) | (ring(120, -8, 196, -8 - DEEP, s, T - 14) & box(40, -400, 400, -7)), 0, 28, 40)
glyph("k", box(0, 0, s, TALL) | (bar(150, 150, 368, LOW, 170) & box(80, 0, 800, LOW)) | (bar(432, 0, 230, 340, 170) & box(130, 0, 800, 340)), 34, 6)
glyph("l", box(0, 0, s, TALL), 34, 34)
glyph("m", box(0, 0, s - 6, LOW) | arched(520) | move(arched(520), 336), 34, 34)
glyph("n", box(0, 0, s, LOW) | arched(556), 34, 34)
glyph("o", ring(294, M, 294, M + OVER, s + 2, T - 8), 24, 24)
glyph("p", bowl | box(0, DEEP, s, LOW), 34, 24)
glyph("q", bowl | box(376, DEEP, 376 + s, LOW), 24, 34)
glyph("r", box(0, 0, s, LOW) | (ring(270, LOW - 265, 270, 265 + OVER, s, T) & box(0, LOW - 265, 378, 700)), 34, 4)
su = ring(226, 387, 222, 168, s - 18, 116)
sl = ring(232, 156, 232, 166, s - 18, 116)
glyph("s", (su & box(0, 219, 227, 700)) | (su & box(226, 414, 700, 700)) | (sl & box(231, -40, 700, 322)) | (sl & box(-10, -40, 232, 130)) | box(222, 220, 236, 322), 18, 18, 40)
glyph("t", box(66, 200, 66 + s, 712) | (ring(284, 208, 218, 208 + OVER, s, T - 8) & box(0, -40, 392, 209)) | box(-10, LOW - 128, 372, LOW), 12, 8)
glyph("u", move(box(0, 0, s, LOW) | arched(556), 556, LOW, s=(-1, -1)), 34, 34)
glyph("v", bar(262, 0, 84, LOW, 172) | bar(262, 0, 440, LOW, 172), 4, 4)
glyph("w", bar(220, 0, 82, LOW, 160) | bar(220, 0, 382, LOW * 0.92, 146) | bar(544, 0, 382, LOW * 0.92, 146) | bar(544, 0, 682, LOW, 160), 4, 4)
glyph("x", bar(92, 0, 420, LOW, 176) | bar(420, 0, 92, LOW, 176), 4, 4)
glyph("y", (bar(262, 0, 84, LOW, 172) & box(-50, 0, 700, LOW)) | bar(182, DEEP, 440, LOW, 170), 4, 4)
glyph("z", box(12, LOW - t, 440, LOW) | box(0, 0, 452, t) | (bar(118, 50, 338, LOW - 50, 176) & box(0, 0, 452, LOW)), 18, 18)

# Figures -------------------------------------------------------------------------------

glyph("0", ring(312, 360, 312, 360 + OVER, S - 4, T), 24, 24)
glyph("1", box(150, 0, 150 + S, CAP) | (bar(8, 460, 246, CAP, 170) & box(0, 420, 240, CAP)), 8, 34)
two = ring(268, 478, 268, 252, S - 6, t + 10)
glyph("2", (two & box(-10, 560, 268, 800)) | (two & box(267, 440, 700, 800)) | (bar(110, 90, 440, 452, 184) & box(0, 0, 700, 452)) | box(0, 0, 535, T), 18, 18)
threeu = ring(262, 530, 262, 200, S - 6, t - 4)
threel = ring(270, 208, 280, 218, S - 6, t - 2)
glyph("3", (threeu & box(-20, 610, 262, 800)) | (threeu & box(261, 320, 700, 800)) | (threel & box(-20, -40, 270, 128)) | (threel & box(269, -40, 700, 428)) | box(170, 302, 330, 426), 16, 22)
glyph("4", box(330, 0, 330 + S - 4, CAP) | box(20, 128, 600, 128 + t + 4) | (bar(76, 190, 398, CAP, 176) & box(0, 128, 500, CAP)), 14, 10)
five = ring(270, 226, 284, 236, S - 6, t + 4)
glyph("5", (five & box(-30, -40, 271, 140)) | (five & box(270, -40, 700, 500)) | (box(30, 318, 290, 462)) | box(30, 330, 30 + S - 16, CAP) | box(30, CAP - t - 6, 505, CAP), 18, 22)
six = ring(288, 232, 288, 242, S - 4, t + 2)
glyph("6", six | (ring(330, 330, 330, 400, S - 4, T) & box(-10, 232, 331, 800)) | (ring(330, 330, 330, 400, S - 4, T) & box(330, 600, 520, 800)), 24, 22)
glyph("7", box(0, CAP - T, 540, CAP) | (bar(172, 0, 440, CAP, 188) & box(0, 0, 540, CAP)), 14, 10)
glyph("8", ring(286, 526, 258, 204, S - 8, t - 6) | ring(286, 206, 286, 216, S - 4, t - 4), 22, 22)
glyph("9", move(GLYPHS["6"][0], 576, CAP, s=(-1, -1)), 22, 24)

# Everything else -----------------------------------------------------------------------

glyph(".", dot(100, 88, 100), 24, 24, 30)
glyph(",", dot(100, 88, 100) | (bar(60, -120, 128, 70, 96) & box(-60, -110, 260, 80)), 24, 24, 26)
glyph(":", dot(100, 88, 100) | dot(100, 420, 100), 24, 24, 30)
glyph("!", box(12, 240, 12 + S, CAP) | dot(100, 88, 100), 30, 30, 30)
ask = ring(250, 496, 250, 234, S - 10, t + 4)
glyph("?", (ask & box(-10, 552, 250, 900)) | (ask & box(249, 200, 700, 900)) | box(170, 228, 170 + S - 14, 396) | dot(252, 88, 100), 16, 16, 30)
glyph("'", box(0, 470, 140, CAP + 20), 24, 24, 30)
quote = dot(84, CAP - 84, 90) | (bar(48, CAP - 260, 112, CAP - 90, 88) & box(-60, CAP - 250, 260, CAP - 80))
glyph("’", quote, 20, 20, 26)
glyph("“", move(quote, 168, CAP * 2 - 250, turn=180) | move(quote, 378, CAP * 2 - 250, turn=180), 20, 20, 26)
glyph("”", quote | move(quote, 210), 20, 20, 26)
glyph("-", box(0, 214, 280, 214 + t + 6), 30, 30)
glyph("–", box(0, 214, 440, 214 + t + 6), 30, 30)
glyph("+", box(0, 290, 460, 290 + t) | box(165, 125, 165 + t, 585), 24, 24)
glyph("/", bar(80, -60, 330, CAP + 40, 130), 4, 4, 36)
glyph("(", ring(360, 330, 360, 480, 142, 120) & box(-10, -160, 236, 820), 26, 4, 30)
glyph(")", move(GLYPHS["("][0], 236, 0, s=(-1, 1)), 4, 26, 36)
little = ring(170, 540, 170, 188, 112, 102)
glyph("%", little | move(little, 500, -360) | bar(210, 0, 630, CAP, 118), 20, 20, 30)
glyph("é", GLYPHS["e"][0] | bar(236, 600, 350, 768, 130), 24, 20, 34)
at = ring(400, 300, 400, 400, 112, 104) - box(520, -140, 900, 128)
glyph("@", at | (box(688, 100, 800, 330)) | ring(392, 300, 172, 184, 104, 92) | box(460, 116, 564, 484) | (ring(626, 214, 166, 116, 104, 84) & box(460, 90, 800, 214)), 22, 22, 26)
glyph("&", ring(262, 548, 214, 182, S - 24, t - 8) | (ring(262, 204, 262, 214, S - 14, t + 2) - box(300, 210, 700, 460)) | (bar(560, 0, 176, 520, 164) & box(0, 0, 700, 500)) | (bar(440, 120, 560, 330, 140) & box(380, 150, 700, 330)), 22, 6, 36)

SPACE = 230
PAIRS = {"AT": -46, "TA": -46, "AV": -30, "LT": -60, "LY": -50, "Ta": -60, "To": -60, "Te": -60, "Tr": -36, "Ty": -30, "P.": -80, "r.": -50, "y.": -60, "Yo": -46, "Ya": -46, "Pa": -14, "ry": 4, "rt": 6, "tt": -4, "ov": -8, "va": -10, "11": -20, "17": -20, "ca": -4}

# The colour font -----------------------------------------------------------------------

EDGE = 34  # outline round each letter
DROP = (52, -52)  # which way the side of the letter shows
WHITE = 0xFFFF  # the text's own colour


def layers(shape, ch):
    body = shape.buffer(EDGE, quad_segs=6)
    face = shape
    # Dots are buttons, so they get holes
    sewn = stitches(shape, 34, 40, 34, 13)
    return [("side", sweep(body, *DROP), 0), ("edge", body, 0), ("face", face, WHITE), ("sewn", sewn, 1)]


# Fonts ---------------------------------------------------------------------------------


def draw(shape, dx=0, curves=True):
    """A TrueType outline. Corners are few and soft, so each point can pull on a curve."""
    pen = TTGlyphPen(None)
    for pts in rings(shape.simplify(0.7) if curves else shape):
        pts = [(round(x + dx), round(y)) for x, y in pts]
        pts = [p for i, p in enumerate(pts) if p != pts[i - 1]]
        if len(pts) < 3:
            continue
        if curves:
            pen.qCurveTo(*pts, None)
        else:
            pen.moveTo(pts[0])
            for p in pts[1:]:
                pen.lineTo(p)
        pen.closePath()
    return pen.glyph()


def name_of(ch):
    return f"uni{ord(ch):04X}"


def build(path, family, color=False):
    order = [".notdef", "space"]
    cmap = {32: "space", 0xA0: "space"}
    blank = TTGlyphPen(None).glyph()
    glyf = {".notdef": blank, "space": blank}
    metrics = {".notdef": (500, 0), "space": (SPACE, 0)}
    colr = {}
    for ch, (shape, left, right) in GLYPHS.items():
        x0, _, x1, _ = shape.bounds
        dx = left + (EDGE - 26 if color else 0) - x0
        wide = round(x1 - x0 + left + right + (2 * EDGE - 48 if color else 0))
        n = name_of(ch)
        order.append(n)
        cmap[ord(ch)] = n
        glyf[n] = draw(shape, dx)
        metrics[n] = (wide, 0)
        if color:
            colr[n] = []
            for tag, part, paint in layers(shape, ch):
                g = f"{n}.{tag}"
                order.append(g)
                glyf[g] = draw(part, dx, curves=tag != "sewn")
                metrics[g] = (wide, 0)
                colr[n].append((g, paint))
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    table = fb.font["glyf"]
    fb.setupHorizontalMetrics({g: (w, table[g].xMin if table[g].numberOfContours else 0) for g, (w, _) in metrics.items()})
    fb.setupHorizontalHeader(ascent=820, descent=-240)
    fb.setupNameTable({"familyName": family, "styleName": "Regular", "copyright": "Nathan Hong, 2026"})
    fb.setupOS2(sTypoAscender=820, sTypoDescender=-240, sTypoLineGap=0, usWinAscent=900, usWinDescent=300, sxHeight=LOW, sCapHeight=CAP, usWeightClass=800, fsSelection=0x40 | 0x80)
    fb.setupPost()
    pairs = "\n".join(f"  pos {name_of(a)} {name_of(b)} {v};" for (a, b), v in ((tuple(k), v) for k, v in PAIRS.items()))
    fb.addOpenTypeFeatures(f"languagesystem DFLT dflt;\nlanguagesystem latn dflt;\nfeature kern {{\n{pairs}\n}} kern;")
    if color:
        fb.font["COLR"] = buildCOLR(colr, version=0)
        # The outline and the side, then the thread
        fb.font["CPAL"] = buildCPAL([[(0x0B / 255, 0x0A / 255, 0x26 / 255, 1.0), (0x3F / 255, 0x52 / 255, 0x10 / 255, 1.0)]])
    fb.font.flavor = "woff2"
    fb.save(path)
    print(path.name, path.stat().st_size, "bytes,", len(GLYPHS), "characters")


# Cushions ------------------------------------------------------------------------------


def cushion(shape, depth=125, steps=(0, 14, 34, 62, 88)):
    """One half of a stuffed letter: rings of points stepping in from the seam, each step
    higher than the last. The room mirrors it for the back."""
    # Cloth can't be sewn into a sharp inside corner, so ease those
    shape = shape.buffer(20, quad_segs=6).buffer(-20, quad_segs=6).simplify(1.0)
    levels = [shape] + [shape.buffer(-d, quad_segs=3).simplify(1.2) for d in steps[1:]]
    top = steps[-1]
    points, index, faces = [], {}, []

    def rise(d):
        return depth * (1 - (1 - min(1, d / top)) ** 2.4) ** (1 / 2.4)

    def corner(p, k):
        key = (round(p[0]), round(p[1]), k)
        if key not in index:
            index[key] = len(points)
            points.append([key[0], key[1], round(rise(steps[k]))])
        return index[key]

    for k, level in enumerate(levels):
        inner = levels[k + 1] if k + 1 < len(levels) else None
        band = level - inner if inner is not None else level
        inside = {(round(x), round(y)) for r in rings(inner) for x, y in r} if inner is not None else set()
        for piece in polygons(band):
            for tri in constrained_delaunay_triangles(piece).geoms:
                pts = list(tri.exterior.coords)[:3]
                if not tri.exterior.is_ccw:
                    pts.reverse()
                ids = [corner(p, k + 1 if (round(p[0]), round(p[1])) in inside else k) for p in pts]
                if len(set(ids)) == 3:
                    faces.append(ids)
    seam = [[[round(x), round(y)] for x, y in r] for r in rings(shape)]
    sewn = [[[round(a[0]), round(a[1])], [round(b[0]), round(b[1])], round(rise(46))] for a, b in dashes(shape, 46, 46, 36)]
    return {"width": round(shape.bounds[2] - shape.bounds[0]), "points": points, "faces": faces, "seam": seam, "stitches": sewn}


if __name__ == "__main__":
    build(HERE / "minoru.woff2", "Minoru")
    build(HERE / "minoru-felt.woff2", "Minoru Felt", color=True)
    letters = {}
    for ch in "NATHOG":
        shape = GLYPHS[ch][0]
        letters[ch] = cushion(move(shape, -shape.bounds[0]))
    out = HERE / "name.json"
    out.write_text(json.dumps({"cap": CAP, "letters": letters}, separators=(",", ":")))
    print(out.name, out.stat().st_size, "bytes", {k: (len(v["points"]), len(v["faces"])) for k, v in letters.items()})
