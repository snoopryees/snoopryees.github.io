"""Shape tools shared by the lettering (minoru.py) and the sticker logos (logos.py).

Everything is a shapely polygon in font units, 1000 to the em, y up. Letters are made the
way you'd cut them out of felt: overlap a few plain pieces, take bites out, then soften
every corner.
"""

import math

from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.geometry import box as _box
from shapely.ops import unary_union

ROUND = 32  # sides to a full circle


def box(x0, y0, x1, y1):
    return _box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))


def oval(cx, cy, rx, ry, n=ROUND):
    # The outline is later read as a smooth curve touching the middle of each side, so the
    # corners sit just outside the true oval.
    k = 1 / math.cos(math.pi / n)
    return Polygon([(cx + math.cos(2 * math.pi * (i + 0.5) / n) * rx * k, cy + math.sin(2 * math.pi * (i + 0.5) / n) * ry * k) for i in range(n)])


def ring(cx, cy, rx, ry, wx, wy=None):
    """An oval band, wx thick at the sides and wy thick at top and bottom."""
    wy = wx if wy is None else wy
    return oval(cx, cy, rx, ry) - oval(cx, cy, rx - wx, ry - wy)


def bar(x0, y0, x1, y1, w):
    """A leaning stroke whose ends are cut level. w is its true thickness."""
    dx, dy = x1 - x0, y1 - y0
    h = w / 2 * math.hypot(dx, dy) / abs(dy)
    return Polygon([(x0 - h, y0), (x0 + h, y0), (x1 + h, y1), (x1 - h, y1)])


def dee(x0, y0, x1, y1, wx, wy, long=1.08):
    """A D: straight on the left, round on the right, hollow. `long` is how far the round goes."""

    def solid(a, b, c, d):
        ry = (d - b) / 2
        rx = min(ry * long, c - a)
        return box(a, b, c - rx, d) | (oval(c - rx, b + ry, rx, ry) & box(c - rx - 1, b, c + rx, d))

    return solid(x0, y0, x1, y1) - solid(x0 + wx, y0 + wy, x1 - wx, y1 - wy)


def soften(shape, out=46, into=15, q=6):
    """Round the corners: `out` for the ones that stick out, `into` for the nooks."""
    if into:
        shape = shape.buffer(into, quad_segs=q).buffer(-into, quad_segs=q)
    if out:
        shape = shape.buffer(-out, quad_segs=q).buffer(out, quad_segs=q)
    return shape


def polygons(shape):
    if shape.is_empty:
        return []
    if isinstance(shape, Polygon):
        return [shape]
    if isinstance(shape, MultiPolygon):
        return list(shape.geoms)
    return [g for g in shape.geoms if isinstance(g, Polygon)]


def rings(shape):
    """Every outline as a list of points, outsides clockwise and holes the other way."""
    out = []
    for p in polygons(shape):
        ext = list(p.exterior.coords)[:-1]
        out.append(ext if not p.exterior.is_ccw else ext[::-1])
        for hole in p.interiors:
            pts = list(hole.coords)[:-1]
            out.append(pts if hole.is_ccw else pts[::-1])
    return out


def sweep(shape, dx, dy):
    """The shape dragged in a straight line: what a thick letter's side looks like."""
    parts = [shape, affinity.translate(shape, dx, dy)]
    for pts in rings(shape):
        for a, b in zip(pts, pts[1:] + pts[:1]):
            quad = Polygon([a, b, (b[0] + dx, b[1] + dy), (a[0] + dx, a[1] + dy)])
            if quad.area > 1e-6:
                parts.append(quad if quad.is_valid else quad.buffer(0))
    return unary_union(parts)


def dashes(shape, inset, dash, gap):
    """Where a running stitch round the inside of a shape would go: a list of (from, to)."""
    out = []
    for p in polygons(shape.buffer(-inset, quad_segs=6)):
        for line in [p.exterior, *p.interiors]:
            line = LineString(line.coords)
            count = max(3, round(line.length / (dash + gap)))
            step = line.length / count
            for i in range(count):
                a = line.interpolate((i + 0.5) * step - dash / 2)
                b = line.interpolate((i + 0.5) * step + dash / 2)
                out.append(((a.x, a.y), (b.x, b.y)))
    return out


def stitches(shape, inset, dash, gap, thick):
    sewn = dashes(shape, inset, dash, gap)
    return unary_union([LineString(s).buffer(thick / 2, cap_style="square") for s in sewn]) if sewn else Polygon()


def move(shape, dx=0, dy=0, s=1, turn=0, about=(0, 0)):
    if s != 1:
        sx, sy = s if isinstance(s, tuple) else (s, s)
        shape = affinity.scale(shape, sx, sy, origin=(0, 0))
    if turn:
        shape = affinity.rotate(shape, turn, origin=about)
    return affinity.translate(shape, dx, dy)


__all__ = ["LineString", "MultiPolygon", "Point", "Polygon", "affinity", "bar", "box", "dashes", "dee", "math", "move", "oval", "polygons", "ring", "rings", "soften", "stitches", "sweep", "unary_union"]
