"""Weaves the page's cloths. usage: python weave.py [name ...]
Everything is drawn at 4x CSS size, lit in linear light, halved to 2x and saved as WebP.
All noise comes from the FFT, so it wraps and the tiles have no seam."""
import io, os, sys, zlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = "c:/Users/Nate/Documents/BCIT/4537/snoopryees.github.io/cloth"
os.makedirs(OUT, exist_ok=True)
S = 2  # supersampling over the file
TAU = 2 * np.pi


def rng(seed):
    return np.random.default_rng(zlib.crc32(str(seed).encode()))


def blur(a, sx, sy=None):
    sy = sx if sy is None else sy
    h, w = a.shape
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None, :]
    g = np.exp(-2 * np.pi ** 2 * ((fx * sx) ** 2 + (fy * sy) ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * g, s=a.shape)


def noise(h, w, sx, sy=None, seed=0):
    a = blur(rng((seed, h, w)).standard_normal((h, w)), sx, sy)
    a -= a.mean()
    return (a / a.std()).astype(np.float32)


def uneven(h, w, seed, amount):
    # Soft patches, with the very slowest waves taken out so no tile has one dark blob to repeat
    a = blur(rng(seed).standard_normal((h, w)), w / 22) - blur(rng(seed).standard_normal((h, w)), w / 9)
    return 1 + amount * a / a.std()


def lin(c):
    c = np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def step(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def relight(height, amb=0.45, spec=0.0, shine=12, ao=0.0, ao_r=6):
    """Key light from the upper left. A flat patch comes out as 1."""
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    L = np.array([-0.55, -0.62, 0.56]); L /= np.linalg.norm(L)
    d = np.clip(n @ L, 0, None)
    shade = (amb + (1 - amb) * d / L[2])
    if ao:
        shade *= 1 - ao * np.clip((blur(height, ao_r) - height) / (height.std() + 1e-6), 0, 1.5)
    half = L + [0, 0, 1]; half /= np.linalg.norm(half)
    gloss = spec * np.clip(n @ half, 0, None) ** shine if spec else 0
    return shade.astype(np.float32), gloss


def fibres(img, n, length, seed, angle=None, spread=np.pi, curl=0.5, alpha=0.6, gain=(0.8, 1.25), add=0.0, wide=1):
    """Short hairs lying on the cloth: each takes the colour under its root, a bit lighter or darker."""
    h, w = img.shape[:2]
    r = rng(seed)
    x, y = r.uniform(0, w, n), r.uniform(0, h, n)
    a = r.uniform(0, TAU, n) if angle is None else angle + r.normal(0, spread, n)
    ln = r.uniform(*length, n)
    col = img[y.astype(int), x.astype(int)] * r.uniform(*gain, n)[:, None] + add * r.uniform(0, 1, n)[:, None]
    bend = r.normal(0, curl, n)
    steps = int(length[1] * 1.6) + 2
    for k in range(steps):
        t = k / (steps - 1)
        ang = a + bend * (t - 0.5)
        px = ((x + np.cos(ang) * ln * t).astype(int)) % w
        py = ((y + np.sin(ang) * ln * t).astype(int)) % h
        al = (alpha * np.sin(np.pi * (0.12 + 0.76 * t)))
        for o in range(wide):
            qx, qy = (px + o * (np.abs(np.sin(ang)) > 0.7)) % w, (py + o * (np.abs(np.sin(ang)) <= 0.7)) % h
            img[qy, qx] = img[qy, qx] * (1 - al) + col * al
    return img


def halve(a):
    h, w = a.shape[:2]
    return a.reshape(h // S, S, w // S, S, -1).mean((1, 3))


def save(name, rgb, kb, alpha=None, hi=92):
    im = Image.fromarray((srgb(halve(rgb)) * 255 + 0.5).astype(np.uint8), "RGB")
    if alpha is not None:
        im.putalpha(Image.fromarray((np.clip(halve(alpha[..., None])[..., 0], 0, 1) * 255 + 0.5).astype(np.uint8)))
    lo, best = 20, None
    while lo <= hi:
        q = (lo + hi) // 2
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=q, method=6, alpha_quality=80)
        if buf.tell() <= kb * 1024:
            best, lo = (q, buf.getvalue()), q + 1
        else:
            hi = q - 1
    if best is None:
        raise SystemExit(f"{name}: too big even at q20 ({buf.tell()})")
    open(f"{OUT}/{name}.webp", "wb").write(best[1])
    print(f"{name}.webp {im.width}x{im.height} file, {im.width // 2}x{im.height // 2} css, q{best[0]}, {len(best[1]) / 1024:.1f} KB")


# ---------------------------------------------------------------- weaving
def weave(w, h, pitch, over, seed, fill=1.08, wander=0.16, vary=0.11, slub=0.09, depth=None, round_=None):
    """Warp (down) and weft (across) threads, pitch in supersampled pixels. over[j, i] is True where the warp
    is on top. Returns which thread shows at each pixel, the height, and per-thread coordinates."""
    nx, ny = w // pitch, h // pitch
    ky, kx = over.shape
    assert nx * pitch == w and ny * pitch == h and nx % kx == 0 and ny % ky == 0
    sign = np.where(np.tile(over, (ny // ky, nx // kx)), 1.0, -1.0)
    depth = pitch * 0.2 if depth is None else depth
    round_ = pitch * 0.42 if round_ is None else round_
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) + 0.5
    xx = x + wander * pitch * noise(h, w, pitch * 0.7, pitch * 5, (seed, "wx"))
    yy = y + wander * pitch * noise(h, w, pitch * 5, pitch * 0.7, (seed, "wy"))
    i = np.floor(xx / pitch).astype(int) % nx
    j = np.floor(yy / pitch).astype(int) % ny
    u = (xx / pitch % 1) * 2 - 1
    v = (yy / pitch % 1) * 2 - 1
    r = rng((seed, "thick"))
    wide_x = fill * (1 + vary * r.standard_normal(nx)[i] + slub * noise(h, w, pitch * 0.5, pitch * 7, (seed, "sx")))
    wide_y = fill * (1 + vary * r.standard_normal(ny)[j] + slub * noise(h, w, pitch * 7, pitch * 0.5, (seed, "sy")))
    across_x = np.sqrt(np.clip(1 - (u / wide_x) ** 2, 0, 1))
    across_y = np.sqrt(np.clip(1 - (v / wide_y) ** 2, 0, 1))

    def along(t, k, fixed, warp):
        t = t / pitch - 0.5
        k0 = np.floor(t).astype(int)
        f = t - k0
        f = f * f * (3 - 2 * f)
        a, b = (sign[k0 % k, fixed], sign[(k0 + 1) % k, fixed]) if warp else (sign[fixed, k0 % k], sign[fixed, (k0 + 1) % k])
        return a + (b - a) * f

    z1 = np.where(across_x > 0, depth * along(yy, ny, i, True) + round_ * across_x, -depth - round_)
    z2 = np.where(across_y > 0, -depth * along(xx, nx, j, False) + round_ * across_y, -depth - round_)
    warp = z1 >= z2
    height = blur(np.maximum(z1, z2), 0.8).astype(np.float32)
    return dict(warp=warp, height=height, i=i, j=j, u=np.where(warp, u, v), along=np.where(warp, yy, xx),
                gap=np.maximum(across_x, across_y) <= 0)


def yarn(g, w, h, pitch, seed, streak=0.07, twist=0.06, tint=0.04):
    """Brightness along each thread: fibre streaks, the twist of the ply and a shade of its own."""
    warp = g["warp"]
    f = np.where(warp, noise(h, w, 0.9, pitch * 1.4, (seed, "fa")), noise(h, w, pitch * 1.4, 0.9, (seed, "fb")))
    ply = np.sin(TAU * (g["u"] * 0.45 + g["along"] / (pitch * 1.25)) + 1.7 * noise(h, w, pitch, pitch, (seed, "tw")))
    r = rng((seed, "tint"))
    own = np.where(warp, r.standard_normal(w // pitch)[g["i"]], r.standard_normal(h // pitch)[g["j"]])
    return (1 + streak * f + twist * ply + tint * own).astype(np.float32)


PLAIN = np.array([[1, 0], [0, 1]], bool)


# ---------------------------------------------------------------- the cloths
def dirk():
    w = h = 160 * 2 * S
    pitch = 8 * 2 * S
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) + 0.5
    xx = x + 1.3 * noise(h, w, 9, 60, "cw")
    i = np.floor(xx / pitch).astype(int) % (w // pitch)
    u = (xx / pitch % 1) * 2 - 1
    wide = 0.86 + 0.02 * rng("cr").standard_normal(w // pitch)[i] + 0.025 * noise(h, w, 6, 30, "cv")
    rib = np.clip(1 - np.abs(u / wide) ** 2.4, 0, 1) ** 0.55
    clump = noise(h, w, 1.6, 3.2, "cc")
    height = rib * 9 + 0.7 * clump * (0.4 + rib) + 0.35 * noise(h, w, 0.9, 1.4, "cf")
    shade, gloss = relight(height.astype(np.float32), amb=0.62, spec=0.16, shine=4)
    ground = step(0.0, 0.35, rib)[..., None]
    base = lin("#101015") * (1 - ground) + lin("#22222a") * ground
    col = base * (shade * (1 + 0.09 * clump) * uneven(h, w, "du", 0.035))[..., None] + (lin("#3a3a46") * (gloss * rib)[..., None])
    # the backing weave shows in the furrows
    col *= 1 + (0.16 * np.sin(TAU * y / 8) * (1 - ground[..., 0]))[..., None]
    col = col.astype(np.float32)
    # pile: tufts leaning down the rib, then a few long strays
    fibres(col, 26000, (4, 9), "p1", angle=np.pi / 2, spread=0.55, alpha=0.6, gain=(0.62, 1.5))
    fibres(col, 2600, (5, 11), "p2", alpha=0.35, gain=(0.9, 1.5), add=0.008)
    col = np.minimum(col, lin("#34343f"))
    save("dirk", col, 34)


def gingham():
    w = h = 168 * 2 * S
    pitch = 4 * S
    g = weave(w, h, pitch, PLAIN, "gin", fill=1.12)
    check = 14  # threads in one check, 28px
    green_warp = (g["i"] // check) % 2 == 0
    green_weft = (g["j"] // check) % 2 == 0
    green = np.where(g["warp"], green_warp, green_weft)
    under = np.where(g["warp"], green_weft, green_warp)
    share = (0.83 * green + 0.17 * under).astype(np.float32)[..., None]
    col = lin("#eeece2") * (1 - share) + lin("#1f7a45") * share
    shade, gloss = relight(g["height"], amb=0.66, ao=0.1, ao_r=3)
    col = col * (shade * yarn(g, w, h, pitch, "gin", 0.06, 0.05, 0.035) * uneven(h, w, "gu", 0.018))[..., None]
    col[g["gap"]] *= 0.72
    fibres(col, 2600, (6, 18), "gf", alpha=0.3, gain=(0.85, 1.2), add=0.02)
    save("pantry", col.astype(np.float32), 38)


def mesh_ground(w, h, seed):
    """Birdseye polyester: fine knit ribs round a staggered grid of little holes."""
    dx, dy = 10 * S, 8 * S  # a hole every 5px, rows 4px apart and offset
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) + 0.5
    x = x + 0.7 * noise(h, w, 10, 30, (seed, "x"))
    y = y + 0.7 * noise(h, w, 30, 10, (seed, "y"))
    row = np.floor(y / dy)
    ox = (x + (row % 2) * dx / 2) % dx - dx / 2
    oy = y % dy - dy / 2
    d = np.hypot(ox / 1.15, oy)
    size = 1 + 0.07 * noise(h, w, 8, 8, (seed, "s"))
    hole = 1 - step(2.6 * size, 4.6 * size, d)
    lip = np.exp(-((d - 6.2) / 2.2) ** 2)
    # knit loops between the holes: small slanted courses, mirrored down each wale
    wale = x / (dx / 4)
    lean = np.where(np.floor(wale) % 2 == 0, 1, -1)
    loop = np.sin(TAU * (y / (dy / 3) + lean * (wale % 1) * 0.8)) * np.sin(np.pi * (wale % 1)) ** 0.5
    height = 1.1 * loop + 1.5 * lip - 4.5 * hole + 0.35 * noise(h, w, 1.0, 1.0, (seed, "n"))
    return height.astype(np.float32), hole


def hiips():
    w = h = 160 * 2 * S
    height, hole = mesh_ground(w, h, "hm")
    shade, gloss = relight(height, amb=0.82, spec=0.1, shine=14)
    col = lin("#fd891f") * (shade * (1 + 0.022 * noise(h, w, 1.2, 4, "hn")) * uneven(h, w, "hu", 0.016))[..., None]
    col = col + lin("#ffd9a8") * (gloss * (1 - hole))[..., None] * 0.5
    col = col * (1 - hole[..., None] * (1 - lin("#d6741a") / lin("#fd891f")))
    fibres(col, 1800, (5, 14), "hf", alpha=0.3, gain=(0.9, 1.15), add=0.03)
    col = np.clip(col, lin("#d6741a"), lin("#ffab55"))
    save("hiips", col.astype(np.float32), 34)


def hiips_tape():
    w, h = 240 * 2 * S, 72 * 2 * S
    k = 2 * S  # supersampled pixels per CSS px
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) + 0.5
    top, bot, s0, s1 = 3 * k, 68 * k, 17 * k, 54 * k
    edge = 0.8 * noise(h, w, 4, 1, "te")
    silver = step(s0 - 1, s0 + 1, y) * (1 - step(s1 - 1, s1 + 1, y))
    tape = step(top - 1, top + 1, y + edge) * (1 - step(bot - 1, bot + 1, y + edge))
    # border webbing: a tight diagonal weave with a corded lip at the outer edge
    g = weave(w, h, 4 * S, np.array([[1, 1, 0, 0], [0, 1, 1, 0], [0, 0, 1, 1], [1, 0, 0, 1]], bool), "tw", fill=1.15)
    lipy = np.exp(-((y - top - 2.2 * k) / (1.6 * k)) ** 2) + np.exp(-((y - bot + 2.2 * k) / (1.6 * k)) ** 2)
    stitch_rows = [8.6 * k, 62.4 * k]
    pucker = sum(np.exp(-((y - r) / (1.5 * k)) ** 2) for r in stitch_rows)
    bh = g["height"] * 0.8 + 5 * lipy - 3.0 * pucker
    shade, gloss = relight(bh.astype(np.float32), amb=0.68, spec=0.12, shine=16)
    border = lin("#cdea1c") * (shade * yarn(g, w, h, 4 * S, "tw", 0.05, 0.05, 0.03))[..., None] + gloss[..., None] * 0.1
    # silver: glass beads over an embossed diamond lattice
    p = 12 * k
    a, b = (x + y - s0) / p, (x - y + s0) / p
    da = np.abs(a - np.round(a)) * p / np.sqrt(2)
    db = np.abs(b - np.round(b)) * p / np.sqrt(2)
    groove = np.maximum(np.exp(-(da / (0.75 * k)) ** 2), np.exp(-(db / (0.75 * k)) ** 2))
    seam = np.exp(-((y - s0 - 1.2 * k) / (0.8 * k)) ** 2) + np.exp(-((y - s1 + 1.2 * k) / (0.8 * k)) ** 2)
    bead = noise(h, w, 1.1, 1.1, "tb")
    sh = (-3.2 * groove - 2.5 * seam + 0.55 * bead).astype(np.float32)
    ss, sg = relight(sh, amb=0.55, spec=0.35, shine=10)
    t = (y - s0) / (s1 - s0)
    sheen = 1 + 0.2 * np.exp(-((t - 0.3) / 0.2) ** 2) - 0.1 * step(0.55, 1.0, t) + 0.06 * noise(h, w, 60, 8, "ts")
    metal = lin("#b6bcc1") * ((1 - 0.2 * groove) * ss * sheen * (1 + 0.11 * noise(h, w, 0.8, 0.8, "tn")))[..., None] + (sg * 0.35)[..., None]
    spark = np.clip(noise(h, w, 1.3, 1.3, "sp") - 2.0, 0, None)
    metal = metal + (spark * 0.45)[..., None]
    col = np.where(silver[..., None] > 0.5, metal, border)
    # stitches: a shadow, then a rounded thread dipping into a hole at each end
    period, long_ = 6 * k, 4.6 * k
    for row in stitch_rows:
        for off, is_shadow in ((1.0 * k, True), (0, False)):
            px = (x - off) % period - period / 2
            py = y - row - off + 0.35 * noise(h, w, 14, 2, "sj")
            tx = np.clip(np.abs(px) / (long_ / 2), 0, 1)
            rad = 1.05 * k * np.sqrt(np.clip(1 - tx ** 4, 0, 1)) + 0.05
            d = np.hypot(np.clip(np.abs(px) - long_ / 2 + 0.6 * k, 0, None), py)
            cover = np.clip(rad - d + 0.5, 0, 1) * (np.abs(px) < long_ / 2 + 0.3 * k)
            if is_shadow:
                col = col * (1 - 0.5 * cover)[..., None]
            else:
                round_ = np.sqrt(np.clip(1 - (d / rad) ** 2, 0, 1))
                lit = 0.72 + 0.34 * round_ - 0.18 * (py / rad) - 0.3 * tx ** 3 + 0.07 * np.sin(TAU * (px + py * 1.6) / (1.3 * k))
                thread = lin("#f2ffa6") * lit[..., None]
                col = col * (1 - cover[..., None]) + thread * cover[..., None]
    # alpha: the tape, plus the shadow it throws on the mesh
    soft = blur((tape > 0.5).astype(np.float32), 1.5 * k)
    cast = np.roll(soft, int(1.8 * k), axis=0) * 0.34 * (y > h / 2)
    alpha = np.clip(tape + cast * (1 - tape), 0, 1)
    col = np.where(tape[..., None] > 0.02, col, lin("#3a1c02"))
    save("hiips-tape", col.astype(np.float32), 38, alpha=alpha)


def wrapped(size, draw):
    """A mask drawn with PIL, repeated at the eight neighbours so shapes run off one side onto the other."""
    im = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(im)
    for ox in (-size, 0, size):
        for oy in (-size, 0, size):
            draw(d, ox, oy)
    return np.array(im, np.float32) / 255


def bez(p0, p1, p2, p3, n=40):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2, p3 = map(np.array, (p0, p1, p2, p3))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3


def stroke(d, pts, widths):
    for (x, y), r in zip(pts, widths):
        d.ellipse([x - r, y - r, x + r, y + r], fill=255)


def hotpot():
    tile = 216
    w = h = tile * 2 * S
    k = 2 * S
    cell = tile / 3

    def motif(d, cx, cy, kind):
        def P(x, y):
            return ((cx + x * 1.16) * k, (cy + y * 1.16) * k)

        def line(a, b, c, e, r, taper=True):
            pts = bez(P(*a), P(*b), P(*c), P(*e), 90)
            t = np.linspace(0, 1, len(pts))
            stroke(d, pts, 1.12 * r * k * (0.45 + 0.75 * np.sin(np.pi * (0.08 + 0.84 * t)) if taper else np.ones_like(t)))

        if kind == 0:  # a bowl from the side: rim, round belly, foot, a band
            line((-23, -5), (-8, -5), (8, -5), (23, -5), 2.4, False)
            belly = [P(-21, -1)]
            belly += list(map(tuple, bez(P(-21, -1), P(-19, 13), P(-10, 18), P(0, 18))))
            belly += list(map(tuple, bez(P(0, 18), P(10, 18), P(19, 13), P(21, -1))))
            d.polygon(belly, fill=255)
            d.line([tuple(p) for p in bez(P(-18, 5), P(-6, 8.5), P(6, 8.5), P(18, 5))], fill=0, width=int(2.6 * k))
            d.polygon([P(-9, 17), P(9, 17), P(11, 23), P(-11, 23)], fill=255)
        elif kind == 1:  # a pair of chopsticks, thick at the top, tips nearly meeting
            for top, tip in (((-22, -17), (19, 20)), ((-12, -24), (23, 17))):
                a, b = np.array(P(*top)), np.array(P(*tip))
                t = np.linspace(0, 1, 200)[:, None]
                stroke(d, a + (b - a) * t, (2.9 - 1.7 * t[:, 0]) * k)
                for q in (0.1, 0.17):  # two painted bands near the top
                    m = a + (b - a) * q
                    nrm = np.array([-(b - a)[1], (b - a)[0]]) / np.linalg.norm(b - a) * 4 * k
                    d.line([tuple(m - nrm), tuple(m + nrm)], fill=0, width=int(1.7 * k))
        else:  # three curls of steam
            for ox, oy, tall, r in ((-13, 3, 36, 2.5), (1, -3, 44, 2.9), (15, 5, 32, 2.4)):
                base, half = oy + tall / 2, tall / 2
                line((ox, base), (ox - 10, base - half * 0.45), (ox + 3, base - half * 0.65), (ox, base - half), r)
                line((ox, base - half), (ox - 3, base - half * 1.35), (ox + 10, base - half * 1.55), (ox + 1, base - tall), r)

    def draw(d, ox, oy):
        for i in range(3):
            for j in range(3):
                motif(d, ox / k + (i + 0.5) * cell, oy / k + (j + 0.5) * cell, (i - j) % 3)

    design = wrapped(w, draw)
    pitch = 3 * S
    n = w // pitch
    # The damask is woven, not printed: inside a motif the weave turns to a satin whose long floats catch the light
    cover = design.reshape(n, pitch, n, pitch).mean((1, 3)).astype(np.float32)
    on = cover > 0.5
    jj, ii = np.mgrid[0:n, 0:n]
    plain = (ii + jj) % 2 == 0
    satin = (ii * 2 + jj) % 6 == 0  # a float over five, then one tie
    over = np.where(on, ~satin, plain)
    g = weave(w, h, pitch, over, "hp", fill=1.14, wander=0.12, slub=0.15, vary=0.12)
    inside = on[g["j"], g["i"]]
    dyed = np.clip(0.75 * cover[g["j"], g["i"]] + 0.25 * design, 0, 1)[..., None]
    col = lin("#c4282f") * (1 - dyed) + lin("#a3161f") * dyed
    col = np.where((inside & ~g["warp"])[..., None], col * 1.1, col)
    shade, gloss = relight(g["height"], amb=0.72, spec=0.0, ao=0.07, ao_r=3)
    slubs = 1 + 0.035 * np.where(g["warp"], noise(h, w, 2, 30, "ha"), noise(h, w, 30, 2, "hb"))
    col = col * (shade * yarn(g, w, h, pitch, "hp", 0.055, 0.04, 0.03) * slubs * uneven(h, w, "hpu", 0.016))[..., None]
    col[g["gap"]] *= 0.75
    fibres(col, 3200, (6, 18), "hpf", alpha=0.28, gain=(0.85, 1.18))
    # white text must keep 4.5:1, so no pixel may be brighter than this
    lum = col @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    col *= np.minimum(1, 0.162 / np.maximum(lum, 1e-4))[..., None]
    save("hotpot", col.astype(np.float32), 40)


def abalone():
    tw, th = 152, 264  # 152 x sqrt(3) is 263.3: near enough, and whole threads
    w, h = tw * 2 * S, th * 2 * S
    pitch = 4 * S
    g = weave(w, h, pitch, PLAIN, "ab", fill=1.14, wander=0.13, slub=0.1)

    # the bed's pattern (duvet() in cycles/scene.py), one repeat of 1 x sqrt(3) cells
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) + 0.5
    px, py = x / w, y / h * 1.7320508
    s = np.array([1.0, 1.7320508]); hs = s / 2
    p = np.stack([px, py], -1)
    a = p - np.floor(p / s + 0.5) * s
    b = p - hs - np.floor((p - hs) / s + 0.5) * s
    c = np.where(((a ** 2).sum(-1) < (b ** 2).sum(-1))[..., None], a, b)
    ang = np.arctan2(c[..., 1], c[..., 0])
    turn = ang - np.floor(ang / 1.0471976 + 0.5) * 1.0471976
    r = np.hypot(c[..., 0], c[..., 1])
    away = r * np.cos(turn)
    seam = away * 0.57735 - np.abs(r * np.sin(turn))
    wob = 0.5 + 0.19 * noise(h, w, w * 0.07, w * 0.07, "wob")
    nib = 0.5 + 0.17 * noise(h, w, w * 0.018, w * 0.018, "nib")
    ww = 2.0 / w * 16
    line = np.abs((away * 16 + (wob - 0.5) * 0.9) % 1 - 0.5) * 2
    ink = 1 - step(0.52 - ww, 0.52 + ww, line + (nib - 0.5) * 0.5)
    ink *= step(0.01, 0.018, seam + (nib - 0.5) * 0.04)
    ink *= step(0.1, 0.11, away) * (1 - step(0.488, 0.498, away))
    # printed on the threads: mostly one dose per crossing, with a little of the true edge left in
    n_x, n_y = w // pitch, h // pitch
    dose = ink.reshape(n_y, pitch, n_x, pitch).mean((1, 3))
    stepped = dose[g["j"], g["i"]]
    ink = blur(0.65 * stepped + 0.35 * ink, 0.9)
    ink = np.clip((ink - 0.5) * 1.35 + 0.5, 0, 1)
    # dye takes unevenly, and sits thinner in the dips of the weave
    take = np.clip(ink * (1 + 0.05 * noise(h, w, 2.5, 2.5, "tk")), 0, 1)[..., None]
    navy = lin("#27336e") + (lin("#1c2456") - lin("#27336e")) * np.clip(0.5 + 0.35 * noise(h, w, 14, 14, "nv"), 0, 1)[..., None]
    col = lin("#f1f0f4") * (1 - take) + navy * take
    shade, _ = relight(g["height"], amb=0.74, ao=0.05, ao_r=3)
    # a duvet is never flat: very shallow creases
    crease = blur(noise(h, w, 30, 30, "cr"), 6) * 7
    fold, _ = relight(crease.astype(np.float32), amb=0.93)
    col = col * (shade * fold * yarn(g, w, h, pitch, "ab", 0.035, 0.028, 0.018))[..., None]
    col[g["gap"]] *= 0.82
    fibres(col, 1800, (5, 14), "abf", alpha=0.3, gain=(0.85, 1.15), add=0.02)
    save("abalone", col.astype(np.float32), 44)


def arcade():
    tile = 300
    w = h = tile * 2 * S
    k = 2 * S
    C = {"pink": 1, "yellow": 2, "mint": 3, "blue": 4}
    ids = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(ids)

    def around(fn):
        for ox in (-tile, 0, tile):
            for oy in (-tile, 0, tile):
                fn(lambda x, y: ((x + ox) * k, (y + oy) * k))

    def squiggle(x, y, deg, col, long_=58, amp=8):
        t = np.linspace(-0.5, 0.5, 160)
        u, v = t * long_, amp * np.sin(t * TAU * 1.75)
        c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))

        def go(P):
            for a, b in zip(u, v):
                X, Y = P(x + a * c - b * s, y + a * s + b * c)
                d.ellipse([X - 4.4 * k, Y - 4.4 * k, X + 4.4 * k, Y + 4.4 * k], fill=C[col])
        around(go)

    def star(x, y, r, deg, col):
        pts = [(x + np.cos(np.radians(deg + i * 36)) * (r if i % 2 == 0 else r * 0.46), y + np.sin(np.radians(deg + i * 36)) * (r if i % 2 == 0 else r * 0.46)) for i in range(10)]
        around(lambda P: d.polygon([P(*q) for q in pts], fill=C[col]))

    def planet(x, y, r, deg, col, ring):
        c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
        arc = [(x + np.cos(t) * r * 1.85 * c - np.sin(t) * r * 0.55 * s, y + np.cos(t) * r * 1.85 * s + np.sin(t) * r * 0.55 * c) for t in np.linspace(0, TAU, 90)]

        def go(P):
            d.line([P(*q) for q in arc], fill=C[ring], width=int(5.4 * k), joint="curve")
            d.ellipse([*P(x - r, y - r), *P(x + r, y + r)], fill=C[col])
            d.line([P(*q) for q in arc[:46]], fill=0, width=int(9.4 * k), joint="curve")  # the ring passes in front
            d.line([P(*q) for q in arc[:46]], fill=C[ring], width=int(5.4 * k), joint="curve")
        around(go)

    def triangle(x, y, r, deg, col):
        pts = [(x + np.cos(np.radians(deg + i * 120)) * r, y + np.sin(np.radians(deg + i * 120)) * r) for i in range(3)]
        around(lambda P: d.line([P(*q) for q in pts + pts[:2]], fill=C[col], width=int(6.6 * k), joint="curve"))

    def dot(x, y, r, col):
        around(lambda P: d.ellipse([*P(x - r * 1.2, y - r * 1.2), *P(x + r * 1.2, y + r * 1.2)], fill=C[col]))

    planet(64, 62, 19, -22, "yellow", "pink")
    planet(214, 196, 15, 24, "mint", "blue")
    squiggle(160, 38, 14, "mint")
    squiggle(44, 176, 74, "pink")
    squiggle(146, 148, -38, "blue", 66, 9)
    squiggle(268, 112, 100, "yellow", 52, 7)
    squiggle(120, 266, -8, "yellow")
    star(252, 40, 20, -96, "pink")
    star(96, 214, 17, -72, "mint")
    star(196, 100, 12, -110, "yellow")
    star(22, 272, 13, -80, "blue")
    triangle(110, 110, 17, 12, "blue")
    triangle(216, 270, 19, -48, "pink")
    triangle(292, 208, 15, 70, "mint")
    triangle(22, 120, 13, -15, "yellow")
    for x, y, r, col in [(120, 26, 5.5, "pink"), (208, 48, 4, "blue"), (294, 66, 6, "mint"), (170, 84, 4.5, "pink"), (74, 130, 4, "mint"), (232, 142, 6, "pink"),
                         (178, 236, 5, "yellow"), (60, 242, 4.5, "pink"), (162, 292, 4, "mint"), (262, 238, 4, "yellow"), (102, 168, 5, "yellow"), (284, 10, 4, "yellow"), (176, 190, 4, "pink")]:
        dot(x, y, r, col)
    ids = np.array(ids)

    pal = np.array([lin("#2a1356"), lin("#ff8fc3"), lin("#ffcf3f"), lin("#46e0b0"), lin("#4b8bff")])
    r = rng("tufts")
    n = 76  # loops across, even so the offset rows meet
    pitch = w / n
    height = np.full((h, w), -6.0, np.float32)
    col = np.tile(lin("#0e0524"), (h, w, 1))
    reach = int(pitch * 1.05) + 1
    gy, gx = np.mgrid[-reach:reach + 1, -reach:reach + 1].astype(np.float32)
    ply = noise(h, w, 1.1, 1.1, "ply")
    for jj in range(n):
        for ii in range(n):
            cx = (ii + 0.5 + 0.5 * (jj % 2) + r.normal(0, 0.09)) * pitch
            cy = (jj + 0.5 + r.normal(0, 0.09)) * pitch
            kind = ids[int(cy) % h, int(cx) % w]
            base = pal[kind] if kind else lin("#1d0c3e") + (lin("#321a63") - lin("#1d0c3e")) * r.uniform(0, 1)
            base = base * (1 + r.normal(0, 0.07 if kind else 0.12))
            a = r.normal(0.55, 0.65)  # which way this loop lies
            ca, sa = np.cos(a), np.sin(a)
            dx, dy = gx - (cx - int(cx)), gy - (cy - int(cy))
            u, v = dx * ca + dy * sa, -dx * sa + dy * ca
            q = (u / (pitch * 0.8)) ** 2 + (v / (pitch * 0.54)) ** 2
            dome = np.sqrt(np.clip(1 - q, 0, 1))
            # a loop: two legs with the bend between them, and the ply twisting round
            slot = np.exp(-((v / 1.3) ** 2 + (np.clip(np.abs(u) - pitch * 0.22, 0, None) / 1.5) ** 2))
            twist = np.sin((u * 1.25 + v * 0.8) * 1.15)
            z = dome ** 0.75 * (5.6 + r.normal(0, 0.6)) - 1.8 * slot + 0.9 * twist * dome
            ys = (np.arange(-reach, reach + 1) + int(cy)) % h
            xs = (np.arange(-reach, reach + 1) + int(cx)) % w
            at = np.ix_(ys, xs)
            old = height[at]
            win = (q < 1) & (z > old)
            height[at] = np.where(win, z, old)
            col[at] = np.where(win[..., None], base * (1 + 0.15 * twist)[..., None] * (0.6 + 0.4 * dome)[..., None], col[at])
    height = height + 0.35 * ply.astype(np.float32)
    shade, _ = relight(blur(height, 0.8).astype(np.float32), amb=0.6, ao=0.13, ao_r=5)
    col = col * (shade * (1 + 0.07 * ply) * uneven(h, w, "au", 0.04))[..., None]
    fibres(col, 8000, (4, 10), "af", alpha=0.4, gain=(0.7, 1.45), add=0.008)
    save("arcade", col.astype(np.float32), 45)


def shortline():
    w = h = 144 * 2 * S
    pitch = 3 * S
    twill = np.array([[(i - j) % 3 != 0 for i in range(3)] for j in range(3)], bool)
    g = weave(w, h, pitch, twill, "sl", fill=1.16, wander=0.13, slub=0.11, depth=pitch * 0.22, round_=pitch * 0.5)
    white_warp = (g["i"] % 6) >= 4  # 9px stripe: four blue threads, two white
    col = np.where(g["warp"][..., None], np.where(white_warp[..., None], lin("#edeae0"), lin("#1f55d6")),
                   np.where(white_warp[..., None], lin("#e4e3de"), lin("#86a0e4")))  # white weft, stained by its neighbours
    shade, _ = relight(g["height"], amb=0.62, ao=0.1, ao_r=3)
    col = col * (shade * yarn(g, w, h, pitch, "sl", 0.07, 0.07, 0.05) * uneven(h, w, "slu", 0.02))[..., None]
    col[g["gap"]] *= 0.7
    fibres(col, 3000, (6, 16), "slf", alpha=0.3, gain=(0.85, 1.2), add=0.015)
    save("shortline", col.astype(np.float32), 44)


def grey(name, v, mean, sd, kb):
    """A near-white layer to multiply over a colour: set its average and spread in sRGB."""
    s = srgb(halve(v[..., None])[..., 0])
    s = np.clip(mean / 255 + (s - s.mean()) / s.std() * sd / 255, 0, 1)
    l = np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)
    save(name, np.repeat(np.repeat(np.repeat(l[..., None], 3, 2), S, 0), S, 1).astype(np.float32), kb)


def plain():
    w = h = 180 * 2 * S
    pitch = 4 * S
    g = weave(w, h, pitch, PLAIN, "pl", fill=1.1, wander=0.18, slub=0.13)
    shade, _ = relight(g["height"], amb=0.66, ao=0.08, ao_r=3)
    v = 0.6 * shade * yarn(g, w, h, pitch, "pl", 0.07, 0.05, 0.04) * uneven(h, w, "plu", 0.014)
    v[g["gap"]] *= 0.78
    v = np.repeat(v[..., None], 3, 2).astype(np.float32)
    fibres(v, 2400, (6, 18), "plf", alpha=0.3, gain=(0.85, 1.25))
    grey("plain", v[..., 0], 237, 10, 25)


def felt():
    w = h = 180 * 2 * S
    base = 0.6 * (1 + 0.016 * noise(h, w, 8, 8, "f1") + 0.035 * noise(h, w, 2.2, 2.2, "f2")) * uneven(h, w, "fu", 0.01)
    v = np.repeat(base[..., None], 3, 2).astype(np.float32)
    # matted wool: layer on layer of crimped fibres, each with its shadow just below and to the right
    for layer in range(3):
        before = v.copy()
        fibres(v, 6500, (7, 22), ("w", layer), curl=1.5, alpha=0.6, gain=(0.74, 1.34), wide=2)
        mark = v - before
        v -= 0.45 * np.roll(np.clip(mark, 0, None), (3, 3), (0, 1))
    grey("felt", v[..., 0], 237, 8.5, 25)


ALL = dict(dirk=dirk, hiips=hiips, hiips_tape=hiips_tape, pantry=gingham, hotpot=hotpot, abalone=abalone,
           arcade=arcade, shortline=shortline, plain=plain, felt=felt)
for name in sys.argv[1:] or ALL:
    ALL[name.replace("-", "_")]()
