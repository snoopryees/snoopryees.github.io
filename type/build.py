"""Builds No. 3 Road, the lettering on every sign on the site.

Each letter is one solid block with a few cuts in it. All the cuts are the same
thickness however wide the letter gets, so a name can be stretched to fill its sign
the way strip-mall signs are, without the counters ballooning.

Two axes:
  wdth  50 to 400   how wide the blocks are; the cuts never change thickness
  CUTS   0 to 100   0 is the uncut bar, 100 is letters

Writes no3road.woff2 for the page and letters.json for the 3D town, which stands the
same outlines up as buildings.

    pip install fonttools brotli
    python type/build.py
"""

import json
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.models import VariationModel

HERE = Path(__file__).parent
CAP = 1000  # cap height is the whole em, so a line of signage has no hidden space
CUT = 58  # thickness of every cut
GAP = 84  # space between letters, a little wider than a cut so words hold together
LAP = 20  # how far uncut blocks run into each other

WDTH = (50, 100, 400)


class Block:
    """A rectangle walked clockwise from bottom left, with cuts let into its edges.

    Every method takes sizes for the finished letter; `c` runs 0 to 1 and closes them.
    """

    def __init__(self, width, c):
        self.w, self.c = width, c
        self.left, self.top, self.right, self.bottom = [], [], [], []
        self.corner = {
            "bl": [(0, 0)],
            "tl": [(0, CAP)],
            "tr": [(width, CAP)],
            "br": [(width, 0)],
        }
        self.holes = []

    # Straight cuts, in from one edge -------------------------------------------------
    def from_top(self, at, depth):
        x, d, h = at * self.w, depth * self.c, CUT / 2
        self.top.append([(x - h, CAP), (x - h, CAP - d), (x + h, CAP - d), (x + h, CAP)])
        return self

    def from_bottom(self, at, height):
        x, d, h = at * self.w, height * self.c, CUT / 2
        self.bottom.append([(x + h, 0), (x + h, d), (x - h, d), (x - h, 0)])
        return self

    def from_right(self, y, depth):
        d, h = depth * self.w * self.c, CUT / 2
        self.right.append([(self.w, y + h), (self.w - d, y + h), (self.w - d, y - h), (self.w, y - h)])
        return self

    def from_left(self, y, depth):
        d, h = depth * self.w * self.c, CUT / 2
        self.left.append([(0, y - h), (d, y - h), (d, y + h), (0, y + h)])
        return self

    # Wedges --------------------------------------------------------------------------
    def wedge_top(self, at, half, depth):
        x, half, d = at * self.w, half * self.c, depth * self.c
        self.top.append([(x - half, CAP), (x, CAP - d), (x + half, CAP)])
        return self

    def wedge_bottom(self, at, half, height):
        x, half, d = at * self.w, half * self.c, height * self.c
        self.bottom.append([(x + half, 0), (x, d), (x - half, 0)])
        return self

    def wedge_right(self, y, half, depth):
        half, d = half * self.c, depth * self.c
        self.right.append([(self.w, y + half), (self.w - d, y), (self.w, y - half)])
        return self

    def wedge_left(self, y, half, depth):
        half, d = half * self.c, depth * self.c
        self.left.append([(0, y - half), (d, y), (0, y + half)])
        return self

    # C: a mouth in the right edge that opens into an upright cut ------------------------
    def mouth(self, y, height, at=0.5, low=265, high=735):
        x, c, h = at * self.w, self.c, CUT / 2
        up, down = y + height / 2, y - height / 2

        def shut(v):
            return y + (v - y) * c

        self.right.append(
            [
                (self.w, shut(up)),
                (x + h, shut(up)),
                (x + h, shut(high)),
                (x - h, shut(high)),
                (x - h, shut(low)),
                (x + h, shut(low)),
                (x + h, shut(down)),
                (self.w, shut(down)),
            ]
        )
        return self

    # G: the mouth sits high, and the cut turns right at its foot to leave a crossbar ----
    def crossbar(self, top=745, lip=600, low=255, reach=0.77, at=0.47):
        x, c, h, w = at * self.w, self.c, CUT / 2, self.w
        mid = (top + lip) / 2

        def shut(v):
            return mid + (v - mid) * c

        arm = x + h + (reach * w - x - h) * c
        self.right.append(
            [
                (w, shut(top)),
                (x - h, shut(top)),
                (x - h, shut(low)),
                (arm, shut(low)),
                (arm, shut(low + CUT)),
                (x + h, shut(low + CUT)),
                (x + h, shut(lip)),
                (w, shut(lip)),
            ]
        )
        return self

    # Corners ---------------------------------------------------------------------------
    def chamfer(self, size, *corners):
        s, w = size * self.c, self.w
        shapes = {
            "bl": [(s, 0), (0, s)],
            "tl": [(0, CAP - s), (s, CAP)],
            "tr": [(w - s, CAP), (w, CAP - s)],
            "br": [(w, s), (w - s, 0)],
        }
        for name in corners:
            self.corner[name] = shapes[name]
        return self

    def drop(self, name, at, y, lean=0.0):
        """Take a whole corner away, as in L, T, F and 7. `lean` slopes the inner side."""
        c, w = self.c, self.w
        if name == "tr":
            x = w - (w - at * w) * c
            level = CAP - (CAP - y) * c
            self.corner[name] = [(x, CAP), (x, level), (w, level)]
        if name == "br":
            x = w - (w - at * w) * c
            self.corner[name] = [(w, y * c), (x, y * c), (x, 0)]
        if name == "bl":
            x, foot = at * w * c, (at - lean) * w * c
            self.corner[name] = [(foot, 0), (x, y * c), (0, y * c)]
        if name == "tl":
            x = at * w * c
            level = CAP - (CAP - y) * c
            self.corner[name] = [(0, level), (x, level), (x, CAP)]
        return self

    # Counters --------------------------------------------------------------------------
    def slot(self, at, low, high):
        """An upright counter."""
        x, h, mid = at * self.w, CUT / 2, (low + high) / 2
        half = (high - low) / 2 * self.c
        self.holes.append([(x - h, mid - half), (x + h, mid - half), (x + h, mid + half), (x - h, mid + half)])
        return self

    def bar(self, y, start, end):
        """A flat counter."""
        h, mid = CUT / 2, (start + end) / 2 * self.w
        half = (end - start) / 2 * self.w * self.c
        self.holes.append([(mid - half, y - h), (mid + half, y - h), (mid + half, y + h), (mid - half, y + h)])
        return self

    def outline(self):
        path = list(self.corner["bl"])
        for cut in sorted(self.left, key=lambda p: p[0][1]):
            path += cut
        path += self.corner["tl"]
        for cut in sorted(self.top, key=lambda p: p[0][0]):
            path += cut
        path += self.corner["tr"]
        for cut in sorted(self.right, key=lambda p: -p[0][1]):
            path += cut
        path += self.corner["br"]
        for cut in sorted(self.bottom, key=lambda p: -p[0][0]):
            path += cut
        return [path] + self.holes


# Every letter: its width at wdth 100, then its cuts.
LETTERS = {
    "A": (650, lambda b: b.chamfer(190, "tl", "tr").from_bottom(0.5, 255).slot(0.5, 440, 700)),
    "B": (620, lambda b: b.chamfer(100, "tr", "br").wedge_right(505, 70, 70).bar(705, 0.36, 0.68).bar(300, 0.36, 0.68)),
    "C": (630, lambda b: b.chamfer(150, "tl", "tr", "bl", "br").mouth(500, 190)),
    "D": (640, lambda b: b.chamfer(190, "tr", "br").slot(0.48, 250, 750)),
    "E": (560, lambda b: b.from_right(662, 0.6).from_right(338, 0.6)),
    "F": (540, lambda b: b.from_right(662, 0.56).drop("br", 0.56, 338)),
    "G": (680, lambda b: b.chamfer(150, "tl", "tr", "bl", "br").crossbar()),
    "H": (650, lambda b: b.from_top(0.5, 400).from_bottom(0.5, 400)),
    "I": (300, lambda b: b),
    "J": (540, lambda b: b.chamfer(150, "bl", "br").drop("tl", 0.44, 380)),
    "K": (650, lambda b: b.from_top(0.46, 390).from_bottom(0.46, 390).wedge_right(500, 210, 210)),
    "L": (520, lambda b: b.drop("tr", 0.54, 330)),
    "M": (860, lambda b: b.from_bottom(0.32, 650).from_bottom(0.68, 650).wedge_top(0.5, 120, 210)),
    "N": (690, lambda b: b.from_bottom(0.35, 650).from_top(0.65, 650)),
    "O": (660, lambda b: b.chamfer(150, "tl", "tr", "bl", "br").slot(0.5, 265, 735)),
    "P": (600, lambda b: b.chamfer(150, "tr").bar(665, 0.38, 0.7).drop("br", 0.54, 338)),
    "Q": (660, lambda b: b.chamfer(150, "tl", "tr", "bl").slot(0.5, 265, 735).from_bottom(0.76, 200)),
    "R": (640, lambda b: b.chamfer(150, "tr").bar(690, 0.36, 0.68).from_bottom(0.5, 370).wedge_right(420, 80, 80)),
    "S": (600, lambda b: b.chamfer(110, "tl", "br").from_right(662, 0.6).from_left(338, 0.6)),
    "T": (600, lambda b: b.drop("bl", 0.27, 662).drop("br", 0.73, 662)),
    "U": (640, lambda b: b.chamfer(150, "bl", "br").from_top(0.5, 710)),
    "V": (650, lambda b: b.chamfer(260, "bl", "br").from_top(0.5, 640)),
    "W": (880, lambda b: b.from_top(0.32, 650).from_top(0.68, 650).wedge_bottom(0.5, 120, 210)),
    "X": (650, lambda b: b.wedge_top(0.5, 130, 330).wedge_bottom(0.5, 130, 330).wedge_left(500, 130, 130).wedge_right(500, 130, 130)),
    "Y": (650, lambda b: b.from_top(0.5, 430).drop("bl", 0.27, 400).drop("br", 0.73, 400)),
    "Z": (600, lambda b: b.from_left(662, 0.6).from_right(338, 0.6)),
    "zero": (620, lambda b: b.chamfer(150, "tl", "tr", "bl", "br").slot(0.5, 200, 800)),
    "one": (400, lambda b: b.drop("bl", 0.36, 662)),
    "two": (600, lambda b: b.chamfer(130, "tr").from_left(662, 0.6).from_right(338, 0.6)),
    "three": (600, lambda b: b.chamfer(110, "tr", "br").wedge_right(500, 70, 70).from_left(662, 0.58).from_left(338, 0.58)),
    "four": (640, lambda b: b.from_top(0.46, 440).drop("bl", 0.5, 300)),
    "five": (600, lambda b: b.chamfer(130, "br").from_right(662, 0.6).from_left(338, 0.6)),
    "six": (610, lambda b: b.chamfer(130, "tl", "bl", "br").from_right(662, 0.6).bar(320, 0.36, 0.66)),
    "seven": (580, lambda b: b.drop("bl", 0.44, 662, lean=0.16)),
    "eight": (610, lambda b: b.chamfer(110, "tl", "tr", "bl", "br").wedge_left(500, 60, 60).wedge_right(500, 60, 60).bar(695, 0.34, 0.66).bar(305, 0.34, 0.66)),
    "nine": (610, lambda b: b.chamfer(130, "tl", "tr", "br").from_left(338, 0.6).bar(680, 0.34, 0.64)),
}


def boxes(*rects):
    """Punctuation: plain rectangles as (x0, y0, x1, y1) with x as a share of the width."""

    def make(width, c):
        return [[(x0 * width, y0), (x0 * width, y1), (x1 * width, y1), (x1 * width, y0)] for x0, y0, x1, y1 in rects]

    return make


MARKS = {
    "period": (230, boxes((0, 0, 1, 230))),
    "comma": (230, lambda w, c: [[(0, 0), (0, 230), (w, 230), (w, 0), (w - 110, -150), (w - 230, -150)]]),
    "hyphen": (340, boxes((0, 420, 1, 580))),
    "quotesingle": (170, boxes((0, 640, 1, 1000))),
    "quoteright": (170, boxes((0, 640, 1, 1000))),
    "colon": (230, boxes((0, 120, 1, 350), (0, 650, 1, 880))),
    "exclam": (260, boxes((0, 0, 1, 230), (0, 290, 1, 1000))),
    "slash": (420, lambda w, c: [[(0, 0), (w - 190, 1000), (w, 1000), (190, 0)]]),
    "plus": (520, lambda w, c: [[(0, 410), (0, 590), (w / 2 - 90, 590), (w / 2 - 90, 850), (w / 2 + 90, 850), (w / 2 + 90, 590), (w, 590), (w, 410), (w / 2 + 90, 410), (w / 2 + 90, 150), (w / 2 - 90, 150), (w / 2 - 90, 410)]]),
}

CHARS = {
    "zero": "0", "one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9",
    "period": ".", "comma": ",", "hyphen": "-", "quotesingle": "'", "quoteright": "\u2019", "colon": ":", "exclam": "!", "slash": "/", "plus": "+",
}
SPACE = 300
MARK_FLEX = 0.35  # punctuation stretches less than letters do


def draw(name, wdth, c):
    """Contours and advance for one glyph at one point in the design space."""
    if name in LETTERS:
        base, cuts = LETTERS[name]
        width = base * wdth / 100
        contours = cuts(Block(width, c)).outline()
        advance = width + GAP
        # Uncut, neighbouring blocks overlap by a hair so no seam shows between them.
        side = GAP / 2 * c - LAP * (1 - c)
        stretch = (advance - 2 * side) / width
        contours = [[(side + x * stretch, y) for x, y in path] for path in contours]
    else:
        base, make = MARKS[name]
        width = base * (1 + (wdth / 100 - 1) * MARK_FLEX)
        advance = width + GAP
        contours = [[(GAP / 2 + x, y) for x, y in path] for path in make(width, c)]
    return [[(round(x), round(y)) for x, y in path] for path in contours], round(advance)


def build_font():
    lo, mid, hi = WDTH
    masters = [(mid, 1), (lo, 1), (hi, 1), (mid, 0), (lo, 0), (hi, 0)]
    where = {lo: -1.0, mid: 0.0, hi: 1.0}
    locations = []
    for wdth, c in masters:
        spot = {}
        if where[wdth]:
            spot["wdth"] = where[wdth]
        if c == 0:
            spot["CUTS"] = -1.0
        locations.append(spot)
    model = VariationModel(locations, axisOrder=["wdth", "CUTS"])

    names = [".notdef", "space"] + list(LETTERS) + list(MARKS)
    glyphs, metrics, variations = {}, {}, {}
    empty = TTGlyphPen(None).glyph()
    glyphs[".notdef"], metrics[".notdef"] = empty, (500, 0)
    glyphs["space"], metrics["space"] = TTGlyphPen(None).glyph(), (SPACE, 0)

    for name in list(LETTERS) + list(MARKS):
        drawn = [draw(name, *m) for m in masters]
        pen = TTGlyphPen(None)
        for path in drawn[0][0]:
            pen.moveTo(path[0])
            for point in path[1:]:
                pen.lineTo(point)
            pen.closePath()
        glyphs[name] = pen.glyph(dropImpliedOnCurves=False)
        left = min(x for path in drawn[0][0] for x, _ in path)
        metrics[name] = (drawn[0][1], left)

        # Outline points, then the four phantom points that carry the advance width.
        def flat(master):
            contours, advance = master
            return [p for path in contours for p in path] + [(0, 0), (advance, 0), (0, 0), (0, 0)]

        points = [flat(m) for m in drawn]
        assert len({len(p) for p in points}) == 1, name
        xs = [[p[0] for p in m] for m in points]
        ys = [[p[1] for p in m] for m in points]
        columns = [model.getDeltas([xs[m][i] for m in range(len(masters))]) for i in range(len(points[0]))]
        rows = [model.getDeltas([ys[m][i] for m in range(len(masters))]) for i in range(len(points[0]))]
        tuples = []
        for s, support in enumerate(model.supports):
            if not support:
                continue
            deltas = [(round(columns[i][s]), round(rows[i][s])) for i in range(len(points[0]))]
            if any(d != (0, 0) for d in deltas):
                tuples.append(TupleVariation(support, deltas))
        variations[name] = tuples

    cmap = {ord(" "): "space"}
    for name in LETTERS:
        if len(name) == 1:
            cmap[ord(name)] = name
            cmap[ord(name.lower())] = name
    for name, char in CHARS.items():
        cmap[ord(char)] = name

    fb = FontBuilder(CAP, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=CAP, descent=0, lineGap=0)
    family = "No3 Road"
    fb.setupNameTable(
        {
            "familyName": family,
            "styleName": "Regular",
            "uniqueFontIdentifier": "No3Road-1.0",
            "fullName": family,
            "psName": "No3Road-Regular",
            "version": "Version 1.0",
        }
    )
    fb.setupOS2(sTypoAscender=CAP, sTypoDescender=0, sTypoLineGap=0, usWinAscent=CAP, usWinDescent=160, sCapHeight=CAP, sxHeight=CAP, fsSelection=0x40 | 0x80, version=4)
    fb.setupPost()
    fb.setupFvar([("wdth", *WDTH, "Width"), ("CUTS", 0, 100, 100, "Cuts")], [])
    fb.setupGvar(variations)
    fb.font["head"].flags |= 1 << 3
    fb.font.flavor = "woff2"
    out = HERE / "no3road.woff2"
    fb.save(out)
    return out


def build_letters():
    """The same outlines for the town. Every x is a + b * width, so two samples fix it."""
    data = {"cap": CAP, "gap": GAP, "space": SPACE, "glyphs": {}}
    for name, (base, _) in {**LETTERS, "period": MARKS["period"]}.items():
        narrow, _ = draw(name, 100, 1)
        wide, _ = draw(name, 200, 1)
        paths = []
        for a, b in zip(narrow, wide):
            path = []
            for (x0, y), (x1, _) in zip(a, b):
                slope = (x1 - x0) / base
                path.append([round(x0 - GAP / 2 - slope * base, 1), round(slope, 4), y])
            paths.append(path)
        glyph = data["glyphs"][CHARS.get(name, name)] = {"width": base, "paths": paths}
        if name in MARKS:
            glyph["flex"] = MARK_FLEX
    out = HERE / "letters.json"
    out.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    return out


if __name__ == "__main__":
    for path in (build_font(), build_letters()):
        print(f"{path.name}: {path.stat().st_size:,} bytes")
