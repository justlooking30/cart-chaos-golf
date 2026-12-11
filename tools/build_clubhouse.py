# The Kittiwake Links clubhouse (a made-up club): a one-and-a-half-storey seaside clubhouse with a covered veranda, a paved patio overlooking the sea, a flagpole,
# a sign and four parked golf carts, all built from scratch in Blender (original work, no downloaded assets). Run:
#   blender -b --factory-startup --python tools/build_clubhouse.py -- [GLB_PATH] [RENDER_DIR]
#   defaults: models/clubhouse.glb and tools/renders/. NORENDER=1 skips the renders. SAMPLES=n sets Cycles samples.
# Units are metres. Design frame: x to the right, f in FRONT of the building (the veranda and patio side, towards the sea), z up. In Blender the front is -Y;
# the glTF export is +Y up, so in the GLB the front is +Z, x is x, and the origin is the ground at the middle of the building (js/clubhouse.js scales metres to yards).
# Parts: 'near_<material>' (the full model), 'hi_<material>' (small detail: balusters, chairs, lanterns, hedges: hidden on phones in LOWQ),
# 'far_<material>' (a very simple stand-in for distance) and an empty 'door' at the front door.
import bpy, bmesh, math, os, sys, random
import numpy as np
from mathutils import Vector, Matrix, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB = os.path.abspath(argv[0]) if len(argv) > 0 else os.path.join(REPO, 'models', 'clubhouse.glb')
RENDERS = os.path.abspath(argv[1]) if len(argv) > 1 else os.path.join(REPO, 'tools', 'renders')
NORENDER = os.environ.get('NORENDER') == '1'
SAMPLES = int(os.environ.get('SAMPLES', '48'))
random.seed(11); np.random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
COL = bpy.data.collections.new('Clubhouse'); scene.collection.children.link(COL)
PI = math.pi

# ---------------------------------------------------------------- painted textures (numpy): clapboard, shingles, flagstones, deck boards, brick; each with a normal map
def noise(n, scale, seed):
    r = np.random.RandomState(seed); g = r.rand(n // scale + 2, n // scale + 2)
    ys, xs = np.mgrid[0:n, 0:n] / scale; x0, y0 = xs.astype(int), ys.astype(int); fx, fy = xs - x0, ys - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    return (g[y0, x0] * (1 - fx) + g[y0, x0 + 1] * fx) * (1 - fy) + (g[y0 + 1, x0] * (1 - fx) + g[y0 + 1, x0 + 1] * fx) * fy
def normal_from(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return n * .5 + .5
def make_image(name, rgb, nrm=None):
    out = []
    for nm, arr, cs in [(name, rgb, 'sRGB')] + ([(name + '_n', nrm, 'Non-Color')] if nrm is not None else []):
        n = arr.shape[0]; im = bpy.data.images.new(nm, n, n, alpha=False); im.colorspace_settings.name = cs
        a = np.dstack([np.clip(arr, 0, 1), np.ones((n, n))]).astype(np.float32)
        im.pixels.foreach_set(a[::-1].ravel()); im.pack(); out.append(im)
    return out
N = 512
def tex_clapboard():
    h = np.zeros((N, N)); rows = 6; bh = N // rows; yy = np.arange(N) % bh
    prof = np.where(yy < bh * .12, yy / (bh * .12) * .0 + .0, 1 - (yy - bh * .12) / (bh * .88) * .55)  # a groove under each board, then the board's gentle slope
    h += prof[:, None]; g = noise(N, 3, 1) * .06 + noise(N, 40, 2) * .05; h += g[:, :] * np.where(prof > .3, 1, .2)[:, None]
    shade = .86 + .14 * h; col = np.dstack([shade, shade, shade]) * (.96 + .08 * noise(N, 64, 3)[:, :, None]); return make_image('clap', col, normal_from(h, 8))
def tex_shingle():
    h = np.zeros((N, N)); col = np.ones((N, N, 3)); rows = 8; rh = N // rows; cw = N // 6
    for r in range(rows):
        off = (r % 2) * cw // 2
        for c in range(7):
            x0 = (c * cw - off) % N; t = random.uniform(.8, 1.08); y0 = r * rh
            for dy in range(rh):
                f = dy / rh; hh = .35 + .65 * f; ys = (y0 + dy) % N
                xs = (x0 + np.arange(cw)) % N; h[ys, xs] = hh
                col[ys, xs] = t * (.78 + .22 * f)
            h[(y0) % N, :] = 0; xs = (x0 + np.arange(2)) % N; h[y0:y0 + rh, xs] = 0; col[y0:y0 + rh, xs] = .55
    col *= (.94 + .12 * noise(N, 12, 4))[:, :, None]; h += noise(N, 5, 5) * .08; return make_image('shingle', col, normal_from(h, 10))
def tex_flag():
    rs = np.random.RandomState(6); pts = rs.rand(34, 2) * N; yy, xx = np.mgrid[0:N, 0:N]; best = np.full((N, N), 1e9); second = np.full((N, N), 1e9); idx = np.zeros((N, N), int)
    for i, (px, py) in enumerate(pts):
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                d = np.hypot(xx - px - ox, yy - py - oy); m = d < best; second = np.where(m, best, np.minimum(second, d)); idx = np.where(m, i, idx); best = np.minimum(best, d)
    edge = np.clip((second - best) / 7., 0, 1); tone = rs.uniform(.72, 1.0, 34)[idx]; tint = rs.uniform(-.015, .015, (34, 1))[idx]
    base = np.array([.74, .71, .66]); col = (base[None, None, :] * tone[:, :, None] + tint) * (.35 + .65 * edge)[:, :, None]
    col *= (.92 + .16 * noise(N, 30, 7))[:, :, None]; h = edge * .6 + noise(N, 4, 8) * .12; return make_image('flag', col, normal_from(h, 6))
def tex_deck():
    boards = 8; bw = N // boards; xx = np.arange(N) % bw; yy = np.arange(N)
    h = np.where(xx < 3, 0., 1.)[None, :].repeat(N, 0); seam = ((yy[:, None] + (np.arange(N) // bw)[None, :] * 97) % 360) < 3; h = np.where(seam, 0., h)
    grain = noise(N, 2, 9) * .3 + noise(N, 18, 10) * .25; tone = np.random.RandomState(12).uniform(.82, 1.04, boards)[(np.arange(N) // bw)][None, :]
    c = (.75 + grain[:, :] * .5) * tone * (.35 + .65 * h); col = np.dstack([c, c * .92, c * .82]); return make_image('deck', col, normal_from(h * .5 + grain * .3, 7))
def tex_brick():
    h = np.ones((N, N)); rows = 12; rh = N // rows; col = np.ones((N, N, 3)); cw = N // 5
    for r in range(rows):
        off = (r % 2) * cw // 2
        for c in range(6):
            x0 = (c * cw - off) % N; t = random.uniform(.78, 1.08)
            ys = np.arange(r * rh + 2, (r + 1) * rh) % N; xs = (x0 + np.arange(2, cw)) % N
            col[np.ix_(ys, xs)] = np.array([.62, .27, .2]) * t
        h[r * rh:r * rh + 2, :] = 0
    mortar = h == 0; col = np.where(mortar[:, :, None], np.array([.7, .68, .62]), col)
    for r in range(rows):
        off = (r % 2) * cw // 2
        for c in range(6): h[r * rh:(r + 1) * rh, (c * cw - off) % N:(c * cw - off) % N + 2] = 0
    col *= (.9 + .2 * noise(N, 6, 13))[:, :, None]; return make_image('brick', col, normal_from(h * .6 + noise(N, 3, 14) * .15, 6))
_made = {}
def tex_arrays(fn):
    global make_image
    keep = make_image; cap = []
    make_image = lambda name, rgb, nrm=None: cap.append((rgb, nrm)) or []
    try: fn()
    finally: make_image = keep
    return cap[0]
TEXA = {'clap': tex_arrays(tex_clapboard), 'shingle': tex_arrays(tex_shingle), 'flag': tex_arrays(tex_flag), 'deck': tex_arrays(tex_deck), 'brick': tex_arrays(tex_brick)}
def tex_image(tex, tint, mname):
    rgb, nrm = TEXA[tex]
    if tint is not None: rgb = rgb * np.array([((tint >> s) & 255) / 255 for s in (16, 8, 0)])[None, None, :]
    key = (tex, 'n')
    if key not in _made: _made[key] = make_image(tex + '_n', np.zeros_like(rgb), nrm)[1]
    return [make_image(mname, rgb)[0], _made[key]]

# ---------------------------------------------------------------- materials (Principled BSDF only, so they export to glTF)
def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]
def mat(name, col, rough=.5, metal=0., alpha=1., emit=None, emit_strength=1., tex=None, tint=None, coat=0., vc=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
    if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'; m.shadow_method = 'HASHED'; m.use_backface_culling = False
    if emit is not None: b.inputs['Emission Color'].default_value = srgb(emit); b.inputs['Emission Strength'].default_value = emit_strength
    if vc:  # small things share one material: a palette strip, each primitive's UVs point at its swatch (glTF has no reliable vertex-colour export here)
        im = bpy.data.images.new('palette', len(VC) * 8, 8, alpha=False); a = np.ones((8, len(VC) * 8, 4), np.float32)  # 8 px swatches: whole JPEG blocks, so the colours do not bleed
        for i, hx in enumerate(VC.values()): a[:, i * 8:(i + 1) * 8, :3] = [((hx >> sh) & 255) / 255 for sh in (16, 8, 0)]
        im.pixels.foreach_set(a.ravel()); im.pack(); ti = t.nodes.new('ShaderNodeTexImage'); ti.image = im; ti.interpolation = 'Closest'; t.links.new(ti.outputs['Color'], b.inputs['Base Color'])
    if tex:
        im = tex_image(tex, tint, name + '_col'); ti = t.nodes.new('ShaderNodeTexImage'); ti.image = im[0]; t.links.new(ti.outputs['Color'], b.inputs['Base Color'])
        if len(im) > 1:
            tn = t.nodes.new('ShaderNodeTexImage'); tn.image = im[1]; nm = t.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.
            t.links.new(tn.outputs['Color'], nm.inputs['Color']); t.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m
VC = {'leaf': 0x3a7a3a, 'leaf2': 0x5aa04a, 'redf': 0xe0432f, 'yelf': 0xf4c23a, 'pot': 0xb8654a, 'cushion': 0x2a8f8f, 'sign': 0x2a6b55, 'gold': 0xe9d9a4, 'flagblue': 0x1d4f7a,
      'rubber': 0x161616, 'cartT': 0x2d7f86, 'cartR': 0xd9533c, 'vinyl': 0x2c2f33, 'canvasA': 0x1d4f7a, 'canvasB': 0xf1ead2, 'ridge': 0x6f281e}
M = {
    'wall': mat('wall_clapboard', 0xf2e8d0, .72, tex='clap', tint=0xf2e8d0), 'trim': mat('trim_white', 0xf8f5ec, .42, coat=.25),
    'roof': mat('roof_shingle', 0x9c3b2c, .82, tex='shingle', tint=0xb04a38), 'ridge': mat('roof_ridge', 0x6f281e, .75),
    'stone': mat('stone_wall', 0xb4aca0, .88, tex='flag', tint=0xd6cfc2), 'pave': mat('patio_flagstone', 0xb8b0a2, .84, tex='flag', tint=0xe4ddd0),
    'wood': mat('deck_boards', 0xc59a63, .7, tex='deck', tint=0xf0cf9f), 'brick': mat('brick', 0x9c4a3c, .85, tex='brick', tint=0xffffff),
    'glass': mat('glass', 0x9cc6e0, .03, alpha=.3), 'door': mat('door_green', 0x2b6a4d, .38, coat=.5), 'iron': mat('iron_black', 0x24272a, .4, metal=.6),
    'brass': mat('brass', 0xcaa24c, .28, metal=1.), 'canvasA': mat('canvas_navy', 0x1d4f7a, .9), 'canvasB': mat('canvas_cream', 0xf1ead2, .9),
    'lamp': mat('lantern_glow', 0xffe2b0, .3, emit=0xffd28a, emit_strength=3.), 'cartw': mat('cart_paint', 0xf2eee2, .3, coat=1.), 'chrome': mat('chrome', 0xf0f0f0, .1, metal=1.),
    'canvasB': mat('canvas', 0xf1ead2, .9, vc=True),
}
# small things that differ only by colour share one material and carry their colour in the vertices (one draw call instead of a dozen)
M['vc'] = mat('painted_small', 0xffffff, .78, vc=True)

# ---------------------------------------------------------------- geometry builder: one bmesh per (group, material); every primitive is box-projected to its own texel density
BUCKET = {}
def P(x, f, z): return Vector((x, -f, z))      # design frame -> Blender
_COLR = [None]
def bkt(group, mk):
    _COLR[0] = VC.get(mk); mk = 'vc' if mk in VC else mk
    k = (group, mk)
    if k not in BUCKET: bm = bmesh.new(); bm.loops.layers.uv.new('UV'); BUCKET[k] = bm
    return BUCKET[k]
def box_uv(bm, n0, tile):
    uv = bm.loops.layers.uv['UV']; bm.faces.ensure_lookup_table()
    for fc in list(bm.faces)[n0:]:
        n = fc.normal; a = max(range(3), key=lambda i: abs(n[i]))
        for l in fc.loops:
            c = l.vert.co; u, v = [(c.y, c.z), (c.x, c.z), (c.x, c.y)][a]; l[uv].uv = (u / tile, v / tile)
def finish(bm, n0, tile, bev=0., edges=None, hi=False):
    if bev > 0 and edges: bmesh.ops.bevel(bm, geom=edges, offset=bev, segments=1 if hi else 2, profile=.6, affect='EDGES')
    bm.normal_update(); box_uv(bm, n0, tile)
    c = _COLR[0]
    if c is not None:
        keys = list(VC); u = (keys.index([k for k in VC if VC[k] == c][0]) + .5) / len(VC); uv = bm.loops.layers.uv['UV']; bm.faces.ensure_lookup_table()
        for fc in list(bm.faces)[n0:]:
            for l in fc.loops: l[uv].uv = (u, .5)
def box(group, mk, size, c, bev=.012, rot=(0, 0, 0), tile=1.):
    """size = (sx, sf, sz) full dimensions in the design frame, c = centre (x, f, z), rot = Euler (about design x, y(f), z) in radians"""
    if group is None: return
    bm = bkt(group, mk); n0 = len(bm.faces); sx, sf, sz = size
    if group == 'far': bev = 0.
    Mx = Matrix.Translation(P(*c)) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((sx, sf, sz, 1))
    r = bmesh.ops.create_cube(bm, size=1., matrix=Mx); vs = r['verts']; es = list({e for v in vs for e in v.link_edges})
    finish(bm, n0, tile, bev, es, hi=(group == 'hi'))
def cyl(group, mk, r1, r2, h, c, seg=14, rot=(0, 0, 0), tile=1., cap=True):
    if group is None: return
    bm = bkt(group, mk); n0 = len(bm.faces); Mx = Matrix.Translation(P(*c)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h, matrix=Mx); finish(bm, n0, tile)
def ball(group, mk, r, c, sub=2, sq=(1, 1, 1)):
    if group is None: return
    bm = bkt(group, mk); n0 = len(bm.faces); Mx = Matrix.Translation(P(*c)) @ Matrix.Diagonal((r * sq[0], r * sq[1], r * sq[2], 1))
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1., matrix=Mx); finish(bm, n0, 1.)
def poly(group, mk, pts, tile=1.):
    """a closed flat or solid piece from design-frame points: faces given as index lists via the tuple (verts, faces)"""
    if group is None: return
    verts, faces = pts; bm = bkt(group, mk); n0 = len(bm.faces); vv = [bm.verts.new(P(*v)) for v in verts]
    for f in faces:
        try: bm.faces.new([vv[i] for i in f])
        except ValueError: pass
    finish(bm, n0, tile)
LETTERS = []
def lettering(group, mk, text, size, c, extrude=.012):
    """carved-looking letters: a text curve converted to a mesh, stood up facing the front; kept as its own object (brass) so it cannot disturb the other buckets"""
    if group is None: return
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = text; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = extrude; cu.resolution_u = 3; cu.bevel_resolution = 0
    ob = bpy.data.objects.new('t', cu); COL.objects.link(ob); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); COL.objects.unlink(ob)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.transform(bm, matrix=Matrix.Translation(P(*c)) @ Matrix.Rotation(PI / 2, 4, 'X'), verts=bm.verts[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update(); LETTERS.append((group, bm))

# ---------------------------------------------------------------- dimensions
W, D, H = 20., 8.2, 3.3          # building width, depth, wall height
HD = D / 2; RISE = 3.1; AL = math.atan2(RISE, HD); LS = math.hypot(HD, RISE) + .95; RL = W + 1.6
VD, VW = 3.2, 18.4               # veranda depth and width
PATIO_D, PATIO_W = 9.5, 21.     # patio depth beyond the veranda, and width
ZP = .12                         # the patio is just above the lawn
FR = HD                          # the front wall's plane
VF0, VF1 = FR, FR + VD           # veranda: from the wall to its front edge
PF0, PF1 = VF1 + .5, VF1 + .5 + PATIO_D

def build(group, hi_group, far=False):
    B = lambda mk, size, c, **k: box(group, mk, size, c, **k)
    # --- foundation and walls
    B('stone', (W + .4, D + .4, 2.8), (0, 0, -1.4 + .1), bev=.03, tile=1.4)
    B('wall', (W, D, H), (0, 0, H / 2 + .1), bev=.01, tile=1.2)
    # --- gable ends (clapboard triangles) and the roof: two shingle slabs, fascia, ridge cap, barge boards
    for sx in (-1, 1):
        poly(group, 'wall', ([(sx * (W / 2 - .03), -HD, H + .1), (sx * (W / 2 - .03), HD, H + .1), (sx * (W / 2 - .03), 0, H + .1 + RISE), (sx * (W / 2 + .0), -HD, H + .1), (sx * (W / 2 + .0), HD, H + .1), (sx * (W / 2 + .0), 0, H + .1 + RISE)],
              [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)] if sx > 0 else [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]), tile=1.2)
    cz = (LS / 2 - .1) * math.cos(AL) + .1 * math.sin(AL); cy_ = H + .1 + RISE - (LS / 2 - .1) * math.sin(AL) + .1 * math.cos(AL)
    for sg in (1, -1):  # sg=+1 is the front slope (towards the sea / patio)
        ang = AL if sg > 0 else -AL
        bm = bkt(group, 'roof'); n0 = len(bm.faces)
        # box rotated about the design x axis: Blender sees the front as -Y, so rotate by -sg*AL about X after placing
        Mr = Matrix.Translation(P(0, sg * cz, cy_)) @ Matrix.Rotation(sg * AL, 4, 'X') @ Matrix.Diagonal((RL, LS, .2, 1))
        r = bmesh.ops.create_cube(bm, size=1., matrix=Mr); es = list({e for v in r['verts'] for e in v.link_edges}); finish(bm, n0, 1.1, 0. if group == 'far' else .015, es)
        # fascia board along the eave
        ez = sg * (HD + .95 * math.cos(AL)); ey = H + .1 - .95 * math.sin(AL)
        B('trim', (RL, .08, .26), (0, ez, ey - .05), bev=.01)
    B('ridge', (RL + .1, .42, .42), (0, 0, H + .1 + RISE + .12), rot=(PI / 4, 0, 0), bev=.03)
    for sx in (-1, 1):  # bargeboards on the gables
        for sg in (1, -1): B('trim', (.12, LS + .1, .22), (sx * (RL / 2 - .02), sg * cz, cy_ + .07), rot=(sg * AL, 0, 0), bev=.01)
    # --- chimney, dormers
    B('brick', (1.3, 1.3, 4.6), (6.0, -1.6, H + .1 + 2.0), bev=.02, tile=1.3); B('stone', (1.6, 1.6, .2), (6.0, -1.6, H + .1 + 4.35), bev=.03, tile=1.2)
    for pz in ((0,) if far else (-5.6, 0, 5.6)):
        zc = H + .1 + 2.15; fz = 2.9
        B('wall', (2.2, 2.4, 2.4), (pz, fz - 1.2, zc), bev=.01, tile=1.2)
        B('trim', (2.5, .12, .26), (pz, fz + .05, zc - 1.1), bev=.01)
        if not far:
            B('trim', (1.5, .1, 1.5), (pz, fz + .02, zc + .05), bev=.015); B('glass', (1.2, .05, 1.2), (pz, fz + .06, zc + .05), bev=0)
            B('trim', (.07, .12, 1.25), (pz, fz + .07, zc + .05), bev=.01); B('trim', (1.25, .12, .07), (pz, fz + .07, zc + .05), bev=.01)
        gz = zc + 1.2; ww = 1.55
        poly(group, 'roof', ([(pz - 1.45, fz + .3, gz), (pz + 1.45, fz + .3, gz), (pz, fz + .3, gz + 1.0), (pz - 1.45, fz - 2.7, gz), (pz + 1.45, fz - 2.7, gz), (pz, fz - 2.7, gz + 1.0)],
              [(0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (2, 1, 4, 5), (0, 3, 4, 1)]), tile=1.0)
    # --- windows on the front (towards the sea), the ends, and the round attic windows
    wins = (-6.6, -3.3, 3.3, 6.6) if not far else ()
    for x in wins:
        fz = FR + .04; zc = 2.0
        B('trim', (1.9, .12, 1.7), (x, fz, zc), bev=.015); B('glass', (1.55, .05, 1.35), (x, fz + .05, zc), bev=0)
        B('trim', (.06, .14, 1.4), (x, fz + .07, zc), bev=.008); B('trim', (1.58, .14, .06), (x, fz + .07, zc), bev=.008)
        B('trim', (2.1, .22, .1), (x, fz + .1, zc - .9), bev=.015)
        if not far:
            for sx in (-1, 1): B('door', (.5, .06, 1.7), (x + sx * 1.2, fz + .04, zc), bev=.012)
    for sx in (-1, 1):
        if not far:
            for pz in (-2, 2): B('trim', (.12, 1.9, 1.7), (sx * (W / 2 + .04), pz, 2.0), bev=.015); B('glass', (.05, 1.55, 1.35), (sx * (W / 2 + .09), pz, 2.0), bev=0)
    # --- the front door: a double door with a transom, a lantern at each side
    if not far:
        B('trim', (2.9, .14, 3.1), (0, FR + .04, 1.65), bev=.02); B('door', (1.18, .1, 2.55), (-.62, FR + .1, 1.4), bev=.015); B('door', (1.18, .1, 2.55), (.62, FR + .1, 1.4), bev=.015)
        for sx in (-1, 1):
            B('trim', (.8, .06, 1.0), (sx * .62, FR + .16, 1.9), bev=.01); B('glass', (.62, .05, .82), (sx * .62, FR + .19, 1.9), bev=0); B('trim', (.8, .06, 1.0), (sx * .62, FR + .16, .75), bev=.01)
            B('brass', (.07, .08, .5), (sx * .22, FR + .18, 1.35), bev=.01)
        B('glass', (2.1, .05, .5), (0, FR + .1, 2.95), bev=0)
    # --- the veranda: deck boards, posts with caps and bases, a shed roof, railings
    B('stone', (VW + .2, VD + .2, 2.8), (0, VF0 + VD / 2 + .0, -1.4 + .1), bev=.03, tile=1.4)
    B('wood', (VW, VD, .16), (0, VF0 + VD / 2, .26), bev=.012, tile=1.0)
    ps = [-8.9, -6.0, -3.0, -1.5, 1.5, 3.0, 6.0, 8.9]; pf = VF1 - .22
    for x in ps:
        cyl(group, 'trim', .12, .12, 2.6, (x, pf, .34 + 1.3), seg=10); B('trim', (.3, .3, .22), (x, pf, .45), bev=.02); B('trim', (.3, .3, .12), (x, pf, .34 + 2.55), bev=.015)
    B('trim', (VW + .3, .18, .3), (0, pf, 3.02), bev=.015)  # the beam
    for sg in (-1, 1): B('roof', (VW + 1.0, VD + .5, .14), (0, VF0 + VD / 2 + .15, 3.34 - .0), rot=(.13, 0, 0), bev=.012, tile=1.1) if sg > 0 else None
    for sx in (-1, 1): B('trim', (.12, VD + .5, .24), (sx * (VW / 2 + .5), VF0 + VD / 2 + .15, 3.32), rot=(.13, 0, 0), bev=.01)
    B('trim', (VW + 1.0, .1, .24), (0, VF1 + .38, 3.07), bev=.01)
    bays = [(-8.9, -6.0), (-6.0, -3.0), (-3.0, -1.5), (1.5, 3.0), (3.0, 6.0), (6.0, 8.9)]
    for a, b in bays:
        m = (a + b) / 2; ln = b - a
        B('trim', (ln, .1, .12), (m, pf, 1.5), bev=.012); B('trim', (ln, .1, .1), (m, pf, .62), bev=.01)
        if far: continue
        k = 1
        while a + k * .42 < b - .05: box(hi_group, 'trim', (.045, .045, .86), (a + k * .42, pf, 1.05), bev=.008); k += 1
    for sx in (-1, 1):
        B('trim', (.12, VD - .3, .12), (sx * 8.9, VF0 + VD / 2, 1.5), bev=.012)
        if not far:
            k = 1
            while k * .42 < VD - .4: box(hi_group, 'trim', (.045, .045, .86), (sx * 8.9, VF0 + .1 + k * .42, 1.05), bev=.008); k += 1
    # --- steps down from the veranda to the patio (three flagstone treads) with side rails
    for i in range(3):
        top = .42 - i * .13; B('stone', (4.2, .52, top + .15), (0, VF1 + .25 + i * .52, (top - .15) / 2), bev=.02, tile=1.2)
    for sx in (-1, 1):
        if not far: B('iron', (.06, 1.6, .06), (sx * 2.15, VF1 + .8, .9), rot=(.25, 0, 0), bev=.008); B('iron', (.06, .06, .8), (sx * 2.15, VF1 + .08, .55), bev=.008); B('iron', (.06, .06, .5), (sx * 2.15, VF1 + 1.5, .3), bev=.008)
    # --- the patio: flagstone paving with a border, a low coping wall round the seaward sides with piers and lanterns, a gap for the path
    B('pave', (PATIO_W, PATIO_D, .2), (0, (PF0 + PF1) / 2 + .1, -.0 + .02), bev=.015, tile=2.2)
    B('stone', (PATIO_W + .5, PATIO_D + .5, 2.6), (0, (PF0 + PF1) / 2 + .1, -1.3 - .05), bev=.03, tile=1.5)
    wall_f = PF1 + .12
    segs = [(-PATIO_W / 2, PATIO_W / 2)]
    for a, b in segs:
        B('stone', (b - a, .4, .72), ((a + b) / 2, wall_f, .38), bev=.025, tile=1.3); B('stone', (b - a + .1, .52, .1), ((a + b) / 2, wall_f, .78), bev=.03, tile=1.2)
    for sx in (-1, 1):  # the side walls; the one on the tee side (-x) has a 3 m gate where the path comes in
        runs = [(PF0, PF1)] if sx > 0 else [(PF0, (PF0 + PF1) / 2 - 1.5), ((PF0 + PF1) / 2 + 1.5, PF1)]
        for f0, f1 in runs:
            B('stone', (.4, f1 - f0 + .1, .62), (sx * (PATIO_W / 2 - .2), (f0 + f1) / 2 + .1, .33), bev=.025, tile=1.3); B('stone', (.52, f1 - f0 + .2, .1), (sx * (PATIO_W / 2 - .2), (f0 + f1) / 2 + .1, .72), bev=.03, tile=1.2)
    for x in (-PATIO_W / 2 + .2, -3.4, 3.4, PATIO_W / 2 - .2):  # piers topped with lanterns
        B('stone', (.55, .55, 1.25), (x, wall_f, .65), bev=.03, tile=1.2); B('stone', (.7, .7, .12), (x, wall_f, 1.32), bev=.03, tile=1.2)
        if not far:
            box(hi_group, 'iron', (.34, .34, .05), (x, wall_f, 1.4), bev=.01); box(hi_group, 'lamp', (.26, .26, .38), (x, wall_f, 1.62), bev=.01)
            box(hi_group, 'iron', (.38, .38, .05), (x, wall_f, 1.85), bev=.01); cyl(hi_group, 'iron', .0, .22, .22, (x, wall_f, 1.99), seg=4); ball(hi_group, 'brass', .05, (x, wall_f, 2.13), 1)
            for dx in (-1, 1):
                for df in (-1, 1): box(hi_group, 'iron', (.03, .03, .4), (x + dx * .15, wall_f + df * .15, 1.62), bev=0)
    # --- tables with umbrellas and chairs
    def chair(x, f, ry, col='trim'):
        c, s = math.cos(ry), math.sin(ry)
        def at(dx, df, dz): return (x + dx * c + df * s, f - dx * s + df * c, dz)
        g = hi_group
        box(g, col, (.55, .5, .06), at(0, 0, .45), bev=.015, rot=(0, 0, -ry)); box(g, col, (.55, .05, .62), at(0, -.26, .78), bev=.015, rot=(-.15, 0, -ry))
        for sx in (-1, 1): box(g, col, (.05, .5, .06), at(sx * .3, 0, .62), bev=.01, rot=(0, 0, -ry)); box(g, col, (.05, .05, .45), at(sx * .26, .2, .22), bev=.008, rot=(0, 0, -ry)); box(g, col, (.05, .05, .45), at(sx * .26, -.2, .22), bev=.008, rot=(0, 0, -ry))
        box(g, 'cushion', (.46, .42, .06), at(0, 0, .5), bev=.02, rot=(0, 0, -ry))
    def table(x, f, umb=True):
        g = hi_group; cyl(g, 'iron', .45, .45, .05, (x, f, .74), seg=18); cyl(g, 'iron', .05, .08, .72, (x, f, .37), seg=8); cyl(g, 'iron', .3, .3, .04, (x, f, .02), seg=12)
        if umb:
            cyl(g, 'iron', .03, .03, 2.7, (x, f, 1.35), seg=6)
            for k in range(8):  # eight gores, alternating navy and cream
                a0, a1 = k * PI / 4, (k + 1) * PI / 4; r0 = 1.55; pts = [(x, f, 2.9), (x + r0 * math.cos(a0), f + r0 * math.sin(a0), 2.32), (x + r0 * math.cos(a1), f + r0 * math.sin(a1), 2.32)]
                poly(g, 'canvasA' if k % 2 else 'canvasB', (pts, [(0, 1, 2), (0, 2, 1)]), tile=1.)
            ball(g, 'brass', .07, (x, f, 2.95), 1)
    pf_mid = (PF0 + PF1) / 2 + .2
    if far: pass
    else:
        for tx, tf, ry0 in ((-6.2, pf_mid - .6, 0), (0.0, pf_mid + 1.2, 0), (6.4, pf_mid - .4, 0)):
            table(tx, tf)
            for k in range(4): a = k * PI / 2 + .4; chair(tx + 1.05 * math.cos(a), tf + 1.05 * math.sin(a), -a + PI / 2 + PI)
        for sx in (-1, 1): chair(sx * 4.6, VF1 - .9, 0); chair(sx * 7.0, VF1 - .9, 0); table(sx * 5.8, VF1 - .6, False)
    # --- planters and hedges
    def planter(g, x, f, z0=0., big=1.):
        box(g, 'pot', (1.1 * big, .55 * big, .6 * big), (x, f, z0 + .3 * big), bev=.03); box(g, 'trim', (1.18 * big, .62 * big, .06), (x, f, z0 + .62 * big), bev=.015)
        ball(g, 'leaf', .55 * big, (x, f, z0 + .95 * big), 2, (1.2, 1, .8)); ball(g, 'leaf2', .32 * big, (x - .3 * big, f + .1, z0 + 1.1 * big), 1)
        for k, (dx, dz) in enumerate(((-.4, 1.28), (.3, 1.22), (.0, 1.38))): ball(g, 'redf' if k % 2 == 0 else 'yelf', .12 * big, (x + dx * big, f + .15, z0 + dz * big), 1)
    for x in (-PATIO_W / 2 + 1.4, PATIO_W / 2 - 1.4, -1.5, 1.5): planter(hi_group if not far else group, x, PF0 + .6, .1, 1.)
    for sx in (-1, 1):
        planter(hi_group, sx * 2.6, VF0 + .7, .42, .8)
        ball(hi_group, 'leaf', 1.0, (sx * (W / 2 + 1.0), FR + .9, .9), 2, (1, 1, .9)); ball(hi_group, 'leaf2', .6, (sx * (W / 2 + 1.3), FR + 1.8, .6), 2)
    for sx in (-1, 1):  # hedges along the path's start, below the patio
        for k in range(3): ball(hi_group, 'leaf', .7, (sx * 3.2, PF1 + 1.2 + k * 1.3, .7), 2, (1, 1.2, 1)); ball(hi_group, 'leaf2', .5, (sx * 3.2, PF1 + 1.2 + k * 1.3, 1.1), 1)

def build_extras(group, hi_group, far=False):
    # --- the flagpole, the sign and four parked carts (these sit beside the patio on the lawn)
    fx, ff = 14.2, 5.0
    box(group, 'stone', (.9, .9, .3), (fx, ff, .15), bev=.03, tile=1.1); cyl(group, 'chrome', .06, .1, 12., (fx, ff, 6.3), seg=10 if not far else 6); ball(group, 'brass', .2, (fx, ff, 12.4), 2 if not far else 1)
    if not far:
        box(group, 'flagblue', (3.0, .03, 1.9), (fx + 1.6, ff, 11.1), bev=0); box(group, 'canvasB', (3.0, .035, .16), (fx + 1.6, ff, 11.1), bev=0)
        ball(group, 'canvasB', .34, (fx + 1.0, ff, 11.1), 1, (1, .1, 1))
    sx_, sf_ = -14.0, 6.0
    box(group, 'iron', (.18, .18, 3.1), (sx_ - 2.4, sf_, 1.15), bev=.01); box(group, 'iron', (.18, .18, 3.1), (sx_ + 2.4, sf_, 1.15), bev=.01)
    box(group, 'sign', (5.5, .16, 1.9), (sx_, sf_, 2.1), bev=.03); box(group, 'trim', (5.7, .22, .12), (sx_, sf_, 3.1), bev=.015); box(group, 'trim', (5.7, .22, .12), (sx_, sf_, 1.12), bev=.015)
    if not far:
        lettering(group, 'gold', 'KITTIWAKE LINKS', .42, (sx_, sf_ + .11, 2.38), .012); lettering(group, 'gold', 'G O L F   C L U B', .22, (sx_, sf_ + .11, 1.72), .01)
        for gx in (-.7, .7): box(group, 'gold', (.5, .014, .05), (sx_ + gx, sf_ + .1, 1.38), bev=0)
    # parked carts: a stylised cart each (paint, roof on four posts, bench seat, windshield, wheels with hubs, a golf bag)
    for k in range(4):
        cx_, cf_ = 9.0 + k * 2.1 - 2.0, -9.5; roof = 'cartT' if k % 2 == 0 else 'cartR'; g = group
        box(g, 'cartw', (1.2, 2.2, .35), (cx_, cf_, .52), bev=.07); box(g, 'cartw', (1.15, .62, .5), (cx_, cf_ + .85, .8), bev=.1); box(g, 'cartw', (1.08, .4, .45), (cx_, cf_ - 1.08, .8), bev=.08)
        if far: box(g, roof, (1.4, 2.0, .08), (cx_, cf_, 1.92), bev=.02); continue
        box(g, 'vinyl', (1.0, .5, .16), (cx_, cf_ - .1, .82), bev=.04); box(g, 'vinyl', (1.0, .12, .55), (cx_, cf_ - .4, 1.12), bev=.04, rot=(-.12, 0, 0))
        box(g, roof, (1.4, 2.0, .08), (cx_, cf_ - .05, 1.92), bev=.03)
        for sx in (-1, 1):
            for df in (-.78, .66): box(g, 'iron', (.04, .04, 1.1), (cx_ + sx * .62, cf_ + df, 1.4), bev=0)
            for df in (-.78, .78):
                cyl(g, 'rubber', .27, .27, .2, (cx_ + sx * .62, cf_ + df, .27), seg=14, rot=(0, PI / 2, 0)); cyl(g, 'chrome', .13, .13, .22, (cx_ + sx * .62, cf_ + df, .27), seg=8, rot=(0, PI / 2, 0))
        box(g, 'glass', (1.02, .04, .55), (cx_, cf_ + .62, 1.38), bev=0, rot=(.35, 0, 0)); cyl(g, 'iron', .14, .14, .06, (cx_ - .25, cf_ + .45, .98), seg=10, rot=(.5, 0, 0))
        if k % 2 == 0: cyl(g, 'vinyl', .17, .2, .8, (cx_, cf_ - 1.3, 1.0), seg=10); cyl(g, roof, .19, .19, .06, (cx_, cf_ - 1.3, 1.43), seg=10); box(g, 'chrome', (.05, .05, .35), (cx_ - .06, cf_ - 1.3, 1.62), bev=0)

# the near model, with its small detail apart, and a very simple distant one
build('near', 'hi'); build_extras('near', 'hi')
build('far', None, far=True); build_extras('far', None, far=True)

# ---------------------------------------------------------------- objects, one per bucket
objs = []
for k, (grp, bm) in enumerate(LETTERS):
    me = bpy.data.meshes.new(f'{grp}_letters{k}'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(f'{grp}_letters{k}', me); ob.data.materials.append(M['brass']); COL.objects.link(ob); objs.append(ob)
for (grp, mk), bm in BUCKET.items():
    if not bm.faces: continue
    me = bpy.data.meshes.new(f'{grp}_{mk}'); bm.normal_update(); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = False
    ob = bpy.data.objects.new(f'{grp}_{mk}', me); ob.data.materials.append(M[mk]); COL.objects.link(ob)
    # smooth shading with a crease angle keeps the bevels soft and the flat faces flat
    objs.append(ob)
bpy.context.view_layer.update()
for ob in objs:  # smooth shading with a crease: faces smooth, edges sharper than 38 degrees left sharp, so bevels read soft and flat faces stay flat
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(38))
    bm.to_mesh(me); bm.free()
door = bpy.data.objects.new('door', None); door.location = P(0, FR + .12, 0); COL.objects.link(door)
root = bpy.data.objects.new('clubhouse', None); COL.objects.link(root)
for o in objs + [door]: o.parent = root
bpy.context.view_layer.update()
tri = {}
for ob in objs:
    ob.data.calc_loop_triangles(); g = ob.name.split('_')[0]; tri[g] = tri.get(g, 0) + len(ob.data.loop_triangles)
print('CLUBHOUSE triangles by part:', tri, 'objects:', len(objs), 'materials:', len(set(o.data.materials[0].name for o in objs)))
os.makedirs(os.path.dirname(GLB), exist_ok=True)
for o in scene.objects: o.select_set(o is root or o in objs or o is door)
bpy.context.view_layer.objects.active = root
bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_image_format='AUTO', export_cameras=False, export_lights=False, export_extras=False)
print('CLUBHOUSE exported', GLB, os.path.getsize(GLB), 'bytes')
if NORENDER: sys.exit(0)

# ---------------------------------------------------------------- previews: from the sea side, from the patio edge, and the sign
os.makedirs(RENDERS, exist_ok=True)
for o in objs:
    if o.name.startswith('far_'): o.hide_render = True
gm = bpy.data.materials.new('lawn'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = srgb(0x58853a); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .95
bpy.ops.mesh.primitive_plane_add(size=120, location=(0, 0, -.02)); pl = bpy.context.active_object; pl.data.materials.append(gm)
scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.device = 'CPU'; cy.samples = SAMPLES; cy.use_denoising = False; cy.max_bounces = 4
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (.55, .72, .95, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.1
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4.; sun.rotation_euler = (math.radians(52), 0, math.radians(-40)); COL.objects.link(sun)
def shot(name, loc, tgt, lens=28):
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.lens = lens; COL.objects.link(cam); cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); scene.camera = cam; scene.render.filepath = os.path.join(RENDERS, name); bpy.ops.render.render(write_still=True)
shot('clubhouse_front.png', P(14, 36, 6.5), P(0, 0, 3.2), 30)
shot('clubhouse_patio.png', P(-4, 20, 2.2), P(3, 0, 2.4), 24)
shot('clubhouse_closeup.png', P(5, 14, 2.4), P(-1, 3, 2.0), 36)
shot('clubhouse_sign.png', P(-9, 13, 2.2), P(-14, 6, 2.2), 30)
