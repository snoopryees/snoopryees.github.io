"""Rebuilds the exported room in Blender: same corners, same textures, real light."""
import json, math, os
import numpy as np
import bpy
from mathutils import Matrix, Vector

SUN = np.array([-0.55, 0.62, 0.56]); SUN = SUN / np.linalg.norm(SUN)
RIGHT = np.cross([0, 1, 0], SUN); RIGHT = RIGHT / np.linalg.norm(RIGHT)
UP = np.cross(SUN, RIGHT)
PANE = np.array([-14.0, 13.0, -24.0]); PANE_SIZE = (13.0, 15.0)

lin = lambda c: np.power(np.asarray(c, dtype=np.float64), 2.2)
hexa = lambda h: lin([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
swap = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], axis=-1)  # y up to z up
vec = lambda p: Vector((p[0], -p[2], p[1]))


class Room:
    def __init__(self, src):
        self.src = src
        self.meta = json.load(open(f"{src}/meta.json"))
        self.layers = self.meta["layers"]
        self.names = {v: k for k, v in self.layers.items()}
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        t = self.meta["tiles"]
        raw = np.fromfile(f"{src}/tiles.rgba", dtype=np.uint8).reshape(t["n"], t["h"], t["w"], 4) / 255
        self.tiles = raw
        self.mats = {}
        self.level = {}

    def image(self, name, pixels, colour=False):
        h, w = pixels.shape[:2]
        im = bpy.data.images.new(name, w, h, float_buffer=True, is_data=not colour)
        full = np.ones((h, w, 4), dtype=np.float32)
        full[..., : pixels.shape[2]] = pixels
        im.pixels.foreach_set(full.ravel())
        im.pack()
        return im

    def file(self, path):
        im = bpy.data.images.load(os.path.abspath(path))
        im.colorspace_settings.name = "sRGB"
        return im

    # One material a layer. Colour comes from the corner, grain from the tile.
    def material(self, layer, two=None):
        key = (layer, bool(two))
        if key in self.mats:
            return self.mats[key]
        name = self.names[layer]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        n, l = m.node_tree.nodes, m.node_tree.links
        n.clear()
        out = n.new("ShaderNodeOutputMaterial")
        p = n.new("ShaderNodeBsdfPrincipled")
        l.new(p.outputs[0], out.inputs[0])
        tint = n.new("ShaderNodeAttribute"); tint.attribute_name = "tint"
        glow = n.new("ShaderNodeAttribute"); glow.attribute_name = "glow"
        uv = n.new("ShaderNodeUVMap"); uv.uv_map = "uv"
        pic = n.new("ShaderNodeTexImage")
        l.new(uv.outputs[0], pic.inputs[0])
        mul = n.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs[0].default_value = 1
        l.new(tint.outputs["Color"], mul.inputs[6]); l.new(pic.outputs[0], mul.inputs[7])
        base = mul.outputs[2]
        if name == "duvet":
            pic.image = self.duvet()
            map_ = n.new("ShaderNodeMapping")
            map_.inputs["Location"].default_value = (60 / 94, 50 / 70, 0)
            map_.inputs["Scale"].default_value = (1 / 94, 1 / 70, 1)
            l.new(uv.outputs[0], map_.inputs[0]); l.new(map_.outputs[0], pic.inputs[0])
            pic.extension = "EXTEND"
        elif name in ("rug", "logo"):
            pic.image = self.file(f"{self.src}/{'rug' if name == 'rug' else 'logos'}.png")
            base = pic.outputs[0]
        elif name == "view":
            pic.image = self.image("sky", self.sky(), colour=False)
            base = pic.outputs[0]
        else:
            tile = self.tiles[layer, :, :, :3] * 2
            pic.image = self.image(name, (tile * tile).astype(np.float32))
        if two:
            back = n.new("ShaderNodeNewGeometry")
            lining = n.new("ShaderNodeMix"); lining.data_type = "RGBA"
            lining.inputs[7].default_value = (*hexa(two), 1)
            l.new(back.outputs["Backfacing"], lining.inputs[0]); l.new(base, lining.inputs[6])
            base = lining.outputs[2]
        l.new(base, p.inputs["Base Color"])
        rough = {"plastic": 0.32, "metal": 0.28, "glass": 0.12, "broth": 0.18, "bulb": 0.2, "floor": 0.5, "wood": 0.55, "logo": 0.45, "card": 0.85, "paper": 0.8, "plain": 0.6, "wall": 0.95}
        p.inputs["Roughness"].default_value = rough.get(name, 0.95)
        if name == "metal":
            p.inputs["Metallic"].default_value = 0.85
        if name in ("felt", "knit", "weave", "cord", "curtain", "duvet", "rug", "thread"):
            p.inputs["Sheen Weight"].default_value = 0.35 if name == "felt" else 0.2
            p.inputs["Sheen Roughness"].default_value = 0.5
            p.inputs["Specular IOR Level"].default_value = 0.15
        if name == "plastic":
            p.inputs["Coat Weight"].default_value = 0.15
        relief = {"felt": (6.0, 0.09), "knit": (3.0, 0.08), "weave": (5.0, 0.05), "duvet": (3.5, 0.06), "rug": (3.0, 0.14), "cord": (3.0, 0.06), "curtain": (2.0, 0.08), "thread": (6.0, 0.04), "metal": (22.0, 0.006), "wall": (2.5, 0.03), "wood": (1.2, 0.02)}
        if name in relief:
            fine, deep = relief[name]
            where = n.new("ShaderNodeNewGeometry")
            grain = n.new("ShaderNodeTexNoise"); grain.inputs["Scale"].default_value = fine; grain.inputs["Detail"].default_value = 3
            at = where.outputs["Position"]
            if name == "metal":  # brushed: long in one direction
                stretch = n.new("ShaderNodeMapping"); stretch.inputs["Scale"].default_value = (0.04, 0.04, 1)
                l.new(at, stretch.inputs[0]); at = stretch.outputs[0]
            l.new(at, grain.inputs["Vector"])
            bump = n.new("ShaderNodeBump"); bump.inputs["Distance"].default_value = deep * 2; bump.inputs["Strength"].default_value = 0.8
            l.new(grain.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs[0], p.inputs["Normal"])
        light = n.new("ShaderNodeEmission")
        if name == "view":
            l.new(base, light.inputs[0]); light.inputs[1].default_value = 1.0
            l.new(light.outputs[0], out.inputs[0])
        else:
            l.new(base, p.inputs["Emission Color"])
            gain = n.new("ShaderNodeMath"); gain.operation = "MULTIPLY"
            gain.inputs[1].default_value = {"bulb": 6.0}.get(name, 1.0)
            l.new(glow.outputs["Fac"], gain.inputs[0]); l.new(gain.outputs[0], p.inputs["Emission Strength"])
        self.mats[key] = m
        return m

    def noise(self, u, v, layer="cloud"):
        t = self.tiles[self.layers[layer]][..., :3]
        n = t.shape[0]
        x, y = (u % 1) * n - 0.5, (v % 1) * n - 0.5
        xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
        fx, fy = (x - xi)[..., None], (y - yi)[..., None]
        g = lambda a, b: t[b % n, a % n]
        return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy

    # The page draws this in a shader; the same sums, once, onto a picture
    def duvet(self):
        W, H = 4096, 3050
        px, py = np.meshgrid((np.arange(W) + 0.5) / W * 94 - 60, (np.arange(H) + 0.5) / H * 70 - 50)
        p = np.stack([px, py], -1) / 11.5
        s = np.array([1.0, 1.7320508]); h = s / 2
        a = p - np.floor(p / s + 0.5) * s
        b = p - h - np.floor((p - h) / s + 0.5) * s
        c = np.where(((a ** 2).sum(-1) < (b ** 2).sum(-1))[..., None], a, b)
        ang = np.arctan2(c[..., 1], c[..., 0])
        turn = ang - np.floor(ang / 1.0471976 + 0.5) * 1.0471976
        r = np.hypot(c[..., 0], c[..., 1])
        away = r * np.cos(turn)
        seam = away * 0.57735 - np.abs(r * np.sin(turn))
        wob = self.noise(p[..., 0] * 0.9, p[..., 1] * 0.9)[..., 0]
        nib = self.noise(p[..., 0] * 2.7, p[..., 1] * 2.7)[..., 0]
        step = lambda e0, e1, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - e0) / (e1 - e0), 0, 1))
        w = 94 / W / 11.5 * 16
        line = np.abs((away * 16 + (wob - 0.5) * 0.9) % 1 - 0.5) * 2
        ink = 1 - step(0.5 - w, 0.5 + w, line + (nib - 0.5) * 0.5)
        ink = ink * step(0.01, 0.014 + w / 10, seam + (nib - 0.5) * 0.05)
        ink = ink * step(0.1, 0.11, away) * step(0.498, 0.49, away) if False else ink * step(0.1, 0.11, away) * (1 - step(0.49, 0.498, away))
        weave = self.noise(px * 0.31, py * 0.31, "weave")[..., :1] * 2
        cloth = lin([0.953, 0.945, 0.973])
        rgb = cloth * (1 - ink[..., None]) + np.array([0.04, 0.047, 0.15]) * ink[..., None]
        im = self.image("duvet", (rgb * weave * weave / cloth).astype(np.float32))
        return im

    def sky(self):
        v = np.linspace(0, 1, 256)[:, None, None]
        a, b = [hexa(c) for c in self.level.get("skies", ("#cfe8f7", "#4d9be8"))]
        return np.repeat((a + (b - a) * v * 0.85) * self.level.get("sky", 1.25), 8, axis=1).astype(np.float32)

    def read(self, part, key, size, dtype=np.float32):
        return np.fromfile(f"{self.src}/{part['name']}.{key}", dtype=dtype).reshape(-1, size)

    def corners(self, part):
        pos = self.read(part, "position", 3).astype(np.float64)
        nor = self.read(part, "normal", 3).astype(np.float64)
        col = self.read(part, "color", 4, np.uint8)
        sur = self.read(part, "surface", 3)
        idx = self.read(part, "index", 3, np.uint32 if part["index"] == "Uint32Array" else np.uint16).astype(np.int64)
        return pos, nor, col, sur, idx

    # glow: list of 16 levels, as in the page's uGlow
    def mesh(self, name, pos, nor, col, sur, idx, glow, two=None, picture=None):
        used = np.zeros(len(pos), bool); used[idx.ravel()] = True
        remap = np.cumsum(used) - 1
        pos, nor, col, sur, idx = pos[used], nor[used], col[used], sur[used], remap[idx]
        ok = (idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])
        idx = idx[ok]
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(pos)); me.vertices.foreach_set("co", swap(pos).astype(np.float32).ravel())
        me.loops.add(idx.size); me.loops.foreach_set("vertex_index", idx.ravel().astype(np.int32))
        me.polygons.add(len(idx)); me.polygons.foreach_set("loop_start", np.arange(0, idx.size, 3, dtype=np.int32))
        layer = np.round(sur[idx[:, 0], 2]).astype(int)
        slots = {}
        for one in np.unique(layer):
            slots[one] = len(slots)
            me.materials.append(picture if picture else self.material(int(one), two))
        me.polygons.foreach_set("material_index", np.array([slots[k] for k in layer], dtype=np.int32))
        uv = me.uv_layers.new(name="uv"); uv.uv.foreach_set("vector", sur[idx.ravel(), :2].astype(np.float32).ravel())
        tint = me.attributes.new("tint", "FLOAT_COLOR", "POINT")
        tint.data.foreach_set("color", np.concatenate([lin(col[:, :3] / 255), np.ones((len(col), 1))], 1).astype(np.float32).ravel())
        lit = me.attributes.new("glow", "FLOAT", "POINT")
        lit.data.foreach_set("value", np.asarray(glow, dtype=np.float32)[np.minimum(col[:, 3], 15)])
        me.update(); me.validate()
        n = swap(nor); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        me.normals_split_custom_set_from_vertices(n.astype(np.float32))
        ob = bpy.data.objects.new(name, me)
        self.scene.collection.objects.link(ob)
        return ob

    def place(self, part, pos, nor, k=None):
        m = np.array(part["matrix"]).reshape(4, 4).T
        if k is not None:
            m = m @ k
        nm = np.linalg.inv(m[:3, :3]).T
        return pos @ m[:3, :3].T + m[:3, 3], nor @ nm.T

    # -----------------------------------------------------------------------------------

    # moves: {part-name prefix: 4x4 in the page's coordinates}. "stand" and "sit" are spare heroes, left out unless moved.
    def build(self, glow, fur=150000, seed=4, moves=None, fuzz=True, loose=False):
        rng = np.random.default_rng(seed)
        moves = moves or {}
        for part in self.meta["parts"]:
            name = part["name"]
            kind = name.split(".")[0]
            if kind in ("stand", "sit") and kind not in moves:
                continue
            if kind in ("hero", "cloak") and ("stand" in moves or "sit" in moves):
                continue
            pos, nor, col, sur, idx = self.corners(part)
            if name == "world":
                wall = np.round(sur[idx[:, 0], 2]).astype(int) == self.layers["wall"]
                # loose: the string of bulbs is its own object, so a photograph can hang it elsewhere
                string = self.festooned(pos)[idx].all(1) if loose else np.zeros(len(idx), bool)
                if loose:
                    self.string = self.mesh("festoon", pos, nor, col, sur, idx[string], glow)
                self.mesh("room", pos, nor, col, sur, idx[~wall & ~string], glow)
                walls = self.mesh("walls", pos, nor, col, sur, idx[wall], glow)
                # The room is lit like a stage: light comes through the walls, but still bounces off them
                walls.visible_shadow = False
                if fuzz:
                    self.fluff(pos, nor, col, sur, idx, rng)
                continue
            move = moves.get(name, moves.get(kind))
            if name.startswith("piper") and part.get("count"):
                p, n = self.place(part, pos, nor)
                if move is not None:
                    p, n = p @ move[:3, :3].T + move[:3, 3], n @ move[:3, :3].T
                skin = col.copy(); skin[:, 3] = 0
                self.mesh(name, p, n, skin, sur, idx, glow)
                if fur:
                    self.hair(name, p, n, col, idx, fur, rng)
                continue
            two = "#8f3d68" if "TWOSIDED" in part["defines"] else None
            pic = self.picture(part) if part.get("map") else None
            copies = [None]
            if part.get("instances"):
                copies = [m.reshape(4, 4).T for m in self.read(part, "instances", 16)[: part["count"]].astype(np.float64)]
            tints = self.read(part, "tints", 3) if part.get("tints") else None
            for i, k in enumerate(copies):
                p, n = self.place(part, pos, nor, k)
                if move is not None:
                    p, n = p @ move[:3, :3].T + move[:3, 3], n @ move[:3, :3].T
                c = col
                if tints is not None and len(tints) >= len(copies):
                    c = col.copy(); c[:, :3] = np.clip(np.power(lin(col[:, :3] / 255) * tints[i], 1 / 2.2) * 255, 0, 255)
                self.mesh(f"{name}.{i}", p, n, c, sur, idx, glow, two, pic)

    # build.js hangs the bulbs with festoon([-53.4, 51.4, -8.4], [24.6, 39.6, -53], sag 5.5)
    def festooned(self, pos):
        a, b = np.array([-53.4, 51.4, -8.4]), np.array([24.6, 39.6, -53.0])
        t = (pos[:, 0] - a[0]) / (b[0] - a[0])
        on = a + (b - a) * np.clip(t, 0, 1)[:, None]
        on[:, 1] -= np.sin(np.clip(t, 0, 1) * np.pi) * 5.5
        return (t > -0.02) & (t < 1.02) & (np.abs(pos[:, 2] - on[:, 2]) < 1.1) & (pos[:, 1] - on[:, 1] < 0.5) & (pos[:, 1] - on[:, 1] > -1.7)

    def picture(self, part):
        m = bpy.data.materials.new(part["name"]); m.use_nodes = True
        n, l = m.node_tree.nodes, m.node_tree.links
        p = n["Principled BSDF"]
        uv = n.new("ShaderNodeUVMap"); uv.uv_map = "uv"
        pic = n.new("ShaderNodeTexImage"); pic.image = self.file(f"{self.src}/{part['map']}")
        l.new(uv.outputs[0], pic.inputs[0]); l.new(pic.outputs[0], p.inputs["Base Color"])
        p.inputs["Roughness"].default_value = 0.3 if part["bright"] else 0.85
        if part["bright"]:
            p.inputs["Base Color"].default_value = (0, 0, 0, 1)
            l.new(pic.outputs[0], p.inputs["Emission Color"])
            p.inputs["Emission Strength"].default_value = 0.75 * min(1.2, part["bright"])
        return m

    # Random points over a skin, with what the skin says there
    def sprinkle(self, pos, nor, col, idx, n, area, rng):
        pick = rng.choice(len(idx), n, p=area / area.sum())
        a, b = rng.random(n), rng.random(n)
        flip = a + b > 1; a[flip], b[flip] = 1 - a[flip], 1 - b[flip]
        w = np.stack([1 - a - b, a, b], 1)
        mix = lambda arr: (arr[idx[pick]] * w[..., None]).sum(1)
        root, up = mix(pos), mix(nor); up /= np.maximum(np.linalg.norm(up, axis=1, keepdims=True), 1e-9)
        return root, up, mix(col.astype(np.float64))

    def strands(self, name, pts, up, tint, radii, mat):
        n, steps = pts.shape[:2]
        cu = bpy.data.hair_curves.new(name)
        cu.add_curves([steps] * n)
        cu.attributes["position"].data.foreach_set("vector", swap(pts).astype(np.float32).ravel())
        rad = cu.attributes.new("radius", "FLOAT", "POINT")
        rad.data.foreach_set("value", np.tile(np.asarray(radii, np.float32), n))
        paint = cu.attributes.new("tint", "FLOAT_COLOR", "CURVE")
        paint.data.foreach_set("color", np.concatenate([tint, np.ones((n, 1))], 1).astype(np.float32).ravel())
        skin = cu.attributes.new("skin", "FLOAT_VECTOR", "CURVE")
        skin.data.foreach_set("vector", swap(up).astype(np.float32).ravel())
        cu.materials.append(mat)
        ob = bpy.data.objects.new(name, cu)
        self.scene.collection.objects.link(ob)

    # Toy fur: shaded by the skin it grows from, lets most shadow through and keeps a little
    # light of its own, so white stays white down among the roots.
    def furry(self, name, through, lift):
        if name in bpy.data.materials:
            return bpy.data.materials[name]
        m = bpy.data.materials.new(name); m.use_nodes = True
        n, l = m.node_tree.nodes, m.node_tree.links
        p = n["Principled BSDF"]
        at = n.new("ShaderNodeAttribute"); at.attribute_name = "tint"
        skin = n.new("ShaderNodeAttribute"); skin.attribute_name = "skin"
        mixn = n.new("ShaderNodeVectorMath"); mixn.operation = "ADD"
        geo = n.new("ShaderNodeNewGeometry")
        part = n.new("ShaderNodeVectorMath"); part.operation = "SCALE"; part.inputs["Scale"].default_value = 0.35
        l.new(geo.outputs["Normal"], part.inputs[0])
        l.new(skin.outputs["Vector"], mixn.inputs[0]); l.new(part.outputs[0], mixn.inputs[1])
        l.new(mixn.outputs[0], p.inputs["Normal"])
        l.new(at.outputs["Color"], p.inputs["Base Color"])
        l.new(at.outputs["Color"], p.inputs["Emission Color"])
        p.inputs["Emission Strength"].default_value = lift
        p.inputs["Roughness"].default_value = 0.8
        p.inputs["Specular IOR Level"].default_value = 0.1
        out = n["Material Output"]
        clear = n.new("ShaderNodeBsdfTransparent")
        path = n.new("ShaderNodeLightPath")
        much = n.new("ShaderNodeMath"); much.operation = "MULTIPLY"; much.inputs[1].default_value = through
        l.new(path.outputs["Is Shadow Ray"], much.inputs[0])
        blend = n.new("ShaderNodeMixShader")
        l.new(much.outputs[0], blend.inputs[0]); l.new(p.outputs[0], blend.inputs[1]); l.new(clear.outputs[0], blend.inputs[2])
        l.new(blend.outputs[0], out.inputs[0])
        return m

    # Real strands where the page has shells of fur
    def hair(self, name, pos, nor, col, idx, count, rng):
        tri = pos[idx]
        area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2
        n = int(count * area.sum() / 420)
        if not n:
            return
        root, up, c = self.sprinkle(pos, nor, col, idx, n, area, rng)
        tint = lin(c[:, :3] / 255)
        long = 0.9 * np.clip(1 - c[:, 3] / 255, 0, 1) * (0.72 + 0.4 * rng.random(n)) * np.where(c[:, 3] > 150, 0.45, 1.0)
        keep = long > 0.06
        root, up, tint, long = root[keep], up[keep], tint[keep], long[keep]
        n = len(root)
        # Tufts: neighbours lean the same way
        lean = np.stack([np.sin(root[:, 1] * 2.1 + root[:, 2] * 1.3), np.sin(root[:, 0] * 1.7 + 2) * 0.4, np.sin(root[:, 0] * 2.3 - root[:, 1] * 1.1)], 1) * 0.42
        lean += rng.normal(0, 0.18, (n, 3)) + np.array([0, -0.35, 0])
        steps = 5
        t = np.linspace(0, 1, steps)[None, :, None]
        wave = np.sin(t[..., 0] * 4 + root[:, :1] * 3)
        curl = np.stack([wave, wave * 0, np.cos(t[..., 0] * 4 + root[:, 2:] * 3)], -1) * 0.07 * t
        pts = root[:, None] + (up[:, None] * t + lean[:, None] * t ** 2 * 0.75) * long[:, None, None] + curl
        self.strands(f"{name}.fur", pts, up, tint * (0.93 + 0.14 * rng.random((n, 1))), [0.03, 0.029, 0.025, 0.018, 0.006], self.furry("fur", self.level.get("through", 0.6), self.level.get("lift", 0.07)))

    # The short nap on his name, which is what makes felt look like felt
    def fluff(self, pos, nor, col, sur, idx, rng):
        felt = np.round(sur[idx[:, 0], 2]).astype(int) == self.layers["felt"]
        rgb = col[idx[:, 0], :3].astype(np.float64)
        pink = np.linalg.norm(rgb - [255, 143, 195], axis=1) < 40
        idx = idx[felt & pink]
        if not len(idx):
            return
        tri = pos[idx]
        area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2
        n = int(min(260000, area.sum() * 55))
        root, up, c = self.sprinkle(pos, nor, col, idx, n, area, rng)
        lean = rng.normal(0, 0.75, (n, 3))
        t = np.linspace(0, 1, 3)[None, :, None]
        long = (0.1 + 0.16 * rng.random(n))[:, None, None]
        pts = root[:, None] + (up[:, None] * t + lean[:, None] * t ** 2 * 0.6) * long
        self.strands("fluff", pts, up, lin(c[:, :3] / 255) * (0.95 + 0.25 * rng.random((n, 1))), [0.011, 0.008, 0.002], self.furry("nap", 0.7, self.level.get("nap", 0.0)))

    # Light -------------------------------------------------------------------------------

    # The sun, seen through a plate with his window cut in it. inside/outside are how bright it
    # is on a surface facing it, in the window's patch and elsewhere.
    def sunshine(self, colour, inside, outside, size=0.6, aim=PANE):
        s = bpy.data.lights.new("sun", "SUN")
        s.color = hexa(colour); s.energy = inside; s.angle = math.radians(size)
        ob = bpy.data.objects.new("sun", s); self.scene.collection.objects.link(ob)
        ob.rotation_mode = "QUATERNION"; ob.rotation_quaternion = vec(SUN).to_track_quat("Z", "Y")
        N = 2048
        half = 110.0
        g = (np.arange(N) + 0.5) / N * 2 - 1
        gx, gy = np.meshgrid(g * half, g * half)
        qx, qy = gx / PANE_SIZE[0], gy / PANE_SIZE[1]
        st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
        e = st(0, 0.04, 1.02 - np.abs(qx)) * st(0, 0.03, 1.015 - np.abs(qy))
        bars = st(0.06, 0.085, np.abs(qx)) * st(0.04, 0.058, np.abs(np.abs(qy) - 0.3333))
        low = outside / inside
        k = low + (1 - low) * e * bars
        im = self.image("gobo", np.repeat(k[..., None], 3, -1).astype(np.float32))
        me = bpy.data.meshes.new("gobo")
        at = aim + SUN * 150
        me.from_pydata([vec(at + RIGHT * a * half + UP * b * half) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [], [(0, 1, 2, 3)])
        uv = me.uv_layers.new(name="uv")
        for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
            uv.uv[i].vector = c
        m = bpy.data.materials.new("gobo"); m.use_nodes = True
        n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
        o, tr, tx, u = n.new("ShaderNodeOutputMaterial"), n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeTexImage"), n.new("ShaderNodeUVMap")
        u.uv_map = "uv"; tx.image = im; tx.extension = "EXTEND"
        l.new(u.outputs[0], tx.inputs[0]); l.new(tx.outputs[0], tr.inputs[0]); l.new(tr.outputs[0], o.inputs[0])
        me.materials.append(m)
        ob = bpy.data.objects.new("gobo", me); self.scene.collection.objects.link(ob)
        for flag in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter"):
            setattr(ob, flag, False)

    # A soft box. `bright` is what a surface close in front of it would get.
    def softbox(self, name, at, to, wide, high, colour, bright, glossy=False):
        a = bpy.data.lights.new(name, "AREA")
        a.shape = "RECTANGLE"; a.size, a.size_y = wide, high
        a.color = hexa(colour); a.energy = bright * wide * high
        ob = bpy.data.objects.new(name, a); self.scene.collection.objects.link(ob)
        ob.location = vec(at)
        ob.rotation_mode = "QUATERNION"; ob.rotation_quaternion = (vec(at) - vec(to)).to_track_quat("Z", "Y")
        ob.visible_camera = False; ob.visible_glossy = glossy
        return ob

    def point(self, name, at, colour, watts, size=1.5):
        a = bpy.data.lights.new(name, "POINT")
        a.color = hexa(colour); a.energy = watts; a.shadow_soft_size = size
        ob = bpy.data.objects.new(name, a); self.scene.collection.objects.link(ob)
        ob.location = vec(at)
        ob.visible_camera = False
        return ob

    # His galaxy lamp: a point light that throws a nebula, by which way the light leaves it
    def galaxy(self, at, watts):
        ob = self.point("galaxy", at, "#ffffff", watts, 0.6)
        a = ob.data
        a.use_nodes = True
        n, l = a.node_tree.nodes, a.node_tree.links
        e = n["Emission"]
        way = n.new("ShaderNodeTexCoord")
        def noise(scale, shift):
            move = n.new("ShaderNodeMapping"); move.inputs["Location"].default_value = (shift, shift, shift)
            l.new(way.outputs["Normal"], move.inputs[0])
            t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 5; t.inputs["Roughness"].default_value = 0.6
            l.new(move.outputs[0], t.inputs["Vector"])
            return t.outputs["Fac"]
        ramp = n.new("ShaderNodeValToRGB")
        stops = ramp.color_ramp.elements
        stops[0].position, stops[0].color = 0.36, (*hexa("#1b1670"), 1)
        stops[1].position, stops[1].color = 0.52, (*hexa("#3b4dff"), 1)
        for pos, c in ((0.6, "#c046f0"), (0.68, "#5fd4ff")):
            stop = stops.new(pos); stop.color = (*hexa(c), 1)
        l.new(noise(3.2, 0.0), ramp.inputs[0]); l.new(ramp.outputs[0], e.inputs["Color"])

    def camera(self, at, to, fov, lens_f=None, focus=None, down=0.0):
        c = bpy.data.cameras.new("camera"); c.sensor_fit = "VERTICAL"; c.angle_y = math.radians(fov)
        c.clip_start, c.clip_end = 0.1, 600
        c.shift_y = down  # slides the scene down the frame and keeps the walls upright
        ob = bpy.data.objects.new("camera", c); self.scene.collection.objects.link(ob)
        ob.location = vec(at)
        ob.rotation_mode = "QUATERNION"; ob.rotation_quaternion = (vec(at) - vec(to)).to_track_quat("Z", "Y")
        if lens_f:
            c.dof.use_dof = True; c.dof.focus_distance = focus; c.dof.aperture_fstop = lens_f
        self.scene.camera = ob

    def render(self, path, wide, high, samples=128, exposure=0.0, look="Khronos PBR Neutral", noise=0.012):
        s = self.scene
        s.render.engine = "CYCLES"
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "OPTIX"; prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        s.cycles.device = "GPU"
        s.cycles.samples = samples; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = noise
        s.cycles.use_denoising = True; s.cycles.denoiser = "OPENIMAGEDENOISE"
        s.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"; s.cycles.denoising_prefilter = "ACCURATE"; s.cycles.denoising_use_gpu = True
        s.cycles.transparent_max_bounces = 24
        s.cycles.max_bounces = 8; s.cycles.diffuse_bounces = 5; s.cycles.glossy_bounces = 4;
        s.cycles.sample_clamp_indirect = 6
        s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = wide, high, 100
        s.view_settings.view_transform = look; s.view_settings.exposure = exposure
        s.render.image_settings.file_format = "PNG"
        s.render.filepath = os.path.abspath(path)
        bpy.ops.render.render(write_still=True)
