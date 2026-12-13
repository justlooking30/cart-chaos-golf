# Clubhouse interior: lobby with pro-shop counter, two golf-simulator bays and a sauna annex, built from scratch in Blender (original geometry and textures, nothing
# from any asset pack, no brands or logos). It is its own scene: js/clubhouse.js loads it the first time the player goes inside.
# Run:  blender -b --factory-startup --python tools/build_clubhouse_interior.py -- [GLB_PATH] [RENDER_DIR]
#   defaults: models/clubhouse_interior.glb and tools/renders/ in this repo. NORENDER=1 skips the Cycles stills; SAMPLES=n sets their samples.
# Then:  python3 tools/glb2js.py models/clubhouse_interior.glb   (wraps it as models/clubhouse_interior.glb.js, loaded like models/cart.glb.js)
# Units are metres. The room is modelled in Blender axes (Z up, the lobby spans x -8..8, y -5..5, the entrance is on the south wall y=-5, the bays on the north wall y=5, the
# sauna annex lies east of the lobby from x=8.3). The glTF export is +Y up, so in the GLB: x stays, y -> z... i.e. Blender (x, y, z) -> glTF (x, z, -y): the lobby's north wall is at glTF z=-5.
# Named parts that js/clubhouse.js drives: screen_bay1/2 (impact screens, get the game render), lm_bay1/2 (launch-monitor displays), board_lobby (scoreboard TV),
# sand_top / sand_bot (sand timer), thermo_fill (thermometer), ladle, steam_origin, daisy / paul (cartoon figures in robes, hidden until they pop in),
# lobby / bay1 / bay2 / sauna (group roots).
import bpy, bmesh, math, os, sys, random, tempfile
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB = os.path.abspath(argv[0]) if len(argv) > 0 else os.path.join(REPO, 'models', 'clubhouse_interior.glb')
RENDERS = os.path.abspath(argv[1]) if len(argv) > 1 else os.path.join(REPO, 'tools', 'renders')
NORENDER = os.environ.get('NORENDER') == '1'
SAMPLES = int(os.environ.get('SAMPLES', '48'))
random.seed(11); np.random.seed(11)
TMP = tempfile.mkdtemp(prefix='clubhouse_')
D2R = math.radians

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
COL = bpy.data.collections.new('Clubhouse'); scene.collection.children.link(COL)

# ---------------------------------------------------------------- textures (numpy, tileable, 1 UV unit = 1 m)
def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]

def save_img(name, a):
    h, w = a.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32); rgba[..., :3] = np.clip(a[..., :3], 0, 1)
    img.pixels = rgba.flatten().tolist()
    p = os.path.join(TMP, name + '.png'); img.filepath_raw = p; img.file_format = 'PNG'; img.save()
    img = bpy.data.images.load(p); img.colorspace_settings.name = 'sRGB'
    return img

def height_to_normal(hgt, k=2.0):
    gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * k; gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * k
    n = np.stack([-gx, gy, np.ones_like(hgt)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * .5 + .5

def save_normal(name, hgt, k=2.0):
    img = save_img(name, height_to_normal(hgt, k)); img.colorspace_settings.name = 'Non-Color'; return img

def tile_noise(h, w, fx, fy, seed):
    """smooth tileable noise from a few integer-frequency sines, 0..1"""
    r = np.random.RandomState(seed); y, x = np.mgrid[0:h, 0:w]; v = np.zeros((h, w))
    for _ in range(5):
        a, b = r.randint(0, fx + 1), r.randint(0, fy + 1); ph = r.rand() * 6.28; amp = r.rand() + .3
        v += amp * np.sin(2 * np.pi * (a * x / w + b * y / h) + ph)
    v -= v.min(); v /= max(v.max(), 1e-6); return v

def wood_tex(name, size=256, planks=8, base=(.74, .5, .28), var=.14, seed=1, seam=.55, vertical=False):
    r = np.random.RandomState(seed); a = np.zeros((size, size, 3)); ph = size // planks
    for i in range(planks):
        tone = 1 + (r.rand() - .5) * 2 * var; col = np.array(base) * tone
        y0 = i * ph; g = tile_noise(ph, size, 3 + r.randint(0, 3), 1, seed * 31 + i)
        streak = .5 + .5 * np.sin(np.arange(size) / size * 2 * np.pi * (6 + r.randint(0, 6)) + r.rand() * 6)
        rows = np.arange(ph)[:, None]
        grain = (.9 + .1 * np.sin(rows * (1.2 + r.rand()) + g * 7)) * (.92 + .08 * streak[None, :]) * (.94 + .12 * g)
        a[y0:y0 + ph] = col[None, None, :] * grain[..., None]
        a[y0:y0 + 1] *= seam; a[y0 + ph - 1:y0 + ph] *= .8
        k = r.randint(0, size); a[y0 + 2:y0 + ph - 1, k:k + 1] *= .72  # butt joint
    if vertical: a = np.transpose(a, (1, 0, 2))[:, ::-1]
    return save_img(name, a)

def turf_tex(name, size=256, seed=3):
    r = np.random.RandomState(seed); n = r.rand(size, size)
    v = tile_noise(size, size, 6, 6, seed)
    a = np.zeros((size, size, 3)); a[..., 0] = .13 + .1 * n + .05 * v; a[..., 1] = .42 + .22 * n + .08 * v; a[..., 2] = .12 + .06 * n
    stripe = (np.sin(np.arange(size) / size * 2 * np.pi * 8) * .5 + .5)[None, :]; a *= (.88 + .14 * stripe)[..., None]
    return save_img(name, a)

def carpet_tex(name, size=256, base=(.15, .26, .3), seed=5):
    r = np.random.RandomState(seed); n = r.rand(size, size) * .35 + .65; v = tile_noise(size, size, 4, 4, seed) * .15 + .85
    return save_img(name, np.array(base)[None, None, :] * (n * v)[..., None])

def stone_tex(name, size=128, seed=9):
    r = np.random.RandomState(seed); n = r.rand(size, size); v = tile_noise(size, size, 8, 8, seed)
    a = np.zeros((size, size, 3)); a[..., 0] = .16 + .12 * v + .06 * n; a[..., 1] = .15 + .1 * v + .05 * n; a[..., 2] = .15 + .1 * v + .05 * n
    spots = r.rand(size, size) > .985; a[spots] *= 1.6
    return save_img(name, a)

def leather_tex(name, size=256, base=(.50, .15, .12), seed=21):
    r = np.random.RandomState(seed); pts = r.rand(40, 2) * size; y, x = np.mgrid[0:size, 0:size]
    d = np.full((size, size), 1e9)
    for px, py in pts:  # tileable cell distance (worley) -> pebbled grain
        for ox in (-size, 0, size):
            for oy in (-size, 0, size): d = np.minimum(d, np.hypot(x - px - ox, y - py - oy))
    h = np.clip(d / 22., 0, 1) ** .7; tone = tile_noise(size, size, 3, 3, seed) * .25 + .8
    col = np.array(base)[None, None, :] * (tone * (.78 + .22 * h))[..., None]
    return save_img(name, col), save_normal(name + '_n', h, 3.0)

def fabric_tex(name, size=256, base=(.93, .87, .74), seed=22):
    y, x = np.mgrid[0:size, 0:size]; h = (np.sin(x * 2 * np.pi / 4) * .5 + .5) * .5 + (np.sin(y * 2 * np.pi / 4) * .5 + .5) * .5
    h = h * .6 + np.random.RandomState(seed).rand(size, size) * .4; col = np.array(base)[None, None, :] * (.86 + .14 * h)[..., None]
    return save_img(name, col), save_normal(name + '_n', h, 1.5)

def clap_tex(name, size=256, base=(.93, .89, .80)):
    y = np.arange(size)[:, None] * np.ones((1, size)); board = size // 6; f = (y % board) / board
    h = np.clip(f * 3, 0, 1) * (1 - np.clip((f - .92) * 12, 0, 1)); col = np.array(base)[None, None, :] * (.82 + .18 * h)[..., None]
    col *= (.97 + .03 * tile_noise(size, size, 4, 2, 31))[..., None]
    return save_img(name, col), save_normal(name + '_n', h, 2.5)

def net_tex(name, size=128):
    a = np.zeros((size, size, 4), dtype=np.float32); a[..., :3] = (.08, .08, .09); cell = size // 8
    for i in range(0, size, cell): a[i:i + 2, :, 3] = .85; a[:, i:i + 2, 3] = .85
    img = bpy.data.images.new(name, size, size, alpha=True); img.pixels = a.flatten().tolist()
    p = os.path.join(TMP, name + '.png'); img.filepath_raw = p; img.file_format = 'PNG'; img.save(); img = bpy.data.images.load(p); img.colorspace_settings.name = 'sRGB'; return img

def sky_tex(name, w=512, h=256):
    y = np.linspace(1, 0, h)[:, None] * np.ones((1, w)); a = np.zeros((h, w, 3))
    top = np.array([.36, .62, .93]); hor = np.array([.78, .9, .98]); sea = np.array([.12, .45, .66]); sand = np.array([.8, .72, .52])
    for j in range(h):
        t = 1 - j / (h - 1)  # 1 at top
        if t > .5: c = hor + (top - hor) * ((t - .5) / .5) ** .8
        elif t > .42: c = hor + (sea - hor) * ((.5 - t) / .08)
        elif t > .12: c = sea + (np.array([.3, .65, .8]) - sea) * ((.42 - t) / .3)
        else: c = np.array([.3, .65, .8]) + (sand - np.array([.3, .65, .8])) * ((.12 - t) / .12)
        a[j, :] = c
    return save_img(name, a)

def screen_idle_tex(name, w=512, h=320):
    y, x = np.mgrid[0:h, 0:w]; a = np.zeros((h, w, 3))
    a[..., 0] = .08 + .1 * (y / h); a[..., 1] = .3 + .35 * (1 - y / h); a[..., 2] = .55 + .3 * (1 - y / h)
    a[int(h * .62):, :, 0] = .2; a[int(h * .62):, :, 1] = .5 + .1 * np.sin(x[int(h * .62):] / 9.0); a[int(h * .62):, :, 2] = .2
    return save_img(name, a)

# ---------------------------------------------------------------- materials (Principled BSDF only, so they export to glTF)
def mat(name, col, rough=.5, metal=0., alpha=1., emit=None, emit_strength=1., image=None, coat=0., normal=None, nstrength=1., alpha_img=False, sheen=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(col) if isinstance(col, int) else list(col) + [1]
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
    if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'; m.shadow_method = 'HASHED'; m.use_backface_culling = False
    if emit is not None: b.inputs['Emission Color'].default_value = srgb(emit); b.inputs['Emission Strength'].default_value = emit_strength
    if image is not None:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = image; t.interpolation = 'Linear'
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha_img: m.node_tree.links.new(t.outputs['Alpha'], b.inputs['Alpha']); m.blend_method = 'BLEND'; m.shadow_method = 'HASHED'; m.use_backface_culling = False
    if normal is not None:
        nt = m.node_tree.nodes.new('ShaderNodeTexImage'); nt.image = normal; nt.interpolation = 'Linear'
        nm = m.node_tree.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nstrength
        m.node_tree.links.new(nt.outputs['Color'], nm.inputs['Color']); m.node_tree.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if sheen: b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .5
    return m

T_PINE = wood_tex('tex_pine', 256, 8, (.80, .56, .30), .12, 1)
T_CEDAR = wood_tex('tex_cedar', 256, 6, (.60, .36, .19), .1, 2)
T_FLOOR = wood_tex('tex_floor', 256, 4, (.62, .46, .30), .08, 3, seam=.7)
T_DECK = wood_tex('tex_deck', 256, 8, (.45, .32, .20), .1, 4, seam=.6)
T_TURF = turf_tex('tex_turf')
T_CARPET = carpet_tex('tex_carpet')
T_STONE = stone_tex('tex_stone')
T_SKY = sky_tex('tex_sky')
T_IDLE = screen_idle_tex('tex_idle')
T_LEATHER, N_LEATHER = leather_tex('tex_leather')
T_FABRIC, N_FABRIC = fabric_tex('tex_fabric')
T_FABRIC2, N_FABRIC2 = fabric_tex('tex_fabric_m', base=(.85, .62, .20), seed=24)
T_CLAP, N_CLAP = clap_tex('tex_clap')
T_NET = net_tex('tex_net')
def _grain_normal(name, img_seed, k=2.0):
    r = np.random.RandomState(img_seed); return save_normal(name, tile_noise(256, 256, 2, 12, img_seed) * .6 + r.rand(256, 256) * .4, k)
N_WOOD = _grain_normal('tex_wood_n', 41, 2.5); N_TURF = save_normal('tex_turf_n', np.random.RandomState(7).rand(256, 256), 3.0); N_STEEL = _grain_normal('tex_steel_n', 43, .8)
N_PAD = save_normal('tex_pad_n', np.random.RandomState(9).rand(128, 128) * .5 + tile_noise(128, 128, 5, 5, 9) * .5, 1.2)

M = {}
M['pine'] = mat('pine_boards', 0xffffff, .55, image=T_PINE, normal=N_WOOD, nstrength=.6)
M['cedar'] = mat('cedar_bench', 0xffffff, .5, image=T_CEDAR, normal=N_WOOD, nstrength=.6, coat=.12)
M['floor'] = mat('oak_floor', 0xffffff, .34, image=T_FLOOR, coat=.4, normal=N_WOOD, nstrength=.5)
M['deck'] = mat('bay_deck', 0xffffff, .55, image=T_DECK, normal=N_WOOD, nstrength=.5)
M['turf'] = mat('hitting_turf', 0xffffff, .95, image=T_TURF, normal=N_TURF, nstrength=1.2, sheen=.6)
M['carpet'] = mat('rug', 0xffffff, .95, image=T_CARPET, normal=N_FABRIC, nstrength=.8, sheen=.5)
M['stone'] = mat('sauna_stones', 0xffffff, .85, image=T_STONE)
M['sky'] = mat('window_view', 0xffffff, 1., image=T_SKY, emit=0xffffff, emit_strength=.9)
M['idle'] = mat('screen_idle', 0xffffff, .5, image=T_IDLE, emit=0xffffff, emit_strength=.8)
M['wall'] = mat('wall_cream', 0xffffff, .8, image=T_CLAP, normal=N_CLAP, nstrength=.8)
M['wall_navy'] = mat('wall_green', 0x1f5a3c, .55, coat=.3)
M['ceiling'] = mat('ceiling_white', 0xf4f1ea, .9)
M['beam'] = mat('beam_wood', 0x5b3b22, .6)
M['trim'] = mat('trim_white', 0xf6f3ec, .5)
M['black'] = mat('matte_black', 0x141516, .7)
M['pad'] = mat('acoustic_pad', 0x24272b, .95, normal=N_PAD, nstrength=1., sheen=.4)
M['rubber'] = mat('rubber_mat', 0x2a2b2d, .92)
M['steel'] = mat('steel', 0xc7cbd0, .28, metal=1., normal=N_STEEL, nstrength=.4)
M['darksteel'] = mat('dark_steel', 0x3a3d42, .38, metal=.9, normal=N_STEEL, nstrength=.4)
M['brass'] = mat('brass', 0xc9a14a, .3, metal=1.)
M['white'] = mat('ball_white', 0xfafafa, .3)
M['plastic'] = mat('plastic_grey', 0x6d7278, .45)
M['glass'] = mat('glass', 0xbfe0ea, .04, alpha=.28)
M['net'] = mat('safety_net', 0xffffff, .9, image=T_NET, alpha_img=True)
M['lens'] = mat('lens', 0x101820, .05, metal=.3)
M['led'] = mat('led_warm', 0xfff1d6, .5, emit=0xffe2b0, emit_strength=4.)
M['ledcool'] = mat('led_cool', 0xdff4ff, .5, emit=0xbfe6ff, emit_strength=3.)
M['lamp'] = mat('lamp_glow', 0xffe9c2, .6, emit=0xffcf8a, emit_strength=3.)
M['lmscreen'] = mat('lm_display', 0x0a1a14, .3, emit=0x6cffb0, emit_strength=.6)
M['board'] = mat('tv_board', 0x101820, .3, emit=0xffffff, emit_strength=.6)
M['redleather'] = mat('sofa_leather', 0xffffff, .42, image=T_LEATHER, normal=N_LEATHER, nstrength=.9, coat=.25)
M['tealfab'] = mat('sofa_teal', 0x2d7f86, .8)
M['cream'] = mat('cushion_cream', 0xffffff, .9, image=T_FABRIC, normal=N_FABRIC, nstrength=.8, sheen=.7)
M['mustard'] = mat('cushion_mustard', 0xffffff, .9, image=T_FABRIC2, normal=N_FABRIC2, nstrength=.8, sheen=.7)
M['leaf'] = mat('plant_leaf', 0x2f7a3a, .6)
M['pot'] = mat('plant_pot', 0xb86b3f, .7)
M['bucket'] = mat('bucket_wood', 0xb07a45, .6)
M['hoop'] = mat('bucket_hoop', 0x8d9298, .35, metal=1.)
M['towel_w'] = mat('towel_white', 0xffffff, .95, image=T_FABRIC, normal=N_FABRIC, nstrength=1.2, sheen=.8)
M['towel_b'] = mat('towel_blue', 0x4a86c5, .95)
M['towel_p'] = mat('towel_pink', 0xe58aa6, .95)
M['robe_p'] = mat('robe_pink', 0xf3b2c8, .9)
M['robe_g'] = mat('robe_grey', 0x8e98a3, .9)
M['skin'] = mat('skin_cartoon', 0xf0c4a0, .6)
M['hair_d'] = mat('hair_brown', 0x6b3d1d, .5)
M['hair_b'] = mat('hair_dark', 0x2c2420, .5)
M['eye'] = mat('eye_black', 0x14110f, .3)
M['slipper'] = mat('slipper_white', 0xefece5, .8)
M['ember'] = mat('stove_glow', 0x2a1008, .6, emit=0xd8480f, emit_strength=.5)
M['sand'] = mat('sand_gold', 0xe0b866, .9)
M['mercury'] = mat('thermo_red', 0xd62b1f, .3, emit=0xd62b1f, emit_strength=.6)
M['photo1'] = mat('photo_sea', 0x3f86b5, .5)
M['photo2'] = mat('photo_fairway', 0x4f9a50, .5)
M['photo3'] = mat('photo_sunset', 0xe88a4a, .5)
M['shirtA'] = mat('shirt_red', 0xc4413a, .85)
M['shirtB'] = mat('shirt_blue', 0x3a68c4, .85)
M['shirtC'] = mat('shirt_green', 0x3aa05a, .85)
M['shirtD'] = mat('shirt_yellow', 0xe6c12e, .85)
M['gold'] = mat('trophy_gold', 0xd9b341, .25, metal=1.)
M['cardboard'] = mat('ball_box', 0xdcdcdc, .6)
M['grip'] = mat('club_grip', 0x222222, .7)
M['mirror'] = mat('bar_mirror', 0xd6e2e6, .04, metal=1.)
M['bottle_g'] = mat('bottle_green', 0x2f8a46, .1, alpha=.8)
M['bottle_a'] = mat('bottle_amber', 0xb8691f, .1, alpha=.85)
M['bottle_c'] = mat('bottle_clear', 0xd9eef4, .06, alpha=.45)
M['bottle_r'] = mat('bottle_red', 0xa3243a, .1, alpha=.85)
M['amber'] = mat('beer_amber', 0xe3a52a, .15, alpha=.9)
M['shaft'] = mat('club_shaft', 0xb8bcc2, .2, metal=1.)

# ---------------------------------------------------------------- geometry helpers (bmesh, so thousands of small parts stay quick)
SPECIAL = set()           # objects that stay separate (driven by JS)
ALL = []                  # (object, group)
GROUPS = {}
def group(name):
    e = bpy.data.objects.new(name, None); COL.objects.link(e); GROUPS[name] = e; return e
G_LOBBY, G_BAY1, G_BAY2, G_SAUNA = group('lobby'), group('bay1'), group('bay2'), group('sauna')
CUR = [G_LOBBY]

def box_uv(bm, unit=None):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            u, v = ((c.y, c.z) if ax == 0 else (c.x, c.z) if ax == 1 else (c.x, c.y))
            if ax == 0 and n.x < 0: u = -u
            if ax == 1 and n.y > 0: u = -u  # a +Y face is seen from the other side: keep text and grain the right way round
            l[uv].uv = (u, v)
    if unit:
        xs = [l[uv].uv[0] for f in bm.faces for l in f.loops]; ys = [l[uv].uv[1] for f in bm.faces for l in f.loops]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        for f in bm.faces:
            for l in f.loops: l[uv].uv = ((l[uv].uv[0] - x0) / max(x1 - x0, 1e-6), (l[uv].uv[1] - y0) / max(y1 - y0, 1e-6))

def finish(name, bm, loc, rot, m, smooth=False, grp=None, special=False, sub=0):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = bool(smooth) and smooth != 'auto'
    if smooth == 'auto':
        for p in me.polygons: p.use_smooth = True
        me.use_auto_smooth = True; me.auto_smooth_angle = D2R(38)
    ob = bpy.data.objects.new(name, me); COL.objects.link(ob)
    ob.location = loc; ob.rotation_euler = [D2R(a) for a in rot]
    me.materials.append(M[m] if isinstance(m, str) else m)
    g = grp or CUR[0]; ob.parent = g
    if sub:
        md = ob.modifiers.new('sub', 'SUBSURF'); md.levels = sub; md.render_levels = sub
        with bpy.context.temp_override(object=ob, active_object=ob): bpy.ops.object.modifier_apply(modifier=md.name)
        for p in ob.data.polygons: p.use_smooth = True
    if special: SPECIAL.add(ob)
    ALL.append((ob, g)); return ob

def box(name, loc, size, m, rot=(0, 0, 0), bevel=0., unit=False, special=False, grp=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bm.normal_update()
    b = min(bevel, .45 * min(size))
    if b > .002: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=3 if b >= .012 else 2, affect='EDGES'); bm.normal_update()
    box_uv(bm, unit)
    return finish(name, bm, loc, rot, m, 'auto' if b > .002 else False, grp, special)

def soft(name, loc, size, m, rot=(0, 0, 0), bevel=.05, sub=2, grp=None):
    """a pillowy, rounded block (sofas, cushions, seats): bevelled box, then subdivision"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bm.normal_update(); b = min(bevel, .4 * min(size)); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=2, affect='EDGES'); bm.normal_update(); box_uv(bm)
    return finish(name, bm, loc, rot, m, True, grp, False, sub)

def cyl(name, loc, r, h, m, rot=(0, 0, 0), r2=None, seg=24, smooth=True, special=False, grp=None, caps=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h, calc_uvs=True)
    return finish(name, bm, loc, rot, m, smooth, grp, special)

def sphere(name, loc, r, m, scale=(1, 1, 1), rot=(0, 0, 0), seg=16, rings=10, special=False, grp=None):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r, calc_uvs=True)
    for v in bm.verts: v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    return finish(name, bm, loc, rot, m, True, grp, special)

def text(name, s, loc, size, m, rot=(90, 0, 0), extrude=.02, special=False, align='CENTER'):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = s; cu.size = size; cu.extrude = extrude; cu.align_x = align; cu.align_y = 'CENTER'
    ob = bpy.data.objects.new(name, cu); COL.objects.link(ob); ob.location = loc; ob.rotation_euler = [D2R(a) for a in rot]
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.convert(target='MESH'); ob = bpy.context.view_layer.objects.active; ob.select_set(False)
    ob.data.materials.clear(); ob.data.materials.append(M[m]); ob.parent = CUR[0]; ob.name = name
    if special: SPECIAL.add(ob)
    ALL.append((ob, CUR[0])); return ob

def prism_roof(name, loc, size, m):  # simple wedge
    return box(name, loc, size, m)

def mirror_x(x, cx): return 2 * cx - x

# ---------------------------------------------------------------- the lobby shell
HALL_W, HALL_D, HALL_H = 16., 10., 3.8
CUR[0] = G_LOBBY
box('floor_lobby', (0, 0, -.05), (HALL_W, HALL_D, .1), 'floor')
box('ceiling_lobby', (0, 0, HALL_H + .05), (HALL_W, HALL_D, .1), 'ceiling')
# walls: north (bays), west (pro shop), east (sauna door), south (entrance)
box('wall_north', (0, 5.05, HALL_H / 2), (HALL_W + .2, .1, HALL_H), 'wall')
box('wall_west', (-8.05, 0, HALL_H / 2), (.1, HALL_D, HALL_H), 'wall')
# east wall with the sauna door gap (y -.55..+.55)
box('wall_east_a', (8.05, 2.725, HALL_H / 2), (.1, 4.55, HALL_H), 'wall'); box('wall_east_b', (8.05, -2.725, HALL_H / 2), (.1, 4.55, HALL_H), 'wall')
box('wall_east_top', (8.05, 0, 2.95 + .425), (.1, 1.0, .85), 'wall')
# south wall with the entrance (x -.9..+.9) and big sea windows either side
box('wall_south_a', (-5.7, -5.05, HALL_H / 2), (4.6, .1, HALL_H), 'wall'); box('wall_south_b', (5.7, -5.05, HALL_H / 2), (4.6, .1, HALL_H), 'wall')
box('wall_south_top', (0, -5.05, 2.45 + .675), (1.8, .1, 1.35), 'wall')
box('wall_south_low1', (-2.2, -5.05, .5), (2.4, .1, 1.0), 'wall'); box('wall_south_low2', (2.2, -5.05, .5), (2.4, .1, 1.0), 'wall')
box('wall_south_up1', (-2.2, -5.05, 3.3), (2.4, .1, 1.0), 'wall'); box('wall_south_up2', (2.2, -5.05, 3.3), (2.4, .1, 1.0), 'wall')
for sx in (-1, 1):  # windows beside the door: mullions + glass
    for i, x in enumerate((1.0, 2.2, 3.4)):
        box('mullion_s%d_%d' % (sx, i), (sx * x, -5.0, 2.0), (.06, .08, 2.0), 'trim')
    box('winframe_t_%d' % sx, (sx * 2.2, -5.0, 3.0), (2.5, .1, .07), 'trim'); box('winframe_b_%d' % sx, (sx * 2.2, -5.0, 1.0), (2.5, .1, .07), 'trim')
    box('glass_s%d' % sx, (sx * 2.2, -5.04, 2.0), (2.4, .02, 2.0), 'glass')
# sky and sea behind the south windows
box('view_south', (0, -7.5, 2.4), (14, .05, 6.5), 'sky', unit=True)
# glass entrance door frame
box('door_frame_l', (-.92, -5.0, 1.2), (.08, .14, 2.45), 'darksteel'); box('door_frame_r', (.92, -5.0, 1.2), (.08, .14, 2.45), 'darksteel'); box('door_frame_t', (0, -5.0, 2.45), (1.92, .14, .1), 'darksteel')
box('door_leaf_l', (-.45, -5.02, 1.2), (.86, .04, 2.3), 'glass'); box('door_leaf_r', (.45, -5.02, 1.2), (.86, .04, 2.3), 'glass')
for x in (-.45, .45): box('door_pull_%s' % x, (x * .15 + (-.05 if x < 0 else .05), -4.95, 1.1), (.03, .03, .5), 'steel')
# skirting and ceiling beams
box('skirt_w', (-7.95, 0, .07), (.1, 9.9, .14), 'trim'); box('skirt_n', (0, 4.95, .07), (15.8, .1, .14), 'trim'); box('skirt_s', (0, -4.95, .07), (15.8, .1, .14), 'trim')
for i in range(-3, 4): box('beam_%d' % i, (i * 2.3, 0, HALL_H - .12), (.22, 9.9, .24), 'beam', bevel=.02)
box('beam_long_n', (0, 4.2, HALL_H - .2), (15.8, .28, .3), 'beam', bevel=.02); box('beam_long_s', (0, -4.2, HALL_H - .2), (15.8, .28, .3), 'beam', bevel=.02)
# ceiling lights along the beams (warm discs)
for i in range(-3, 4):
    for y in (-2.2, 1.8): cyl('downlight_%d_%d' % (i, int(y * 10)), (i * 2.3, y, HALL_H - .015), .13, .03, 'lamp')
# a navy feature band on the west wall and framed photos
box('band_w', (-7.97, 0, 1.5), (.04, 9.8, 2.0), 'wall_navy')
for i, (m, y) in enumerate((('photo1', -3.3), ('photo2', -2.1), ('photo3', 3.2))):
    box('frame_%d' % i, (-7.93, y, 2.25), (.04, 1.0, .75), 'trim', bevel=.01); box('photo_%d' % i, (-7.9, y, 2.25), (.02, .88, .63), m)
# the sauna door in the east wall (a real door with a small window and a sign)
box('sauna_frame_l', (8.0, -.58, 1.2), (.14, .08, 2.45), 'trim'); box('sauna_frame_r', (8.0, .58, 1.2), (.14, .08, 2.45), 'trim'); box('sauna_frame_t', (8.0, 0, 2.45), (.14, 1.24, .1), 'trim')
box('sauna_door', (7.94, 0, 1.2), (.06, 1.0, 2.3), 'cedar', bevel=.01, special=True)
box('sauna_door_win', (7.9, 0, 1.55), (.03, .4, .55), 'glass'); box('sauna_door_handle', (7.88, .35, 1.05), (.05, .05, .35), 'brass', bevel=.01)
text('sign_sauna', 'SAUNA', (7.9, 0, 2.75), .3, 'brass', rot=(90, 0, -90), extrude=.02)
box('towel_rack', (7.9, 1.55, 1.3), (.06, 1.2, .05), 'brass'); box('towel_a', (7.84, 1.2, 1.05), (.04, .35, .55), 'towel_w'); box('towel_b', (7.84, 1.6, 1.05), (.04, .35, .55), 'towel_b'); box('towel_c', (7.84, 1.95, 1.05), (.04, .35, .55), 'towel_p')
text('sign_towels', 'TOWELS', (7.9, 1.55, 1.8), .14, 'trim', rot=(90, 0, -90), extrude=.01)
box('sauna_bench', (7.55, 1.6, .24), (.5, 1.4, .08), 'cedar', bevel=.01)
for y in (1.1, 2.1): box('sauna_bench_leg_%s' % y, (7.55, y, .12), (.4, .06, .24), 'cedar')

# ---------------------------------------------------------------- pro shop (west wall)
CUR[0] = G_LOBBY
text('sign_proshop', 'PRO SHOP', (-7.9, -.2, 3.15), .34, 'brass', rot=(90, 0, 90), extrude=.025)
# counter (L shape) with a wooden top
box('counter_base', (-4.6, -.9, .55), (.9, 4.2, 1.1), 'wall_navy', bevel=.02); box('counter_top', (-4.6, -.9, 1.12), (1.1, 4.4, .06), 'cedar', bevel=.015)
box('counter_return', (-5.9, -3.1, .55), (2.4, .9, 1.1), 'wall_navy', bevel=.02); box('counter_top2', (-5.9, -3.1, 1.12), (2.6, 1.1, .06), 'cedar', bevel=.015)
box('counter_kick', (-4.6, -.9, .06), (.95, 4.25, .12), 'black')
# the till and a little card machine, a bowl of tees, scoreboard sign
box('till_body', (-4.75, -1.8, 1.25), (.42, .38, .2), 'darksteel', bevel=.015); box('till_screen', (-4.78, -1.8, 1.42), (.3, .03, .2), 'lmscreen', rot=(0, 0, 0))
box('till_keys', (-4.62, -1.8, 1.17), (.26, .22, .03), 'plastic')
cyl('tee_bowl', (-4.7, .3, 1.19), .12, .08, 'white', r2=.09); 
for i in range(9): cyl('tee_%d' % i, (-4.7 + random.uniform(-.06, .06), .3 + random.uniform(-.06, .06), 1.25 + random.uniform(0, .02)), .008, .06, 'brass', seg=8, rot=(random.uniform(-40, 40), random.uniform(-40, 40), 0))
# back shelves with balls, caps, shirts, clubs
box('shelf_back', (-7.7, -.2, 1.6), (.5, 8.6, 3.2), 'cedar', bevel=.02)
for z in (.9, 1.5, 2.1, 2.7): box('shelf_board_%.1f' % z, (-7.5, -.2, z), (.45, 8.4, .04), 'trim')
for i in range(12):
    y = -4.0 + i * .66; m = ('shirtA', 'shirtB', 'shirtC', 'shirtD')[i % 4]
    box('polo_%d' % i, (-7.5, y, 1.56), (.3, .45, .1 + .03 * (i % 3)), m, bevel=.02)
    if i % 2 == 0: box('polo2_%d' % i, (-7.5, y, 1.68), (.28, .44, .09), ('shirtB', 'shirtD', 'shirtA', 'shirtC')[i % 4], bevel=.02)
for i in range(10):
    y = -3.9 + i * .78; box('ballbox_%d' % i, (-7.5, y, 2.18), (.28, .24, .1), 'cardboard', bevel=.01); box('ballbox_stripe_%d' % i, (-7.5 + .0, y, 2.18), (.29, .08, .105), ('shirtA', 'shirtB', 'shirtC')[i % 3])
    for k in range(3): sphere('ball_%d_%d' % (i, k), (-7.46, y - .06 + k * .06, 2.3), .021, 'white', seg=10, rings=6)
for i in range(8):
    y = -3.6 + i * .95; sphere('cap_%d' % i, (-7.5, y, 2.82), .13, ('shirtA', 'shirtB', 'shirtC', 'shirtD', 'wall_navy', 'towel_w', 'robe_p', 'cedar')[i], scale=(1, 1, .6)); box('cap_peak_%d' % i, (-7.36, y, 2.78), (.14, .2, .02), ('shirtA', 'shirtB', 'shirtC', 'shirtD', 'wall_navy', 'towel_w', 'robe_p', 'cedar')[i])
# club display rack (irons on a wall board) and a driver on stands
for i in range(7):
    y = 2.6 + i * .22
    cyl('rack_iron_%d' % i, (-7.45, y, 1.55), .007, 1.0, 'shaft', seg=8, smooth=True, rot=(0, 8, 0)); cyl('rack_grip_%d' % i, (-7.45 + .02, y, 2.0), .012, .25, 'grip', seg=8, rot=(0, 8, 0))
    box('rack_head_%d' % i, (-7.38, y, 1.05), (.1, .035, .07), 'steel', rot=(0, 0, 25))
box('rack_board', (-7.9, 3.1, 1.55), (.04, 1.6, 1.4), 'wall_navy')
# trophy cabinet (glass front) next to the counter
box('cabinet', (-7.55, -4.4, 1.0), (.5, .9, 2.0), 'cedar', bevel=.02); box('cabinet_glass', (-7.28, -4.4, 1.15), (.02, .8, 1.5), 'glass')
for i, z in enumerate((.62, 1.05, 1.5)):
    box('cab_shelf_%d' % i, (-7.45, -4.4, z), (.3, .8, .02), 'trim')
    cyl('trophy_cup_%d' % i, (-7.45, -4.4, z + .14), .06, .2, 'gold', r2=.1); cyl('trophy_base_%d' % i, (-7.45, -4.4, z + .03), .07, .05, 'cedar')
# the lobby TV (scoreboard for the hot-seat game), on the east wall north end
box('tv_frame', (7.93, 3.3, 2.15), (.08, 2.3, 1.38), 'black', bevel=.015); box('board_lobby', (7.88, 3.3, 2.15), (.02, 2.2, 1.28), 'board', unit=True, special=True)
box('tv_stand', (7.9, 3.3, 1.35), (.12, .9, .06), 'darksteel')

# ---------------------------------------------------------------- lounge: sofas, rug, low table, plants
box('rug', (0, -2.2, .008), (4.6, 3.0, .016), 'carpet', bevel=.004)
for sx in (-1, 1):
    X = sx * 1.9
    soft('sofa_base_%d' % sx, (X, -2.2, .28), (.95, 2.3, .42), 'redleather', bevel=.07, sub=2); soft('sofa_back_%d' % sx, (X + sx * .38, -2.2, .68), (.22, 2.3, .62), 'redleather', bevel=.08, sub=2)
    soft('sofa_arm_a_%d' % sx, (X, -3.28, .46), (.95, .2, .6), 'redleather', bevel=.07, sub=2); soft('sofa_arm_b_%d' % sx, (X, -1.12, .46), (.95, .2, .6), 'redleather', bevel=.07, sub=2)
    for x2 in (-.38, .38): 
        for y2 in (-3.28, -1.12): box('sofa_foot_%d_%s_%s' % (sx, x2, y2), (X + x2, y2, .04), (.06, .06, .08), 'brass', bevel=.01)
    for k, y in enumerate((-2.75, -2.2, -1.65)): soft('sofa_cushion_%d_%d' % (sx, k), (X - sx * .06, y, .56), (.72, .52, .16), 'cream' if k != 1 else 'mustard', bevel=.05, sub=1)
    soft('sofa_pillow_%d' % sx, (X + sx * .22, -1.4, .78), (.1, .36, .34), 'mustard' if sx > 0 else 'cream', rot=(0, 0, 0), bevel=.04, sub=1)
box('table_top', (0, -2.2, .42), (1.1, 1.1, .05), 'cedar', bevel=.01)
for x in (-.45, .45):
    for y in (-2.65, -1.75): cyl('table_leg_%s_%s' % (x, y), (x, y, .2), .025, .4, 'darksteel', seg=8)
cyl('mug_a', (-.2, -2.1, .5), .04, .09, 'towel_w', seg=12); cyl('mug_b', (.25, -2.35, .5), .04, .09, 'towel_b', seg=12)
box('magazine', (.1, -2.0, .46), (.3, .22, .015), 'photo3')
def plant(name, x, y, s=1.):
    cyl(name + '_pot', (x, y, .3 * s), .22 * s, .6 * s, 'pot', r2=.17 * s)
    for i in range(9):
        a = i / 9 * 6.28; sphere('%s_leaf_%d' % (name, i), (x + math.cos(a) * .16 * s, y + math.sin(a) * .16 * s, (.85 + .1 * (i % 3)) * s), .2 * s, 'leaf', scale=(.3, .12, 1), rot=(0, 18 * (1 if i % 2 else -1), math.degrees(a)), seg=8, rings=6)
plant('plant_a', -7.3, 4.2, 1.1); plant('plant_b', 7.35, -1.5, 1.2); plant('plant_c', 7.35, 4.3, .8); plant('plant_d', -.0, 4.3, 1.0)
# a standing golf bag by the door
cyl('bag', (3.0, -4.4, .5), .17, 1.0, 'wall_navy', r2=.15); cyl('bag_top', (3.0, -4.4, 1.02), .18, .04, 'darksteel')
for i, h in enumerate((1.45, 1.38, 1.5, 1.42)): cyl('bag_club_%d' % i, (3.0 + (i - 1.5) * .05, -4.4, h - .1), .01, h - .1 + .8, 'shaft', seg=6)
text('sign_welcome', 'CLUBHOUSE', (0, -4.85, 3.28), .3, 'brass', rot=(90, 0, 180), extrude=.025)

# ---------------------------------------------------------------- the two simulator bays (north wall)
SCR_W, SCR_H = 4.8, 3.0
def bay(n, cx):
    g = G_BAY1 if n == 1 else G_BAY2; CUR[0] = g; p = 'b%d_' % n
    # padded alcove behind and around the screen
    box(p + 'back_base', (cx, 4.985, 1.9), (6.6, .03, 3.8), 'black')
    for i in range(6):
        for j in range(3):
            if 1.2 < i * 1.1 - 2.75 + .55 + 2.75 and False: pass
            soft(p + 'padp_%d_%d' % (i, j), (cx - 2.75 + i * 1.1, 4.94, .65 + j * 1.2), (1.04, .07, 1.14), 'pad', bevel=.025, sub=1)
    for sx in (-1, 1):
        box(p + 'side_%d' % sx, (cx + sx * 3.28, 3.2, 1.7), (.1, 3.6, 3.4), 'black')
        for k in range(3): soft(p + 'sidepad_%d_%d' % (sx, k), (cx + sx * 3.22, 1.95 + k * 1.2, 1.7), (.06, 1.1, 3.2), 'pad', bevel=.02, sub=1)
        box(p + 'net_side_%d' % sx, (cx + sx * 2.9, 3.0, 2.2), (.01, 3.0, 2.7), 'net')
        for yy in (1.55, 4.45): cyl(p + 'net_post_%d_%s' % (sx, yy), (cx + sx * 2.9, yy, 1.8), .02, 3.6, 'darksteel', seg=10)
    box(p + 'net_top', (cx, 3.1, 3.05), (5.6, 3.0, .01), 'net')
    box(p + 'ceil', (cx, 3.2, 3.55), (6.6, 3.6, .1), 'pad')
    box(p + 'valance', (cx, 1.45, 3.4), (6.6, .1, .5), 'wall_navy')
    box(p + 'frame', (cx, 4.9, 2.1), (SCR_W + .3, .06, SCR_H + .3), 'black', bevel=.02)
    box('screen_bay%d' % n, (cx, 4.86, 2.1), (SCR_W, .02, SCR_H), 'idle', unit=True, special=True)
    text(p + 'sign', 'BAY %d' % n, (cx, 4.7, 3.55 - .0), .28, 'brass', rot=(90, 0, 180), extrude=.02) if False else None
    text('sign_bay%d' % n, 'BAY %d' % n, (cx, 1.38, 3.42), .26, 'brass', rot=(90, 0, 0), extrude=.02)
    # deck and turf, rubber surround
    box(p + 'deck', (cx, 3.2, .06), (6.4, 3.5, .12), 'deck', bevel=.01)
    box(p + 'turf_big', (cx, 3.5, .125), (3.4, 1.6, .02), 'turf', bevel=.005)
    box(p + 'mat_rubber', (cx, 1.9, .14), (1.7, 1.7, .05), 'rubber', bevel=.015); box(p + 'mat_turf', (cx, 1.9, .17), (1.35, 1.35, .03), 'turf', bevel=.006)
    box(p + 'mat_edge_a', (cx - .75, 1.9, .165), (.04, 1.4, .02), 'white'); box(p + 'mat_edge_b', (cx + .75, 1.9, .165), (.04, 1.4, .02), 'white')
    cyl(p + 'tee', (cx, 2.2, .205), .006, .04, 'brass', seg=8); sphere('ball_bay%d' % n, (cx, 2.2, .232), .026, 'white', seg=12, rings=8, special=True)
    # launch monitor on a stand beside the mat
    cyl(p + 'lm_stand', (cx + 1.3, 1.95, .5), .028, .9, 'steel', seg=20); cyl(p + 'lm_foot', (cx + 1.3, 1.95, .03), .2, .05, 'darksteel', r2=.18, seg=32)
    soft(p + 'lm_body', (cx + 1.3, 1.95, 1.02), (.54, .07, .4), 'black', rot=(-18, 0, 0), bevel=.025, sub=1); box(p + 'lm_bezel', (cx + 1.3, 1.912, 1.025), (.47, .01, .33), 'darksteel', rot=(-18, 0, 0), bevel=.006)
    box('lm_bay%d' % n, (cx + 1.3, 1.9, 1.03), (.44, .01, .3), 'lmscreen', rot=(-18, 0, 0), unit=True, special=True)
    # small radar unit behind the ball
    soft(p + 'radar', (cx, 1.35, .3), (.28, .2, .18), 'darksteel', bevel=.04, sub=1); sphere(p + 'radar_eye', (cx, 1.24, .3), .04, 'ledcool', seg=10, rings=6)
    # projector on a ceiling bracket pointed at the screen
    cyl(p + 'proj_rod', (cx, 3.0, 3.4), .025, .3, 'darksteel', seg=16); box(p + 'proj_plate', (cx, 3.0, 3.24), (.5, .4, .03), 'darksteel', bevel=.01)
    soft(p + 'proj_body', (cx, 3.0, 3.09), (.44, .38, .15), 'trim', bevel=.04, sub=1); box(p + 'proj_top', (cx, 3.0, 3.17), (.36, .3, .01), 'darksteel')
    cyl(p + 'proj_barrel', (cx, 3.22, 3.09), .075, .1, 'darksteel', rot=(-90, 0, 0), seg=32); cyl(p + 'proj_ring', (cx, 3.27, 3.09), .068, .03, 'steel', rot=(-90, 0, 0), seg=32); cyl(p + 'proj_lens', (cx, 3.285, 3.09), .055, .02, 'lens', rot=(-90, 0, 0), seg=32)
    for k in range(6): box(p + 'proj_vent_%d' % k, (cx - .12 + k * .048, 2.81, 3.09), (.02, .02, .09), 'black')
    sphere(p + 'proj_led', (cx + .17, 3.19, 3.14), .012, 'ledcool', seg=8, rings=6)
    for sx in (-1, 1): box(p + 'proj_arm_%d' % sx, (cx + sx * .15, 3.0, 3.2), (.03, .3, .03), 'darksteel', bevel=.008)
    # translucent beam of light from the lens to the screen (a rectangular frustum)
    bm = bmesh.new(); lensp = (cx, 3.22, 3.09); sc = (cx, 4.83, 2.1)
    vs = [bm.verts.new(v) for v in [(lensp[0] - .04, lensp[1], lensp[2] - .03), (lensp[0] + .04, lensp[1], lensp[2] - .03), (lensp[0] + .04, lensp[1], lensp[2] + .03), (lensp[0] - .04, lensp[1], lensp[2] + .03),
        (sc[0] - SCR_W / 2, sc[1], sc[2] - SCR_H / 2), (sc[0] + SCR_W / 2, sc[1], sc[2] - SCR_H / 2), (sc[0] + SCR_W / 2, sc[1], sc[2] + SCR_H / 2), (sc[0] - SCR_W / 2, sc[1], sc[2] + SCR_H / 2)]]
    for i in range(4): bm.faces.new((vs[i], vs[(i + 1) % 4], vs[4 + (i + 1) % 4], vs[4 + i]))
    bm.normal_update(); beam = finish(p + 'beam', bm, (0, 0, 0), (0, 0, 0), mat('beam_light', 0xfff8e0, 1., alpha=.05, emit=0xfff8e0, emit_strength=.15), False)
    # side wall strip lights and a club stand + ball dispenser + stool
    for sx in (-1, 1): box(p + 'led_strip_%d' % sx, (cx + sx * 3.22, 3.2, 3.3), (.03, 3.2, .05), 'led')
    soft(p + 'ball_tower', (cx - 1.5, 1.9, .55), (.3, .3, 1.1), 'darksteel', bevel=.05, sub=1); cyl(p + 'ball_tower_cap', (cx - 1.5, 1.9, 1.12), .17, .1, 'steel')
    for k in range(3): sphere('%sball_stack_%d' % (p, k), (cx - 1.5, 1.9 - .07 * k + .07, 1.2 + .02 * k), .028, 'white', seg=8, rings=6)
    cyl(p + 'stool_top', (cx - 2.2, 2.9, .62), .21, .08, 'redleather', seg=32); cyl(p + 'stool_leg', (cx - 2.2, 2.9, .3), .03, .6, 'darksteel', seg=8)
    for k in range(4): box(p + 'stool_foot_%d' % k, (cx - 2.2 + math.cos(k * 1.57 + .8) * .14, 2.9 + math.sin(k * 1.57 + .8) * .14, .015), (.3, .03, .03), 'darksteel', rot=(0, 0, math.degrees(k * 1.57 + .8)))
    # a club leaning on the stand (a driver)
    cyl(p + 'club_shaft', (cx - 1.4, 1.65, .7), .007, 1.2, 'shaft', seg=8, rot=(14, 0, 0)); sphere(p + 'club_head', (cx - 1.4, 1.35, .09), .045, 'darksteel', scale=(1.5, 1, .8), seg=10, rings=6)
    # a tidy cable tray and a little bay number plate at the mat
    box(p + 'plate', (cx, 1.2, .08), (.5, .12, .02), 'brass'); 

bay(1, -3.9); bay(2, 3.9)
# bay divider between the two (a half-height wall with a rail) so they read as two bays from the lobby
CUR[0] = G_LOBBY
box('divider_wall', (0, 3.2, .7), (.3, 3.6, 1.4), 'wall_navy', bevel=.02); box('divider_top', (0, 3.2, 1.42), (.38, 3.6, .05), 'cedar', bevel=.01)
box('divider_rail', (0, 1.45, .9), (.1, .1, 1.8), 'wall_navy', bevel=.02)
# wooden step up into the bays and a front lip
box('bay_step', (0, 1.45, .06), (16.0, .06, .12), 'cedar')

# ---------------------------------------------------------------- the sauna annex
SX0, SX1, SY0, SY1, SH = 8.3, 12.7, -1.8, 1.8, 2.5
CUR[0] = G_SAUNA
box('sauna_floor', ((SX0 + SX1) / 2, 0, -.04), (SX1 - SX0, SY1 - SY0, .08), 'floor')
for i in range(8): box('duckboard_%d' % i, (9.1 + i * .22, -.1, .035), (.17, 1.9, .03), 'cedar', bevel=.004)
box('duck_rail_a', (9.1 + .2, -.1, .015), (.04, 2.0, .03), 'beam'); box('duck_rail_b', (9.1 + 1.5, -.1, .015), (.04, 2.0, .03), 'beam')
box('sauna_ceiling', ((SX0 + SX1) / 2, 0, SH + .03), (SX1 - SX0 + .2, SY1 - SY0 + .2, .06), 'pine')
box('sauna_wall_n', ((SX0 + SX1) / 2, SY1 + .03, SH / 2), (SX1 - SX0 + .2, .06, SH), 'pine'); box('sauna_wall_s', ((SX0 + SX1) / 2, SY0 - .03, SH / 2), (SX1 - SX0 + .2, .06, SH), 'pine')
box('sauna_wall_e', (SX1 + .03, 0, SH / 2), (.06, SY1 - SY0, SH), 'pine')
box('sauna_wall_w_a', (SX0 - .03, 1.25, SH / 2), (.06, 1.3, SH), 'pine'); box('sauna_wall_w_b', (SX0 - .03, -1.25, SH / 2), (.06, 1.1, SH), 'pine'); box('sauna_wall_w_t', (SX0 - .03, 0, 2.2 + .15), (.06, .8, .3), 'pine')
box('sauna_door_in', (SX0 + .0, -.32, 1.1), (.05, .1, 2.2), 'cedar')  # door leaf, ajar
# ceiling and wall trim
for y in (-1.6, 0, 1.6): box('s_ceil_beam_%s' % y, ((SX0 + SX1) / 2, y, SH - .05), (SX1 - SX0, .1, .1), 'beam', bevel=.01)
box('s_trim_n', ((SX0 + SX1) / 2, SY1 - .03, .08), (SX1 - SX0, .04, .16), 'cedar'); box('s_trim_s', ((SX0 + SX1) / 2, SY0 + .03, .08), (SX1 - SX0, .04, .16), 'cedar')
# benches: lower and upper tier on the north wall, short bench on the east wall beside the stove
for i, (y0, z, d) in enumerate(((.95, .5, .55), (1.45, 1.0, .6))):
    box('bench_top_%d' % i, ((9.8 + 12.55) / 2, y0 + (0 if i == 0 else .0), z), (12.55 - 9.8, d, .06), 'cedar', bevel=.01)
    for k in range(5): box('bench_slat_%d_%d' % (i, k), ((9.8 + 12.55) / 2, y0 - d / 2 + .05 + k * .1, z + .004), (12.55 - 9.8, .012, .062), 'beam')
    for x in (10.1, 11.2, 12.3): box('bench_leg_%d_%s' % (i, x), (x, y0, z / 2), (.07, d - .06, z - .03), 'cedar')
box('bench_back_rail', ((9.8 + 12.55) / 2, SY1 - .09, 1.5), (12.55 - 9.8, .06, .08), 'cedar'); box('bench_back_rail2', ((9.8 + 12.55) / 2, SY1 - .09, 1.8), (12.55 - 9.8, .06, .08), 'cedar')
box('bench_east_top', (SX1 - .3, -.25, .5), (.55, 1.5, .06), 'cedar', bevel=.01)
for y in (-.8, .3): box('bench_east_leg_%s' % y, (SX1 - .3, y, .24), (.5, .07, .46), 'cedar')
for k in range(4): box('bench_east_slat_%d' % k, (SX1 - .3 - .22 + k * .15, -.25, .533), (.012, 1.5, .002), 'beam')
# a folded towel on the upper bench (and a wooden headrest log at the far end)
cyl('headrest', (12.35, 1.62, 1.1), .055, .4, 'cedar', rot=(90, 0, 0)); box('folded_towel', (10.6, 1.55, 1.07), (.5, .32, .09), 'towel_b', bevel=.03); box('folded_towel2', (10.6, 1.55, 1.15), (.4, .3, .06), 'towel_w', bevel=.025)
# the stove: steel box, stone basket and chimney in the south-east corner, with a wooden guard rail
SXC, SYC = 12.05, -1.25
box('stove_body', (SXC, SYC, .42), (.6, .6, .84), 'darksteel', bevel=.03); box('stove_door', (SXC - .31, SYC, .38), (.02, .34, .4), 'black', bevel=.01); box('stove_glow', (SXC - .32, SYC, .38), (.01, .26, .3), 'ember')
box('stove_top', (SXC, SYC, .86), (.64, .64, .04), 'steel', bevel=.01)
for sx in (-1, 1):
    for sy in (-1, 1): box('stove_leg_%d_%d' % (sx, sy), (SXC + sx * .24, SYC + sy * .24, .05), (.06, .06, .1), 'black')
box('basket_f', (SXC - .26, SYC, 1.0), (.03, .52, .24), 'steel'); box('basket_b', (SXC + .26, SYC, 1.0), (.03, .52, .24), 'steel'); box('basket_l', (SXC, SYC - .26, 1.0), (.52, .03, .24), 'steel'); box('basket_r', (SXC, SYC + .26, 1.0), (.52, .03, .24), 'steel')
st = random.Random(4)
for i in range(38):  # hot stones piled in the basket
    a = st.uniform(0, 6.28); rr = st.uniform(0, .21); layer = i // 16
    sphere('stone_%d' % i, (SXC + math.cos(a) * rr, SYC + math.sin(a) * rr, .92 + layer * .1 + st.uniform(0, .04)), st.uniform(.05, .075), 'stone', scale=(1, st.uniform(.75, 1), st.uniform(.65, .9)), rot=(st.uniform(0, 40), st.uniform(0, 40), st.uniform(0, 360)), seg=8, rings=6)
cyl('chimney', (SXC + .15, SYC + .15, 1.7), .05, 1.5, 'darksteel', seg=14)
box('guard_post_a', (SXC - .55, SYC - .5, .45), (.06, .06, .9), 'cedar'); box('guard_post_b', (SXC - .55, SYC + .5, .45), (.06, .06, .9), 'cedar')
for z in (.35, .65): box('guard_rail_a_%s' % z, (SXC - .55, SYC, z), (.05, 1.06, .05), 'cedar')
box('guard_rail_s', (SXC - .3, SYC - .5, .65), (.55, .05, .05), 'cedar')
# bucket and ladle on the floor beside the stove
cyl('bucket', (SXC - 1.05, SYC + .15, .2), .2, .4, 'bucket', r2=.22, seg=24)
for z in (.08, .3): cyl('bucket_hoop_%s' % z, (SXC - 1.05, SYC + .15, z), .212 if z < .2 else .222, .025, 'hoop', seg=24)
cyl('bucket_water', (SXC - 1.05, SYC + .15, .37), .195, .01, mat('water', 0x6fb4d6, .05, alpha=.75), seg=24)
box('bucket_handle', (SXC - 1.05, SYC + .15, .46), (.45, .02, .02), 'hoop')
lad = bpy.data.objects.new('ladle', None); COL.objects.link(lad); lad.parent = G_SAUNA; lad.location = (SXC - 1.05, SYC + .15, .52); SPECIAL.add(lad)
cyl('ladle_handle', (0, 0, 0), .011, .55, 'cedar', rot=(0, 90, 0), seg=10, special=True); sphere('ladle_bowl', (-.31, 0, 0), .07, 'cedar', scale=(1, 1, .6), seg=14, rings=8, special=True)
for o in list(ALL)[-2:]: o[0].parent = lad
# thermometer plaque on the east wall (the mercury is a separate node scaled by the heat)
box('thermo_board', (SX1 - .03, .35, 1.65), (.04, .22, .9), 'cedar', bevel=.015); box('thermo_glass', (SX1 - .06, .35, 1.65), (.02, .07, .7), 'glass')
box('thermo_back', (SX1 - .055, .35, 1.65), (.01, .05, .68), 'white')
box('thermo_fill', (SX1 - .062, .35, 1.3), (.012, .028, .02), 'mercury', special=True)
for i in range(9): box('thermo_tick_%d' % i, (SX1 - .065, .45, 1.32 + i * .075), (.005, .05, .008), 'black')
sphere('thermo_bulb', (SX1 - .062, .35, 1.28), .04, 'mercury', seg=10, rings=6)
text('thermo_label', '°C', (SX1 - .066, .35, 1.98), .08, 'black', rot=(90, 0, -90), extrude=.002)
# sand timer: two wooden plates, posts, glass bulbs and the sand (top shrinks, bottom grows) on the east wall
TX, TY, TZ = SX1 - .1, -.45, 1.55
box('timer_plate_b', (TX, TY, TZ - .25), (.1, .18, .03), 'cedar', bevel=.005); box('timer_plate_t', (TX, TY, TZ + .25), (.1, .18, .03), 'cedar', bevel=.005)
for sy in (-1, 1): cyl('timer_post_%d' % sy, (TX, TY + sy * .07, TZ), .007, .5, 'brass', seg=8)
sphere('timer_glass_t', (TX, TY, TZ + .13), .07, 'glass', scale=(1, 1, 1.4), seg=14, rings=8); sphere('timer_glass_b', (TX, TY, TZ - .13), .07, 'glass', scale=(1, 1, 1.4), seg=14, rings=8)
cyl('timer_neck', (TX, TY, TZ), .008, .04, 'glass', seg=8)
cyl('sand_top', (TX, TY, TZ + .11), .012, .13, 'sand', r2=.052, seg=14, special=True); cyl('sand_bot', (TX, TY, TZ - .173), .06, .09, 'sand', r2=.012, seg=14, special=True)
# a wall lamp (wooden shade) and a small window with frosted glass in the north wall above the benches
box('lamp_shade_a', (9.0, 1.7, 2.1), (.12, .12, .5), 'cedar', bevel=.01)
for k in range(5): box('lamp_slat_%d' % k, (9.0 + (k - 2) * .035, 1.64, 2.1), (.012, .03, .5), 'beam')
sphere('lamp_bulb', (9.0, 1.7, 2.1), .06, 'lamp', seg=10, rings=6)
box('s_window_frame', (11.2, SY1 - .02, 1.95), (.8, .06, .5), 'beam'); box('s_window', (11.2, SY1 - .06, 1.95), (.7, .02, .4), 'sky', unit=True)
# thermostat-style wooden sign
text('sauna_sign_in', 'SAUNA', (SX1 - .06, -.95, 2.15), .13, 'brass', rot=(90, 0, -90), extrude=.005)
box('hook_rail', (SX0 + .1, -1.7, 1.7), (.18, .06, .04), 'brass'); box('robe_hang', (SX0 + .08, -1.7, 1.28), (.08, .3, .8), 'towel_w', bevel=.03)
# lights are in JS; these glowing parts mark where they are
# steam origin (an empty on top of the stones)
se = bpy.data.objects.new('steam_origin', None); COL.objects.link(se); se.parent = G_SAUNA; se.location = (SXC, SYC, 1.15); SPECIAL.add(se)


# ---------------------------------------------------------------- the 19th Hole bar (south-east corner): counter, stools, back bar, taps, pendant lamps, a menu board (the bartender is a rigged model, see js/clubhouse_people.js)
CUR[0] = G_LOBBY
BX0, BX1 = 3.7, 7.7          # the bar spans the south wall between the windows and the east wall; the bartender works the strip y -4.7..-3.8
box('bar_base', ((BX0 + BX1) / 2, -3.45, .55), (BX1 - BX0, .7, 1.1), 'wall_navy')
for i in range(8): box('bar_panel_%d' % i, (BX0 + .25 + i * .5, -3.09, .58), (.4, .03, .8), 'cedar')
box('bar_top', ((BX0 + BX1) / 2, -3.38, 1.12), (BX1 - BX0 + .1, .95, .06), 'cedar', bevel=.0)
box('bar_top_edge', ((BX0 + BX1) / 2, -2.91, 1.09), (BX1 - BX0 + .1, .05, .1), 'brass', bevel=.0)
cyl('foot_rail', ((BX0 + BX1) / 2, -2.98, .26), .025, BX1 - BX0 - .1, 'brass', rot=(0, 90, 0), seg=10)
for x in (BX0 + .15, 5.0, 5.9, 6.8, BX1 - .15): cyl('foot_rail_post_%.1f' % x, (x, -2.98, .13), .014, .26, 'brass', seg=8)
box('bar_kick', ((BX0 + BX1) / 2, -3.12, .05), (BX1 - BX0, .06, .1), 'black')
# stools
for i, x in enumerate((4.25, 5.1, 5.95, 6.8, 7.45)):
    cyl('stool_seat_%d' % i, (x, -2.5, .74), .21, .09, 'redleather', seg=12); cyl('stool_post_%d' % i, (x, -2.5, .4), .028, .66, 'darksteel', seg=8)
    cyl('stool_base_%d' % i, (x, -2.5, .03), .19, .04, 'darksteel', seg=12); cyl('stool_ring_%d' % i, (x, -2.5, .26), .15, .02, 'brass', seg=12)
# taps: a brass tower with four handles, a drip tray, pint glasses and a few more things on the bar
box('tap_tower', (4.55, -3.58, 1.22), (.46, .1, .16), 'brass'); box('tap_tray', (4.55, -3.42, 1.16), (.46, .2, .02), 'steel')
for i, (x, m) in enumerate(((4.4, 'shirtA'), (4.5, 'shirtD'), (4.6, 'shirtC'), (4.7, 'shirtB'))):
    cyl('tap_spout_%d' % i, (x, -3.5, 1.2), .008, .08, 'steel', seg=8); cyl('tap_handle_%d' % i, (x, -3.58, 1.42), .014, .24, m, seg=8, r2=.024)
for i, x in enumerate((5.4, 6.0, 6.5)):
    cyl('pint_%d' % i, (x, -3.2, 1.21), .04, .13, 'glass', r2=.032, seg=12); cyl('pint_beer_%d' % i, (x, -3.2, 1.19), .034, .08, 'amber', r2=.028, seg=12)
cyl('bar_bowl', (7.0, -3.3, 1.18), .12, .05, 'white', r2=.08, seg=14)
for i in range(7): sphere('bar_nut_%d' % i, (7.0 + random.uniform(-.06, .06), -3.3 + random.uniform(-.06, .06), 1.21 + random.uniform(0, .02)), .018, 'cedar', seg=6, rings=4)
box('bar_menu_stand', (4.2, -3.5, 1.2), (.22, .04, .24), 'cedar', rot=(-12, 0, 0), bevel=.0)
# back bar against the south wall: cabinet, counter, a mirror, two shelves of bottles, a sign
box('backbar_base', (5.7, -4.74, .45), (3.7, .42, .9), 'cedar', bevel=.0); box('backbar_top', (5.7, -4.72, .92), (3.8, .5, .05), 'darksteel', bevel=.0)
for i in range(6): box('backbar_door_%d' % i, (4.0 + i * .62 + .1, -4.52, .45), (.56, .02, .78), 'wall_navy'); cyl('backbar_knob_%d' % i, (4.0 + i * .62 + .1, -4.5, .45), .015, .02, 'brass', rot=(90, 0, 0), seg=8)
box('backbar_mirror', (5.7, -4.97, 2.0), (3.6, .03, 1.5), 'mirror'); box('backbar_frame_t', (5.7, -4.95, 2.78), (3.7, .05, .06), 'cedar'); box('backbar_frame_b', (5.7, -4.95, 1.22), (3.7, .05, .06), 'cedar')
for x in (3.88, 7.52): box('backbar_frame_s_%.1f' % x, (x, -4.95, 2.0), (.06, .05, 1.6), 'cedar')
bt = random.Random(8)
for row, z in enumerate((1.5, 2.1)):
    box('backbar_shelf_%d' % row, (5.7, -4.82, z), (3.4, .24, .03), 'cedar')
    for k in range(13):
        x = 4.05 + k * .26 + bt.uniform(-.02, .02); mt = ('bottle_g', 'bottle_a', 'bottle_c', 'bottle_r', 'bottle_a')[bt.randint(0, 4)]; h = bt.uniform(.24, .34)
        cyl('bottle_%d_%d' % (row, k), (x, -4.82, z + .015 + h / 2), .045 + bt.uniform(0, .015), h, mt, r2=None, seg=8); cyl('bottle_neck_%d_%d' % (row, k), (x, -4.82, z + .015 + h + .06), .017, .13, mt, seg=6)
for k in range(3): cyl('glass_stack_%d' % k, (7.1 + k * .09, -4.7, 1.0 + .08), .04, .14, 'glass', r2=.032, seg=10)
text('sign_bar', 'THE 19TH HOLE', (5.7, -4.93, 3.22), .3, 'brass', rot=(90, 0, 180), extrude=.025)
# pendant lamps over the bar
for i, x in enumerate((4.6, 5.7, 6.8)):
    cyl('pend_cord_%d' % i, (x, -3.4, 3.3), .005, .9, 'black', seg=4); cyl('pend_shade_%d' % i, (x, -3.4, 2.78), .06, .2, 'darksteel', r2=.2, seg=12); sphere('pend_bulb_%d' % i, (x, -3.4, 2.7), .06, 'lamp', seg=8, rings=6)
# chalk menu board on the east wall (today's drinks are drawn onto it by the game) and a framed shot of the first tee
box('bar_menu_frame', (7.93, -3.75, 2.0), (.06, 1.3, 1.08), 'cedar', bevel=.0); box('bar_menu_board', (7.89, -3.75, 2.0), (.02, 1.2, .98), 'board', unit=True, special=True)

# ---------------------------------------------------------------- cartoon characters in robes and towels (hidden until they pop in)
def figure(name, x, y, z, yaw, robe, hairm, ponytail, towel_head, body_h=.62):
    root = bpy.data.objects.new(name, None); COL.objects.link(root); root.parent = G_SAUNA; root.location = (x, y, z); root.rotation_euler = (0, 0, D2R(yaw)); SPECIAL.add(root)
    parts = []
    def P(o): o.parent = root; o.matrix_parent_inverse = root.matrix_world.inverted(); parts.append(o); return o
    # seated: hips at z=0, thighs forward (+X in local), shins down
    P(box(name + '_hips', (0, 0, .05), (.3, .38, .2), robe, bevel=.06, special=True))
    P(cyl(name + '_torso', (0, 0, .38), .2, body_h * .75, robe, r2=.17, special=True))
    P(sphere(name + '_chest', (.02, 0, .55), .18, robe, scale=(.9, 1.1, .85), special=True))
    P(box(name + '_thigh_l', (.22, -.1, .06), (.42, .15, .14), robe, bevel=.05, special=True)); P(box(name + '_thigh_r', (.22, .1, .06), (.42, .15, .14), robe, bevel=.05, special=True))
    P(cyl(name + '_shin_l', (.42, -.1, -.14), .055, .36, 'skin', seg=10, special=True)); P(cyl(name + '_shin_r', (.42, .1, -.14), .055, .36, 'skin', seg=10, special=True))
    P(box(name + '_slip_l', (.47, -.1, -.33), (.2, .1, .05), 'slipper', bevel=.02, special=True)); P(box(name + '_slip_r', (.47, .1, -.33), (.2, .1, .05), 'slipper', bevel=.02, special=True))
    for s in (-1, 1):
        P(cyl(name + '_arm_%d' % s, (.12, s * .22, .38), .055, .38, robe, rot=(s * 18, 52, 0), seg=10, special=True))
        P(sphere(name + '_hand_%d' % s, (.27, s * .2, .22), .05, 'skin', seg=8, rings=6, special=True))
    P(cyl(name + '_neck', (0, 0, .73), .05, .08, 'skin', seg=10, special=True))
    P(sphere(name + '_head', (.02, 0, .88), .15, 'skin', scale=(1, .95, 1.05), special=True))
    for s in (-1, 1): P(sphere(name + '_eye_%d' % s, (.155, s * .055, .9), .018, 'eye', seg=8, rings=6, special=True))
    P(box(name + '_smile', (.16, 0, .835), (.01, .09, .014), 'eye', special=True))
    P(box(name + '_blush_l', (.15, -.09, .86), (.01, .04, .025), 'robe_p', special=True)); P(box(name + '_blush_r', (.15, .09, .86), (.01, .04, .025), 'robe_p', special=True))
    # robe collar and belt
    P(cyl(name + '_collar', (0, 0, .68), .11, .07, 'towel_w', seg=16, special=True)); P(cyl(name + '_belt', (0, 0, .27), .212, .05, 'towel_w', seg=20, special=True))
    if towel_head:  # a towel wrapped on the head
        P(sphere(name + '_turban', (-.01, 0, .98), .17, towel_head, scale=(1, 1, .75), special=True)); P(sphere(name + '_turban_top', (-.04, 0, 1.08), .1, towel_head, scale=(1, 1, .8), special=True))
    else:
        P(sphere(name + '_hair', (-.03, 0, .93), .165, hairm, scale=(1, 1, .92), special=True)); P(box(name + '_fringe', (.1, 0, .98), (.06, .26, .06), hairm, bevel=.02, special=True))
    if ponytail: P(sphere(name + '_tail', (-.22, 0, .8), .07, hairm, scale=(1, .7, 2.2), rot=(0, 24, 0), special=True))
    return root
figure('daisy', 12.0, 1.4, 1.07, 180, 'robe_p', 'hair_d', True, 'towel_p')
figure('paul', 12.45, 1.4, 1.07, 180, 'robe_g', 'hair_b', False, None)
# the figures face the room (-Y is "in front of" the bench against the north wall): rotate so +X (their front) points to -Y... see JS for per-cameo placement
for n in ('daisy', 'paul'): bpy.data.objects[n].rotation_euler = (0, 0, D2R(-158))

# ---------------------------------------------------------------- finish: join parts per group and material, name them, export
def join_group(g):
    by_mat = {}
    for ob, grp in ALL:
        if grp is not g or ob in SPECIAL or ob.parent in SPECIAL or ob.type != 'MESH' or ob.name not in bpy.data.objects: continue
        by_mat.setdefault(ob.data.materials[0].name, []).append(ob)
    for mname, obs in by_mat.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs: o.select_set(True)
        for o in obs: o.data.transform(o.matrix_world) if False else None
        # bake each object's transform into its mesh so joining keeps positions
        for o in obs:
            o.data.transform(o.matrix_basis); o.matrix_basis = Matrix.Identity(4)
        bpy.context.view_layer.objects.active = obs[0]
        with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, selected_objects=obs):
            bpy.ops.object.join()
        obs[0].name = '%s_%s' % (g.name, mname)
for g in (G_LOBBY, G_BAY1, G_BAY2, G_SAUNA): join_group(g)

# every part goes in, then the export
bpy.ops.object.select_all(action='DESELECT')
for o in COL.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_image_format='AUTO', export_cameras=False, export_lights=False, export_extras=False)
print('CLUBHOUSE exported', GLB, os.path.getsize(GLB), 'bytes', 'objects', len(COL.objects))
if NORENDER: sys.exit(0)

# ---------------------------------------------------------------- Cycles stills to check the rooms (not shipped)
os.makedirs(RENDERS, exist_ok=True)
scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.device = 'CPU'; cy.samples = SAMPLES; cy.use_adaptive_sampling = True; cy.use_denoising = False
cy.max_bounces = 4
scene.render.resolution_x, scene.render.resolution_y = 960, 600
scene.view_settings.view_transform = 'AgX'; scene.view_settings.exposure = .6
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs['Color'].default_value = (.5, .6, .75, 1); world.node_tree.nodes['Background'].inputs['Strength'].default_value = .6
def plight(name, loc, energy, col=(1, .93, .8), size=.5):
    d = bpy.data.lights.new(name, 'POINT'); d.energy = energy; d.color = col; d.shadow_soft_size = size
    o = bpy.data.objects.new(name, d); scene.collection.objects.link(o); o.location = loc
for x in (-5, 0, 5):
    for y in (-3, 2): plight('L%d_%d' % (x, y), (x, y, 3.4), 220)
plight('b1', (-3.9, 2.8, 3.0), 260); plight('b2', (3.9, 2.8, 3.0), 260)
plight('s1', (9.0, 1.5, 2.1), 90, (1, .7, .4), .15); plight('s2', (11.0, -.2, 2.2), 70, (1, .7, .4), .15); plight('s3', (12.0, -1.0, 1.1), 40, (1, .45, .2), .1)
cam_d = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_d); scene.collection.objects.link(cam); scene.camera = cam
for n in ('daisy', 'paul'): bpy.data.objects[n].hide_render = False
def shot(name, pos, target, lens=24):
    cam.location = pos; d = Vector(target) - Vector(pos); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam_d.lens = lens
    scene.render.filepath = os.path.join(RENDERS, name); bpy.ops.render.render(write_still=True); print('CLUBHOUSE render', scene.render.filepath)
shot('clubhouse_lobby.png', (0, -4.6, 1.7), (0, 2, 1.5), 20)
shot('clubhouse_lobby_west.png', (3.5, -1.5, 1.7), (-6, -.5, 1.4), 22)
shot('clubhouse_bay1.png', (-3.9, 0.9, 1.45), (-3.9, 4.8, 1.7), 24)
shot('clubhouse_sauna.png', (8.75, -1.4, 1.35), (12.0, .3, 1.0), 22)
shot('clubhouse_sauna_stove.png', (10.2, -.4, 1.4), (12.2, -1.2, 1.0), 26)
