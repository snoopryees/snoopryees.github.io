"""Step 2 of baking the room's light: path trace it in Blender and write room/light.webp.

  node room/bake/export.mjs
  python room/bake/bake.py        (needs: pip install bpy numpy pillow)

Why: the page lights the room corner by corner. Working out bounced light is far too slow to
do in a browser, but the room never moves and its code builds the same corners in the same
order every time, so Cycles can do it once. Two numbers are kept for every corner, in colour:

  sky     light from one big soft ceiling light, direct and bounced
  bounce  sunlight from the window that has bounced at least once

The page multiplies each by the colour of that light at the time of day. The direct sun is left
to its shadow map, so moving things can still cast shadows. Run both again after moving anything;
until then the page notices and falls back to its own simpler light.
"""
import json, math, sys, tempfile
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector
from PIL import Image

HERE = Path(__file__).resolve().parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.gettempdir()) / "room-bake"
META = json.loads((SRC / "meta.json").read_text())
WIDTH = 1024                                   # corners to a row, as in light.js
SAMPLES = 1024                                 # rays per corner
SKY_GAIN = 1.25                                # so open floor comes out about as bright as the old light
PUSH = 0.12                                    # how far off its surface a corner is looked from

# The sun and its window, as light.js and build.js have them
SUN = np.array([-0.55, 0.62, 0.56]); SUN /= np.linalg.norm(SUN)
RIGHT = np.cross([0, 1, 0], SUN); RIGHT /= np.linalg.norm(RIGHT)
UP = np.cross(SUN, RIGHT)
PANE = np.array([-14.0, 13.0, -24.0])
PANE_WIDE, PANE_HIGH, PATCH = 13.0, 15.0, 1.7  # half sizes, and how much brighter it is inside


def read(name, kind, size):
    return np.fromfile(SRC / name, dtype=kind).reshape(-1, size)


def swap(p):  # the page has y up, Blender has z up
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], axis=-1)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def add(name, points, faces, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(swap(points).tolist(), [], faces.tolist())
    mesh.materials.append(material)
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def matte(name, image=None, plain=None):
    """A dull surface: one plain colour, or coloured by its corners, or by a picture."""
    m = bpy.data.materials.new(name)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out, bsdf = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeBsdfDiffuse")
    links.new(bsdf.outputs[0], out.inputs[0])
    if plain:
        bsdf.inputs[0].default_value = (*plain, 1)
    elif image:
        uv, tex = nodes.new("ShaderNodeUVMap"), nodes.new("ShaderNodeTexImage")
        uv.uv_map = "uv"
        tex.image = bpy.data.images.load(str(SRC / image))
        links.new(uv.outputs[0], tex.inputs[0])
        links.new(tex.outputs[0], bsdf.inputs[0])
    else:
        tint = nodes.new("ShaderNodeAttribute")
        tint.attribute_name = "tint"
        links.new(tint.outputs["Color"], bsdf.inputs[0])
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# The room ------------------------------------------------------------------------------

position = read("position", np.float32, 3).astype(np.float64)
normal = unit(read("normal", np.float32, 3).astype(np.float64))
color = read("color", np.uint8, 4)
surface = read("surface", np.float32, 3)
index = read("index", np.uint32, 3).astype(np.int64)
count = len(position)
assert count == META["count"], "the export is half written: run export.mjs again"

layers = META["layers"]
layer = np.round(surface[:, 2]).astype(int)
# The same colour the page's shader would give each corner, grain averaged out
tint = (color[:, :3] / 255) ** 2.2
tint[layer == layers["duvet"]] += 0.44 * (np.array([0.04, 0.047, 0.15]) - tint[layer == layers["duvet"]])
grain = np.array(META["grain"])
tint *= grain[np.where(layer == layers["duvet"], layers["weave"], np.where(layer < layers["duvet"], layer, layers["plain"]))]

dull = matte("tint")
pictures = {layers["rug"]: matte("rug", "rug.png"), layers["logo"]: matte("logo", "logos.png")}


def room_mesh(name, faces):
    ob = add(name, position, faces, dull)
    me = ob.data
    paint = me.attributes.new("tint", "FLOAT_COLOR", "POINT")
    paint.data.foreach_set("color", np.concatenate([tint, np.ones((count, 1))], 1).astype(np.float32).ravel())
    uv = me.uv_layers.new(name="uv")
    uv.uv.foreach_set("vector", surface[faces.ravel(), :2].ravel())
    for slot, (one, material) in enumerate(pictures.items(), 1):
        me.materials.append(material)
        for f in np.flatnonzero(layer[faces[:, 0]] == one):
            me.polygons[f].material_index = slot
    return ob


shell = META["shell"] // 3
# The walls, floor and ceiling let the sun in (as in the page) but still bounce it
room_mesh("shell", index[:shell]).visible_shadow = False
room_mesh("things", index[shell:])
extra = read("extra", np.float32, 3).astype(np.float64)
add("extra", extra, np.arange(len(extra)).reshape(-1, 3), matte("extra", plain=(0.7, 0.7, 0.7)))

# One tiny triangle per corner to bake onto ------------------------------------------------

# Lifted off the surface, and nudged towards the middle of its faces: a corner that sits in
# a joint or just inside a neighbour would otherwise come out black and streak across them.
inward = np.zeros((count, 3))
middle = position[index].mean(1)
for k in range(3):
    np.add.at(inward, index[:, k], unit(middle - position[index[:, k]]))
looks = position + normal * PUSH + unit(inward) * 0.15

helper = np.where(np.abs(normal[:, 1:2]) < 0.9, [0.0, 1.0, 0.0], [1.0, 0.0, 0.0])
side = unit(np.cross(helper, normal))
other = np.cross(normal, side)
corners = np.stack([-side - 0.6 * other, side - 0.6 * other, 1.1 * other], 1)
points = (looks[:, None] + corners * 0.01).reshape(-1, 3)

rows = math.ceil(count / WIDTH)
proxy = add("proxy", points, np.arange(count * 3).reshape(-1, 3), matte("proxy", plain=(1, 1, 1)))
for flag in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow"):
    setattr(proxy, flag, False)
# Triangle i covers exactly the middle of pixel i
texel = np.stack([np.arange(count) % WIDTH, np.arange(count) // WIDTH], 1) + 0.5
cover = texel[:, None] + np.array([[-0.45, -0.35], [0.45, -0.35], [0.0, 0.45]])
uv = proxy.data.uv_layers.new(name="uv")
uv.uv.foreach_set("vector", (cover / [WIDTH, rows]).astype(np.float32).ravel())
target = bpy.data.images.new("baked", WIDTH, rows, float_buffer=True, is_data=True)
tree = proxy.data.materials[0].node_tree
node = tree.nodes.new("ShaderNodeTexImage")
node.image = target
tree.nodes.active = node

# Light -------------------------------------------------------------------------------------


def ceiling():
    lamp = bpy.data.lights.new("ceiling", "AREA")
    lamp.shape = "RECTANGLE"
    lamp.size, lamp.size_y = 108, 118
    lamp.energy = 108 * 118 * math.pi  # white, strength 1
    ob = bpy.data.objects.new("ceiling", lamp)
    scene.collection.objects.link(ob)
    ob.location = Vector(swap(np.array([0, 61.4, 1])))
    return ob


def sun():
    lamp = bpy.data.lights.new("sun", "SUN")
    lamp.energy = (1 + PATCH) * math.pi  # per unit of the page's uSun
    lamp.angle = math.radians(1.6)
    ob = bpy.data.objects.new("sun", lamp)
    scene.collection.objects.link(ob)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = Vector(swap(SUN)).to_track_quat("Z", "Y")
    # A clear plate far up the sunbeam, dimmed everywhere but in the shape of the window
    half, n = 130.0, 1024
    g = ((np.arange(n) + 0.5) / n * 2 - 1) * half
    qx, qy = np.meshgrid(g / PANE_WIDE, g / PANE_HIGH)
    def step(a, b, x):
        t = np.clip((x - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)
    pane = step(0, 0.1, 1.05 - np.abs(qx)) * step(0, 0.07, 1.035 - np.abs(qy))
    pane *= step(0.045, 0.095, np.abs(qx)) * step(0.028, 0.063, np.abs(np.abs(qy) - 0.3333))
    shade = np.ones((n, n, 4), np.float32)
    shade[..., :3] = ((1 + PATCH * pane) / (1 + PATCH))[..., None]
    image = bpy.data.images.new("window", n, n, float_buffer=True, is_data=True)
    image.pixels.foreach_set(shade.ravel())
    image.pack()
    m = bpy.data.materials.new("window")
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out, clear, tex = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeBsdfTransparent"), nodes.new("ShaderNodeTexImage")
    tex.image, tex.extension = image, "EXTEND"
    links.new(nodes.new("ShaderNodeTexCoord").outputs["UV"], tex.inputs[0])
    links.new(tex.outputs[0], clear.inputs[0])
    links.new(clear.outputs[0], out.inputs[0])
    at = PANE + SUN * 150
    quad = np.array([at + RIGHT * a * half + UP * b * half for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    plate = add("plate", quad, np.array([[0, 1, 2, 3]]), m)
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        (plate.data.uv_layers.active or plate.data.uv_layers.new()).uv[i].vector = c
    for flag in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission"):
        setattr(plate, flag, False)
    return [ob, plate]


# Bake --------------------------------------------------------------------------------------

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"  # an NVIDIA card; without one this runs on the processor
prefs.get_devices()
for device in prefs.devices:
    device.use = device.type == "OPTIX"
scene.cycles.device = "GPU" if any(d.use for d in prefs.devices) else "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 6
scene.cycles.sample_clamp_indirect = 8
bpy.context.view_layer.objects.active = proxy
proxy.select_set(True)


def bake(passes):
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=0, use_clear=True)
    out = np.empty(WIDTH * rows * 4, np.float32)
    target.pixels.foreach_get(out)
    return out.reshape(-1, 4)[:count, :3].astype(np.float64)


ceiling_light = ceiling()
sky = bake({"DIRECT", "INDIRECT"}) * SKY_GAIN
bpy.data.objects.remove(ceiling_light)
sun()
bounce = bake({"INDIRECT"})

# Tidy -------------------------------------------------------------------------------------

edges = np.concatenate([index[:, [0, 1]], index[:, [1, 2]], index[:, [2, 0]]])
edges = np.concatenate([edges, edges[:, ::-1]])


def neighbours(values, good):
    """The average of each corner's good neighbours, and which corners had any."""
    total, n = np.zeros_like(values), np.zeros(count)
    a, b = edges[good[edges[:, 1]]].T
    np.add.at(total, a, values[b])
    np.add.at(n, a, 1)
    return total / np.maximum(n, 1)[:, None], n > 0


# Corners just inside something saw no light at all: fill them from their neighbours. Only two
# steps out, or the honest dark deep under the bed would fill up as well.
good = sky.mean(1) > 0.02
for _ in range(2):
    mean, found = neighbours(np.concatenate([sky, bounce], 1), good)
    fill = ~good & found
    sky[fill], bounce[fill] = mean[fill, :3], mean[fill, 3:]
    good |= fill

dark = count - good.sum()
# Corners drawn twice, one on top of the other, must agree or a seam shows
_, same = np.unique(np.round(np.concatenate([position * 64, normal * 8], 1)).astype(np.int64), axis=0, return_inverse=True)
same = same.ravel()
both = np.concatenate([sky, bounce], 1)
total = np.zeros((same.max() + 1, 6))
np.add.at(total, same, both)
both = (total / np.bincount(same)[:, None])[same]
# One gentle blur along the mesh takes out the speckle that is left
mean, found = neighbours(both, good)
both[found] += 0.4 * (mean[found] - both[found])

# Pack --------------------------------------------------------------------------------------


def encode(values, top):
    # Square root, so the dim end gets more steps; every other step, which halves the noise to store
    t = np.sqrt(np.clip(values / top, 0, 1)) * 255
    return np.minimum(np.round(t / 2) * 2, 255).astype(np.uint8)


picture = np.zeros((rows * 2 + 1, WIDTH, 3), np.uint8)
for i, (values, top) in enumerate(((both[:, :3], META["skyTop"]), (both[:, 3:], META["bounceTop"]))):
    flat = np.zeros((rows * WIDTH, 3), np.uint8)
    flat[:count] = encode(values, top)
    flat[count:] = flat[count - 1]
    picture[i * rows:(i + 1) * rows] = flat.reshape(rows, WIDTH, 3)
# The last row says which room this was baked for
for i, word in enumerate((count, META["hash"] & 0xFFFFFF, META["hash"] >> 24)):
    picture[-1, i] = (word & 255, (word >> 8) & 255, word >> 16)
out = HERE.parent / "light.webp"
Image.fromarray(picture).save(out, lossless=True, quality=100, method=6)
print(f"{count} corners, {dark} see nothing, {out.name} is {out.stat().st_size / 1024:.0f} KB")
