"""Step 2 of rendering the room's pictures: path trace them in Blender.

  node room/render/export.mjs
  python room/render/shoot.py        (needs: pip install bpy numpy pillow)

Writes still.webp, still-1600.webp, still-tall.webp, night.webp, night-tall.webp and card.jpg
into room/. Run both again after changing how anything in the room looks. About six minutes on
a desktop graphics card; --test makes small quick ones in the temp folder instead.

The cameras of the first two stills are TITLES in room/index.js, because the live room fades in
on top of them. Change both or neither.
"""
import argparse, math, os, sys, tempfile, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from scene import Room, PANE
from PIL import Image

ROOM_DIR = os.path.dirname(HERE)
TEMP = f"{tempfile.gettempdir()}/room-render"

ap = argparse.ArgumentParser()
ap.add_argument("src", nargs="?", default=TEMP, help="the folder export.mjs wrote")
ap.add_argument("--only", default="still,tall,card,night,night-tall")
ap.add_argument("--test", action="store_true", help="small and quick, PNGs in the temp folder instead of the repo")
ap.add_argument("--crop", help="x0,y0,x1,y1 as fractions, to look closely at one corner while testing")
ap.add_argument("--scale", type=float, default=0.4)
args = ap.parse_args()
want = args.only.split(",")
started = time.time()
os.makedirs(f"{TEMP}/out", exist_ok=True); os.makedirs(f"{TEMP}/test", exist_ok=True)


DAY_EXPOSURE = 0.55


def glow(**levels):
    g = [0.0] * 16
    for k, v in levels.items():
        g[{"signs": 1, "street": 8, "name": 9, "lamp": 10, "eyes": 15}[k]] = v
    if "signs" in levels:
        g[1:8] = [levels["signs"]] * 7
    return g


def shot(room, name, wide, high, samples, exposure=DAY_EXPOSURE):
    if args.test:
        wide, high, samples = round(wide * args.scale), round(high * args.scale), 48
    if args.crop:
        r = room.scene.render
        x0, y0, x1, y1 = map(float, args.crop.split(","))
        r.use_border, r.use_crop_to_border = True, True
        r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0, x1, 1 - y1, 1 - y0
    path = f"{TEMP}/{'test' if args.test else 'out'}/{name}.png"
    room.render(path, wide, high, samples, exposure)
    print(name, "rendered at", round(time.time() - started, 1), "s", flush=True)
    return path


def webp(img, path, budget):
    for q in (82, 80, 78, 76, 74, 70, 66):
        img.save(path, "WEBP" if path.endswith("webp") else "JPEG", quality=q, **({"method": 6} if path.endswith("webp") else {"optimize": True, "progressive": True, "subsampling": 0 if q >= 80 else 2}))
        if os.path.getsize(path) <= budget * 1000:
            break
    print(os.path.basename(path), img.size, os.path.getsize(path) // 1000, "KB q", q)


# The live picture fades in over the stills and its shadows are pale, so open ours up a touch
def soften(path):
    return Image.open(path).convert("RGB").point(lambda v: round(255 * (v / 255) ** 0.9))


# Late morning -----------------------------------------------------------------------------

def morning(room):
    room.sunshine("#ffd298", 14.5, 2.0)
    # Sky through the window on the left, cool
    room.softbox("window", (-54.5, 33, -31.5), (0, 20, -20), 29, 31, "#b9d0ff", 3.0)
    # The roof is off: a little sky from above
    room.softbox("sky", (0, 61.4, 1), (0, 0, 1), 108, 118, "#ccd8ff", 1.6)
    # A photographer's board behind the camera, so faces and signs aren't in their own shade
    room.softbox("board", (14, 40, 60), (-6, 14, -28), 50, 34, "#fff1e6", 1.0)
    # Warm light off the floorboards and rug
    room.softbox("floor", (-8, 0.9, 16), (-8, 30, 10), 60, 44, "#ffc090", 0.6)


def day():
    r = Room(args.src)
    r.level.update(lift=0.065, nap=0.02)
    r.build(glow(lamp=0.25, eyes=0.5))
    morning(r)
    print("day built at", round(time.time() - started, 1), "s", flush=True)
    if "still" in want:
        r.camera((-2, 24, 62), (-1.4, 13, -40), 49)
        p = shot(r, "still", 2400, 1350, 128)
        if not args.test:
            big = soften(p)
            webp(big, f"{ROOM_DIR}/still.webp", 380)
            webp(big.resize((1600, 900), Image.LANCZOS), f"{ROOM_DIR}/still-1600.webp", 200)
    if "tall" in want:
        r.camera((-4, 25, 61.6), (-3.6, 12.6, -40), 58)
        p = shot(r, "still-tall", 1080, 1240, 128)
        if not args.test:
            webp(soften(p), f"{ROOM_DIR}/still-tall.webp", 220)
    if "card" in want:
        r.camera((-8, 24.6, 62), (-10, 16, -30), 37)
        p = shot(r, "card", 1200, 630, 192, 0.4)
        if not args.test:
            webp(Image.open(p).convert("RGB"), f"{ROOM_DIR}/card.jpg", 200)


# Good night -------------------------------------------------------------------------------

def turn(x, y, z, yaw, size=1.0):
    c, s = math.cos(yaw) * size, math.sin(yaw) * size
    return np.array([[c, 0, s, x], [0, size, 0, y], [-s, 0, c, z], [0, 0, 0, 1]], dtype=float)


# Where Piper is built (build.js), and where she has shuffled to for the night
PIPER = (8.6, 13.05, -29.5, 0.12)
PIPER_NIGHT = (13, 13.1, -15, -0.5)
HERO_NIGHT = (1.8, 13.1, -11.0, 2.1)
# Level, low and slid down the frame: the lit room sits along the bottom and the dark wall
# above is left for the words. The phone picture is its own crop, centred on the two of them.
# string: how far right the bulbs are re-hung, to keep them out from behind the words (None = left out)
NIGHT = {"night": dict(size=(2400, 1350), x=3.0, fov=42, down=0.265, string=52), "night-tall": dict(size=(832, 1228), x=10.5, fov=46, down=0.29, string=None)}
NIGHT_EYE = (19, 33)  # camera height and distance


def night():
    r = Room(args.src)
    r.level.update(lift=0.02, through=0.4, nap=0.0, skies=("#2c3470", "#10143a"), sky=0.8)
    stand = turn(*HERO_NIGHT[:3], HERO_NIGHT[3], 1.5)
    shuffle = turn(*PIPER_NIGHT) @ np.linalg.inv(turn(*PIPER))
    # Her head, ears and face turn about the neck to look our way, or her nose hides an eye
    head = [p for p in r.meta["parts"] if p["name"].startswith("piper")][1:]
    neck = head[0]["matrix"][12:15]
    look = shuffle @ turn(*neck, 0.48) @ turn(*(-v for v in neck), 0)
    turned = {p["name"]: look for p in head}
    # and the ears come forward a little so the grey one doesn't sink into her back
    for p in head[1:3]:
        turned[p["name"]] = turn(-0.45, 0.1, 1.0, 0) @ look
    r.build(glow(signs=0.84, street=1.0, lamp=1.0, eyes=1.0), moves={"piper": shuffle, "stand": stand, **turned}, loose=True)
    print("night built at", round(time.time() - started, 1), "s", flush=True)
    # Evening from the window, and a dim violet ceiling
    r.softbox("window", (-54.5, 33, -31.5), (0, 20, -20), 29, 31, "#6f7fe0", 0.25)
    r.softbox("sky", (0, 61.4, 1), (0, 0, 1), 108, 118, "#5b4fb0", 0.14)
    r.galaxy((-51.4, 30.5, -47), 6000)
    r.galaxy((34, 50, -34), 15000)
    r.point("pendant", (-40, 29, -1.5), "#ffc98a", 1500, 1.6)
    r.point("screens", (33.5, 27, -43), "#ff9a3c", 1100, 3)
    r.point("screens2", (47.5, 27, -43), "#4a6cff", 1300, 3)
    r.point("dirk", (43, 9, -28), "#c56bff", 900, 2)
    # The warm pool they sleep in, and a violet edge behind her
    r.softbox("lamp", (-3, 29, 1), (7.5, 14.5, -13), 9, 9, "#ffb470", 5.0).data.spread = math.radians(75)
    r.softbox("rim", (26, 27, -26), (8, 16, -14), 7, 7, "#9a7bff", 2.2)
    r.point("hero", (-1.0, 17.2, -7.6), "#ffc48f", 140, 0.8)
    for name, v in NIGHT.items():
        if name not in want:
            continue
        height, away = NIGHT_EYE
        eye = (v["x"], height, away)
        r.string.hide_render = v["string"] is None
        r.string.location.x = v["string"] or 0
        r.camera(eye, (v["x"], height, -30), v["fov"], lens_f=0.2, focus=away + 13, down=v["down"])
        p = shot(r, name, *v["size"], 160, 0.1)
        if not args.test:
            img = np.asarray(Image.open(p).convert("RGB"), np.float32)
            h, w = img.shape[:2]
            # Burn in where the words go, as in a darkroom
            y = np.linspace(0, 1, h)[:, None, None]
            keep = 1 - 0.3 * np.clip((0.56 - y) / 0.2, 0, 1)
            webp(Image.fromarray((img * keep + 0.5).clip(0, 255).astype(np.uint8)), f"{ROOM_DIR}/{name}.webp", 300 if name == "night" else 180)


if set(want) & {"still", "tall", "card"}:
    day()
if set(want) & {"night", "night-tall"}:
    night()
print("done in", round(time.time() - started, 1), "s")
